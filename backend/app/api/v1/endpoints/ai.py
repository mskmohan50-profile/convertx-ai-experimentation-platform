from fastapi import APIRouter, Depends, HTTPException

from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.ai import AIGenerateRequest, AIGenerateResponse, AISuggestion
from app.services.ai import AIServiceError, generate_variants

router = APIRouter()


@router.post("/generate", response_model=AIGenerateResponse)
def generate(payload: AIGenerateRequest, current_user: User = Depends(get_current_user)) -> AIGenerateResponse:
    try:
        response = generate_variants(payload)
    except AIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    suggestions = [
        AISuggestion(
            headline=variant.headline,
            description=variant.subheadline,
            cta_text=variant.cta_text,
            image_url=(variant.content or {}).get("image_url"),
            variant_key=variant.variant_key,
        )
        for variant in response.variants
    ]
    return response.model_copy(update={"suggestions": suggestions})
