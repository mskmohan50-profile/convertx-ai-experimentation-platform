import json

import httpx

from app.schemas.ai import AIGenerateRequest
from app.services import ai


def test_generate_variants_uses_documented_ollama_chat_endpoint(monkeypatch):
    captured: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["payload"] = json.loads(request.content)
        content = json.dumps(
            {
                "variants": [
                    {
                        "variant_key": "control",
                        "name": "Control",
                        "headline": "Control headline",
                        "subheadline": "Control subheadline",
                        "cta_text": "Start free",
                        "content": {"tone": "clear"},
                    },
                    {
                        "variant_key": "treatment",
                        "name": "Treatment",
                        "headline": "Treatment headline",
                        "subheadline": "Treatment subheadline",
                        "cta_text": "Get started",
                        "content": {"tone": "bold"},
                    },
                ]
            }
        )
        return httpx.Response(
            200,
            json={"model": "llama3.2", "message": {"role": "assistant", "content": content}, "done": True},
        )

    original_client = httpx.Client

    def client_factory(**kwargs):
        return original_client(transport=httpx.MockTransport(handler), **kwargs)

    monkeypatch.setattr(ai.settings, "llm_provider", "ollama")
    monkeypatch.setattr(ai.settings, "ollama_base_url", "http://ollama.test:11434")
    monkeypatch.setattr(ai.settings, "ollama_model", "llama3.2")
    monkeypatch.setattr(ai.settings, "ollama_timeout_seconds", 30.0)
    monkeypatch.setattr(ai.httpx, "Client", client_factory)

    response = ai.generate_variants(AIGenerateRequest(prompt="Improve signup hero", num_variants=2))

    assert response.provider == "ollama"
    assert response.mocked is False
    assert response.model == "llama3.2"
    assert [variant.variant_key for variant in response.variants] == ["control", "treatment"]
    assert captured["url"] == "http://ollama.test:11434/api/chat"
    payload = captured["payload"]
    assert isinstance(payload, dict)
    assert payload["model"] == "llama3.2"
    assert payload["stream"] is False
    assert payload["format"]["required"] == ["variants"]
    assert payload["options"]["temperature"] == 0.7
