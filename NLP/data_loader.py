"""
Модуль для работы с загрузкой и обработкой данных.
"""
import hashlib
import json
import os
from abc import ABC, abstractmethod
from typing import Optional, List, Dict, Any
from datasets import Dataset
from langchain_community.document_loaders import DirectoryLoader, TextLoader
from langchain_text_splitters import CharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_community.vectorstores import FAISS
from NLP.config import Config


class DataProcessor(ABC):
    """Абстрактный интерфейс для обработки данных"""
    
    @abstractmethod
    def load(self) -> Any:
        """Загрузить данные"""
        pass


class LocalDatasetLoader(DataProcessor):
    """Загружает локальный датасет из JSON файла"""
    
    def __init__(self, file_path: str, system_prompt: str, tokenizer=None):
        self.file_path = file_path
        self.system_prompt = system_prompt
        self.tokenizer = tokenizer
    
    def load(self) -> Dataset:
        """Загружает и форматирует датасет"""
        with open(self.file_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        formatted_data = []
        for item in data:
            if 'text' in item and 'labels' in item:
                instruction = self._format_prompt(item['text'], item['labels'])
                formatted_data.append({
                    'text': instruction
                })
        
        dataset = Dataset.from_dict({'text': [item['text'] for item in formatted_data]})
        print(f"[INFO] Загружено {len(dataset)} примеров в датасет для обучения")
        return dataset
    
    def _format_prompt(self, user_prompt: str, label: str) -> str:
        """Форматирует обучающий пример в chat-формате."""
        if self.tokenizer is not None:
            messages = [
                {"role": "system", "content": self.system_prompt},
                {"role": "user", "content": user_prompt},
                {"role": "assistant", "content": label},
            ]
            return self.tokenizer.apply_chat_template(
                messages,
                tokenize=False,
                add_generation_prompt=False,
            )

        # Fallback для совместимости со старыми чекпоинтами/процессами.
        return (
            "<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n"
            f"{self.system_prompt}<|eot_id|>\n"
            "<|start_header_id|>user<|end_header_id|>\n"
            f"{user_prompt}<|eot_id|>\n"
            "<|start_header_id|>assistant<|end_header_id|>\n"
            f"{label}<|eot_id|>"
        )


class RAGDocumentLoader(DataProcessor):
    """Загружает документы для RAG (Retrieval Augmented Generation)"""
    
    def __init__(self, rag_dir: str, chunk_size: int = 500, chunk_overlap: int = 50):
        self.rag_dir = rag_dir
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap
        self.index_dir = Config.RAG_INDEX_DIR
    
    def load(self) -> Optional[FAISS]:
        """Загружает документы и создаёт FAISS индекс"""
        if not os.path.exists(self.rag_dir):
            print(f"[ERROR] RAG_DIR '{self.rag_dir}' не существует")
            return None
        
        try:
            documents = self._load_documents()
            if not documents:
                return None
            
            texts = self._split_documents(documents)
            if not texts:
                return None

            cached_db = self._load_cached_index(texts)
            if cached_db is not None:
                return cached_db
            
            db = self._create_faiss_index(texts)
            self._save_cached_index(db, texts)
            return db
        
        except Exception as e:
            print(f"[CRITICAL] Ошибка при загрузке RAG документов: {e}")
            return None
    
    def _load_documents(self) -> List:
        """Загружает все документы из директории"""
        loader = DirectoryLoader(
            self.rag_dir,
            glob="*.txt",
            loader_cls=TextLoader,
            loader_kwargs={'encoding': 'utf-8'}  # Явно указываем кодировку
        )
        documents = loader.load()
        print(f"[INFO] Загружено {len(documents)} документов")
        
        if not documents:
            print("[ERROR] Нет документов для RAG")
        
        return documents
    
    def _split_documents(self, documents: List) -> List:
        """Разбивает документы на чанки"""
        text_splitter = CharacterTextSplitter(
            chunk_size=self.chunk_size,
            chunk_overlap=self.chunk_overlap
        )
        texts = text_splitter.split_documents(documents)
        print(f"[INFO] После разбиения: {len(texts)} чанков")
        return texts
    
    def _create_faiss_index(self, texts: List) -> FAISS:
        """Создаёт FAISS индекс из текстов"""
        embeddings = HuggingFaceEmbeddings(
            model_name=self._get_embeddings_model_name(),
            cache_folder=Config.EMBEDDINGS_CACHE_FOLDER,
            model_kwargs={
                "device": "cpu",
                "trust_remote_code": False,
                "local_files_only": Config.EMBEDDINGS_LOCAL_FILES_ONLY,
            },
        )
        db = FAISS.from_documents(texts, embeddings)
        print("[SUCCESS] FAISS индекс успешно создан")
        return db

    def _get_embeddings_model_name(self) -> str:
        """Возвращает локальный путь к модели embeddings, если он подготовлен заранее."""
        if os.path.isdir(Config.EMBEDDINGS_MODEL_DIR):
            return Config.EMBEDDINGS_MODEL_DIR
        return Config.EMBEDDINGS_MODEL

    def _get_index_signature(self, texts: List) -> str:
        """Формирует сигнатуру чанков, чтобы переиспользовать FAISS только для актуальных данных."""
        digest = hashlib.sha256()
        digest.update(self._get_embeddings_model_name().encode("utf-8"))
        digest.update(str(self.chunk_size).encode("utf-8"))
        digest.update(str(self.chunk_overlap).encode("utf-8"))

        for doc in texts:
            digest.update(doc.page_content.encode("utf-8"))
            source = str(doc.metadata.get("source", ""))
            digest.update(source.encode("utf-8"))

        return digest.hexdigest()

    def _get_index_metadata_path(self) -> str:
        return os.path.join(self.index_dir, "metadata.json")

    def _load_cached_index(self, texts: List) -> Optional[FAISS]:
        """Загружает ранее сохраненный индекс, если документы не изменились."""
        metadata_path = self._get_index_metadata_path()
        if not os.path.isdir(self.index_dir) or not os.path.isfile(metadata_path):
            return None

        try:
            with open(metadata_path, "r", encoding="utf-8") as f:
                metadata = json.load(f)
        except Exception:
            return None

        current_signature = self._get_index_signature(texts)
        if metadata.get("signature") != current_signature:
            print("[INFO] RAG документы изменились, пересобираем индекс")
            return None

        try:
            embeddings = HuggingFaceEmbeddings(
                model_name=self._get_embeddings_model_name(),
                cache_folder=Config.EMBEDDINGS_CACHE_FOLDER,
                model_kwargs={
                    "device": "cpu",
                    "trust_remote_code": False,
                    "local_files_only": Config.EMBEDDINGS_LOCAL_FILES_ONLY,
                },
            )
            db = FAISS.load_local(
                self.index_dir,
                embeddings,
                allow_dangerous_deserialization=True,
            )
            print("[SUCCESS] Использован сохраненный FAISS индекс")
            return db
        except Exception as e:
            print(f"[WARNING] Не удалось загрузить сохраненный FAISS индекс: {e}")
            return None

    def _save_cached_index(self, db: FAISS, texts: List) -> None:
        """Сохраняет индекс на диск, чтобы не переэмбеддить документы при каждом старте."""
        try:
            os.makedirs(self.index_dir, exist_ok=True)
            db.save_local(self.index_dir)
            metadata = {
                "signature": self._get_index_signature(texts),
                "embedding_model": self._get_embeddings_model_name(),
                "chunk_size": self.chunk_size,
                "chunk_overlap": self.chunk_overlap,
            }
            with open(self._get_index_metadata_path(), "w", encoding="utf-8") as f:
                json.dump(metadata, f, ensure_ascii=False, indent=2)
            print("[SUCCESS] FAISS индекс сохранен в локальный кеш")
        except Exception as e:
            print(f"[WARNING] Не удалось сохранить FAISS индекс: {e}")
