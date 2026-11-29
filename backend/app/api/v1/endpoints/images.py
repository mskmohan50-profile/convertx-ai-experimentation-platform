from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status

from app.api.deps import get_current_user
from app.core.config import settings
from app.schemas.image import ImageCategory, ImageCategoryResponse, ImageLibraryResponse, ImageUploadResponse
from app.services import image_library

router = APIRouter()

ALLOWED_CONTENT_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


@router.get("/categories", response_model=list[ImageCategoryResponse])
def get_image_categories(_: object = Depends(get_current_user)) -> list[ImageCategoryResponse]:
    return image_library.list_categories()


@router.get("/library", response_model=ImageLibraryResponse)
def get_image_library(
    category: ImageCategory = Query(...),
    q: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1, le=50),
    per_page: int = Query(default=12, ge=1, le=30),
    _: object = Depends(get_current_user),
) -> ImageLibraryResponse:
    try:
        return image_library.search_images(category, query=q, page=page, per_page=per_page)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/upload", response_model=ImageUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_image(
    file: UploadFile = File(...),
    _: object = Depends(get_current_user),
) -> ImageUploadResponse:
    content_type = (file.content_type or "").lower()
    ext = ALLOWED_CONTENT_TYPES.get(content_type)
    if not ext:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only JPG, PNG, and WebP images are allowed")

    data = await file.read(settings.upload_max_bytes + 1)
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty")
    if len(data) > settings.upload_max_bytes:
        max_mb = settings.upload_max_bytes // (1024 * 1024)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Image must be {max_mb}MB or smaller")

    upload_dir = Path(settings.upload_dir)
    if not upload_dir.is_absolute():
        upload_dir = Path(__file__).resolve().parents[4] / upload_dir
    upload_dir.mkdir(parents=True, exist_ok=True)

    safe_name = f"{uuid4().hex}{ext}"
    dest = upload_dir / safe_name
    dest.write_bytes(data)

    return ImageUploadResponse(
        url=f"/api/v1/images/uploads/{safe_name}",
        filename=file.filename or safe_name,
        content_type=content_type,
        size=len(data),
    )
