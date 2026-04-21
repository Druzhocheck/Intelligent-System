"""
Модуль для обучения языковой модели.
"""
import os
import gc
import sys
from pathlib import Path
from typing import Callable, Optional
import torch
from transformers import (
    AutoTokenizer,
    AutoModelForCausalLM,
    Trainer,
    TrainerCallback,
    TrainingArguments,
    DataCollatorForLanguageModeling
)
from datasets import Dataset
project_root = Path(__file__).resolve().parents[2]
if str(project_root) not in sys.path:
    sys.path.insert(0, str(project_root))

from NLP.config import Config
from NLP.data_loader import LocalDatasetLoader, RAGDocumentLoader
from NLP.model_manager import LlamaModelLoader, ModelSaver, ModelRepository

# Оптимизация памяти GPU
os.environ['PYTORCH_CUDA_ALLOC_CONF'] = 'expandable_segments:True'


class DataTokenizer:
    """Токенизирует данные для обучения"""
    
    def __init__(self, tokenizer: AutoTokenizer):
        self.tokenizer = tokenizer
    
    def tokenize(self, examples: dict) -> dict:
        """Токенизирует примеры"""
        return self.tokenizer(
            examples['text'],
            padding='max_length',
            truncation=True,
            max_length=Config.MAX_SEQUENCE_LENGTH,
            return_tensors="pt"
        )


class TrainingProgressCallback(TrainerCallback):
    """Передает прогресс обучения во внешний callback."""

    def __init__(self, status_callback: Optional[Callable[[dict], None]] = None):
        self.status_callback = status_callback

    def _emit(self, payload: dict):
        if self.status_callback:
            self.status_callback(payload)

    def on_train_begin(self, args, state, control, **kwargs):
        self._emit({
            'phase': 'training',
            'message': 'Идет обучение модели...',
            'current_step': int(state.global_step),
            'total_steps': int(state.max_steps or 0),
            'progress': 40,
        })

    def on_step_end(self, args, state, control, **kwargs):
        total_steps = int(state.max_steps or 0)
        current_step = int(state.global_step)
        ratio = (current_step / total_steps) if total_steps else 0.0
        progress = 40 + int(ratio * 55)
        self._emit({
            'phase': 'training',
            'message': f'Идет обучение модели... шаг {current_step}/{total_steps or "?"}',
            'current_step': current_step,
            'total_steps': total_steps,
            'progress': min(progress, 95),
        })

    def on_train_end(self, args, state, control, **kwargs):
        self._emit({
            'phase': 'training',
            'message': 'Обучение завершено',
            'current_step': int(state.global_step),
            'total_steps': int(state.max_steps or 0),
            'progress': 95,
        })


class ModelTrainer:
    """Тренирует модель с заданными параметрами"""
    
    def __init__(self, model: AutoModelForCausalLM, tokenizer: AutoTokenizer):
        self.model = model
        self.tokenizer = tokenizer
    
    def train(
        self,
        dataset: Dataset,
        output_dir: str = Config.MODEL_DIR,
        status_callback: Optional[Callable[[dict], None]] = None,
    ) -> AutoModelForCausalLM:
        """Обучает модель"""
        print(f"[INFO] Общее количество данных для обучения: {len(dataset)}")

        if status_callback:
            status_callback({
                'phase': 'tokenizing',
                'message': 'Подготовка и токенизация датасета...',
                'progress': 25,
            })
        
        # Токенизация
        tokenizer_processor = DataTokenizer(self.tokenizer)
        tokenized_dataset = dataset.map(
            lambda x: tokenizer_processor.tokenize(x),
            batched=True,
            remove_columns=['text']
        )
        
        # Ограничение размера датасета
        if len(tokenized_dataset) > Config.MAX_DATASET_SIZE:
            tokenized_dataset = tokenized_dataset.select(range(Config.MAX_DATASET_SIZE))
        
        # Подготовка к обучению
        data_collator = DataCollatorForLanguageModeling(
            tokenizer=self.tokenizer,
            mlm=False
        )
        
        training_args = self._create_training_args(output_dir)
        
        trainer = Trainer(
            model=self.model,
            args=training_args,
            train_dataset=tokenized_dataset,
            data_collator=data_collator,
            callbacks=[TrainingProgressCallback(status_callback)],
        )
        
        print("[INFO] Начинаем обучение...")
        trainer.train()
        print("[SUCCESS] Обучение завершено!")
        
        return self.model
    
    @staticmethod
    def _create_training_args(output_dir: str) -> TrainingArguments:
        """Создаёт аргументы для обучения"""
        # Определяем, доступна ли CUDA
        use_cuda = torch.cuda.is_available()
        
        return TrainingArguments(
            output_dir=output_dir,
            num_train_epochs=Config.NUM_TRAIN_EPOCHS,
            per_device_train_batch_size=Config.PER_DEVICE_BATCH_SIZE,
            gradient_accumulation_steps=Config.GRADIENT_ACCUMULATION_STEPS,
            learning_rate=Config.LEARNING_RATE,
            optim="paged_adamw_8bit" if use_cuda else "adamw_torch",  # 8bit оптимизатор для экономии памяти
            fp16=use_cuda,  # FP16 только если есть CUDA
            logging_steps=10,
            save_strategy="no",
            report_to="none",
            max_grad_norm=Config.MAX_GRAD_NORM,
            gradient_checkpointing=True,  # Включаем для экономии памяти
            remove_unused_columns=True,
            dataloader_pin_memory=False,
        )


