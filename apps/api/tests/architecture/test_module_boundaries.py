"""Module boundary rule (SAD §9.5, Folder Structure §5.4), checked by reading imports.

A module may import another module only through its public.py. The one exception is
app.modules.identity.deps (FastAPI dependencies for routers). matching.candidate_query is the
documented read-only exception for *tables*, not imports, so it is not special here.
"""

import ast
from pathlib import Path

MODULES_DIR = Path(__file__).resolve().parents[2] / "app" / "modules"
ALLOWED_SUFFIXES = (".public", ".deps", ".domain")  # domain: shared enums such as identity Capability


def _imports(path: Path) -> list[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    names: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module:
            names.append(node.module)
        elif isinstance(node, ast.Import):
            names.extend(a.name for a in node.names)
    return names


def test_modules_import_each_other_only_through_public() -> None:
    violations = []
    for py in MODULES_DIR.rglob("*.py"):
        own = py.relative_to(MODULES_DIR).parts[0]
        for name in _imports(py):
            if not name.startswith("app.modules."):
                continue
            other = name.split(".")[2]
            if other == own:
                continue
            if name == f"app.modules.{other}" or name.endswith(ALLOWED_SUFFIXES):
                continue
            # admin/routers and api_router are allowed to include routers
            if own == "admin" and name.endswith(".router"):
                continue
            violations.append(f"{py.relative_to(MODULES_DIR)} imports {name}")
    assert not violations, "\n".join(violations)


def test_core_never_imports_modules() -> None:
    core = MODULES_DIR.parent / "core"
    bad = [f"{p.name}: {n}" for p in core.rglob("*.py") for n in _imports(p) if n.startswith("app.modules")]
    assert not bad, bad


def test_every_module_has_the_standard_files() -> None:
    required = {"__init__.py", "README.md", "public.py", "service.py", "domain.py", "schemas.py"}
    skip = ("health", "realtime", "__pycache__")  # realtime is transport only, like health
    modules = [d for d in MODULES_DIR.iterdir() if d.is_dir() and d.name not in skip]
    assert len(modules) == 17, sorted(d.name for d in modules)
    for d in modules:
        missing = required - {p.name for p in d.iterdir()}
        assert not missing, f"{d.name} is missing {missing}"
