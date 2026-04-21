"""
Модуль для инициализации переменных окружения перед импортом конфига.
Должен быть импортирован в первую очередь.
"""

import os
import sys
from pathlib import Path
from typing import Optional

def load_env_file(env_file: Optional[str] = None) -> bool:
    """
    Загружает переменные окружения из .env файла.
    
    Args:
        env_file: Путь к .env файлу. Если None, ищет в стандартных местах.
    
    Returns:
        True если файл найден и загружен, False иначе.
    """
    if env_file is None:
        # Ищем .env файл в текущей директории и родительских
        current_dir = Path.cwd()
        for path in [current_dir / ".env.offline", 
                     current_dir / ".env",
                     current_dir.parent / ".env.offline",
                     current_dir.parent / ".env"]:
            if path.exists():
                env_file = str(path)
                break
    
    if env_file is None or not Path(env_file).exists():
        return False
    
    try:
        with open(env_file, 'r', encoding='utf-8') as f:
            for line in f:
                line = line.strip()
                # Пропускаем пустые строки и комментарии
                if not line or line.startswith('#'):
                    continue
                
                # Парсим переменные вида KEY=VALUE
                if '=' in line:
                    key, value = line.split('=', 1)
                    key = key.strip()
                    value = value.strip()
                    
                    # Удаляем кавычки если есть
                    if value and value[0] in ('"', "'") and value[-1] == value[0]:
                        value = value[1:-1]
                    
                    # Устанавливаем переменную окружения
                    os.environ[key] = value
        
        print(f"[INFO] Загружены переменные окружения из {env_file}")
        return True
    except Exception as e:
        print(f"[WARNING] Ошибка при загрузке .env файла: {e}")
        return False

def initialize_hf_cache() -> None:
    """Инициализирует кеш HuggingFace если указан в окружении"""
    hf_home = os.getenv('HF_HOME')
    if hf_home:
        os.environ['HF_HOME'] = hf_home
        # Убедимся что директория существует
        Path(hf_home).mkdir(parents=True, exist_ok=True)
        print(f"[INFO] HuggingFace кеш: {hf_home}")

    # Синхронизируем offline флаги для всех библиотек HF.
    if os.getenv('HF_HUB_OFFLINE', '0') == '1':
        os.environ['TRANSFORMERS_OFFLINE'] = '1'
        os.environ['HF_DATASETS_OFFLINE'] = '1'

# Инициализируем при импорте модуля
load_env_file()
initialize_hf_cache()
