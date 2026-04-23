from typing import Optional
import torch
import logging
import os
from datetime import datetime
from transformers import AutoTokenizer, AutoModelForCausalLM
from langchain_community.vectorstores import FAISS
from llm.config import Config
from llm.data_loader import RAGDocumentLoader
from llm.model_manager import ModelRepository
from llm.yappi_validator import YappiValidator

# Настройка логирования
log_dir = os.path.join(os.path.dirname(__file__), 'logs')
os.makedirs(log_dir, exist_ok=True)
log_file = os.path.join(log_dir, f'chat_history_{datetime.now().strftime("%Y%m%d")}.log')

# Создаем логгер для запросов пользователей
user_logger = logging.getLogger('UserInteraction')
user_logger.setLevel(logging.INFO)

# Обработчик для файла
file_handler = logging.FileHandler(log_file, encoding='utf-8')
file_handler.setLevel(logging.INFO)
file_formatter = logging.Formatter('%(asctime)s | %(levelname)s | %(message)s', datefmt='%Y-%m-%d %H:%M:%S')
file_handler.setFormatter(file_formatter)

# Обработчик для консоли
console_handler = logging.StreamHandler()
console_handler.setLevel(logging.INFO)
console_formatter = logging.Formatter('[%(asctime)s] %(message)s', datefmt='%H:%M:%S')
console_handler.setFormatter(console_formatter)

user_logger.addHandler(file_handler)
user_logger.addHandler(console_handler)


class ConversationHistory:
    """Управляет историей диалога"""
    
    def __init__(self, max_history: int = Config.MAX_HISTORY):
        self.history = []
        self.max_history = max_history
    
    def add_interaction(self, user_input: str, generated_code: str):
        """Добавляет взаимодействие в историю"""
        self.history.append((user_input, generated_code))
        if len(self.history) > self.max_history:
            self.history.pop(0)
    
    def get_context(self) -> str:
        """Получает контекст предыдущих взаимодействий"""
        context = []
        for i, (user_input, generated_code) in enumerate(self.history, 1):
            context.append(f"Предыдущий запрос {i}: {user_input}")
            context.append(f"Сгенерированный код {i}: {generated_code}")
        return "\n".join(context)
    
    def clear(self):
        """Очищает историю"""
        self.history = []


