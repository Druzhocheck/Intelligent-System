"""
Модуль для работы с моделями языка.
"""
import os
import torch
import gc
from abc import ABC, abstractmethod
from typing import Tuple, Optional, List, Union
from transformers import (
    AutoTokenizer,
    AutoModelForCausalLM,
    BitsAndBytesConfig,
)
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from llm.config import Config


class ModelLoader(ABC):
    """Абстрактный интерфейс для загрузки моделей"""
    
    @abstractmethod
    def load(self) -> Tuple[AutoTokenizer, AutoModelForCausalLM]:
        pass


class LlamaModelLoader(ModelLoader):
    
    def __init__(self, model_name: str, use_quantization: bool = True):
        self.model_name = model_name
        self.use_quantization = use_quantization
    
    def load(self) -> Tuple[AutoTokenizer, AutoModelForCausalLM]:
        self._cleanup_memory()
        
        tokenizer = self._load_tokenizer()
        
        if self.use_quantization and torch.cuda.is_available():
            model = self._load_model_with_quantization()
        else:
            model = self._load_model_without_quantization()
        
        model = self._apply_lora(model)
        model.print_trainable_parameters()
        
        return tokenizer, model
    
    @staticmethod
    def _cleanup_memory():
        """Очищает GPU память"""
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        gc.collect()

    @staticmethod
    def _load_tokenizer_compat(model_name_or_path: str, **kwargs) -> AutoTokenizer:
        """Грузит токенизатор с совместимостью для разных версий transformers."""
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
    
    def _load_tokenizer(self) -> AutoTokenizer:
        tokenizer = self._load_tokenizer_compat(
            self.model_name,
            cache_dir=Config.HF_HOME,
            trust_remote_code=True,
            local_files_only=Config.HF_HUB_OFFLINE,
        )
        tokenizer.pad_token = tokenizer.eos_token
        return tokenizer
    
    def _load_model_with_quantization(self) -> AutoModelForCausalLM:
        if os.name == "nt":
            print("[WARNING] Windows detected: безопасная загрузка без bitsandbytes quantization")
            return self._load_model_without_quantization()

        if not torch.cuda.is_available():
            print("[INFO] CUDA недоступна, quantization для обучения пропущена")
            return self._load_model_without_quantization()

        bnb_config = BitsAndBytesConfig(
            load_in_4bit=Config.LOAD_IN_4BIT,
            bnb_4bit_quant_type=Config.BNB_4BIT_QUANT_TYPE,
            bnb_4bit_compute_dtype=Config.BNB_4BIT_COMPUTE_DTYPE,
            bnb_4bit_use_double_quant=Config.BNB_4BIT_USE_DOUBLE_QUANT,
        )
        
        try:
            model = AutoModelForCausalLM.from_pretrained(
                self.model_name,
                quantization_config=bnb_config,
                device_map="auto",
                dtype=torch.float16,
                max_memory={0: "7GB"},  # Ограничиваем использование GPU памяти
                low_cpu_mem_usage=True,
                cache_dir=Config.HF_HOME,
                trust_remote_code=True,
                local_files_only=Config.HF_HUB_OFFLINE,
            )
            gpu_name = torch.cuda.get_device_name(0)
            print(f"[SUCCESS] Модель загружена с 4-bit quantization на GPU: {gpu_name}")
            return model
        except Exception as e:
            print(f"[ERROR] Не удалось загрузить модель с quantization: {e}")
            print("[INFO] Попытка загрузки на CPU...")
            
            model = AutoModelForCausalLM.from_pretrained(
                self.model_name,
                dtype=torch.float32,
                low_cpu_mem_usage=True,
                cache_dir=Config.HF_HOME,
                trust_remote_code=True,
                local_files_only=Config.HF_HUB_OFFLINE,
            )
            model = model.to("cpu")
            print("[SUCCESS] Модель загружена на CPU без quantization")
            return model
    
    @staticmethod
    def _needs_kbit_training_prep(model: AutoModelForCausalLM) -> bool:
        """prepare_model_for_kbit_training только для 4/8-bit (bitsandbytes). Для FP16 на GPU
        вызов гоняет часть весов в float32 и легко даёт CUDA OOM."""
        return bool(
            getattr(model, "is_loaded_in_4bit", False)
            or getattr(model, "is_loaded_in_8bit", False)
        )

    def _apply_lora(self, model: AutoModelForCausalLM) -> AutoModelForCausalLM:
        """Применяет LoRA к модели"""
        if self._needs_kbit_training_prep(model):
            model = prepare_model_for_kbit_training(model)
        
        target_modules = self._find_linear_layer_names(model)
        
        lora_config = LoraConfig(
            r=Config.LORA_R,
            lora_alpha=Config.LORA_ALPHA,
            target_modules=target_modules,
            lora_dropout=Config.LORA_DROPOUT,
            bias="none",
            task_type="CAUSAL_LM"
        )
        
        return get_peft_model(model, lora_config)
    
    def _load_model_without_quantization(self) -> AutoModelForCausalLM:
        """Загружает модель без quantization (для обучения)"""
        # Определяем устройство
        device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"[INFO] Загрузка модели на устройство: {device}")
        
        try:
            model = AutoModelForCausalLM.from_pretrained(
                self.model_name,
                dtype=torch.float16 if device == "cuda" else torch.float32,
                low_cpu_mem_usage=True,
                cache_dir=Config.HF_HOME,
                trust_remote_code=True,
                local_files_only=Config.HF_HUB_OFFLINE,
            )
            
            # Перемещаем модель на целевое устройство
            model = model.to(device)
            
            print(f"[SUCCESS] Модель загружена на {device} в {'FP16' if device == 'cuda' else 'FP32'} (для обучения)")
            return model
        except Exception as e:
            print(f"[ERROR] Ошибка загрузки модели: {e}")
            raise
    
    @staticmethod
    def _find_linear_layer_names(model: AutoModelForCausalLM) -> List[str]:
        """Находит все линейные слои в модели"""
        linear_classes = [torch.nn.Linear, torch.nn.LazyLinear]
        linear_names = set()
        for name, module in model.named_modules():
            if any(isinstance(module, cls) for cls in linear_classes):
                linear_names.add(name)
        return list(linear_names)


