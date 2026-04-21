#!/usr/bin/env python3
"""
Скрипт для предварительной загрузки моделей в локальный кеш.
Запустите этот скрипт один раз перед использованием offline режима.

Использование:
    python download_models.py
"""

import os
import sys
from pathlib import Path

# Добавляем корень проекта в путь для импорта NLP
project_root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(project_root))

from NLP.config import Config

def load_tokenizer_compat(model_name_or_path, **kwargs):
    """Грузит токенизатор с совместимостью для разных версий transformers."""
    from transformers import AutoTokenizer

    try:
        return AutoTokenizer.from_pretrained(
            model_name_or_path,
            fix_mistral_regex=True,
            **kwargs,
        )
    except TypeError as e:
        if "fix_mistral_regex" not in str(e):
            raise
        return AutoTokenizer.from_pretrained(model_name_or_path, **kwargs)

def download_embeddings_model():
    """Загружает модель embeddings в локальный кеш"""
    print(f"[INFO] Загрузка модели embeddings: {Config.EMBEDDINGS_MODEL}")
    print(f"[INFO] Модель будет сохранена в: {Config.EMBEDDINGS_MODEL_DIR}")
    
    try:
        from sentence_transformers import SentenceTransformer
        
        os.makedirs(Config.EMBEDDINGS_MODEL_DIR, exist_ok=True)
        
        model = SentenceTransformer(
            Config.EMBEDDINGS_MODEL,
            cache_folder=Config.EMBEDDINGS_CACHE_FOLDER,
            trust_remote_code=False,
        )
        model.save(Config.EMBEDDINGS_MODEL_DIR)
        print("[SUCCESS] Модель embeddings успешно загружена в кеш")
        return True
    except Exception as e:
        print(f"[ERROR] Не удалось загрузить модель embeddings: {e}")
        print("[INFO] Убедитесь, что у вас есть подключение к интернету")
        return False

def download_tokenizer_and_model():
    """Загружает основную модель и токенизатор в локальный кеш"""
    print(f"\n[INFO] Загрузка токенизатора и модели: {Config.MODEL_NAME}")
    print(f"[INFO] Модель будет сохранена в: {Config.MODEL_DIR}")
    
    try:
        from transformers import AutoModelForCausalLM
        import torch
        
        # Определяем параметры модели
        model_kwargs = {
            "trust_remote_code": True,
            "cache_dir": Config.MODEL_DIR,
        }
        
        # Добавляем quantization параметры если CUDA доступна
        if torch.cuda.is_available():
            from transformers import BitsAndBytesConfig
            
            bnb_config = BitsAndBytesConfig(
                load_in_4bit=Config.LOAD_IN_4BIT,
                bnb_4bit_quant_type=Config.BNB_4BIT_QUANT_TYPE,
                bnb_4bit_compute_dtype=Config.BNB_4BIT_COMPUTE_DTYPE,
                bnb_4bit_use_double_quant=Config.BNB_4BIT_USE_DOUBLE_QUANT,
            )
            model_kwargs["quantization_config"] = bnb_config
            model_kwargs["device_map"] = "auto"
        
        # Загружаем токенизатор
        print("[INFO] Загружаю токенизатор...")
        tokenizer = load_tokenizer_compat(
            Config.MODEL_NAME,
            cache_dir=Config.MODEL_DIR,
            trust_remote_code=True,
        )
        print("[SUCCESS] Токенизатор загружен")
        
        # Загружаем модель
        print("[INFO] Загружаю модель (это может занять время)...")
        model = AutoModelForCausalLM.from_pretrained(
            Config.MODEL_NAME,
            **model_kwargs
        )
        print("[SUCCESS] Модель успешно загружена в кеш")
        return True
    except Exception as e:
        print(f"[ERROR] Не удалось загрузить модель: {e}")
        print("[INFO] Убедитесь, что у вас есть:")
        print("  - Подключение к интернету")
        print("  - Достаточно места на диске (минимум 20 ГБ)")
        print("  - Достаточно памяти (если используется CUDA)")
        return False

def download_whisper_model(model_size: str = "base"):
    """Загружает Whisper в локальный кэш проекта."""
    print(f"\n[INFO] Загрузка Whisper модели: {model_size}")
    print(f"[INFO] Whisper кэш будет сохранён в: {Config.WHISPER_CACHE_DIR}")

    try:
        import whisper

        os.makedirs(Config.WHISPER_CACHE_DIR, exist_ok=True)
        whisper.load_model(model_size, download_root=Config.WHISPER_CACHE_DIR)
        print("[SUCCESS] Whisper модель успешно загружена в кеш")
        return True
    except Exception as e:
        print(f"[ERROR] Не удалось загрузить Whisper модель: {e}")
        print("[INFO] Убедитесь, что у вас есть подключение к интернету")
        return False

def main():
    """Главная функция"""
    print("=" * 60)
    print("  ЗАГРУЗКА МОДЕЛЕЙ ДЛЯ OFFLINE РЕЖИМА")
    print("=" * 60)
    
    results = {}
    
    # Загружаем modели
    results['embeddings'] = download_embeddings_model()
    results['model'] = download_tokenizer_and_model()
    results['whisper'] = download_whisper_model()
    
    # Выводим результаты
    print("\n" + "=" * 60)
    print("  РЕЗУЛЬТАТЫ")
    print("=" * 60)
    
    for name, success in results.items():
        status = "OK" if success else "ERROR"
        print(f"{name:15} : {status}")
    
    if all(results.values()):
        print("\n[SUCCESS] Все модели успешно загружены!")
        print("[INFO] Теперь вы можете работать в offline режиме")
        print("[INFO] Установите переменную окружения: HF_HUB_OFFLINE=1")
        return 0
    else:
        print("\n[ERROR] Некоторые модели не удалось загрузить")
        print("[INFO] Исправьте ошибки и попробуйте снова")
        return 1

if __name__ == "__main__":
    sys.exit(main())
