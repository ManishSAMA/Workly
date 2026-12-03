"""Fail if a Settings field has no line in .env.example (Folder Structure §4).

Run from the repository root: python scripts/check_env_example.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "apps" / "api"))

from app.core.config import Settings  # noqa: E402

documented = set(re.findall(r"^([A-Z0-9_]+)=", (ROOT / ".env.example").read_text(), flags=re.M))
# Fields with a code-only default that are not meant to be set per environment.
INTERNAL = {"APP_VERSION"}
missing = sorted(f.upper() for f in Settings.model_fields if f.upper() not in documented | INTERNAL)
if missing:
    print("Missing from .env.example:", ", ".join(missing))
    sys.exit(1)
print(f".env.example documents all {len(Settings.model_fields)} settings")
