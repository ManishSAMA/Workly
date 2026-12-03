"""Write docs/api/openapi.json from create_app() without starting a server.

Run from apps/api (so `app` is importable):   cd apps/api && python ../../scripts/export_openapi.py
CI runs this and fails if the committed file differs (API §28.2).
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "apps" / "api"))

from app.main import create_app  # noqa: E402

out = ROOT / "docs" / "api" / "openapi.json"
out.write_text(json.dumps(create_app().openapi(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"wrote {out.relative_to(ROOT)}")
