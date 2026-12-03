"""Small builders for MongoDB $jsonSchema fragments (DB §6.0).

Copied from the Database Design document so the validators read like the document.
"""

UUID = {"bsonType": "binData"}  # UUIDv7 stored as Binary subtype 4
UUID_OR_NULL = {"bsonType": ["binData", "null"]}
DATE = {"bsonType": "date"}
DATE_OR_NULL = {"bsonType": ["date", "null"]}
INT = {"bsonType": ["int", "long"]}
BOOL = {"bsonType": "bool"}


def string(min_len: int = 0, max_len: int = 1000, pattern: str | None = None, nullable: bool = False) -> dict:
    """A string with length limits and an optional regex pattern."""
    schema: dict = {
        "bsonType": ["string", "null"] if nullable else "string",
        "minLength": min_len,
        "maxLength": max_len,
    }
    if pattern:
        schema["pattern"] = pattern
    return schema


def enum(*values: str, nullable: bool = False) -> dict:
    """A string limited to the given codes (the MongoDB equivalent of CHECK (col IN (...)))."""
    allowed = list(values) + ([None] if nullable else [])
    return {"enum": allowed}


def int_range(lo: int, hi: int, nullable: bool = False) -> dict:
    """An integer between lo and hi inclusive."""
    types = ["int", "long"] + (["null"] if nullable else [])
    return {"bsonType": types, "minimum": lo, "maximum": hi}


def number_range(lo: float, hi: float, nullable: bool = False) -> dict:
    """Any number between lo and hi inclusive."""
    types = ["number"] + (["null"] if nullable else [])
    return {"bsonType": types, "minimum": lo, "maximum": hi}


def obj(required: list[str], properties: dict, additional: bool = False, nullable: bool = False) -> dict:
    """An object with fixed properties. additional=False rejects unknown keys.

    `required` is left out when empty: MongoDB follows JSON Schema draft 4, where
    `required` must be a non-empty array."""
    schema = {
        "bsonType": ["object", "null"] if nullable else "object",
        "properties": properties,
        "additionalProperties": additional,
    }
    if required:
        schema["required"] = required
    return schema


def validator(required: list[str], properties: dict) -> dict:
    """Top-level collection validator: strict, no unknown fields."""
    return {"$jsonSchema": obj(required, properties)}
