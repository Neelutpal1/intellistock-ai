"""Add purchase requests.

Revision ID: c54b7e2198aa
Revises: b6267f175331
"""
from alembic import op
import sqlalchemy as sa

revision="c54b7e2198aa"
down_revision="b6267f175331"
branch_labels=None
depends_on=None

def upgrade():
    op.create_table("purchase_requests",
        sa.Column("id",sa.String(36),primary_key=True),
        sa.Column("number",sa.String(30),nullable=False,unique=True),
        sa.Column("warehouse_id",sa.String(36),sa.ForeignKey("warehouses.id"),nullable=False),
        sa.Column("reason",sa.String(250),nullable=False),
        sa.Column("status",sa.String(30),nullable=False),
        sa.Column("order_id",sa.String(36),sa.ForeignKey("purchase_orders.id"),nullable=True),
        sa.Column("created_at",sa.DateTime(timezone=True),nullable=False),
        sa.Column("updated_at",sa.DateTime(timezone=True),nullable=False))
    op.create_table("purchase_request_items",
        sa.Column("id",sa.String(36),primary_key=True),
        sa.Column("request_id",sa.String(36),sa.ForeignKey("purchase_requests.id"),nullable=False),
        sa.Column("product_id",sa.String(36),sa.ForeignKey("products.id"),nullable=False),
        sa.Column("quantity",sa.Integer,nullable=False))
    op.create_index("ix_purchase_request_items_request_id","purchase_request_items",["request_id"])

def downgrade():
    op.drop_index("ix_purchase_request_items_request_id",table_name="purchase_request_items")
    op.drop_table("purchase_request_items")
    op.drop_table("purchase_requests")

