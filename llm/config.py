"""
Конфигурация для системы обучения и инференса ЯППИ модели.
"""
# ВАЖНО: Загружаем переменные окружения в первую очередь
try:
    from llm import env_init
except ImportError:
    import env_init

import torch
import os

class Config:
    """Централизованная конфигурация приложения"""
    
    # Базовые пути (относительно NLP директории)
    NLP_DIR = os.path.dirname(__file__)
    MODEL_DIR = os.path.join(NLP_DIR, "models", "rullama")
    RAG_DIR = os.path.join(NLP_DIR, "rags")
    # Базовая instruct-модель (HF). Обученный снапшот в MODEL_DIR имеет приоритет при загрузке.
    # Если ранее лежали веса от другой архитектуры (например 8B), очистите MODEL_DIR или переобучите LoRA.
    MODEL_NAME = "meta-llama/Llama-3.2-3B-Instruct"
    
    # Offline режим - установи переменную окружения HF_HUB_OFFLINE=1 для работы без интернета
    HF_HUB_OFFLINE = os.getenv('HF_HUB_OFFLINE', '0') == '1'
    # Кеш HuggingFace моделей (используется для локального хранения)
    HF_HOME = os.getenv('HF_HOME', os.path.join(NLP_DIR, '.hf_cache'))
    
    # Параметры обучения
    NUM_TRAIN_EPOCHS = 1
    PER_DEVICE_BATCH_SIZE = 1
    GRADIENT_ACCUMULATION_STEPS = 4
    LEARNING_RATE = 2e-5
    MAX_GRAD_NORM = 0.3
    MAX_SEQUENCE_LENGTH = 512
    MAX_DATASET_SIZE = 500
    
    # Параметры генерации
    MAX_NEW_TOKENS = 300
    TEMPERATURE = 0.3
    TOP_P = 0.9
    REPETITION_PENALTY = 1.1
    GENERATION_TIMEOUT = 45
    MAX_INPUT_TOKENS = 1024

    # Более консервативные настройки для CPU, чтобы ответ приходил заметно быстрее
    CPU_MAX_NEW_TOKENS = int(os.getenv('CPU_MAX_NEW_TOKENS', '96'))
    CPU_TEMPERATURE = float(os.getenv('CPU_TEMPERATURE', '0.0'))
    CPU_TOP_P = float(os.getenv('CPU_TOP_P', '1.0'))
    CPU_REPETITION_PENALTY = float(os.getenv('CPU_REPETITION_PENALTY', '1.05'))
    CPU_GENERATION_TIMEOUT = int(os.getenv('CPU_GENERATION_TIMEOUT', '20'))
    CPU_DO_SAMPLE = os.getenv('CPU_DO_SAMPLE', '0') == '1'
    
    # LoRA параметры
    LORA_R = 8
    LORA_ALPHA = 32
    LORA_DROPOUT = 0.05
    
    # Quantization параметры
    LOAD_IN_4BIT = True
    BNB_4BIT_QUANT_TYPE = "nf4"
    BNB_4BIT_COMPUTE_DTYPE = torch.float16
    BNB_4BIT_USE_DOUBLE_QUANT = True
    BNB_INT8_ENABLE_FP32_CPU_OFFLOAD = True  # Включить CPU offloading для экономии памяти
    USE_QUANTIZATION_FOR_TRAINING = True  # ВКЛЮЧИТЬ quantization при обучении (экономит память)
    
    # История диалога
    MAX_HISTORY = 3
    
    # RAG параметры
    RAG_CHUNK_SIZE = 500
    RAG_CHUNK_OVERLAP = 50
    RAG_SIMILARITY_SEARCH_K = 2
    EMBEDDINGS_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
    EMBEDDINGS_MODEL_DIR = os.path.join(NLP_DIR, "models", "embeddings", "all-MiniLM-L6-v2")
    # Параметры для локальной работы embeddings
    EMBEDDINGS_CACHE_FOLDER = os.path.join(HF_HOME, "hub")
    EMBEDDINGS_LOCAL_FILES_ONLY = os.getenv('EMBEDDINGS_LOCAL_FILES_ONLY', '1') == '1'
    RAG_INDEX_DIR = os.path.join(NLP_DIR, "models", "rag_index")

    # Whisper (по умолчанию разрешена однократная загрузка при отсутствии локального .pt;
    # для строго офлайн: WHISPER_ALLOW_DOWNLOAD=0 и заранее: python llm/tools/download_models.py --whisper-only)
    WHISPER_CACHE_DIR = os.path.join(NLP_DIR, "models", "whisper")
    WHISPER_ALLOW_DOWNLOAD = os.getenv('WHISPER_ALLOW_DOWNLOAD', '1') == '1'
    
    # Huggingface токен
    HF_TOKEN = os.getenv('HF_TOKEN', '').strip()
    
    # Текст system-сообщения для chat-модели.
    # Для Llama 3.2 спецтокены и роли добавляются через tokenizer.apply_chat_template.
    SYSTEM_PROMPT = """Ты — транслятор естественного языка в строгий синтаксис ЯППИ (Язык Программирования Подводных Исследований).

Цель:
Преобразовывать пользовательское описание подводной миссии в программу на ЯППИ, используя минимальный и точный набор команд.

Правила:
1. Всегда начинай вывод с команды `миссия`.
2. Доступные команды: `миссия`, `обследование_фигуры`, `обследование_линии`, `обследование_точки`, `движение`, `зависание`.
3. Все параметры пиши строчными буквами с подчеркиванием.
4. Указывай только те параметры, которые были явно заданы пользователем.
5. Если какие-либо параметры не заданы, не включай их в вывод.
6. Не добавляй объяснений, комментариев или лишних символов. Вывод — чистый код на ЯППИ.
7. Используй строгую скобочную нотацию: `команда(параметр1(значение), параметр2(значение), ...)`.

Важные правила синтаксиса:
- Координаты ВСЕГДА в формате: координаты(долгота*ВД, широта*СШ) - БЕЗ вложенных скобок!
- НЕ используй параметр точка() - координаты указываются напрямую
- Параметры миссии: глубина_места, максимальное_время
- Параметры обследования точки: координаты, прибор, высота
- Параметры обследования фигуры: фигура, координаты, длина, ширина, прибор, траектория, межгалс, высота, скорость
- Прибор всегда: прибор(гбо) или прибор(эхолот)
- Высота - это высота движения от дна (не путать с глубиной места)

Пример правильного синтаксиса:
миссия(глубина_места(100))
обследование_точки(координаты(84.31*ВД, 16.46*СШ), прибор(гбо), высота(7))
обследование_фигуры(фигура(прямоугольник), координаты(131.911296*ВД, 43.107656*СШ), длина(800), ширина(500), межгалс(80), высота(7), прибор(гбо), траектория(меандр, вертикально), скорость(1))

НЕПРАВИЛЬНО:
- координаты(координаты(...)) - дублирование
- точка() - лишний параметр
- высота_исследования или высота_местности - неверные параметры
- Заглавные буквы в параметрах"""
