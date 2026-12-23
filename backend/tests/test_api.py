from __future__ import annotations

import io
import os
import sys
import tempfile
from pathlib import Path

import pytest

# Use an isolated temporary database for tests
_TMP_DIR = tempfile.mkdtemp(prefix="graphquery_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP_DIR}/test.db"
os.environ["UPLOAD_STORAGE_DIR"] = f"{_TMP_DIR}/uploads"
os.environ["SECRET_KEY"] = "test-secret-key-graphquery-ai-at-least-32-chars-long"
os.environ["AUTO_LOAD_MODELS"] = "false"

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.services.cypher_tokenizer import (  # noqa: E402
    MISSING_T5_CHARS,
    build_flan_t5_input,
    decode_cypher,
    encode_cypher,
    norm,
)
from app.services.cypher_validator import validate_cypher  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["flan_t5_adapter_loaded"] is False


def test_flan_t5_tokenizer_round_trip():
    sample = "MATCH (p:Person {name: 'Tom Hanks'})-[r:`ACTED_IN`]->(m:Movie) WHERE m.title =~ '^Cast\\\\.*' AND m.rating < 9 RETURN p, m"
    encoded = encode_cypher(sample)
    for ch in MISSING_T5_CHARS:
        assert ch not in encoded, f"Missing char {ch!r} should be encoded"
    assert "_u123_" in encoded and "_u125_" in encoded
    assert "_u60_" in encoded and "_u92_" in encoded
    assert "_u94_" in encoded and "_u96_" in encoded and "_u126_" in encoded
    assert norm(decode_cypher(encoded)) == norm(sample)

    prompt = build_flan_t5_input("Find movies?", "Movie {title: STRING}")
    assert prompt.startswith("Translate to Cypher. Question: Find movies? Schema: ")
    assert "_u123_" in prompt


def test_cypher_validator_security():
    ok = validate_cypher("MATCH (c:Customer)-[r:PURCHASED]->(p:Product) WHERE r.amount > 10000 RETURN c, p, r")
    assert ok["valid"] is True and ok["is_read_only"] is True

    bad_del = validate_cypher("MATCH (n) DETACH DELETE n")
    assert bad_del["valid"] is False and bad_del["is_destructive"] is True

    bad_drop = validate_cypher("DROP INDEX my_idx")
    assert bad_drop["valid"] is False and bad_drop["is_destructive"] is True

    bad_write = validate_cypher("CREATE (n:Test {name: 'x'})", allow_writes=False)
    assert bad_write["valid"] is False and bad_write["is_read_only"] is False

    bad_multi = validate_cypher("MATCH (n) RETURN n; MATCH (m) DELETE m")
    assert bad_multi["valid"] is False

    bad_string_safe = validate_cypher("MATCH (p:Product) WHERE p.name = 'DELETE Guide' RETURN p")
    assert bad_string_safe["valid"] is True


def test_auth_tenant_isolation_and_rbac(client):
    # Register Company A
    reg_a = client.post(
        "/api/auth/register",
        json={
            "company_name": "Acme Graph Corp",
            "company_email": "admin@acme.test",
            "full_name": "Alice Admin",
            "password": "StrongPassword123!",
        },
    )
    assert reg_a.status_code == 201
    tok_a = reg_a.json()["access_token"]
    h_a = {"Authorization": f"Bearer {tok_a}"}

    # Register Company B
    reg_b = client.post(
        "/api/auth/register",
        json={
            "company_name": "Beta Analytics Inc",
            "company_email": "admin@beta.test",
            "full_name": "Bob Admin",
            "password": "StrongPassword456!",
        },
    )
    assert reg_b.status_code == 201
    tok_b = reg_b.json()["access_token"]
    h_b = {"Authorization": f"Bearer {tok_b}"}

    # Company A creates a sandbox DB
    sb = client.post(
        "/api/databases/sandbox",
        headers=h_a,
        json={"name": "Acme Sales Graph", "dataset": "ecommerce"},
    )
    assert sb.status_code == 201
    db_a = sb.json()
    assert "encrypted_password" not in db_a
    assert "password" not in db_a
    db_a_id = db_a["id"]
    assert db_a["node_count"] == 14
    assert db_a["relationship_count"] == 13

    # Tenant isolation: Company B MUST NOT see or query Company A's database
    list_b = client.get("/api/databases", headers=h_b)
    assert list_b.status_code == 200
    assert all(d["id"] != db_a_id for d in list_b.json())
    assert client.get(f"/api/databases/{db_a_id}/schema", headers=h_b).status_code == 404
    assert client.delete(f"/api/databases/{db_a_id}", headers=h_b).status_code == 404

    # Company A adds a Viewer member
    inv = client.post(
        "/api/auth/team",
        headers=h_a,
        json={
            "full_name": "Victor Viewer",
            "email": "viewer@acme.test",
            "role": "Viewer",
            "password": "ViewerPassword123!",
        },
    )
    assert inv.status_code == 201
    tok_v = client.post("/api/auth/login", json={"email": "viewer@acme.test", "password": "ViewerPassword123!"}).json()["access_token"]
    h_v = {"Authorization": f"Bearer {tok_v}"}

    # Viewer cannot delete databases or invite team members
    assert client.delete(f"/api/databases/{db_a_id}", headers=h_v).status_code == 403
    assert client.post(
        "/api/auth/team",
        headers=h_v,
        json={"full_name": "X", "email": "x@acme.test", "role": "Developer", "password": "Password123!"},
    ).status_code == 403

    # Generate query from natural language (verify honest model status!)
    gen = client.post(
        "/api/ai/generate",
        headers=h_a,
        json={
            "database_id": db_a_id,
            "question": "Find all customers who purchased products worth more than 10000.",
        },
    )
    assert gen.status_code == 200
    gen_data = gen.json()
    assert gen_data["model_loaded"] is False
    assert gen_data["generation_mode"] == "schema_rule_fallback"
    assert "PURCHASED" in gen_data["cypher"]
    assert "10000" in gen_data["cypher"]

    # Execute generated query against Company A's sandbox graph
    exe = client.post(
        "/api/ai/execute",
        headers=h_a,
        json={
            "database_id": db_a_id,
            "cypher": gen_data["cypher"],
            "question": "Find all customers who purchased products worth more than 10000.",
        },
    )
    assert exe.status_code == 200
    res = exe.json()
    assert res["status"] == "success"
    assert res["record_count"] >= 4
    assert len(res["graph"]["nodes"]) > 0
    assert len(res["graph"]["edges"]) > 0

    # Blocked destructive query returns 403 and logs blocked history
    blk = client.post(
        "/api/ai/execute",
        headers=h_a,
        json={"database_id": db_a_id, "cypher": "MATCH (n) DETACH DELETE n"},
    )
    assert blk.status_code == 403

    # Query history isolated per company
    hist_a = client.get("/api/history", headers=h_a).json()
    hist_b = client.get("/api/history", headers=h_b).json()
    assert len(hist_a) >= 2
    assert len(hist_b) == 0


def test_csv_upload_and_import_workflow(client):
    tok = client.post("/api/auth/login", json={"email": "admin@acme.test", "password": "StrongPassword123!"}).json()["access_token"]
    h = {"Authorization": f"Bearer {tok}"}

    sb = client.post("/api/databases/sandbox", headers=h, json={"name": "Import Test DB", "dataset": "empty"}).json()
    db_id = sb["id"]

    customers_csv = b"customer_id,name,city\n10,Maya,Pune\n11,Liam,Toronto\n"
    orders_csv = b"order_id,customer_id,item,amount\nO1,10,Analytics,15000\nO2,11,SDK,7000\n"
    products_csv = b"product_id,name\nAnalytics,Analytics Suite\nSDK,Developer SDK\n"

    up = client.post(
        "/api/databases/upload",
        headers=h,
        files=[
            ("files", ("customers.csv", io.BytesIO(customers_csv), "text/csv")),
            ("files", ("products.csv", io.BytesIO(products_csv), "text/csv")),
            ("files", ("orders.csv", io.BytesIO(orders_csv), "text/csv")),
        ],
    )
    assert up.status_code == 200
    files = {f["filename"]: f["file_id"] for f in up.json()["files"]}
    assert len(files) == 3

    # Reject .dump file cleanly with backup workflow message
    bad_up = client.post(
        "/api/databases/upload",
        headers=h,
        files=[("files", ("neo4j.dump", io.BytesIO(b"binarydump"), "application/octet-stream"))],
    )
    assert bad_up.status_code == 400
    assert "backup" in bad_up.json()["detail"].lower()

    imp = client.post(
        "/api/databases/import",
        headers=h,
        json={
            "database_id": db_id,
            "node_mappings": [
                {"file_id": files["customers.csv"], "label": "Customer", "id_column": "customer_id", "properties": ["name", "city"]},
                {"file_id": files["products.csv"], "label": "Product", "id_column": "product_id", "properties": ["name"]},
            ],
            "relationship_mappings": [
                {
                    "file_id": files["orders.csv"],
                    "rel_type": "PURCHASED",
                    "source_label": "Customer",
                    "source_column": "customer_id",
                    "source_key_property": "customer_id",
                    "target_label": "Product",
                    "target_column": "item",
                    "target_key_property": "product_id",
                    "properties": ["order_id", "amount"],
                }
            ],
        },
    )
    assert imp.status_code == 200
    body = imp.json()
    assert body["status"] == "completed"
    assert body["success_records"] == 6
    assert body["failed_records"] == 0

    schema = client.get(f"/api/databases/{db_id}/schema", headers=h).json()["schema"]
    assert schema["node_count"] == 4
    assert schema["relationship_count"] == 2
    assert "Customer" in schema["labels"] and "Product" in schema["labels"]


def test_tool_calling_and_research_endpoints(client):
    tok = client.post("/api/auth/login", json={"email": "admin@acme.test", "password": "StrongPassword123!"}).json()["access_token"]
    h = {"Authorization": f"Bearer {tok}"}

    tools_res = client.get("/api/ai/tools", headers=h)
    assert tools_res.status_code == 200
    assert len(tools_res.json()["tools"]) == 23

    route_res = client.post(
        "/api/ai/tools/route",
        headers=h,
        json={"query": "Search for tasks with keyword 'deep learning'"},
    )
    assert route_res.status_code == 200
    assert route_res.json()["tool_call"]["name"] == "search_tasks"
    assert route_res.json()["validation"]["schema_valid"] is True

    perf = client.get("/api/research/model-performance")
    assert perf.status_code == 200
    pdata = perf.json()
    assert pdata["flan_t5_lora"]["ranks"][0]["loss_750"] == 0.241
    assert pdata["flan_t5_lora"]["ranks"][1]["loss_750"] == 0.196
    assert pdata["flan_t5_lora"]["ranks"][2]["loss_750"] == 0.162
    assert pdata["flan_t5_lora"]["exact_match_r32_paper"] == 33.3

    pdf = client.get("/api/research/paper-pdf")
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert len(pdf.content) > 10000
