from datetime import date

from fastapi import APIRouter
from pydantic import BaseModel, Field

from model import generate

router = APIRouter()


class Search(BaseModel):
    prompt: str = Field(min_length=1, max_length=500)
    today: date


class Filters(BaseModel):
    name: str | None
    venue: str | None
    category: str | None
    from_date: date | None
    until: date | None
    min_price_cents: int | None
    max_price_cents: int | None


@router.post("/filters")
def filters(request: Search):
    result = generate(
        Filters,
        "Convert the search text into event filters. Use null for unspecified filters. "
        "Resolve relative dates using today. Use an exclusive until date. "
        "Convert rupees to paise. For strictly below a price, subtract one paisa.",
        request.model_dump(),
    ).model_dump(mode="json")
    result["from"] = result.pop("from_date")
    return result
