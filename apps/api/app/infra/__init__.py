"""Adapters to databases and outside services (Folder Structure §5.3).

Only this package imports provider SDKs (asyncpg/SQLAlchemy engine, pymongo, boto3,
faster_whisper, PIL). Business modules depend on the small protocols in infra/<x>/base.py,
so a provider can be swapped without touching module code (SAD §18.1).
"""
