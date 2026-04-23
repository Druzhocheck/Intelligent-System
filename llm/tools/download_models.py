from __future__ import annotations

import argparse
import os
import sys
import traceback
from pathlib import Path
from typing import Iterable, List, Tuple

# Корень проекта для импорта llm
project_root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(project_root))


def _configure_stdio() -> None:
    if sys.platform == "win32":
        for stream in (sys.stdout, sys.stderr):
            if hasattr(stream, "reconfigure"):
                try:
                    stream.reconfigure(encoding="utf-8")
                except Exception:
                    pass


def _has_embeddings(embeddings_dir: str) -> bool:
    d = Path(embeddings_dir)
    if not d.is_dir():
        return False
    if (d / "config.json").is_file() and (d / "modules.json").is_file():
        return True
    if any(d.glob("*.safetensors")) or any(d.glob("pytorch_model.bin")):
        return True
    return False


def _has_direct_hf_model_files(model_dir: str) -> bool:
    d = Path(model_dir)
    if not d.is_dir():
        return False
    has_config = (d / "config.json").is_file()
    has_tokenizer = any(
        (d / name).is_file()
        for name in ("tokenizer.json", "tokenizer.model", "tokenizer_config.json")
    )
    has_weights = any(d.glob("*.safetensors")) or any(d.glob("*.bin"))
    return has_config and has_tokenizer and has_weights


def _has_llm_cache(model_dir: str) -> bool:
    """Поддерживает и прямое сохранение в папку, и старую структуру snapshot cache."""
    if _has_direct_hf_model_files(model_dir):
        return True

    root = Path(model_dir)
    if not root.is_dir():
        return False

    for cfg in root.rglob("config.json"):
        try:
            rel = cfg.relative_to(root)
        except ValueError:
            continue
        if "snapshots" not in rel.parts:
            continue
        parent = cfg.parent
        if any(parent.glob("*.safetensors")) or any(parent.glob("*.bin")):
            return True
    return False


def _whisper_checkpoint_file(model_size: str, cache_dir: str) -> Path | None:
    try:
        import whisper
    except ImportError:
        return None
    registry = getattr(whisper, "_MODELS", {})
    url = registry.get(model_size)
    if not url:
        return None
    return Path(cache_dir) / os.path.basename(url)


def _has_whisper(model_size: str, cache_dir: str) -> bool:
    p = _whisper_checkpoint_file(model_size, cache_dir)
    return p is not None and p.is_file()


def _hf_token():
    return Config.HF_TOKEN or None


def _download_snapshot(repo_id: str, local_dir: str, *, label: str) -> bool:
    from huggingface_hub import snapshot_download

    print(f"[INFO] Скачивание {label} из Hugging Face…")
    os.makedirs(local_dir, exist_ok=True)
    snapshot_download(
        repo_id=repo_id,
        local_dir=local_dir,
        local_dir_use_symlinks=False,
        token=_hf_token(),
        resume_download=True,
    )
    print(f"[SUCCESS] {label} сохранена в: {local_dir}")
    return True


_configure_stdio()

from llm.config import Config


def download_embeddings_model() -> bool:
    """Загружает модель embeddings прямо в локальную папку проекта."""
    print(f"[INFO] Загрузка модели embeddings: {Config.EMBEDDINGS_MODEL}")
    print(f"[INFO] Модель будет сохранена в: {Config.EMBEDDINGS_MODEL_DIR}")

    try:
        _download_snapshot(
            Config.EMBEDDINGS_MODEL,
            Config.EMBEDDINGS_MODEL_DIR,
            label="Embeddings модель",
        )
        if not _has_embeddings(Config.EMBEDDINGS_MODEL_DIR):
            raise RuntimeError("Файлы embeddings не обнаружены после загрузки")
        return True
    except Exception as e:
        print(f"[ERROR] Не удалось загрузить модель embeddings: {e}")
        traceback.print_exc()
        print("[INFO] Убедитесь, что у вас есть подключение к интернету")
        return False


def download_tokenizer_and_model() -> bool:
    """Загружает основную LLM прямо в локальную папку проекта."""
    print(f"\n[INFO] Загрузка токенизатора и модели: {Config.MODEL_NAME}")
    print(f"[INFO] Модель будет сохранена в: {Config.MODEL_DIR}")

    try:
        _download_snapshot(
            Config.MODEL_NAME,
            Config.MODEL_DIR,
            label="LLM модель",
        )
        if not _has_llm_cache(Config.MODEL_DIR):
            raise RuntimeError("Файлы LLM не обнаружены после загрузки")
        return True
    except Exception as e:
        print(f"[ERROR] Не удалось загрузить модель: {e}")
        traceback.print_exc()
        print("[INFO] Убедитесь, что у вас есть:")
        print("  - Подключение к интернету")
        print("  - Достаточно места на диске (минимум 20 ГБ)")
        print("  - Если модель gated, что вы приняли лицензию и при необходимости задали HF_TOKEN")
        return False


