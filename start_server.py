"""
Скрипт запуска сервера с проверкой зависимостей
"""
import sys
import os
import subprocess

def check_dependencies():
    """Проверяет наличие критичных пакетов для старта веб-сервера."""
    print("[INFO] Быстрая проверка критичных пакетов...")
    missing = []

    critical_packages = ['flask', 'flask_cors']
    for package in critical_packages:
        try:
            __import__(package.replace('-', '_'))
        except ImportError:
            missing.append(package)
    
    if missing:
        print("[WARNING] Отсутствуют следующие пакеты:")
        for pkg in missing:
            print(f"  - {pkg}")
        print("\nУстановите их командой:")
        print(f"pip install {' '.join(missing)}")
        return False
    
    print("[INFO] Остальные пакеты будут проверены при инициализации модели")
    return True

def check_cuda():
    """Проверяет доступность CUDA"""
    try:
        import torch
        if torch.cuda.is_available():
            print(f"[INFO] CUDA доступна. Устройство: {torch.cuda.get_device_name(0)}")
            print(f"[INFO] CUDA версия: {torch.version.cuda}")
        else:
            print("[WARNING] CUDA недоступна. Модель будет работать на CPU (медленно).")
            print("[INFO] Для ускорения установите CUDA и соответствующую версию PyTorch")
    except Exception as e:
        print(f"[ERROR] Ошибка проверки CUDA: {e}")

def check_model_files():
    """Проверяет наличие модели"""
    model_dir = os.path.join(os.path.dirname(__file__), 'llm', 'models', 'rullama')
    
    if os.path.exists(model_dir):
        files = os.listdir(model_dir)
        if any('safetensors' in f for f in files):
            print(f"[INFO] Найдена обученная модель в {model_dir}")
            return True
        else:
            print(f"[WARNING] Директория модели существует, но файлы модели не найдены")
    else:
        print(f"[INFO] Обученная модель не найдена. Будет загружена базовая модель")
    
    return False

def check_rag_files():
    """Проверяет наличие RAG документов"""
    rag_dir = os.path.join(os.path.dirname(__file__), 'llm', 'rags')
    
    if os.path.exists(rag_dir):
        txt_files = [f for f in os.listdir(rag_dir) if f.endswith('.txt')]
        if txt_files:
            print(f"[INFO] Найдено {len(txt_files)} RAG документов")
            return True
        else:
            print(f"[WARNING] RAG директория существует, но .txt файлы не найдены")
    else:
        print(f"[WARNING] RAG директория не найдена: {rag_dir}")
    
    return False

def main():
    print("="*70)
    print("    СИСТЕМА ГЕНЕРАЦИИ КОДА ЯППИ - ЗАПУСК СЕРВЕРА")
    print("="*70)
    print()
    
    # Проверяем зависимости
    print("[1/5] Проверка зависимостей...")
    if not check_dependencies():
        print("\n[ERROR] Установите отсутствующие пакеты перед запуском")
        sys.exit(1)
    print("[OK] Все зависимости установлены\n")
    
    # Проверяем CUDA
    print("[2/5] Проверка CUDA...")
    check_cuda()
    print()
    
    # Проверяем модель
    print("[3/5] Проверка модели...")
    check_model_files()
    print()
    
    # Проверяем RAG
    print("[4/5] Проверка RAG документов...")
    check_rag_files()
    print()
    
    # Запускаем сервер
    print("[5/5] Запуск сервера...")
    print("="*70)
    print()
    
    server_path = os.path.join(os.path.dirname(__file__), 'frontend', 'server.py')
    
    try:
        subprocess.run([sys.executable, server_path], check=True)
    except KeyboardInterrupt:
        print("\n[INFO] Сервер остановлен пользователем")
    except Exception as e:
        print(f"\n[ERROR] Ошибка запуска сервера: {e}")
        sys.exit(1)

if __name__ == '__main__':
    main()
