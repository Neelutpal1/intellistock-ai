import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.db import Base, session
from app.main import app

@pytest.fixture
def environment():
    engine = create_engine("sqlite://", connect_args={"check_same_thread":False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    def override():
        with factory() as db:
            yield db
    app.dependency_overrides[session] = override
    with TestClient(app) as client:
        yield client, factory
    app.dependency_overrides.clear()
    engine.dispose()

@pytest.fixture
def catalog(environment):
    client, factory = environment
    cat = client.post("/categories", json={"name":"Parts"}).json()
    wh = client.post("/warehouses", json={"name":"East","location":"Newark","capacity":1000}).json()
    west = client.post("/warehouses", json={"name":"West","location":"Reno","capacity":1000}).json()
    supplier = client.post("/suppliers", json={"name":"Atlas"}).json()
    product = client.post("/products", json={"sku":"P-001","name":"Bearing","category_id":cat["id"],
        "supplier_id":supplier["id"],"cost":10,"price":15,"min_stock":5,"max_stock":100,"reorder_point":20}).json()
    return client, factory, product, wh, west, supplier

