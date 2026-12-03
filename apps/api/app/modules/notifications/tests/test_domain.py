"""Pure-rule tests for notifications (no database). Add one test per rule or state transition."""

import importlib


def test_module_imports() -> None:
    """The module's files import cleanly (catches syntax errors and import cycles)."""
    for part in ("public", "schemas", "service", "domain"):
        importlib.import_module(f"app.modules.notifications.{part}")
