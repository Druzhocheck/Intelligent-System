from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from werkzeug.exceptions import HTTPException
import threading
import sys
import os
import traceback
import tempfile
import json
import subprocess
from datetime import datetime
import gc

# Ensure parent workspace is on path to import llm package
ROOT = os.path.dirname(os.path.dirname(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

# Serve static/template files both in source mode and PyInstaller mode
APP_ROOT = os.path.dirname(__file__)


def _first_existing_path(*paths):
    for path in paths:
        if path and os.path.exists(path):
            return path
    return paths[0]


if getattr(sys, 'frozen', False):
    BUNDLE_ROOT = getattr(sys, '_MEIPASS', os.path.dirname(sys.executable))
else:
    BUNDLE_ROOT = APP_ROOT

TEMPLATES_DIR = _first_existing_path(
    os.path.join(BUNDLE_ROOT, 'templates'),
    os.path.join(BUNDLE_ROOT, 'frontend', 'templates'),
    os.path.join(APP_ROOT, 'templates')
)

STATIC_DIR = _first_existing_path(
    os.path.join(BUNDLE_ROOT, 'static'),
    os.path.join(BUNDLE_ROOT, 'frontend', 'static'),
    os.path.join(APP_ROOT, 'static')
)

app = Flask(
    __name__,
    static_folder=STATIC_DIR,
    static_url_path='/static',
    template_folder=TEMPLATES_DIR,
)
CORS(app)


@app.errorhandler(Exception)
def handle_unexpected_error(error):
    """
    Гарантирует JSON-ответы для API даже при необработанных исключениях.
    Это предотвращает фронтенд-ошибку вида:
    Unexpected token '<', "<!doctype ..." is not valid JSON
    """
    if request.path.startswith('/api/'):
        if isinstance(error, HTTPException):
            code = error.code or 500
            message = error.description or str(error)
        else:
            code = 500
            message = str(error)
            traceback.print_exc()

        return jsonify({
            'status': 'error',
            'message': message,
            'path': request.path,
            'code': code,
        }), code

    # Для не-API роутов оставляем стандартное поведение Flask.
    raise error

inference = None
audio_processor = None
inference_lock = threading.Lock()
audio_lock = threading.Lock()
training_lock = threading.Lock()
initializing = False
init_error = None
audio_initializing = False
audio_init_error = None
training_state = {
    'status': 'idle',
    'message': 'Дообучение не запущено',
    'phase': 'idle',
    'progress': 0,
    'current_step': 0,
    'total_steps': 0,
    'dataset_path': None,
    'dataset_name': None,
    'dataset_size': None,
    'auto_selected': False,
    'device': None,
    'device_name': None,
    'cuda_available': False,
    'started_at': None,
    'finished_at': None,
    'error': None,
}


def _set_training_state(**updates):
    with training_lock:
        training_state.update(updates)


def _get_training_state():
    with training_lock:
        state = dict(training_state)

    if not state.get('device_name'):
        state.update(get_training_device_info())
    state['default_dataset'] = find_default_training_dataset()
    return state


def get_training_device_info():
    try:
        import torch
        cuda_available = torch.cuda.is_available()
        return {
            'cuda_available': cuda_available,
            'device': 'cuda' if cuda_available else 'cpu',
            'device_name': torch.cuda.get_device_name(0) if cuda_available else 'CPU',
        }
    except Exception:
        return {
            'cuda_available': False,
            'device': 'cpu',
            'device_name': 'CPU',
        }


def find_default_training_dataset():
    candidate_names = [
        'full_dataset.json',
        'dataset.json',
        'train_dataset.json',
        'training_dataset.json',
    ]
    candidate_dirs = [
        os.path.join(ROOT, 'llm', 'tools'),
        os.path.join(ROOT, 'llm'),
        ROOT,
    ]

    for directory in candidate_dirs:
        for filename in candidate_names:
            path = os.path.join(directory, filename)
            if os.path.isfile(path):
                return path

    for directory, _, files in os.walk(ROOT):
        normalized_dir = directory.replace('\\', '/').lower()
        if any(part in normalized_dir for part in ('/.venv', '/dist/', '/.hf_cache', '/models/')):
            continue
        for filename in files:
            lower_name = filename.lower()
            if not lower_name.endswith('.json'):
                continue
            if any(token in lower_name for token in ('dataset', 'train', 'full_dataset')):
                return os.path.join(directory, filename)

    return None


def _save_uploaded_training_dataset(file_storage):
    filename = os.path.basename(file_storage.filename or '').strip()
    if not filename:
        raise ValueError('Имя файла датасета не задано')
    if not filename.lower().endswith('.json'):
        raise ValueError('Для дообучения поддерживаются только JSON-файлы')

    upload_dir = os.path.join(ROOT, 'llm', 'uploads')
    os.makedirs(upload_dir, exist_ok=True)
    stamped_name = f"{datetime.now().strftime('%Y%m%d_%H%M%S')}_{filename}"
    target_path = os.path.join(upload_dir, stamped_name)
    file_storage.save(target_path)
    return target_path


def reload_inference_after_training():
    global inference, init_error

    print('[TRAINING] Переинициализация модели после дообучения...')
    from llm.model_inference import ModelInference

    new_inference = ModelInference()
    new_inference.initialize()

    with inference_lock:
        inference = new_inference
        init_error = None

    print('[TRAINING] Обновленная модель готова к работе')


def release_inference_for_training():
    global inference

    with inference_lock:
        inference = None

    gc.collect()
    try:
        import torch
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass

    print('[TRAINING] Текущий инференс освобожден перед дообучением')


def run_training_background(dataset_path, dataset_name, auto_selected):
    try:
        device_info = get_training_device_info()
        _set_training_state(
            status='training',
            phase='preparing',
            message='Идет дообучение модели. Это может занять продолжительное время.',
            progress=1,
            current_step=0,
            total_steps=0,
            dataset_path=dataset_path,
            dataset_name=dataset_name,
            dataset_size=None,
            auto_selected=auto_selected,
            device=device_info['device'],
            device_name=device_info['device_name'],
            cuda_available=device_info['cuda_available'],
            started_at=datetime.now().isoformat(),
            finished_at=None,
            error=None,
        )

        print(f'[TRAINING] Старт дообучения. Датасет: {dataset_path}')
        from llm.tools.model_trainer import TrainingPipeline

        _set_training_state(
            status='training',
            phase='preparing',
            message='Подготовка ресурсов для дообучения...',
            progress=5,
        )
        release_inference_for_training()

        _set_training_state(
            status='training',
            phase='loading_model',
            message='Идет дообучение модели. Это может занять продолжительное время.',
            progress=8,
        )

        def status_callback(update):
            payload = dict(update)
            if payload.get('phase') == 'training':
                payload['status'] = 'training'
            _set_training_state(**payload)

        pipeline = TrainingPipeline()
        pipeline.run(
            dataset_path=dataset_path,
            force_retrain=True,
            allow_skip=False,
            status_callback=status_callback,
        )

        _set_training_state(
            status='reloading',
            phase='reloading',
            message='Дообучение завершено. Переинициализация модели...',
            progress=99,
        )

        reload_inference_after_training()

        _set_training_state(
            status='completed',
            phase='completed',
            message='Дообучение завершено, новая модель загружена.',
            progress=100,
            finished_at=datetime.now().isoformat(),
        )
        print('[TRAINING] Дообучение успешно завершено')
    except Exception as e:
        error_msg = str(e)
        print(f'[TRAINING] Ошибка дообучения: {error_msg}')
        traceback.print_exc()
        try:
            _set_training_state(
                status='reloading',
                phase='reloading',
                message='Дообучение завершилось с ошибкой. Восстанавливаем модель...',
            )
            reload_inference_after_training()
        except Exception as reload_error:
            print(f'[TRAINING] Не удалось восстановить модель после ошибки: {reload_error}')
            traceback.print_exc()
        _set_training_state(
            status='error',
            phase='error',
            message='Дообучение завершилось с ошибкой',
            error=error_msg,
            finished_at=datetime.now().isoformat(),
        )


def init_model_background():
    global inference, initializing, init_error
    try:
        print('[INFO] Начинается инициализация модели...')
        ok, preflight_message = _torch_import_preflight(timeout_seconds=20)
        if not ok:
            init_error = preflight_message
            print(f'[ERROR] {preflight_message}')
            return

        from llm.model_inference import ModelInference
        m = ModelInference()
        m.initialize()
        with inference_lock:
            inference = m
        print('[SUCCESS] Модель инициализирована успешно')
    except Exception as e:
        init_error = str(e)
        print(f'[ERROR] Ошибка инициализации модели: {e}')
        traceback.print_exc()
    finally:
        initializing = False


def _torch_import_preflight(timeout_seconds: int = 20):
    """
    Быстрый sanity-check перед инициализацией модели.
    Если импорт torch зависает, сразу возвращаем ошибку,
    чтобы фронтенд не висел бесконечно в статусе "initializing".
    """
    code = (
        "import json\n"
        "import torch\n"
        "print(json.dumps({'ok': True, 'torch_version': getattr(torch, '__version__', 'unknown'), "
        "'cuda_available': bool(torch.cuda.is_available())}, ensure_ascii=False))\n"
    )
    try:
        result = subprocess.run(
            [sys.executable, "-u", "-c", code],
            capture_output=True,
            text=True,
            timeout=timeout_seconds,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return (
            False,
            "PyTorch не отвечает при импорте (timeout). Проверьте установку torch/CUDA-драйвера "
            "или переустановите CPU-сборку torch.",
        )
    except Exception as e:
        return False, f"Ошибка preflight проверки PyTorch: {e}"

    stdout = (result.stdout or "").strip()
    stderr = (result.stderr or "").strip()
    if result.returncode != 0:
        details = stderr or stdout or f"код {result.returncode}"
        return False, f"PyTorch preflight завершился ошибкой: {details}"

    if not stdout:
        return False, "PyTorch preflight не вернул данных (пустой stdout)."

    try:
        payload = json.loads(stdout)
        print(
            f"[INFO] PyTorch preflight: torch={payload.get('torch_version')}, "
            f"cuda={payload.get('cuda_available')}"
        )
    except Exception:
        print(f"[INFO] PyTorch preflight raw output: {stdout}")

    return True, "ok"


def start_audio_processor_background():
    """Безопасно запускает фоновую инициализацию Whisper только один раз."""
    global audio_initializing, audio_init_error

    with audio_lock:
        if audio_processor is not None or audio_initializing:
            return False
        audio_initializing = True
        audio_init_error = None

    thread = threading.Thread(target=init_audio_processor_background, daemon=True)
    thread.start()
    return True


def init_audio_processor_background():
    """Инициализирует обработчик аудио (Whisper) в фоне"""
    global audio_processor, audio_initializing, audio_init_error
    try:
        print('[INFO] Начинается инициализация обработчика аудио (Whisper)...')
        print('[INFO] Загрузка модели (может занять 1-3 минуты при первом запуске)...')
        
        from llm.audio_processor import get_audio_processor
        processor = get_audio_processor(model_size='base', language='ru')
        
        with audio_lock:
            audio_processor = processor
        
        info = processor.get_model_info()
        print(f'[SUCCESS] Обработчик аудио инициализирован: {info}')
        audio_init_error = None
        
    except ImportError as e:
        error_msg = f'Whisper не установлен. Установите: pip install openai-whisper librosa soundfile'
        print(f'[ERROR] {error_msg}')
        print(f'[ERROR] Детали: {str(e)}')
        audio_init_error = error_msg
        with audio_lock:
            audio_processor = None
            
    except Exception as e:
        error_msg = str(e)
        print(f'[WARNING] Обработчик аудио (Whisper) недоступен: {error_msg}')
        if os.getenv('DEBUG_AUDIO', '').strip() in ('1', 'true', 'yes'):
            traceback.print_exc()
        audio_init_error = error_msg
        with audio_lock:
            audio_processor = None
    finally:
        audio_initializing = False


def init_startup_services_background():
    """
    Последовательно инициализирует тяжёлые сервисы.

    На Windows + CUDA параллельный старт LLM и Whisper может приводить
    к нативному падению процесса (0xC0000005 / 3221225477), поэтому
    инициализируем их строго по очереди.
    """
    try:
        init_model_background()
    finally:
        print('[INFO] Запуск инициализации обработчика аудио (Whisper) после загрузки LLM...')
        init_audio_processor_background()


@app.route('/api/init', methods=['POST'])
def api_init():
    global initializing, init_error
    
    if inference is not None:
        return jsonify({'status': 'ready', 'message': 'Модель готова к работе'})
    
    if initializing:
        return jsonify({'status': 'initializing', 'message': 'Модель инициализируется. Подождите...'})
    
    if init_error:
        return jsonify({'status': 'error', 'message': f'Ошибка инициализации: {init_error}'})
    
    initializing = True
    init_error = None
    t = threading.Thread(target=init_model_background, daemon=True)
    t.start()
    return jsonify({'status': 'initializing', 'message': 'Инициализация начата. Это может занять несколько минут.'})


@app.route('/api/model-status', methods=['GET'])
def api_model_status():
    """Возвращает текущий статус инициализации LLM модели для UI-поллинга."""
    global inference, initializing, init_error

    if inference is not None:
        return jsonify({'status': 'ready', 'message': 'Модель готова к работе'})

    if initializing:
        return jsonify({'status': 'initializing', 'message': 'Модель инициализируется. Подождите...'})

    if init_error:
        return jsonify({'status': 'error', 'message': f'Ошибка инициализации модели: {init_error}'})

    return jsonify({'status': 'not_ready', 'message': 'Модель не инициализирована'})


@app.route('/api/chat', methods=['POST'])
def api_chat():
    global inference, init_error
    data = request.get_json() or {}
    message = data.get('message', '')
    
    if not message:
        return jsonify({'error': 'Пустое сообщение'}), 400

    with inference_lock:
        if inference is None:
            if initializing:
                return jsonify({
                    'status': 'initializing', 
                    'message': 'Модель всё ещё инициализируется. Пожалуйста, подождите и попробуйте снова через несколько минут.'
                }), 503
            elif init_error:
                return jsonify({
                    'status': 'error',
                    'message': f'Ошибка инициализации модели: {init_error}'
                }), 503
            else:
                return jsonify({
                    'status': 'not_ready', 
                    'message': 'Модель не инициализирована. Нажмите "Диалог" снова для запуска инициализации.'
                }), 503
        
        try:
            resp = inference.process_input(message)
            
            # Проверяем, не является ли ответ ошибкой
            if resp and resp.startswith('[ERROR]'):
                return jsonify({
                    'status': 'error', 
                    'error': resp,
                    'message': 'Произошла ошибка при генерации ответа'
                }), 500
            
            return jsonify({'status': 'ok', 'response': resp})
        except Exception as e:
            error_msg = str(e)
            print(f'[ERROR] Ошибка при обработке запроса: {error_msg}')
            traceback.print_exc()
            return jsonify({
                'status': 'error', 
                'error': error_msg,
                'message': f'Ошибка генерации: {error_msg}'
            }), 500


@app.route('/api/training/status', methods=['GET'])
def api_training_status():
    return jsonify({
        'status': 'ok',
        'training': _get_training_state(),
    })


@app.route('/api/training/start', methods=['POST'])
def api_training_start():
    current_state = _get_training_state()
    if current_state.get('status') in {'training', 'reloading'}:
        return jsonify({
            'status': 'busy',
            'message': 'Дообучение уже выполняется',
            'training': current_state,
        }), 409

    request_json = request.get_json(silent=True) if request.is_json else {}
    mode = request.form.get('mode') or (request_json or {}).get('mode') or 'auto'
    mode = str(mode).strip().lower()

    dataset_path = None
    dataset_name = None
    auto_selected = mode != 'manual'

    try:
        uploaded_file = request.files.get('dataset')
        if uploaded_file and uploaded_file.filename:
            dataset_path = _save_uploaded_training_dataset(uploaded_file)
            dataset_name = os.path.basename(dataset_path)
            auto_selected = False
        else:
            dataset_path = find_default_training_dataset()
            if dataset_path:
                dataset_name = os.path.basename(dataset_path)

        if mode == 'manual' and not uploaded_file:
            return jsonify({
                'status': 'error',
                'message': 'Выберите JSON-файл для дообучения',
            }), 400

        if not dataset_path:
            return jsonify({
                'status': 'error',
                'message': 'Не найден файл датасета для автоматического дообучения',
            }), 404

        training_thread = threading.Thread(
            target=run_training_background,
            args=(dataset_path, dataset_name, auto_selected),
            daemon=True,
        )
        training_thread.start()

        return jsonify({
            'status': 'started',
            'message': 'Дообучение запущено',
            'training': _get_training_state(),
        })
    except ValueError as e:
        return jsonify({
            'status': 'error',
            'message': str(e),
        }), 400
    except Exception as e:
        print(f'[TRAINING] Ошибка запуска дообучения: {e}')
        traceback.print_exc()
        return jsonify({
            'status': 'error',
            'message': f'Не удалось запустить дообучение: {e}',
        }), 500


@app.route('/api/clear', methods=['POST'])
def api_clear():
    """Очищает историю диалога"""
    global inference
    
    print('[API] Получен запрос на очистку истории')
    
    with inference_lock:
        # Если модель еще не инициализирована, считаем, что очищать нечего.
        if inference is None:
            print('[API] Модель еще не инициализирована, история уже пуста')
            return jsonify({
                'status': 'ok',
                'message': 'История уже пуста'
            })

        try:
            history_obj = getattr(inference, 'history', None)
            if history_obj is None:
                print('[API] История отсутствует, очищать нечего')
                return jsonify({
                    'status': 'ok',
                    'message': 'История уже пуста'
                })

            cleared_items = None
            nested_history = getattr(history_obj, 'history', None)
            if isinstance(nested_history, list):
                cleared_items = len(nested_history)

            if hasattr(history_obj, 'clear'):
                history_obj.clear()
            elif isinstance(history_obj, list):
                cleared_items = len(history_obj)
                history_obj.clear()
            elif isinstance(nested_history, list):
                nested_history.clear()
            else:
                print('[API] Неизвестный формат истории, пропускаем очистку')
                return jsonify({
                    'status': 'ok',
                    'message': 'История уже пуста'
                })

            if cleared_items is None:
                print('[SYSTEM] История диалога очищена через API')
            else:
                print(f'[SYSTEM] История диалога очищена через API, записей: {cleared_items}')

            return jsonify({
                'status': 'ok',
                'message': 'История диалога успешно очищена'
            })

        except Exception as e:
            error_msg = str(e)
            print(f'[ERROR] Ошибка при очистке истории: {error_msg}')
            traceback.print_exc()
            return jsonify({
                'status': 'error',
                'message': f'Ошибка очистки: {error_msg}'
            }), 500


@app.route('/api/recognize-audio', methods=['POST'])
def api_recognize_audio():
    """Распознаёт речь из аудиофайла (офлайн через Whisper)"""
    global audio_processor, audio_initializing, audio_init_error
    
    print('[API] Получен запрос на распознавание аудио')
    
    # Проверяем статус инициализации
    if audio_initializing:
        print('[API] Модель ещё инициализируется, возвращаем статус загрузки')
        return jsonify({
            'status': 'initializing',
            'message': 'Модель Whisper загружается. Пожалуйста, подождите 1-2 минуты и попробуйте снова.'
        }), 503
    
    if audio_init_error:
        print(f'[API] Ошибка инициализации: {audio_init_error}')
        return jsonify({
            'status': 'error',
            'message': f'Ошибка инициализации модели: {audio_init_error}'
        }), 503
    
    # Проверяем наличие аудиофайла
    if 'audio' not in request.files:
        return jsonify({
            'status': 'error',
            'message': 'Аудиофайл не предоставлен'
        }), 400
    
    audio_file = request.files['audio']
    if audio_file.filename == '':
        return jsonify({
            'status': 'error',
            'message': 'Имя файла не может быть пустым'
        }), 400
    
    # Инициализируем аудиопроцессор если ещё не инициализирован и нет ошибок
    if audio_processor is None and not audio_init_error:
        print('[API] Аудиопроцессор не инициализирован, инициализируем сейчас...')
        with audio_lock:
            if audio_processor is None:
                try:
                    from llm.audio_processor import get_audio_processor
                    print('[API] Загрузка модели Whisper (может занять 1-2 минуты)...')
                    processor = get_audio_processor(model_size='base', language='ru')
                    audio_processor = processor
                    print('[API] Модель загружена успешно')
                except Exception as e:
                    error_msg = f'Ошибка инициализации: {str(e)}'
                    print(f'[ERROR] {error_msg}')
                    return jsonify({
                        'status': 'error',
                        'message': error_msg
                    }), 503
    
    with audio_lock:
        if audio_processor is None or not audio_processor.is_initialized:
            return jsonify({
                'status': 'error',
                'message': 'Обработчик аудио не инициализирован'
            }), 503
        
        try:
            # Получаем аудиоданные
            audio_bytes = audio_file.read()
            
            # Определяем формат аудио из расширения файла или по содержимому
            filename = audio_file.filename.lower()
            audio_format = 'wav'  # по умолчанию
            
            # Сначала проверяем расширение
            if filename.endswith('.mp3'):
                audio_format = 'mp3'
            elif filename.endswith('.m4a'):
                audio_format = 'm4a'
            elif filename.endswith('.flac'):
                audio_format = 'flac'
            elif filename.endswith('.ogg'):
                audio_format = 'ogg'
            elif filename.endswith('.webm'):
                audio_format = 'webm'
            elif filename.endswith('.wav'):
                audio_format = 'wav'
            else:
                # Пробуем определить формат по содержимому файла
                # Проверяем магические байты
                if len(audio_bytes) > 12:
                    # Проверяем RIFF (WAV) - "RIFF...WAVE"
                    if audio_bytes[:4] == b'RIFF' and audio_bytes[8:12] == b'WAVE':
                        audio_format = 'wav'
                        print(f'[API] Определён формат по магическим байтам: WAV')
                    # Проверяем MP3 - 0xFF 0xFB или 0xFF 0xFA
                    elif audio_bytes[:2] in (b'\xFF\xFB', b'\xFF\xFA'):
                        audio_format = 'mp3'
                        print(f'[API] Определён формат по магическим байтам: MP3')
                    # Проверяем OGG - "OggS"
                    elif audio_bytes[:4] == b'OggS':
                        audio_format = 'ogg'
                        print(f'[API] Определён формат по магическим байтам: OGG')
                    # Проверяем WebM/WEBP - "RIFF...WEBP" или "RIFF...WEBM"
                    elif audio_bytes[:4] == b'RIFF':
                        if b'WEBM' in audio_bytes[:20]:
                            audio_format = 'webm'
                            print(f'[API] Определён формат по магическим байтам: WebM')
                        elif b'AVI' in audio_bytes[:20]:
                            audio_format = 'wav'  # Обработаем как WAV
                            print(f'[API] Определён формат: WAV (из AVI контейнера)')
                    else:
                        # По умолчанию WAV
                        audio_format = 'wav'
                        print(f'[API] Не определён формат по магическим байтам, используем WAV')
            
            print(f'[API] Обработка аудио: {filename}, определён формат: {audio_format}, размер: {len(audio_bytes)} байт')
            
            # Распознаём речь
            result = audio_processor.transcribe_audio_bytes(audio_bytes, audio_format)
            
            if result['status'] == 'ok':
                print(f'[SUCCESS] Текст распознан: {len(result["text"])} символов')
                return jsonify({
                    'status': 'ok',
                    'text': result['text'],
                    'language': result.get('language', 'ru'),
                    'confidence': result.get('confidence', 0),
                    'duration': result.get('duration', 0),
                    'segments': result.get('segments', 0)
                })
            else:
                error_msg = result.get('error', 'Неизвестная ошибка')
                print(f'[ERROR] Whisper ошибка: {error_msg}')
                return jsonify({
                    'status': 'error',
                    'message': error_msg
                }), 500
                
        except Exception as e:
            error_msg = str(e)
            print(f'[ERROR] Ошибка при распознавании аудио: {error_msg}')
            traceback.print_exc()
            return jsonify({
                'status': 'error',
                'message': f'Ошибка распознавания: {error_msg}'
            }), 500


@app.route('/api/audio-status', methods=['GET'])
def api_audio_status():
    """Проверяет статус обработчика аудио"""
    global audio_processor, audio_initializing, audio_init_error

    if audio_processor is None and not audio_initializing and not audio_init_error:
        started = start_audio_processor_background()
        if started:
            return jsonify({
                'status': 'initializing',
                'message': 'Инициализация модели Whisper запущена',
                'details': 'Подождите 1-3 минуты и повторите попытку',
            }), 200

    if audio_initializing:
        return jsonify({
            'status': 'initializing',
            'message': 'Модель Whisper загружается... Пожалуйста, подождите (может занять 1-3 минуты)',
            'details': 'Первая загрузка требит скачивания модели (~1.5 GB)'
        }), 200
    
    if audio_init_error:
        # Проверяем какая ошибка
        if 'not installed' in audio_init_error.lower() or 'import' in audio_init_error.lower():
            return jsonify({
                'status': 'error',
                'message': 'Зависимости не установлены. Установите: pip install openai-whisper librosa soundfile',
                'details': audio_init_error
            }), 503
        else:
            return jsonify({
                'status': 'error',
                'message': f'Ошибка инициализации модели',
                'details': audio_init_error
            }), 503
    
    if audio_processor is None:
        return jsonify({
            'status': 'not_initialized',
            'message': 'Обработчик аудио не инициализирован',
            'details': 'Пожалуйста, перезагрузите страницу'
        }), 503
    
    try:
        info = audio_processor.get_model_info()
        return jsonify({
            'status': info['status'],
            'model': info.get('model'),
            'device': info.get('device'),
            'language': info.get('language'),
            'message': 'Обработчик аудио готов к работе'
        }), 200
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500


@app.route('/api/translate', methods=['POST'])
def api_translate():
    """Транслирует код ЯППИ в нативный язык аппарата"""
    data = request.get_json() or {}
    code = data.get('code', '').strip()
    machine = data.get('machine', 'mmt-3500')
    provided_params = data.get('parameters', {})  # Параметры от клиента
    
    if not code:
        return jsonify({
            'status': 'error',
            'message': 'Код не предоставлен'
        }), 400
    
    try:
        print(f'[TRANSLATE] Начало трансляции кода для {machine}')
        print(f'[TRANSLATE] Размер кода: {len(code)} символов')
        
        # Импортируем модули Yappi
        from urpl.modules.parser import Parser
        from urpl.modules.analyzator import Analyzator
        from urpl.modules.processing import ParametersValidator
        from urpl.modules.translators import Translator
        from urpl.modules.trajectories import Figure, LineObservation
        from urpl.modules.extended_commands import ExtendedCommandsExpander
        
        # Создаем временный файл с кодом
        with tempfile.NamedTemporaryFile(mode='w', suffix='.yappi', delete=False, encoding='utf-8') as f:
            f.write(code)
            temp_file = f.name
        
        try:
            # Парсим код
            print(f'[TRANSLATE] Парсинг кода из {temp_file}')
            parser = Parser(temp_file, machine)
            tokens = parser.get_tokens()
            
            # Анализируем токены
            print('[TRANSLATE] Анализ токенов')
            analyzer = Analyzator(tokens)
            analyze_result = analyzer.analyze()
            if isinstance(analyze_result, dict):
                commands = analyze_result.get('commands', [])
                events = analyze_result.get('events', [])
                scopes = analyze_result.get('scopes', [])
            else:
                commands = analyze_result
                events = []
                scopes = []

            if not commands:
                raise ValueError('Команды не распознаны. Проверьте синтаксис ЯППИ.')
            
            # Валидируем параметры
            print('[TRANSLATE] Валидация параметров')
            yappi_dir = os.path.join(ROOT, 'urpl')
            params_file = os.path.join(yappi_dir, 'metadata', 'parameters.json')
            
            if not os.path.exists(params_file):
                raise FileNotFoundError(f'Файл параметров не найден: {params_file}')
            
            validator = ParametersValidator(params_file, interactive=False)
            validation_result = validator.validate(commands)
            
            # Проверяем есть ли недостающие параметры после валидации
            if validator.has_missing_parameters():
                missing = validator.get_missing_parameters()
                print(f'[TRANSLATE] Требуются параметры: {missing}')
                
                # Если параметры уже предоставлены, применяем их
                if provided_params:
                    print(f'[TRANSLATE] Применяем предоставленные параметры')
                    validator.set_missing_parameters(provided_params)
                    # Переваидируем с обновленными исходными командами
                    original_commands = validator.get_original_commands()
                    validation_result = validator.validate(original_commands)
                else:
                    # Возвращаем запрос на параметры клиенту
                    return jsonify({
                        'status': 'missing_parameters',
                        'message': 'Требуются дополнительные параметры',
                        'parameters': {
                            cmd: {param: None for param in params}
                            for cmd, params in missing.items()
                        }
                    }), 200
            
            # Расширяем команды (если подключена библиотека)
            expander = ExtendedCommandsExpander(os.path.join(ROOT, 'urpl', 'library'))
            if expander.library.commands:
                validation_result = expander.expand_commands(validation_result)

            # Нормализуем координаты для фигур и линий
            for command in validation_result:
                for key, value in command.items():
                    if key in ["обследование_фигуры", "обследование_точки"]:
                        coord_raw = value.get('координаты')
                        if isinstance(coord_raw, dict):
                            continue
                        if isinstance(coord_raw, str):
                            coord_str = coord_raw.strip()
                            if coord_str.startswith('[') and coord_str.endswith(']'):
                                coord_str = coord_str[1:-1]
                            parts = [p.strip() for p in coord_str.split(',')]
                            if len(parts) != 2 or not parts[0] or not parts[1]:
                                raise ValueError(f"Неверный формат координат для {key}: {coord_raw}")
                            lat_str, lon_str = parts[0], parts[1]
                        else:
                            raise ValueError(f"Координаты не заданы для {key}")

                        value['координаты'] = {
                            "координаты": Figure(key, command, lat_str, lon_str).coordinates()
                        }

                    elif key == "обследование_линии":
                        coord_raw = value.get('координаты')
                        if isinstance(coord_raw, dict):
                            continue
                        if isinstance(coord_raw, str):
                            value['координаты'] = {
                                "координаты": LineObservation(key, command, coord_raw).coordinates()
                            }
                        else:
                            raise ValueError("Координаты линии не заданы")

            # Транслируем в нативный язык
            print('[TRANSLATE] Трансляция в нативный язык')
            translator = Translator(validation_result, machine, events=events, scopes=scopes)
            
            # Получаем результат трансляции
            translated_code = translator.get_result() if hasattr(translator, 'get_result') else translator.output
            if isinstance(translated_code, (dict, list)):
                translated_code = json.dumps(translated_code, ensure_ascii=False, indent=4)
            
            if not translated_code:
                translated_code = str(validation_result)
            
            print(f'[TRANSLATE] Трансляция успешно завершена. Размер результата: {len(str(translated_code))} символов')
            
            return jsonify({
                'status': 'ok',
                'result': translated_code,
                'machine': machine,
                'message': 'Трансляция успешно завершена'
            })
            
        finally:
            # Удаляем временный файл
            if os.path.exists(temp_file):
                try:
                    os.remove(temp_file)
                except:
                    pass
                    
    except FileNotFoundError as e:
        error_msg = f'Файл не найден: {str(e)}'
        print(f'[ERROR] {error_msg}')
        return jsonify({
            'status': 'error',
            'message': error_msg
        }), 404
        
    except json.JSONDecodeError as e:
        error_msg = f'Ошибка формата JSON: {str(e)}'
        print(f'[ERROR] {error_msg}')
        return jsonify({
            'status': 'error',
            'message': error_msg
        }), 400
        
    except Exception as e:
        error_msg = str(e)
        print(f'[ERROR] Ошибка при трансляции: {error_msg}')
        traceback.print_exc()
        return jsonify({
            'status': 'error',
            'message': f'Ошибка трансляции: {error_msg}'
        }), 500


@app.route('/', methods=['GET'])
def index():
    templates_path = os.path.join(TEMPLATES_DIR, 'index.html')
    if os.path.exists(templates_path):
        from flask import render_template
        return render_template('index.html')
    fallback_static_index = os.path.join(STATIC_DIR, 'index.html')
    if os.path.exists(fallback_static_index):
        return send_from_directory(STATIC_DIR, 'index.html')
    return jsonify({'status': 'error', 'message': 'index.html не найден'}), 404


@app.route('/<path:filename>')
def static_files(filename):
    # First, try to serve from static folder
    static_path = os.path.join(STATIC_DIR, filename)
    if os.path.exists(static_path):
        return send_from_directory(STATIC_DIR, filename)
    
    # Fallback to app root
    fallback_path = os.path.join(APP_ROOT, filename)
    if os.path.exists(fallback_path):
        return send_from_directory(APP_ROOT, filename)
    return jsonify({'status': 'error', 'message': 'Файл не найден'}), 404


if __name__ == '__main__':
    print('='*60)
    print('Запуск сервера на http://127.0.0.1:5000')
    print('Откройте браузер и перейдите по адресу: http://127.0.0.1:5000')
    print('='*60)
    
    # Автоинициализация тяжёлых компонентов строго по очереди.
    print('[INFO] Запуск автоматической инициализации модели в фоне...')
    print('[INFO] Whisper будет инициализирован после завершения загрузки LLM')
    initializing = True
    audio_initializing = True
    init_thread = threading.Thread(target=init_startup_services_background, daemon=True)
    init_thread.start()

    app.run(host='0.0.0.0', port=5000, debug=False, threaded=True)

