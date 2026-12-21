#!/usr/bin/env python3
"""Download candidate HF Whisper fine-tunes (weights + config + tokenizer only) into work/hf/<org>__<name>."""
import sys
from pathlib import Path
from huggingface_hub import snapshot_download

WORK = Path(__file__).resolve().parent / "work"
CANDIDATES = [
    "tarteel-ai/whisper-tiny-ar-quran",
    "tarteel-ai/whisper-base-ar-quran",
    "uoseftalaat/whisper-small-final-v4",
    "SaidiSouhaieb/quran-whisper-model",
    "deepdml/whisper-small-ar-quran-mix-norm",
    "m-shalll/whisper-small-quran",
    # größere Modelle (Prioritätsänderung: Genauigkeit vor Größe, bis ~600 MB quantisiert)
    "naazimsnh02/whisper-large-v3-turbo-ar-quran",
    "deepdml/whisper-large-v3-turbo-ar-quran-mix-norm",
    "m-shalll/whisper-large-v3-turbo-quran",
    "baristiran/whisper-turbo-quran",
    "deepdml/whisper-medium-ar-quran-mix-norm",
    # tokenizer donor for repos without vocab.json (same tokenizer as all multilingual whisper models)
    "openai/whisper-small",
]
PATTERNS = ["*.json", "*.txt", "*.md", "model.safetensors", "pytorch_model.bin"]

for repo in (sys.argv[1:] or CANDIDATES):
    out = WORK / "hf" / repo.replace("/", "__")
    pats = PATTERNS if repo != "openai/whisper-small" else ["*.json", "*.txt", "*.md"]
    print("->", repo, flush=True)
    snapshot_download(repo, local_dir=out, allow_patterns=pats)
    print("   done", out, flush=True)
