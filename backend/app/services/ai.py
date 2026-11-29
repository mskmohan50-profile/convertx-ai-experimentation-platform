"""AI generation service. Provider selected by env (ollama or mock)."""

from __future__ import annotations

import hashlib
import json
from typing import Any

import httpx

from app.core.config import settings
from app.schemas.ai import AIGenerateRequest, AIGenerateResponse, GeneratedVariant


class AIServiceError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


_VARIANT_FORMAT: dict[str, Any] = {
    "type": "object",
    "properties": {
        "variants": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "variant_key": {"type": "string"},
                    "name": {"type": "string"},
                    "headline": {"type": "string"},
                    "subheadline": {"type": "string"},
                    "cta_text": {"type": "string"},
                    "content": {"type": "object"},
                },
                "required": ["variant_key", "name", "headline"],
            },
        }
    },
    "required": ["variants"],
}


def _mock_variants(req: AIGenerateRequest) -> list[GeneratedVariant]:
    # Deterministic, clearly labeled mock output.
    seed = hashlib.sha256(f"{req.prompt}|{req.goal}|{req.tone}|{req.num_variants}".encode()).hexdigest()[:8]
    variants: list[GeneratedVariant] = []
    keys = ["control", "treatment", "variant_c", "variant_d", "variant_e"]
    for i in range(req.num_variants):
        key = keys[i] if i < len(keys) else f"variant_{i+1}"
        variants.append(
            GeneratedVariant(
                variant_key=key,
                name=f"Mock Variant {i+1} ({seed})",
                headline=f"{req.prompt.strip().title()[:60]} - Option {i+1}",
                subheadline=f"Deterministic mock copy for goal: {req.goal or 'conversion'}. Tone: {req.tone or 'clear'}.",
                cta_text="Get Started" if i == 0 else "Start Free Trial",
                content={
                    "provider": "mock",
                    "seed": seed,
                    "prompt": req.prompt,
                    "goal": req.goal,
                    "tone": req.tone,
                    "variant_index": i + 1,
                },
            )
        )
    return variants


def generate_variants(req: AIGenerateRequest) -> AIGenerateResponse:
    provider = (settings.llm_provider or "mock").lower()
    if provider == "mock":
        return AIGenerateResponse(
            provider="mock",
            mocked=True,
            model="mock-deterministic-v1",
            variants=_mock_variants(req),
            raw={"note": "MOCKED: deterministic local generation, no external LLM call made."},
        )
    if provider == "ollama":
        return _generate_ollama(req)
    raise AIServiceError(400, f"Unsupported LLM_PROVIDER '{settings.llm_provider}'. Use 'ollama' or 'mock'.")


def _generate_ollama(req: AIGenerateRequest) -> AIGenerateResponse:
    """Call the documented Ollama native chat API: POST /api/chat."""
    if not settings.ollama_model:
        raise AIServiceError(503, "OLLAMA_MODEL is required when LLM_PROVIDER=ollama")

    system = (
        "You generate landing page A/B test variants. "
        "Return ONLY valid JSON with key 'variants' containing an array of objects with keys: "
        "variant_key, name, headline, subheadline, cta_text, content (object)."
    )
    user = {
        "prompt": req.prompt,
        "goal": req.goal,
        "tone": req.tone,
        "num_variants": req.num_variants,
        "landing_page_id": req.landing_page_id,
    }
    payload = {
        "model": settings.ollama_model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": json.dumps(user)},
        ],
        "stream": False,
        "format": _VARIANT_FORMAT,
        "options": {"temperature": 0.7},
    }
    url = f"{settings.ollama_base_url.rstrip('/')}/api/chat"
    try:
        with httpx.Client(timeout=settings.ollama_timeout_seconds) as client:
            resp = client.post(url, json=payload)
    except httpx.HTTPError as exc:
        raise AIServiceError(502, f"Ollama request failed: {exc}") from exc
    if resp.status_code >= 400:
        raise AIServiceError(resp.status_code, f"Ollama API error: {resp.text[:500]}")

    try:
        data = resp.json()
    except ValueError as exc:
        raise AIServiceError(502, f"Ollama returned invalid JSON: {exc}") from exc
    content = (data.get("message") or {}).get("content", "")
    if not isinstance(content, str):
        raise AIServiceError(502, "Ollama response missing message.content")

    variants = _parse_variants(content, req)
    return AIGenerateResponse(
        provider="ollama",
        mocked=False,
        model=settings.ollama_model,
        variants=variants,
        raw={"model": data.get("model"), "done_reason": data.get("done_reason")},
    )


def _parse_variants(content: str, req: AIGenerateRequest) -> list[GeneratedVariant]:
    try:
        parsed = json.loads(content)
    except Exception as exc:
        raise AIServiceError(502, f"Ollama returned invalid variant JSON: {exc}") from exc
    raw_variants = parsed.get("variants") if isinstance(parsed, dict) else None
    if not isinstance(raw_variants, list) or not raw_variants:
        raise AIServiceError(502, "Ollama response missing 'variants' array")
    variants: list[GeneratedVariant] = []
    keys = ["control", "treatment", "variant_c", "variant_d", "variant_e"]
    for i, v in enumerate(raw_variants[: req.num_variants]):
        if not isinstance(v, dict):
            continue
        key = str(v.get("variant_key") or (keys[i] if i < len(keys) else f"variant_{i+1}"))
        variants.append(
            GeneratedVariant(
                variant_key=key,
                name=str(v.get("name") or f"Variant {i+1}"),
                headline=str(v.get("headline") or req.prompt[:80]),
                subheadline=v.get("subheadline"),
                cta_text=v.get("cta_text"),
                content=v.get("content") if isinstance(v.get("content"), dict) else {"raw": v.get("content")},
            )
        )
    if not variants:
        raise AIServiceError(502, "Ollama response contained no usable variants")
    return variants
