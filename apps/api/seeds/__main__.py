"""CLI for seed data.

    python -m seeds catalog   trades, skills, localities (all environments)
    python -m seeds demo      demo people and jobs (refuses to run when ENV=production)
    python -m seeds storage   create the private Supabase Storage bucket (MEDIA_STORE=supabase)
    python -m seeds admin +91XXXXXXXXXX   make an existing user SUPER_ADMIN (first admin)
    python -m seeds all       catalog and demo, in that order
Every seed is idempotent: running it twice leaves the same data.
"""

import asyncio
import sys

from seeds import catalog, demo


async def main(what: str, *args: str) -> None:
    if what in ("catalog", "all"):
        await catalog.run()
    if what in ("demo", "all"):
        await demo.run()
    if what == "admin":
        await demo.make_admin(args[0])
    if what == "storage":
        from app.infra.storage.supabase_store import SupabaseMediaStore

        SupabaseMediaStore().ensure_bucket()
        print("storage bucket ready")


if __name__ == "__main__":
    arg = sys.argv[1] if len(sys.argv) > 1 else "all"
    if arg not in ("catalog", "demo", "storage", "admin", "all") or (arg == "admin" and len(sys.argv) < 3):
        sys.exit("usage: python -m seeds catalog|demo|storage|all, or python -m seeds admin +91XXXXXXXXXX")
    asyncio.run(main(arg, *sys.argv[2:]))