class CodeGenerator:
    """Генерирует код на основе пользовательского ввода"""
    
    VALID_COMMANDS = {
        'миссия',
        'обследование_фигуры',
        'обследование_линии',
        'обследование_точки',
        'движение',
        'район_работ',
        'зависание'
    }
    
    def __init__(self, 
                 tokenizer: AutoTokenizer,
                 model: AutoModelForCausalLM,
                 device: Optional[str] = None,
                 system_prompt: str = Config.SYSTEM_PROMPT):
        self.tokenizer = tokenizer
        self.model = model
        self.device = device if device else ("cuda" if torch.cuda.is_available() else "cpu")
        self.system_prompt = system_prompt
        self.validator = YappiValidator()
    
    # Генерация кода
    def generate(self, 
                prompt: str,
                rag_db: Optional[FAISS] = None,
                history: Optional[ConversationHistory] = None) -> str:
        full_prompt = self._build_prompt(prompt, rag_db, history)
        
        generated_text = self._run_inference(full_prompt)
        
        raw_code = self._extract_code(generated_text)
        
        fixed_code, warnings = self.validator.validate_and_fix(raw_code)
        
        if warnings and Config.MAX_NEW_TOKENS > 200:
            print("\n[VALIDATION]")
            for warning in warnings[:3]:
                print(f"  - {warning}")
        
        return fixed_code
    
    def _build_prompt(self, 
                     prompt: str,
                     rag_db: Optional[FAISS],
                     history: Optional[ConversationHistory]) -> str:
        """Строит prompt через официальный chat template токенизатора."""
        user_parts = []

        # Добавляем контекст из истории
        if history:
            history_context = history.get_context()
            if history_context:
                user_parts.append(f"История предыдущих запросов:\n{history_context}")
        
        # Добавляем контекст из RAG
        if rag_db:
            rag_context = self._get_rag_context(rag_db, prompt)
            if rag_context:
                user_parts.append(f"Контекст из базы знаний:\n{rag_context}")

        user_parts.append(f"Текущий запрос: {prompt}")
        user_content = "\n\n".join(user_parts)

        messages = [
            {"role": "system", "content": self.system_prompt},
            {"role": "user", "content": user_content},
        ]

        return self.tokenizer.apply_chat_template(
            messages,
            tokenize=False,
            add_generation_prompt=True,
        )
    
    def _get_rag_context(self, rag_db: FAISS, prompt: str) -> str:
        """Получает релевантный контекст из RAG базы"""
        try:
            k = 1 if self.device == "cpu" else Config.RAG_SIMILARITY_SEARCH_K
            relevant_docs = rag_db.similarity_search(prompt, k=k)
            if relevant_docs:
                return "\n".join([doc.page_content for doc in relevant_docs])
            else:
                print("[WARNING] Релевантных документов не найдено")
                return ""
        except Exception as e:
            print(f"[WARNING] Ошибка при поиске в RAG: {e}")
            return ""
    
    def _run_inference(self, prompt: str) -> str:
        try:
            import time
            is_cpu = self.device == "cpu"
            max_new_tokens = Config.CPU_MAX_NEW_TOKENS if is_cpu else Config.MAX_NEW_TOKENS
            generation_timeout = Config.CPU_GENERATION_TIMEOUT if is_cpu else Config.GENERATION_TIMEOUT
            do_sample = Config.CPU_DO_SAMPLE if is_cpu else True

            inputs = self.tokenizer(
                prompt,
                return_tensors="pt",
                truncation=True,
                max_length=Config.MAX_INPUT_TOKENS,
            ).to(self.device)
            start_time = time.time()
            generation_kwargs = {
                "max_new_tokens": max_new_tokens,
                "max_time": generation_timeout,
                "do_sample": do_sample,
                "repetition_penalty": Config.CPU_REPETITION_PENALTY if is_cpu else Config.REPETITION_PENALTY,
                "pad_token_id": self.tokenizer.eos_token_id,
                "eos_token_id": self.tokenizer.eos_token_id,
                "num_beams": 1,
                "use_cache": True,
            }

            if do_sample:
                generation_kwargs["temperature"] = Config.CPU_TEMPERATURE if is_cpu else Config.TEMPERATURE
                generation_kwargs["top_p"] = Config.CPU_TOP_P if is_cpu else Config.TOP_P

            with torch.inference_mode():
                outputs = self.model.generate(**inputs, **generation_kwargs)
            elapsed = time.time() - start_time
            if elapsed >= generation_timeout:
                print(f"[WARNING] Генерация остановлена по таймауту ({elapsed:.1f}s)")

            generated_ids = outputs[0][len(inputs["input_ids"][0]):]
            result = self.tokenizer.decode(generated_ids, skip_special_tokens=True)
            return result
        except Exception as e:
            raise RuntimeError(f"Ошибка при генерации на {self.device}: {str(e)}")
        
    def _extract_code(self, generated_text: str) -> str:
        """Извлекает валидный код из сгенерированного текста"""
        code_lines = []
        lines = generated_text.split('\n')
        
        for line in lines:
            stripped = line.strip()
            # Пропускаем пустые строки и комментарии
            if not stripped or stripped.startswith('#'):
                continue
            
            # Проверяем валидные команды
            if any(stripped.startswith(cmd + '(') for cmd in self.VALID_COMMANDS):
                code_lines.append(stripped)
        
        # Если ничего не найдено, возвращаем весь очищенный текст
        if not code_lines:
            # Попытка найти хоть что-то похожее на код
            for line in lines:
                stripped = line.strip()
                if '(' in stripped and ')' in stripped:
                    code_lines.append(stripped)
        
        result = '\n'.join(code_lines)
        return result if result else generated_text.strip()


