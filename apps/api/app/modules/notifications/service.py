"""Use cases for notifications. Each public function owns one transaction (`async with uow:`),
enqueues its side effects as background jobs, and commits once (SAD §6.4 rules 1–2).
Every function has a Google-style docstring: summary, requirement IDs, Args, Returns,
Raises (each AppError code), Side effects."""
