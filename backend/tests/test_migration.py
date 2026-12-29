"""
Tests for data migration utilities and parsing logic.
"""
from decimal import Decimal
from datetime import date
import pytest
from scripts.migrate_json_to_db import parse_date, parse_decimal


def test_parse_date_formats():
    """Verify various date format strings correctly convert to date objects."""
    assert parse_date("2026-03-15") == date(2026, 3, 15)
    assert parse_date("15.03.2026") == date(2026, 3, 15)
    assert parse_date("15-03-2026") == date(2026, 3, 15)
    assert parse_date("15/03/2026") == date(2026, 3, 15)
    assert parse_date("15 Mar 2026") == date(2026, 3, 15)
    assert parse_date("Invalid Date") is None
    assert parse_date("") is None
    assert parse_date(None) is None


def test_parse_decimal_values():
    """Verify numeric conversions preserve decimal values and handle comma separators."""
    assert parse_decimal("150,000.50") == Decimal("150000.50")
    assert parse_decimal(45000) == Decimal("45000")
    assert parse_decimal("99.99") == Decimal("99.99")
    assert parse_decimal("") is None
    assert parse_decimal(None) is None
    assert parse_decimal("NotANumber") is None
