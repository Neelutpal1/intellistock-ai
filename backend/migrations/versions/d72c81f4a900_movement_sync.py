"""Track queued movement references.

Revision ID: d72c81f4a900
Revises: c54b7e2198aa
"""
from alembic import op
import sqlalchemy as sa

revision="d72c81f4a900"
down_revision="c54b7e2198aa"
branch_labels=None
depends_on=None

def upgrade():
    op.add_column("stock_movements",sa.Column("client_ref",sa.String(36),nullable=True))
    op.create_index("ix_stock_movements_client_ref","stock_movements",["client_ref"],unique=True)

def downgrade():
    op.drop_index("ix_stock_movements_client_ref",table_name="stock_movements")
    op.drop_column("stock_movements","client_ref")
