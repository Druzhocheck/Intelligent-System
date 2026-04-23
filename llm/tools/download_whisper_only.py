#!/usr/bin/env python3
"""
Устаревшая точка входа: делегирует в download_models.py --whisper-only.

  python llm/tools/download_whisper_only.py
  python llm/tools/download_whisper_only.py small

Предпочтительно: python llm/tools/download_models.py --whisper-only [--whisper-size base]
"""
import importlib.util
import sys
from pathlib import Path

_here = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("_download_models", _here / "download_models.py")
_dm = importlib.util.module_from_spec(_spec)
assert _spec.loader is not None
_spec.loader.exec_module(_dm)

if __name__ == "__main__":
    rest = sys.argv[1:]
    # Совместимость: один позиционный аргумент = размер Whisper (tiny, base, …)
    if len(rest) == 1 and not rest[0].startswith("-"):
        sys.exit(_dm.main(["--whisper-only", "--whisper-size", rest[0]]))
    sys.exit(_dm.main(["--whisper-only"] + rest))
