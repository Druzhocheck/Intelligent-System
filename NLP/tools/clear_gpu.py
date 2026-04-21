"""
Скрипт для очистки GPU памяти перед обучением
"""
import torch
import gc
import os

def clear_gpu_memory():
    """Очищает GPU память и кэш"""
    # Очистка Python garbage collector
    gc.collect()
    
    # Очистка CUDA кэша
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        torch.cuda.synchronize()
        
        print("=" * 60)
        print("GPU Memory Status:")
        print("=" * 60)
        
        for i in range(torch.cuda.device_count()):
            device = torch.cuda.get_device_properties(i)
            allocated = torch.cuda.memory_allocated(i) / 1024**3
            reserved = torch.cuda.memory_reserved(i) / 1024**3
            total = device.total_memory / 1024**3
            
            print(f"\nGPU {i}: {device.name}")
            print(f"  Total memory: {total:.2f} GB")
            print(f"  Allocated: {allocated:.2f} GB")
            print(f"  Reserved: {reserved:.2f} GB")
            print(f"  Free: {total - allocated:.2f} GB")
        
        print("\n" + "=" * 60)
        print("GPU cache cleared successfully!")
        print("=" * 60)
    else:
        print("CUDA is not available")

if __name__ == "__main__":
    # Устанавливаем переменные окружения для оптимизации памяти
    os.environ['PYTORCH_CUDA_ALLOC_CONF'] = 'expandable_segments:True'
    
    clear_gpu_memory()
