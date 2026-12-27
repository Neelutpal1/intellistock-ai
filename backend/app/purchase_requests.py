from datetime import date
from sqlalchemy import String, Integer, ForeignKey, Date
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy import select
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from .db import Base, session
from .models import Identified, Timestamps, Product, Warehouse, Supplier
from .services import require, record, audit, create_order
from .schemas import OrderInput, ItemInput

class PurchaseRequest(Identified, Timestamps, Base):
    __tablename__ = "purchase_requests"
    number: Mapped[str] = mapped_column(String(30), unique=True)
    warehouse_id: Mapped[str] = mapped_column(ForeignKey("warehouses.id"))
    reason: Mapped[str] = mapped_column(String(250))
    status: Mapped[str] = mapped_column(String(30), default="Submitted")
    order_id: Mapped[str | None] = mapped_column(ForeignKey("purchase_orders.id"), nullable=True)

class RequestItem(Identified, Base):
    __tablename__ = "purchase_request_items"
    request_id: Mapped[str] = mapped_column(ForeignKey("purchase_requests.id"), index=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id"))
    quantity: Mapped[int] = mapped_column(Integer)

class RequestLine(BaseModel):
    product_id: str
    quantity: int = Field(gt=0)

class RequestInput(BaseModel):
    warehouse_id: str
    reason: str = Field(min_length=1, max_length=250)
    items: list[RequestLine] = Field(min_length=1, max_length=100)

class ConvertInput(BaseModel):
    supplier_id: str
    expected_date: date

def detail(db, request):
    items = db.scalars(select(RequestItem).where(RequestItem.request_id==request.id)).all()
    return {**record(request), "warehouse_name":require(db,Warehouse,request.warehouse_id).name,
        "items":[{**record(i),"product_name":require(db,Product,i.product_id).name} for i in items]}

router = APIRouter(prefix="/purchase-requests", tags=["Purchase requests"])

@router.get("")
def list_requests(db=Depends(session)):
    return [detail(db,r) for r in db.scalars(select(PurchaseRequest).order_by(PurchaseRequest.created_at.desc()))]

@router.post("", status_code=201)
def add_request(data: RequestInput, db=Depends(session)):
    from .models import uid
    require(db,Warehouse,data.warehouse_id)
    for item in data.items: require(db,Product,item.product_id)
    r=PurchaseRequest(number="PR-"+uid().replace("-","")[:10].upper(),warehouse_id=data.warehouse_id,reason=data.reason)
    db.add(r)
    db.flush()
    for item in data.items: db.add(RequestItem(request_id=r.id,**item.model_dump()))
    audit(db,"purchase_request",r.id,"Submitted",r.number)
    db.commit()
    return detail(db,r)

@router.post("/{ident}/convert")
def convert(ident: str, data: ConvertInput, db=Depends(session)):
    r=db.scalar(select(PurchaseRequest).where(PurchaseRequest.id==ident).with_for_update())
    if not r: raise HTTPException(404,"Purchase request not found")
    if r.status!="Submitted": raise HTTPException(409,"Only submitted requests can be converted")
    require(db,Supplier,data.supplier_id)
    lines=db.scalars(select(RequestItem).where(RequestItem.request_id==r.id)).all()
    items=[ItemInput(product_id=i.product_id,quantity=i.quantity,unit_cost=require(db,Product,i.product_id).cost) for i in lines]
    order=create_order(db,OrderInput(supplier_id=data.supplier_id,warehouse_id=r.warehouse_id,
        expected_date=data.expected_date,note=r.number,items=items))
    r.status="Converted"
    r.order_id=order.id
    audit(db,"purchase_request",r.id,"Converted",order.number)
    db.commit()
    return detail(db,r)

@router.post("/{ident}/cancel")
def cancel(ident: str, db=Depends(session)):
    r=db.scalar(select(PurchaseRequest).where(PurchaseRequest.id==ident).with_for_update())
    if not r: raise HTTPException(404,"Purchase request not found")
    if r.status!="Submitted": raise HTTPException(409,"Only submitted requests can be cancelled")
    r.status="Cancelled"
    audit(db,"purchase_request",r.id,"Cancelled")
    db.commit()
    return detail(db,r)

