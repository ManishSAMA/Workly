"""Scaffold a new backend module from the standard template (Folder Structure §5.4).

Usage: python scripts/new_module.py <name> "<one-line responsibility>"
All 17 planned modules already exist; use this only if the architecture adds a module.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "apps" / "api" / "app" / "modules"

if len(sys.argv) != 3:
    sys.exit(__doc__)
name, responsibility = sys.argv[1], sys.argv[2]
d = ROOT / name
if d.exists():
    sys.exit(f"{d} already exists")
files = {
    "__init__.py": f'"""{name.capitalize()} module: {responsibility}\n\nOwns (PostgreSQL): none.\n'
    'Owns (MongoDB):    none.\n\nPublic interface: see public.py. Other modules must import only from there.\n"""\n',
    "README.md": f"# `{name}` module\n\n**Responsibility:** {responsibility}\n",
    "public.py": f'"""Public interface of the {name} module: the ONLY names other modules may import."""\n',
    "router.py": f'"""HTTP routes for {name}. Thin: auth, idempotency, rate limits, one service call."""\n'
    f'from fastapi import APIRouter\n\nrouter = APIRouter(tags=["{name}"])\n',
    "schemas.py": f'"""Request and response models for {name}."""\n',
    "service.py": f'"""Use cases for {name}. Each public function owns one transaction."""\n',
    "domain.py": f'"""Pure business rules for {name}. No I/O."""\n',
    "tests/__init__.py": "",
    "tests/test_domain.py": f'"""Pure-rule tests for {name}."""\n',
}
for rel, text in files.items():
    path = d / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
print(f"created {d}. Now include its router in app/api_router.py.")