class ModelSaver:
    """Сохраняет модель и токенизатор"""
    
    @staticmethod
    def save(model: AutoModelForCausalLM, tokenizer: AutoTokenizer, output_dir: str):
        """Сохраняет модель и токенизатор"""
        os.makedirs(output_dir, exist_ok=True)
        model = model.merge_and_unload()
        model.save_pretrained(output_dir, safe_serialization=True)
        tokenizer.save_pretrained(output_dir)
        print(f"[SUCCESS] Модель успешно сохранена в {output_dir}")


class ModelRepository:
    """Репозиторий для работы с сохранёнными моделями"""
    
    def __init__(self, model_dir: str, model_name: str):
        self.model_dir = model_dir
        self.model_name = model_name
        force_cuda = os.getenv("FORCE_CUDA_INFERENCE", "").strip().lower() in {"1", "true", "yes"}
        if os.name == "nt" and torch.cuda.is_available() and not force_cuda:
            print("[WARNING] Windows detected: inference model will use CPU for stability. Set FORCE_CUDA_INFERENCE=1 to override.")
            self.device = "cpu"
        else:
            self.device = "cuda" if torch.cuda.is_available() else "cpu"

    @staticmethod
    def _load_standard_model(model_path: str, device: str) -> AutoModelForCausalLM:
        model = AutoModelForCausalLM.from_pretrained(
            model_path,
            dtype=torch.float16 if device == "cuda" else torch.float32,
            low_cpu_mem_usage=True,
            cache_dir=Config.HF_HOME,
            trust_remote_code=True,
            local_files_only=True,
        )
        return model.to(device) if device == "cuda" else model.to("cpu")

    def _local_model_files_ready(self) -> bool:
        if not os.path.isdir(self.model_dir):
            return False
        has_config = os.path.isfile(os.path.join(self.model_dir, "config.json"))
        has_tokenizer = any(
            os.path.isfile(os.path.join(self.model_dir, name))
            for name in ("tokenizer.json", "tokenizer.model", "tokenizer_config.json")
        )
        has_weights = any(
            name.endswith(".safetensors") or name.endswith(".bin")
            for name in os.listdir(self.model_dir)
        )
        return has_config and has_tokenizer and has_weights
    
    def model_exists(self) -> bool:
        """Проверяет, существует ли локально сохранённая модель в папке model_dir."""
        return self._local_model_files_ready()
    
    def load_trained_model(self) -> Optional[Tuple[AutoTokenizer, AutoModelForCausalLM, str]]:
        if not self.model_exists():
            return None
        
        try:
            tokenizer = LlamaModelLoader._load_tokenizer_compat(
                self.model_dir,
                trust_remote_code=True,
                local_files_only=True,
            )
            
            if self.device == "cuda" and os.name != "nt":
                bnb_config = BitsAndBytesConfig(
                    load_in_4bit=True,
                    bnb_4bit_quant_type="nf4",
                    bnb_4bit_compute_dtype=torch.float16,
                    bnb_4bit_use_double_quant=True,
                )
                
                model = AutoModelForCausalLM.from_pretrained(
                    self.model_dir,
                    quantization_config=bnb_config,
                    device_map="auto",
                    dtype=torch.float16,
                    max_memory={0: "7GB"},  # Ограничение для RTX 3070
                    low_cpu_mem_usage=True,
                    cache_dir=Config.HF_HOME,
                    trust_remote_code=True,
                    local_files_only=True,
                )
                print(f"[SUCCESS] Обученная модель загружена на {self.device} с 4-bit quantization!")
            else:
                if self.device == "cuda" and os.name == "nt":
                    print("[WARNING] Windows detected: обученная модель будет загружена без 4-bit quantization")
                model = self._load_standard_model(self.model_dir, self.device)
                precision = "FP16" if self.device == "cuda" else "FP32"
                print(f"[SUCCESS] Обученная модель загружена на {self.device} ({precision})!")
            
            return tokenizer, model, self.device
        except Exception as e:
            print(f"[WARNING] Ошибка загрузки обученной модели: {e}")
            import traceback
            traceback.print_exc()
            if self.device == "cuda":
                try:
                    print("[INFO] Повторная попытка загрузки обученной модели на CPU...")
                    tokenizer = LlamaModelLoader._load_tokenizer_compat(
                        self.model_dir,
                        trust_remote_code=True,
                        local_files_only=True,
                    )
                    model = self._load_standard_model(self.model_dir, "cpu")
                    print("[SUCCESS] Обученная модель загружена на CPU")
                    return tokenizer, model, "cpu"
                except Exception as cpu_error:
                    print(f"[ERROR] Ошибка загрузки обученной модели на CPU: {cpu_error}")
                    traceback.print_exc()
            return None
    
    def get_or_load_model(self) -> Tuple[AutoTokenizer, AutoModelForCausalLM, str]:
        trained_model = self.load_trained_model()
        if trained_model:
            return trained_model

        if Config.HF_HUB_OFFLINE:
            raise RuntimeError(
                f"Offline режим включен, но локальная модель не найдена в {self.model_dir}"
            )
        
        print("[INFO] Загрузка новой модели...")
        loader = LlamaModelLoader(self.model_name, use_quantization=False)
        tokenizer, model = loader.load()
        return tokenizer, model, self.device
