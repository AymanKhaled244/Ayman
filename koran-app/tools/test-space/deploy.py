#!/usr/bin/env python3
"""Lädt dist/ in den öffentlichen Hugging Face Space hoch (vorher: npm run build).

    pip install huggingface_hub     # einmalig
    hf auth login                   # einmalig, Token mit Schreibrecht (oder HF_TOKEN setzen)
    python3 deploy.py               # oder: npm run deploy (baut vorher)

Der Space wird beim ersten Mal privat angelegt (statische Seite, kostenlos).
Die Seite ist nach ca. 1 Minute aktualisiert.
"""
import os
import sys
import time
from pathlib import Path

from huggingface_hub import HfApi

SPACE = os.environ.get("SPACE_ID", "KoranApp/koran-test")
# Ordner als erstes Argument, sonst die alte Testseite (dist/ hier)
FOLDERS = [a for a in sys.argv[1:] if not a.startswith("--")]
DIST = Path(FOLDERS[0]).resolve() if FOLDERS else Path(__file__).resolve().parent / "dist"


def main() -> int:
    if not (DIST / "index.html").exists():
        print("dist/ fehlt – zuerst `npm run build` ausführen.", file=sys.stderr)
        return 1
    api = HfApi(token=os.environ.get("HF_TOKEN") or None)
    api.create_repo(SPACE, repo_type="space", space_sdk="static", private=True, exist_ok=True)
    commit = api.upload_folder(
        repo_id=SPACE,
        repo_type="space",
        folder_path=str(DIST),
        commit_message="Aktualisiert",
        ignore_patterns=["app/*"],  # Node-Bündel nur für lokale Werkzeuge
        delete_patterns=["*"],  # alte Dateien entfernen, die es in dist/ nicht mehr gibt
    )
    print("Hochgeladen:", commit.commit_url)
    if "--wait" in sys.argv:
        last = None
        for _ in range(240):
            stage = api.get_space_runtime(SPACE).stage
            if stage != last:
                print("Status:", stage, flush=True)
                last = stage
            if stage in ("RUNNING", "BUILD_ERROR", "RUNTIME_ERROR", "CONFIG_ERROR"):
                return 0 if stage == "RUNNING" else 2
            time.sleep(15)
    print("Fertig. Seite: https://" + SPACE.lower().replace("/", "-").replace("_", "-") + ".static.hf.space")
    return 0


if __name__ == "__main__":
    sys.exit(main())
