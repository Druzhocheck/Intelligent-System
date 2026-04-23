"""
Скрипт запуска сервера с проверкой зависимостей
"""
import sys
import os
import subprocess

def check_dependencies():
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
        cuda_check_code = (
            "import json\n"
            "try:\n"
            "    import torch\n"
            "    available = bool(torch.cuda.is_available())\n"
            "    payload = {\n"
            "        'ok': True,\n"
            "        'available': available,\n"
            "        'device': torch.cuda.get_device_name(0) if available else None,\n"
            "        'cuda_version': getattr(torch.version, 'cuda', None),\n"
            "    }\n"
            "except Exception as e:\n"
            "    payload = {'ok': False, 'error': str(e)}\n"
            "print(json.dumps(payload, ensure_ascii=False))\n"
        )

        result = subprocess.run(
            [sys.executable, "-c", cuda_check_code],
            capture_output=True,
            text=True,
            timeout=12,
            check=False,
        )

        output = (result.stdout or "").strip()
        if not output:
            print("[WARNING] Проверка CUDA не вернула результат. Пропускаем.")
            return

        import json
        data = json.loads(output)

        if not data.get("ok", False):
            print(f"[WARNING] CUDA проверка завершилась с ошибкой: {data.get('error', 'неизвестно')}")
            print("[INFO] Продолжаем запуск на CPU")
            return

        if data.get("available"):
            print(f"[INFO] CUDA доступна. Устройство: {data.get('device')}")
            print(f"[INFO] CUDA версия: {data.get('cuda_version')}")
        else:
            print("[WARNING] CUDA недоступна. Модель будет работать на CPU (медленно).")
            print("[INFO] Для ускорения установите CUDA и соответствующую версию PyTorch")
    except subprocess.TimeoutExpired:
        print("[WARNING] Проверка CUDA превысила лимит времени и была пропущена.")
        print("[INFO] Продолжаем запуск на CPU")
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