class TrainingPipeline:
    """Полный пайплайн для обучения модели"""
    
    def __init__(self):
        self.config = Config
    
    def run(
        self,
        dataset_path: Optional[str] = None,
        force_retrain: bool = False,
        allow_skip: bool = True,
        status_callback: Optional[Callable[[dict], None]] = None,
    ):
        """Запускает полный процесс обучения"""
        repository = ModelRepository(Config.MODEL_DIR, Config.MODEL_NAME)
        
        # Проверяем, есть ли уже обученная модель
        if repository.model_exists():
            print("[INFO] Обнаружена обученная модель!")
            should_retrain = force_retrain

            if not force_retrain:
                choice = input("Переобучить модель? (yes/no): ").strip().lower()
                should_retrain = choice in ['yes', 'y', 'да', 'д']

            if not should_retrain:
                print("[INFO] Загрузка существующей модели...")
                trained_model = repository.load_trained_model()
                if trained_model:
                    print("[SUCCESS] Модель загружена. Обучение пропущено.")
                    return trained_model
        
        # Загружаем новую модель с LoRA для обучения
        print("[INFO] Загрузка модели для обучения...")
        if status_callback:
            status_callback({
                'phase': 'loading_model',
                'message': 'Загрузка модели для дообучения...',
                'progress': 10,
                'device': 'cuda' if torch.cuda.is_available() else 'cpu',
                'device_name': torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU',
            })
        loader = LlamaModelLoader(Config.MODEL_NAME, use_quantization=Config.USE_QUANTIZATION_FOR_TRAINING)
        tokenizer, model = loader.load()

        if status_callback:
            model_device = str(next(model.parameters()).device)
            status_callback({
                'phase': 'loading_model',
                'message': f'Модель загружена на {model_device}',
                'progress': 20,
                'device': model_device,
                'device_name': torch.cuda.get_device_name(0) if model_device.startswith('cuda') else 'CPU',
            })
        
        # Загружаем датасет
        if dataset_path is None:
            if allow_skip:
                dataset_path = self._get_dataset_path_from_user()
            else:
                raise ValueError("Путь к датасету не указан")
        
        if dataset_path.lower() == 'skip':
            if not allow_skip:
                raise ValueError("Пропуск обучения отключен для этого запуска")
            print("[INFO] Обучение пропущено")
            return tokenizer, model
        
        if status_callback:
            status_callback({
                'phase': 'loading_dataset',
                'message': 'Загрузка датасета...',
                'progress': 22,
            })
        dataset = self._load_dataset(dataset_path, tokenizer)
        if status_callback:
            status_callback({
                'phase': 'loading_dataset',
                'message': f'Датасет загружен: {len(dataset)} примеров',
                'progress': 24,
                'dataset_size': len(dataset),
            })
        
        # Обучаем модель
        trainer = ModelTrainer(model, tokenizer)
        model = trainer.train(dataset, Config.MODEL_DIR, status_callback=status_callback)
        
        # Сохраняем модель
        if status_callback:
            status_callback({
                'phase': 'saving',
                'message': 'Сохранение дообученной модели...',
                'progress': 97,
            })
        ModelSaver.save(model, tokenizer, Config.MODEL_DIR)
        if status_callback:
            status_callback({
                'phase': 'saving',
                'message': 'Модель сохранена',
                'progress': 98,
            })
        
        return tokenizer, model
    
    @staticmethod
    def _get_dataset_path_from_user() -> str:
        """Получает путь датасета от пользователя"""
        return input("Введите путь к датасету (или 'skip'): ").strip()
    
    @staticmethod
    def _load_dataset(file_path: str, tokenizer) -> Dataset:
        """Загружает датасет"""
        loader = LocalDatasetLoader(file_path, Config.SYSTEM_PROMPT, tokenizer=tokenizer)
        return loader.load()


def main():
    """Точка входа для обучения"""
    from huggingface_hub import login
    
    # Очистка GPU памяти перед началом
    if torch.cuda.is_available():
        gc.collect()
        torch.cuda.empty_cache()
        print("[INFO] GPU память очищена")
    
    # Авторизуемся в HuggingFace
    login(token=Config.HF_TOKEN)
    
    # Запускаем пайплайн обучения
    pipeline = TrainingPipeline()
    tokenizer, model = pipeline.run()
    
    print("[SUCCESS] Модель готова к использованию")


if __name__ == "__main__":
    main()
