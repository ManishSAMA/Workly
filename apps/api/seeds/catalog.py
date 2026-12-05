"""Seed trades, skills and localities from data/*.json (runs in every environment).

Upserts by natural key, so re-running updates labels instead of duplicating rows.
"""

import json
from pathlib import Path

from sqlalchemy import text

from app.core.ids import new_id
from app.infra.db.engine import create_engine

DATA = Path(__file__).parent / "data"


def _load(name: str) -> list[dict]:
    return json.loads((DATA / name).read_text(encoding="utf-8"))


async def run() -> None:
    engine = create_engine()
    async with engine.begin() as conn:
        for t in _load("trades.json"):
            await conn.execute(
                text("""
                INSERT INTO trades (code, label_en, label_hi, synonyms, sort_order)
                VALUES (:code, :label_en, :label_hi, :synonyms, :sort_order)
                ON CONFLICT (code) DO UPDATE SET label_en = EXCLUDED.label_en, label_hi = EXCLUDED.label_hi,
                    synonyms = EXCLUDED.synonyms, sort_order = EXCLUDED.sort_order"""),
                t,
            )
        for s in _load("skills.json"):
            await conn.execute(
                text("""
                INSERT INTO skills (code, trade_code, label_en, label_hi)
                VALUES (:code, :trade_code, :label_en, :label_hi)
                ON CONFLICT (code) DO UPDATE SET label_en = EXCLUDED.label_en, label_hi = EXCLUDED.label_hi"""),
                s,
            )
        for f in _load("service_forms.json"):
            await conn.execute(
                text("""
                INSERT INTO service_forms (trade_code, issue_categories, checklist_options)
                VALUES (:trade_code, CAST(:issue_categories AS jsonb), CAST(:checklist_options AS jsonb))
                ON CONFLICT (trade_code) DO UPDATE SET issue_categories = EXCLUDED.issue_categories,
                    checklist_options = EXCLUDED.checklist_options, updated_at = now()"""),
                {
                    "trade_code": f["trade_code"],
                    "issue_categories": json.dumps(f["issue_categories"]),
                    "checklist_options": json.dumps(f["checklist_options"]),
                },
            )
        for loc in _load("localities.json"):
            await conn.execute(
                text("""
                INSERT INTO localities (id, name_en, name_hi, city, state, centroid)
                VALUES (:id, :name_en, :name_hi, :city, :state,
                        ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography)
                ON CONFLICT (name_en, city) DO UPDATE SET name_hi = EXCLUDED.name_hi"""),
                {**loc, "id": new_id()},
            )
    await engine.dispose()
    print("catalog seeded")
