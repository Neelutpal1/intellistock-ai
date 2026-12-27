import os
from datetime import datetime
import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, UniqueConstraint, select
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base, session
from .models import Alert, Identified, now
from .services import audit

KINDS = ["Stock level", "Consumption", "Stock event", "Approval", "Delivery"]
LEVELS = ["Medium", "High", "Critical"]

class DeliverySettings(Base):
    __tablename__ = "notification_settings"
    id: Mapped[str] = mapped_column(String(30), primary_key=True)
    email_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    push_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    kinds: Mapped[list] = mapped_column(JSON, default=lambda: list(KINDS))
    minimum: Mapped[str] = mapped_column(String(20), default="High")

class Delivery(Identified, Base):
    __tablename__ = "notification_deliveries"
    alert_id: Mapped[str] = mapped_column(ForeignKey("anomaly_alerts.id"), index=True)
    channel: Mapped[str] = mapped_column(String(20))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    delivered: Mapped[bool] = mapped_column(Boolean, default=False)
    __table_args__ = (UniqueConstraint("alert_id", "channel"),)

def configured(channel):
    names = ("RESEND_API_KEY", "NOTIFICATION_EMAIL_FROM", "NOTIFICATION_EMAIL_TO") if channel=="email" else ("PUSHOVER_APP_TOKEN", "PUSHOVER_USER_KEY")
    return all(os.getenv(name) for name in names)

class SettingsInput(BaseModel):
    email: bool
    push: bool
    kinds: list[str]
    minimum: str

def settings_view(row):
    return {"email":bool(row and row.email_since), "push":bool(row and row.push_since),
        "kinds":row.kinds if row else KINDS, "minimum":row.minimum if row else "High",
        "email_configured":configured("email"), "push_configured":configured("push")}

router = APIRouter(prefix="/notification-settings", tags=["Notifications"])

@router.get("")
def get_settings(db=Depends(session)):
    return settings_view(db.get(DeliverySettings,"workspace"))

@router.put("")
def update_settings(data: SettingsInput, db=Depends(session)):
    if any(k not in KINDS for k in data.kinds) or data.minimum not in LEVELS:
        raise HTTPException(422,"Unknown notification category or severity")
    if (data.email and not configured("email")) or (data.push and not configured("push")):
        raise HTTPException(409,"Configure the delivery provider before enabling its channel")
    row=db.get(DeliverySettings,"workspace")
    if not row:
        row=DeliverySettings(id="workspace",kinds=KINDS,minimum="High")
        db.add(row)
    changed_filter=set(row.kinds)!=set(data.kinds) or row.minimum!=data.minimum
    row.email_since=(now() if changed_filter else row.email_since or now()) if data.email else None
    row.push_since=(now() if changed_filter else row.push_since or now()) if data.push else None
    row.kinds=list(dict.fromkeys(data.kinds))
    row.minimum=data.minimum
    audit(db,"notification_settings","workspace","updated")
    db.commit()
    return settings_view(row)

def send_notification(channel, alert):
    if channel=="email":
        response=httpx.post("https://api.resend.com/emails",timeout=15,
            headers={"Authorization":"Bearer "+os.environ["RESEND_API_KEY"],
                     "Idempotency-Key":"intellistock-"+alert.id},
            json={"from":os.environ["NOTIFICATION_EMAIL_FROM"],"to":[os.environ["NOTIFICATION_EMAIL_TO"]],
                  "subject":"IntelliStock · "+alert.severity+" "+alert.kind,"text":alert.explanation})
    else:
        response=httpx.post("https://api.pushover.net/1/messages.json",timeout=15,
            data={"token":os.environ["PUSHOVER_APP_TOKEN"],"user":os.environ["PUSHOVER_USER_KEY"],
                  "title":"IntelliStock · "+alert.severity+" "+alert.kind,"message":alert.explanation})
        if response.is_success and response.json().get("status")!=1:
            raise ValueError("Push delivery was not accepted")
    response.raise_for_status()

def dispatch(db, sender=send_notification):
    settings=db.scalar(select(DeliverySettings).where(DeliverySettings.id=="workspace").with_for_update())
    if not settings: return 0
    sent=0
    allowed=LEVELS[LEVELS.index(settings.minimum):]
    for channel,since in (("email",settings.email_since),("push",settings.push_since)):
        if not since or not configured(channel) or not settings.kinds: continue
        completed=select(Delivery.alert_id).where(Delivery.channel==channel,
            (Delivery.delivered==True)|(Delivery.attempts>=3))
        alerts=db.scalars(select(Alert).where(Alert.created_at>=since, Alert.kind.in_(settings.kinds),
            Alert.severity.in_(allowed), ~Alert.id.in_(completed)).order_by(Alert.created_at).limit(20)).all()
        for alert in alerts:
            delivery=db.scalar(select(Delivery).where(Delivery.alert_id==alert.id,Delivery.channel==channel))
            if delivery and (delivery.delivered or delivery.attempts>=3): continue
            if not delivery:
                delivery=Delivery(alert_id=alert.id,channel=channel,attempts=0,delivered=False)
                db.add(delivery)
            delivery.attempts+=1
            try:
                sender(channel,alert)
                delivery.delivered=True
                sent+=1
            except (httpx.HTTPError,ValueError,KeyError):
                pass
            db.flush()
    return sent
