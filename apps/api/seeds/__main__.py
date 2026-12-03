"""CLI for seed data.

    python -m seeds catalog   trades, skills, localities (all environments)
    python -m seeds demo      demo people and jobs (refuses to run when ENV=production)
    python -m seeds all       both, in that order
Every seed is idempotent: running it twice leaves the same data.
"""

import asyncio
import sys

from seeds import catalog, demo


async def main(what: str) -> None:
    if what in ("catalog", "all"):
        await catalog.run()
    if what in ("demo", "all"):
        await demo.run()


if __name__ == "__main__":
    arg = sys.argv[1] if len(sys.argv) > 1 else "all"
    if arg not in ("catalog", "demo", "all"):
        sys.exit("usage: python -m seeds catalog|demo|all")
    asyncio.run(main(arg))