class ModelInference:
    """Главный класс для инференса модели"""
    
    def __init__(self):
        self.config = Config
        self.repository = ModelRepository(Config.MODEL_DIR, Config.MODEL_NAME)
        self.tokenizer: Optional[AutoTokenizer] = None
        self.model: Optional[AutoModelForCausalLM] = None
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.rag_db: Optional[FAISS] = None
        self.history: Optional[ConversationHistory] = None
        self.code_generator: Optional[CodeGenerator] = None
    
    def initialize(self):
        """Инициализирует модель и загружает данные"""
        try:
            print(f"[INFO] Инициализация системы на устройстве: {self.device}")
            
            if not Config.HF_HUB_OFFLINE and Config.HF_TOKEN:
                try:
                    from huggingface_hub import login
                    
                    if Config.HF_TOKEN.startswith('hf_'):
                        try:
                            login(token=Config.HF_TOKEN)
                            print("[INFO] Вход в HuggingFace выполнен")
                        except Exception as e:
                            print(f"[WARNING] Не удалось войти в HuggingFace: {e}")
                except ImportError:
                    print("[WARNING] huggingface_hub не установлен, пропускаем логин")
            elif not Config.HF_HUB_OFFLINE:
                print("[INFO] HF_TOKEN не задан - логин в HuggingFace пропущен")
            else:
                print("[INFO] Offline режим включен - логин в HuggingFace пропущен")
            
            # Загружаем модель
            print("[INFO] Загрузка модели...")
            self.tokenizer, self.model, self.device = self.repository.get_or_load_model()
            
            if self.tokenizer is None or self.model is None:
                raise RuntimeError("Не удалось загрузить модель или токенизатор")
            
            # На Windows стек sentence-transformers/datasets/pyarrow
            # может падать нативно. Для стабильного рантайма по умолчанию
            # пропускаем RAG, если пользователь явно не форсирует его.
            force_rag_runtime = os.getenv("FORCE_RAG_RUNTIME", "").strip().lower() in {"1", "true", "yes"}
            if os.name == "nt" and not force_rag_runtime:
                print("[WARNING] Windows detected: RAG disabled in runtime for stability. Set FORCE_RAG_RUNTIME=1 to override.")
                self.rag_db = None
            else:
                print("[INFO] Загрузка RAG документов...")
                rag_loader = RAGDocumentLoader(Config.RAG_DIR)
                self.rag_db = rag_loader.load()
            
            # Инициализируем историю и генератор
            print("[INFO] Инициализация компонентов...")
            self.history = ConversationHistory()
            self.code_generator = CodeGenerator(self.tokenizer, self.model, self.device)
            if self.device == "cpu":
                print(
                    "[INFO] CPU режим: "
                    f"max_new_tokens={Config.CPU_MAX_NEW_TOKENS}, "
                    f"timeout={Config.CPU_GENERATION_TIMEOUT}s, "
                    f"do_sample={Config.CPU_DO_SAMPLE}"
                )
            
            print(f"[SUCCESS] Система готова к работе на {self.device}")
            
        except Exception as e:
            import traceback
            error_details = traceback.format_exc()
            print(f"[CRITICAL] Ошибка инициализации:\n{error_details}")
            raise RuntimeError(f"Не удалось инициализировать систему: {str(e)}") from e
    
    # Функция генерации кода
    def generate_code(self, prompt: str) -> str:
        if not self.code_generator:
            raise RuntimeError("Система не инициализирована")
        
        # Логируем входной запрос
        user_logger.info(f"Запрос пользователя: {prompt}")
        
        import time
        start_time = time.time()
        
        try:
            response = self.code_generator.generate(prompt, self.rag_db, self.history)
            elapsed = time.time() - start_time
            
            # Логируем ответ модели
            user_logger.info(f"Ответ модели: ({elapsed:.1f}s): {response}")
            
            return response
        except Exception as e:
            elapsed = time.time() - start_time
            user_logger.error(f"Генерация провалилась: ({elapsed:.1f}s): {str(e)}")
            raise
    
    def process_input(self, user_input: str) -> Optional[str]:
        """Обрабатывает пользовательский ввод и выполняет соответствующее действие"""
        if user_input.lower() == 'exit':
            user_logger.info("COMMAND: exit")
            return None
        elif user_input.lower() == 'clear':
            user_logger.info("COMMAND: clear history")
            if self.history:
                self.history.clear()
                print("[SYSTEM] История диалога очищена")
                return "История диалога очищена"
            else:
                return "История не инициализирована"
        else:
            try:
                response = self.generate_code(user_input)
                if self.history:
                    self.history.add_interaction(user_input, response)
                return response
            except Exception as e:
                import traceback
                error_details = traceback.format_exc()
                user_logger.error(f"ERROR: {str(e)}\n{error_details}")
                print(f"[ERROR] Детали ошибки:\n{error_details}")
                return f"[ERROR] Ошибка генерации: {str(e)}"
    
    def run_interactive_session(self):
        """Запускает интерактивный сеанс"""
        self.initialize()
        
        print("\n" + "="*60)
        print("Добро пожаловать в систему генерации кода ЯППИ")
        print("Введите 'exit' для выхода, 'clear' для очистки истории")
        print("="*60 + "\n")
        
        while True:
            try:
                user_input = input("Введите запрос: ").strip()
                
                if not user_input:
                    continue
                
                result = self.process_input(user_input)
                
                if result is None:
                    print("[INFO] До свидания!")
                    break
                
                if result.startswith("[ERROR]"):
                    print(result)
                elif result == "История диалога очищена":
                    print(result)
                else:
                    print("\nСгенерированный код:")
                    print(result)
                    print()
                
            except KeyboardInterrupt:
                print("\n[INFO] Прервано пользователем")
                break
            except Exception as e:
                print(f"[ERROR] Неожиданная ошибка: {str(e)}")


def main():
    """Точка входа для инференса"""
    inference = ModelInference()
    inference.run_interactive_session()


if __name__ == "__main__":
    import sys
    from pathlib import Path
    root_dir = Path(__file__).parent.parent
    if str(root_dir) not in sys.path:
        sys.path.insert(0, str(root_dir))
    
    main()
