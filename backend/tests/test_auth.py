from fastapi.testclient import TestClient

from app.core.security import create_access_token, decode_access_token, hash_password, verify_password


def test_password_hash_and_verify():
    hashed = hash_password("password123")
    assert hashed != "password123"
    assert verify_password("password123", hashed) is True
    assert verify_password("wrong", hashed) is False


def test_jwt_round_trip():
    token = create_access_token("user-123")
    payload = decode_access_token(token)
    assert payload["sub"] == "user-123"
    assert "exp" in payload


def test_register_creates_user_and_workspace(client: TestClient):
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": "new@example.com", "password": "password123", "full_name": "New User"},
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["user"]["email"] == "new@example.com"
    assert data["workspace_id"]
    assert data["access_token"]
    assert data["token_type"] == "bearer"


def test_register_duplicate_email(client: TestClient):
    payload = {"email": "dup@example.com", "password": "password123"}
    r1 = client.post("/api/v1/auth/register", json=payload)
    assert r1.status_code == 201
    r2 = client.post("/api/v1/auth/register", json=payload)
    assert r2.status_code == 409


def test_login_and_me(client: TestClient):
    client.post("/api/v1/auth/register", json={"email": "login@example.com", "password": "password123"})
    login = client.post("/api/v1/auth/login", json={"email": "login@example.com", "password": "password123"})
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "login@example.com"


def test_login_invalid_password(client: TestClient):
    client.post("/api/v1/auth/register", json={"email": "badpw@example.com", "password": "password123"})
    login = client.post("/api/v1/auth/login", json={"email": "badpw@example.com", "password": "wrongpass"})
    assert login.status_code == 401
