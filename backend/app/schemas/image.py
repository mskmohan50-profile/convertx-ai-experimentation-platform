from typing import Literal

from pydantic import BaseModel, Field


ImageCategory = Literal[
    "coffee-shop",
    "restaurant-food",
    "real-estate",
    "hotel-resort",
    "gym-fitness",
    "fashion-clothing",
    "ecommerce-products",
    "beauty-salon",
    "technology-saas",
    "travel-photography",
]


class ImageCategoryResponse(BaseModel):
    id: ImageCategory
    label: str


class ImageAttribution(BaseModel):
    photographer: str | None = None
    source: str
    source_url: str | None = None


class ImageItem(BaseModel):
    id: str
    category: ImageCategory | None = None
    thumb_url: str
    full_url: str
    alt: str
    attribution: ImageAttribution
    width: int | None = None
    height: int | None = None


class ImageLibraryResponse(BaseModel):
    provider: str
    category: ImageCategory | None = None
    query: str | None = None
    page: int = Field(ge=1)
    per_page: int = Field(ge=1, le=30)
    has_more: bool
    images: list[ImageItem]


class ImageUploadResponse(BaseModel):
    url: str
    filename: str
    content_type: str
    size: int