def download_whisper_model(model_size: str = "base") -> bool:
    """Загружает Whisper в локальный кэш проекта."""
    print(f"\n[INFO] Загрузка Whisper модели: {model_size}")
    print(f"[INFO] Whisper кэш будет сохранён в: {Config.WHISPER_CACHE_DIR}")

    try:
        import whisper
    except ImportError:
        print("[ERROR] Установите: pip install openai-whisper")
        return False

    try:
        os.makedirs(Config.WHISPER_CACHE_DIR, exist_ok=True)
        whisper.load_model(model_size, download_root=Config.WHISPER_CACHE_DIR)
        print("[SUCCESS] Whisper модель успешно загружена в кеш")
        return True
    except Exception as e:
        print(f"[ERROR] Не удалось загрузить Whisper модель: {e}")
        traceback.print_exc()
        print("[INFO] Убедитесь, что у вас есть подключение к интернету")
        return False


def _resolve_targets(args: argparse.Namespace) -> List[str]:
    if args.embeddings_only:
        return ["embeddings"]
    if args.llm_only:
        return ["llm"]
    if args.whisper_only:
        return ["whisper"]
    return ["embeddings", "llm", "whisper"]


def _status_line(name: str, present: bool) -> str:
    return f"{name:15} : {'OK (есть)' if present else 'НЕТ'}"


def run_check_only(targets: Iterable[str], whisper_size: str) -> Tuple[dict, bool]:
    """Возвращает (словарь имя->есть_ли, все_ли_ok)."""
    status: dict = {}
    all_ok = True
    for t in targets:
        if t == "embeddings":
            ok = _has_embeddings(Config.EMBEDDINGS_MODEL_DIR)
        elif t == "llm":
            ok = _has_llm_cache(Config.MODEL_DIR)
        else:
            ok = _has_whisper(whisper_size, Config.WHISPER_CACHE_DIR)
        status[t] = ok
        if not ok:
            all_ok = False
    return status, all_ok


def main(argv: List[str] | None = None) -> int:
    _configure_stdio()
    argv = argv if argv is not None else sys.argv[1:]
    parser = argparse.ArgumentParser(
        description="Проверка и загрузка моделей (embeddings, LLM, Whisper)."
    )
    parser.add_argument(
        "--check-only",
        action="store_true",
        help="Только проверить наличие файлов, ничего не скачивать",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Скачать заново, даже если модель уже обнаружена локально",
    )
    parser.add_argument("--embeddings-only", action="store_true", help="Только embeddings")
    parser.add_argument("--llm-only", action="store_true", help="Только основная LLM")
    parser.add_argument("--whisper-only", action="store_true", help="Только Whisper")
    parser.add_argument(
        "--whisper-size",
        default="base",
        help="Размер Whisper (tiny, base, small, medium, large, …)",
    )
    args = parser.parse_args(argv)

    only = sum(
        1
        for x in (args.embeddings_only, args.llm_only, args.whisper_only)
        if x
    )
    if only > 1:
        print("[ERROR] Укажите не больше одного из: --embeddings-only, --llm-only, --whisper-only")
        return 2

    targets = _resolve_targets(args)
    whisper_size = args.whisper_size.strip()

    print("=" * 60)
    print("  МОДЕЛИ: проверка и загрузка")
    print("=" * 60)
    print(f"[INFO] Каталоги: embeddings → {Config.EMBEDDINGS_MODEL_DIR}")
    print(f"[INFO]            LLM       → {Config.MODEL_DIR}")
    print(f"[INFO]            Whisper   → {Config.WHISPER_CACHE_DIR} (size={whisper_size})", flush=True)

    if args.check_only:
        status, all_ok = run_check_only(targets, whisper_size)
        print("\n" + "=" * 60)
        print("  РЕЗУЛЬТАТ ПРОВЕРКИ")
        print("=" * 60)
        for name in targets:
            print(_status_line(name, status[name]))
        if all_ok:
            print("\n[SUCCESS] Все выбранные модели на месте.")
            return 0
        print("\n[WARNING] Не хватает части моделей. Запустите без --check-only для загрузки.")
        return 1

    results: dict = {}

    if "embeddings" in targets:
        if not args.force and _has_embeddings(Config.EMBEDDINGS_MODEL_DIR):
            print("\n[SKIP] Embeddings уже есть — пропуск загрузки (используйте --force чтобы перекачать).")
            results["embeddings"] = True
        else:
            results["embeddings"] = download_embeddings_model()

    if "llm" in targets:
        if not args.force and _has_llm_cache(Config.MODEL_DIR):
            print("\n[SKIP] Основная LLM уже в кеше — пропуск (используйте --force чтобы перекачать).")
            results["llm"] = True
        else:
            results["llm"] = download_tokenizer_and_model()

    if "whisper" in targets:
        if not args.force and _has_whisper(whisper_size, Config.WHISPER_CACHE_DIR):
            print(
                f"\n[SKIP] Whisper ({whisper_size}) уже есть — пропуск (используйте --force чтобы перекачать)."
            )
            results["whisper"] = True
        else:
            results["whisper"] = download_whisper_model(whisper_size)

    print("\n" + "=" * 60)
    print("  РЕЗУЛЬТАТЫ")
    print("=" * 60)

    for name in targets:
        status_ok = results.get(name, False)
        print(f"{name:15} : {'OK' if status_ok else 'ERROR'}")

    if all(results.get(n, False) for n in targets):
        print("\n[SUCCESS] Все выбранные модели готовы.")
        print("[INFO] Для строгого offline при желании: HF_HUB_OFFLINE=1")
        return 0

    print("\n[ERROR] Некоторые модели не удалось подготовить")
    print("[INFO] Исправьте ошибки и запустите снова")
    return 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\n[INFO] Прервано пользователем (Ctrl+C).")
        sys.exit(130)
