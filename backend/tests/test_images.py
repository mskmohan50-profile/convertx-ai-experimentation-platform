import io

from fastapi.testclient import TestClient


def _auth(client: TestClient) -> dict[str, str]:
    r = client.post(
        "/api/v1/auth/register",
        json={"email": "images@example.com", "password": "password123", "full_name": "Img", "workspace_name": "W"},
    )
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_image_categories_and_library(client: TestClient):
    headers = _auth(client)
    cats = client.get("/api/v1/images/categories", headers=headers)
    assert cats.status_code == 200, cats.text
    data = cats.json()
    assert len(data) == 10
    assert any(c["id"] == "coffee-shop" for c in data)

    lib = client.get("/api/v1/images/library?category=coffee-shop&page=1&per_page=10", headers=headers)
    assert lib.status_code == 200, lib.text
    body = lib.json()
    assert body["category"] == "coffee-shop"
    assert len(body["images"]) >= 10
    assert body["images"][0]["full_url"].startswith("https://")
    assert body["images"][0]["attribution"]["source"]


def test_image_upload_validation_and_serving(client: TestClient):
    headers = _auth(client)
    bad = client.post(
        "/api/v1/images/upload",
        headers=headers,
        files={"file": ("bad.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert bad.status_code == 400

    png = b"\x89PNG\r\n\x1a\n" + b"0" * 64
    ok = client.post(
        "/api/v1/images/upload",
        headers=headers,
        files={"file": ("photo.png", io.BytesIO(png), "image/png")},
    )
    assert ok.status_code == 201, ok.text
    url = ok.json()["url"]
    assert url.startswith("/api/v1/images/uploads/")
    served = client.get(url)
    assert served.status_code == 200
    assert served.headers["content-type"].startswith("image/png")
