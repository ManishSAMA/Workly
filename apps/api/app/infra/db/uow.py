"""Unit of Work: one use case = one transaction (SAD §6.4 rules 1–2).

    async with UnitOfWork(sessionmaker) as uow:
        uow.session.add(thing)
        await enqueue(uow.session, "notifications.send", {...})   # outbox row, same transaction
        await uow.commit()

Anything not committed is rolled back when the block exits. Because background jobs are
inserted with the same session, the business change and its side effects commit atomically.
"""

from types import TracebackType

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker


class UnitOfWork:
    """Owns one AsyncSession and its transaction."""

    def __init__(self, sessionmaker: async_sessionmaker[AsyncSession]):
        self._sessionmaker = sessionmaker
        self.session: AsyncSession

    async def __aenter__(self) -> "UnitOfWork":
        self.session = self._sessionmaker()
        await self.session.begin()
        return self

    async def commit(self) -> None:
        await self.session.commit()

    async def rollback(self) -> None:
        await self.session.rollback()

    async def __aexit__(
        self, exc_type: type[BaseException] | None, exc: BaseException | None, tb: TracebackType | None
    ) -> None:
        # Roll back whatever was not committed (no-op after a successful commit).
        if self.session.in_transaction():
            await self.session.rollback()
        await self.session.close()
