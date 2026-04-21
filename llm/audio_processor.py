"""
Модуль обработки аудио для офлайн распознавания речи через Whisper
Использует OpenAI Whisper для преобразования аудио в текст
"""

import os
import logging
import tempfile
import warnings
import torch
from llm.config import Config

# Подавляем предупреждения librosa и других библиотек
warnings.filterwarnings('ignore')

logger = logging.getLogger(__name__)

# Попытаемся импортировать Whisper, если недоступен - вернём ошибку
try:
    import whisper
    WHISPER_AVAILABLE = True
except ImportError:
    WHISPER_AVAILABLE = False
    logger.warning('[WHISPER] Модуль Whisper не установлен. Установите: pip install openai-whisper')


class AudioProcessor:
    """
    Обработчик аудиофайлов для распознавания речи
    Использует OpenAI Whisper для офлайн-распознавания
    """
    
    def __init__(self, model_size='base', language='ru'):
        """
        Инициализация AudioProcessor
        
        Args:
            model_size: размер модели ('tiny', 'base', 'small', 'medium', 'large')
                       'base' - хороший баланс скорости и точности
            language: язык распознавания ('ru' для русского)
        """
        if not WHISPER_AVAILABLE:
            logger.error('[WHISPER] Модуль Whisper не доступен!')
            raise ImportError(
                'Whisper не установлен. '
                'Установите зависимости: pip install openai-whisper librosa soundfile'
            )
        
        self.model_size = model_size
        self.language = language
        self.model = None
        self.device = 'cuda' if torch.cuda.is_available() else 'cpu'
        self.is_initialized = False
        self.download_root = Config.WHISPER_CACHE_DIR
        
        try:
            self.initialize()
        except Exception as e:
            logger.error(f'[WHISPER] Ошибка инициализации: {e}')
            raise
    
    def initialize(self):
        """Инициализирует модель Whisper (может занять время при первом запуске)"""
        if self.model is not None:
            return  # Уже инициализирована
        
        try:
            os.makedirs(self.download_root, exist_ok=True)
            logger.info(f'[WHISPER] Загрузка модели {self.model_size} на {self.device}...')

            checkpoint_path = self._get_local_checkpoint_path()
            if checkpoint_path:
                self.model = whisper.load_model(
                    checkpoint_path,
                    device=self.device,
                    download_root=self.download_root,
                )
            elif Config.WHISPER_ALLOW_DOWNLOAD:
                logger.warning('[WHISPER] Локальный checkpoint не найден, разрешена загрузка из сети')
                self.model = whisper.load_model(
                    self.model_size,
                    device=self.device,
                    download_root=self.download_root,
                )
            else:
                raise RuntimeError(
                    f"Локальная Whisper модель '{self.model_size}' не найдена в {self.download_root}. "
                    "Предзагрузите ее заранее или включите WHISPER_ALLOW_DOWNLOAD=1."
                )

            self.is_initialized = True
            logger.info('[WHISPER] Модель успешно загружена')
        except Exception as e:
            logger.error(f'[WHISPER] Ошибка загрузки модели: {e}')
            self.is_initialized = False
            raise

    def _get_local_checkpoint_path(self):
        """Ищет локальный Whisper checkpoint, чтобы не зависеть от интернета."""
        if os.path.isfile(self.model_size):
            return self.model_size

        model_registry = getattr(whisper, '_MODELS', {})
        model_url = model_registry.get(self.model_size)
        if not model_url:
            return None

        checkpoint_name = os.path.basename(model_url)
        checkpoint_path = os.path.join(self.download_root, checkpoint_name)
        return checkpoint_path if os.path.isfile(checkpoint_path) else None
    
    def transcribe_audio_file(self, file_path, verbose=False):
        """
        Распознаёт речь из аудиофайла
        
        Args:
            file_path: путь к аудиофайлу (формат: mp3, wav, m4a, flac и т.д.)
            verbose: выводить ли информацию о процессе
        
        Returns:
            dict: {
                'status': 'ok' | 'error',
                'text': распознанный текст,
                'language': определённый язык,
                'confidence': примерная уверенность,
                'duration': длительность аудио в секундах,
                'error': сообщение об ошибке (если статус == 'error')
            }
        """
        if not self.is_initialized:
            return {
                'status': 'error',
                'error': 'Модель не инициализирована',
                'text': ''
            }
        
        if not os.path.exists(file_path):
            return {
                'status': 'error',
                'error': f'Файл не найден: {file_path}',
                'text': ''
            }
        
        try:
            logger.info(f'[WHISPER] Обработка аудиофайла: {file_path}')
            logger.info(f'[WHISPER] Размер файла: {os.path.getsize(file_path)} байт')
            
            # Распознаём речь
            logger.info(f'[WHISPER] Запуск Whisper.transcribe()...')
            result = self.model.transcribe(
                audio=file_path,
                language=self.language,
                verbose=verbose,
                fp16=torch.cuda.is_available()  # Используем FP16 если доступна GPU
            )
            logger.info(f'[WHISPER] ✓ Whisper завершил транскрипцию')
            
            text = result.get('text', '').strip()
            
            # Вычисляем примерную продолжительность из сегментов
            segments = result.get('segments', [])
            
            # Продолжительность - это максимальное конечное время всех сегментов
            duration = 0
            if segments:
                duration = max(seg.get('end', 0) for seg in segments)
            
            # Определяем уверенность по среднему значению confidence всех сегментов
            confidences = [seg.get('confidence', 0.8) for seg in segments if seg.get('confidence')]
            avg_confidence = sum(confidences) / len(confidences) if confidences else 0.8
            
            logger.info(f'[WHISPER] ✓ Распознано {len(text)} символов')
            logger.info(f'[WHISPER] ✓ Продолжительность: {duration:.2f}сек, уверенность: {avg_confidence:.2%}')
            logger.info(f'[WHISPER] ✓ Сегментов: {len(segments)}')
            
            return {
                'status': 'ok',
                'text': text,
                'language': result.get('language', self.language),
                'confidence': round(avg_confidence, 3),
                'duration': round(duration, 2),
                'segments': len(segments)
            }
            
        except Exception as e:
            error_msg = f'Ошибка при распознавании: {str(e)}'
            logger.error(f'[WHISPER] ❌ {error_msg}')
            logger.error(f'[WHISPER] Тип ошибки: {type(e).__name__}')
            return {
                'status': 'error',
                'error': error_msg,
                'text': ''
            }
    
    def transcribe_audio_bytes(self, audio_bytes, audio_format='wav'):
        """
        Распознаёт речь из аудиоданных в памяти
        
        Args:
            audio_bytes: байты аудиоданных
            audio_format: формат аудио ('wav', 'mp3', 'm4a', 'flac', 'webm', 'ogg')
        
        Returns:
            dict: результат распознавания (см. transcribe_audio_file)
        """
        if not self.is_initialized:
            return {
                'status': 'error',
                'error': 'Модель не инициализирована',
                'text': ''
            }
        
        temp_input = None
        
        try:
            logger.info(f'[WHISPER] Обработка аудио формата: {audio_format}, размер: {len(audio_bytes)} байт')
            
            # Сначала сохраняем входной файл во временный файл с оригинальным форматом
            input_suffix = f'.{audio_format}'
            with tempfile.NamedTemporaryFile(suffix=input_suffix, delete=False) as tmp:
                tmp.write(audio_bytes)
                temp_input = tmp.name
            
            logger.info(f'[WHISPER] Входной файл создан: {temp_input}')
            
            if not os.path.exists(temp_input):
                raise FileNotFoundError(f'Входной файл не был создан: {temp_input}')
            
            processing_file = temp_input
            if not os.path.exists(processing_file):
                raise FileNotFoundError(f'Файл для обработки не существует: {processing_file}')
            
            file_size = os.path.getsize(processing_file)
            logger.info(f'[WHISPER] ✓ Файл готов к обработке: {file_size} байт')
            
            # Распознаём из подготовленного файла
            result = self.transcribe_audio_file(processing_file, verbose=False)
            
            return result
            
        except Exception as e:
            error_msg = f'Ошибка при обработке аудио: {str(e)}'
            logger.error(f'[WHISPER] ❌ {error_msg}')
            
            # Удаляем файлы при ошибке
            for temp_file in [temp_input]:
                if temp_file and os.path.exists(temp_file):
                    try:
                        os.unlink(temp_file)
                    except Exception:
                        pass
            
            return {
                'status': 'error',
                'error': error_msg,
                'text': ''
            }
    
    def get_model_info(self):
        """Возвращает информацию о загруженной модели"""
        if not self.is_initialized:
            return {
                'status': 'not_initialized',
                'model': None,
                'device': self.device
            }
        
        return {
            'status': 'ready',
            'model': self.model_size,
            'device': self.device,
            'language': self.language,
            'parameters': sum(p.numel() for p in self.model.parameters()) if self.model else 0
        }


# Глобальный экземпляр обработчика аудио
_audio_processor = None


def get_audio_processor(model_size='base', language='ru'):
    """
    Получить глобальный экземпляр AudioProcessor (синглтон)
    
    Args:
        model_size: размер модели
        language: язык распознавания
    
    Returns:
        AudioProcessor: инициализированный обработчик
    """
    global _audio_processor
    
    if _audio_processor is None:
        _audio_processor = AudioProcessor(model_size=model_size, language=language)
    
    return _audio_processor


def reinit_audio_processor(model_size='base', language='ru'):
    """Переинициализирует глобальный процессор аудио"""
    global _audio_processor
    _audio_processor = AudioProcessor(model_size=model_size, language=language)
    return _audio_processor


if __name__ == '__main__':
    # Пример использования
    processor = get_audio_processor('base', 'ru')
    
    # Проверяем информацию о модели
    info = processor.get_model_info()
    print(f'Информация о модели: {info}')
    
    # Пример: обработка файла (раскомментируйте если у вас есть аудиофайл)
    # result = processor.transcribe_audio_file('путь_к_аудио.wav')
    # print(f'Результат: {result}')
