"""
Модуль NLP для генерации кода ЯППИ.
"""
__version__ = "1.0.0"

# Config лёгкий; ModelInference тянет langchain и не должен загружаться при
# `from llm.config import Config` (скрипты download_*, тесты).
from llm.config import Config

__all__ = ["Config", "ModelInference"]


def __getattr__(name):
    if name == "ModelInference":
        from llm.model_inference import ModelInference

        return ModelInference
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
