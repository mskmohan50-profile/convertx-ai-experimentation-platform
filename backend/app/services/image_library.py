"""Real image library backed by Unsplash/Pexels with safe local fallbacks.

API keys stay on the backend. If no key is configured, curated Unsplash photo URLs
are returned so the editor remains usable; responses clearly report provider=fallback.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import httpx

from app.core.config import settings
from app.schemas.image import ImageAttribution, ImageCategoryResponse, ImageItem, ImageLibraryResponse

UNSPLASH_API = "https://api.unsplash.com"
PEXELS_API = "https://api.pexels.com/v1"


@dataclass(frozen=True)
class CategoryDef:
    id: str
    label: str
    query: str
    fallback_photos: tuple[str, ...]  # Unsplash photo IDs (real photos)


CATEGORIES: tuple[CategoryDef, ...] = (
    CategoryDef("coffee-shop", "Coffee Shop", "coffee shop latte barista cafe interior coffee beans", (
        "1509042239860-f550ce710b93", "1495474472287-4d71bcdd2085", "1442512595331-e89e73853f31",
        "1497935586351-b67a49e012bf", "1501339847302-ac426a4a7cbb", "1511920170033-f8396924c348",
        "1504753793650-d4a2b783c15e", "1498804103079-a6351b050096", "1461023058943-07fcbe16d735",
        "1453614512568-c4024d13c247", "1514432324607-a09d9b4aefdd", "1507133750040-4a8f57021571",
    )),
    CategoryDef("restaurant-food", "Restaurant & Food", "restaurant food photography pizza burger fine dining chef", (
        "1517248135467-4c7edcad34c4", "1414235077428-338989a2e8c0", "1466978913421-dad2ebd01d17",
        "1504674900247-0877df9cc836", "1565299624946-b28f40a0ae38", "1565958011703-44f9829ba187",
        "1555396273-367ea4eb4db5", "1540189549336-e6e99c3679fe", "1559339352-11d035aa65de",
        "1482049016688-2d3e1b311543", "1424847651672-bf20a4b0982b", "1550966871-3ed3cdb5ed0c",
    )),
    CategoryDef("real-estate", "Real Estate", "modern house luxury villa apartment living room interior design building", (
        "1564013799919-ab600027ffc6", "1600596542815-ffad4c1539a9", "1600585154340-be6161a56a0c",
        "1512917774080-9991f1c4c750", "1600607687939-ce8a6c25118c", "1502672260266-1c1ef2d93688",
        "1484154218962-a197022b5858", "1560448204-e02f11c3d0e2", "1600566753190-17f0baa2a6c3",
        "1600573472550-8090b5e0745e", "1613490493576-7fde63acd811", "1600047509807-ba8f99d2cdde",
    )),
    CategoryDef("hotel-resort", "Hotel & Resort", "luxury hotel room resort swimming pool beach resort bedroom", (
        "1566073771259-6a8506099945", "1582719478250-c89cae4dc85b", "1520250497591-112f2f40a3f4",
        "1542314831-068cd1dbfeeb", "1571896349842-33c89424de2d", "1445019980597-93fa8acb246c",
        "1551882547-ff40c63fe5fa", "1618773928121-c32242e63f39", "1571003123894-1f0594d2b5d9",
        "1596394516093-501ba68a0ba6", "1566665797739-1674de7a421a", "1584132967334-10e028bd69f7",
    )),
    CategoryDef("gym-fitness", "Gym & Fitness", "gym workout fitness equipment personal trainer yoga exercise", (
        "1534438327276-14e5300c3a48", "1517836357463-d25dfeac3438", "1571019614242-c5c5dee9f50b",
        "1581009146145-b5ef050c2e1e", "1593079831268-3381b0db4a77", "1540497077202-7c8a3999166f",
        "1518611012118-696072aa579a", "1574680096145-d05b474e2155", "1599058945522-28d584b6f0ff",
        "1518310383802-640c2de311b2", "1576678927484-cc907957088c", "1434682881908-b43d0467b798",
    )),
    CategoryDef("fashion-clothing", "Fashion & Clothing", "fashion model clothing shoes accessories fashion collection style", (
        "1483985988355-763728e1935b", "1445205170230-053b83016050", "1515886657613-9f3515b0c78f",
        "1469334031218-e382a71b716b", "1490481651871-ab68de25d43d", "1539109136881-3be0616acf4b",
        "1529139574466-a303027c1d8b", "1479064555552-3ef4979f8908", "1558618666-fcd25c85cd64",
        "1509631179647-0177331693ae", "1441984904996-e0b6ba687e04", "1496747611176-843222e1e57c",
    )),
    CategoryDef("ecommerce-products", "E-commerce Products", "product photography electronics furniture watch cosmetics ecommerce", (
        "1523275335684-37898b6baf30", "1505740420928-5e560c06d30e", "1526170375885-4d8ecf77b99f",
        "1524592094714-0f0654e20314", "1524805444758-089113d48a6d", "1525966222134-fcfa99b8ae77",
        "1585386959984-a4155224a1ad", "1491553895911-0055eca6402d", "1572635196237-14b3f281503f",
        "1522312346375-d1a52e2b99b3", "1560343090-f0409e92791a", "1542291026-7eec264c27ff",
    )),
    CategoryDef("beauty-salon", "Beauty & Salon", "beauty salon makeup skincare hair styling spa interior", (
        "1560066984-138dadb4c035", "1522337360788-8b13dee7a37e", "1487412947147-5cebf100ffc2",
        "1516975080664-ed2fc6a32937", "1596462502278-27bfdc403348", "1457972729786-0411a3b2b626",
        "1527799820374-dcf8d9d4a388", "1512496015851-a90fb38ba796", "1570172619644-dfd03ed5d881",
        "1562322140-8baeececf3df", "1633681926022-84c23e8cb2d6", "1616394584738-fc6e612e71b9",
    )),
    CategoryDef("technology-saas", "Technology & SaaS", "software dashboard computer technology office AI innovation startup", (
        "1518770660439-4636190af475", "1461749280684-dccba630e2f6", "1551434678-e076c223a692",
        "1451187580459-43490279c0fa", "1504384308090-c894fdcc538d", "1498050108023-c5249f4df085",
        "1531297484001-80022131f5a1", "1519389950473-47ba0277781c", "1551288049-bebda4e38f71",
        "1522071820081-009f0129c71c", "1485827404703-89b55fcc595e", "1550751827-4bd374c3f58b",
    )),
    CategoryDef("travel-photography", "Travel & Photography", "travel beach mountain landscape hotel tourist destination nature", (
        "1476514525535-07fb3b4ae5f1", "1507525428034-b723cf961d3e", "1469474968028-56623f02e42e",
        "1506929562872-bb421503ef21", "1470770841072-f978cf4d019e", "1501785888041-af3ef285b470",
        "1530789253388-582c481c54b0", "1464822759023-fed622ff2c3b", "1500530855697-b586d89ba3ee",
        "1472214103451-9374bd1c798e", "1506905925346-21bda4d32df4", "1537996194471-e657df975ab4",
    )),
)

CATEGORY_BY_ID = {c.id: c for c in CATEGORIES}


def list_categories() -> list[ImageCategoryResponse]:
    return [ImageCategoryResponse(id=c.id, label=c.label) for c in CATEGORIES]  # type: ignore[arg-type]


def _fallback_images(category_id: str, page: int, per_page: int) -> ImageLibraryResponse:
    cat = CATEGORY_BY_ID[category_id]
    photos = cat.fallback_photos
    start = (page - 1) * per_page
    chunk = photos[start : start + per_page]
    items = [
        ImageItem(
            id=f"unsplash-{pid}",
            category=category_id,  # type: ignore[arg-type]
            thumb_url=f"https://images.unsplash.com/photo-{pid}?auto=format&fit=crop&w=600&q=80",
            full_url=f"https://images.unsplash.com/photo-{pid}?auto=format&fit=crop&w=1600&q=80",
            alt=f"{cat.label} photograph",
            attribution=ImageAttribution(photographer="Unsplash contributor", source="Unsplash", source_url=f"https://unsplash.com/photos/{pid}"),
        )
        for pid in chunk
    ]
    return ImageLibraryResponse(
        provider="fallback",
        category=category_id,  # type: ignore[arg-type]
        query=cat.query,
        page=page,
        per_page=per_page,
        has_more=start + per_page < len(photos),
        images=items,
    )


def _unsplash_items(results: list[dict[str, Any]], category_id: str | None) -> list[ImageItem]:
    items: list[ImageItem] = []
    for photo in results:
        urls = photo.get("urls") or {}
        user = photo.get("user") or {}
        links = photo.get("links") or {}
        user_links = user.get("links") or {}
        full = urls.get("regular") or urls.get("full")
        thumb = urls.get("small") or urls.get("thumb")
        if not full or not thumb:
            continue
        items.append(
            ImageItem(
                id=f"unsplash-{photo.get('id')}",
                category=category_id,  # type: ignore[arg-type]
                thumb_url=thumb,
                full_url=full,
                alt=photo.get("alt_description") or photo.get("description") or "Unsplash photograph",
                attribution=ImageAttribution(
                    photographer=user.get("name"),
                    source="Unsplash",
                    source_url=user_links.get("html") or links.get("html"),
                ),
                width=photo.get("width"),
                height=photo.get("height"),
            )
        )
    return items


def _pexels_items(results: list[dict[str, Any]], category_id: str | None) -> list[ImageItem]:
    items: list[ImageItem] = []
    for photo in results:
        src = photo.get("src") or {}
        full = src.get("large2x") or src.get("large") or src.get("original")
        thumb = src.get("medium") or src.get("small")
        if not full or not thumb:
            continue
        items.append(
            ImageItem(
                id=f"pexels-{photo.get('id')}",
                category=category_id,  # type: ignore[arg-type]
                thumb_url=thumb,
                full_url=full,
                alt=photo.get("alt") or "Pexels photograph",
                attribution=ImageAttribution(
                    photographer=photo.get("photographer"),
                    source="Pexels",
                    source_url=photo.get("url"),
                ),
                width=photo.get("width"),
                height=photo.get("height"),
            )
        )
    return items


def search_images(category_id: str, *, query: str | None = None, page: int = 1, per_page: int = 12) -> ImageLibraryResponse:
    cat = CATEGORY_BY_ID.get(category_id)
    if not cat:
        raise ValueError(f"Unknown image category '{category_id}'")
    q = (query or "").strip() or cat.query
    timeout = settings.image_provider_timeout_seconds

    if settings.unsplash_access_key:
        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.get(
                    f"{UNSPLASH_API}/search/photos",
                    params={"query": q, "page": page, "per_page": per_page, "orientation": "landscape"},
                    headers={"Authorization": f"Client-ID {settings.unsplash_access_key}", "Accept-Version": "v1"},
                )
            if resp.status_code < 400:
                data = resp.json()
                items = _unsplash_items(data.get("results") or [], category_id)
                total_pages = int(data.get("total_pages") or 0)
                return ImageLibraryResponse(provider="unsplash", category=category_id, query=q, page=page, per_page=per_page, has_more=page < total_pages, images=items)
        except httpx.HTTPError:
            pass

    if settings.pexels_api_key:
        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.get(
                    f"{PEXELS_API}/search",
                    params={"query": q, "page": page, "per_page": per_page, "orientation": "landscape"},
                    headers={"Authorization": settings.pexels_api_key},
                )
            if resp.status_code < 400:
                data = resp.json()
                items = _pexels_items(data.get("photos") or [], category_id)
                return ImageLibraryResponse(provider="pexels", category=category_id, query=q, page=page, per_page=per_page, has_more=bool(data.get("next_page")), images=items)
        except httpx.HTTPError:
            pass

    return _fallback_images(category_id, page, per_page)
