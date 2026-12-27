"""Add notification delivery settings and attempts.

Revision ID: e83da2b014c1
Revises: d72c81f4a900
"""
from alembic import op
import sqlalchemy as sa

revision="e83da2b014c1"
down_revision="d72c81f4a900"
branch_labels=None
depends_on=None

def upgrade():
    op.create_table("notification_settings",
        sa.Column("id",sa.String(30),primary_key=True),
        sa.Column("email_since",sa.DateTime(timezone=True),nullable=True),
        sa.Column("push_since",sa.DateTime(timezone=True),nullable=True),
        sa.Column("kinds",sa.JSON(),nullable=False),
        sa.Column("minimum",sa.String(20),nullable=False))
    op.create_table("notification_deliveries",
        sa.Column("id",sa.String(36),primary_key=True),
        sa.Column("alert_id",sa.String(36),sa.ForeignKey("anomaly_alerts.id"),nullable=False),
        sa.Column("channel",sa.String(20),nullable=False),
        sa.Column("attempts",sa.Integer(),nullable=False),
        sa.Column("delivered",sa.Boolean(),nullable=False),
        sa.UniqueConstraint("alert_id","channel"))
    op.create_index("ix_notification_deliveries_alert_id","notification_deliveries",["alert_id"])

def downgrade():
    op.drop_index("ix_notification_deliveries_alert_id",table_name="notification_deliveries")
    op.drop_table("notification_deliveries")
    op.drop_table("notification_settings")
