from pydantic import BaseModel, Field, ValidationError
import pytest


class CaseItemIn(BaseModel):
    equipment_id: str
    quantity: int = Field(default=1, ge=1)


def test_quantidade_valida():
    item = CaseItemIn(equipment_id="cabo-xlr-5m", quantity=10)
    assert item.quantity == 10


def test_quantidade_zero():
    with pytest.raises(ValidationError):
        CaseItemIn(equipment_id="cabo-xlr-5m", quantity=0)


def test_quantidade_negativa():
    with pytest.raises(ValidationError):
        CaseItemIn(equipment_id="cabo-xlr-5m", quantity=-5)
