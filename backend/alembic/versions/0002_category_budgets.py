"""Add category_budgets table for custom category-wise monthly budgets."""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0002_category_budgets"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "category_budgets",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "user_id",
            sa.String(length=36),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("month", sa.Integer(), nullable=False),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("limit_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "user_id", "month", "year", "category", name="uq_cat_budget_user_period_cat"
        ),
        sa.CheckConstraint("month >= 1 AND month <= 12", name="ck_cat_budget_month_range"),
        sa.CheckConstraint("limit_amount >= 0", name="ck_cat_budget_limit_nonnegative"),
    )
    op.create_index("ix_category_budgets_user_id", "category_budgets", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_category_budgets_user_id", table_name="category_budgets")
    op.drop_table("category_budgets")
