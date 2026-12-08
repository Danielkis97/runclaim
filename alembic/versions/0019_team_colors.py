from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0019"
down_revision = "0018"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Users pick exactly one team_color at onboarding (orange / teal / violet
    # / yellow). Changing it is rate-limited via team_color_changed_at to
    # prevent farming the team-leaderboard by colour-hopping.
    op.add_column("users", sa.Column("team_color", sa.String(length=16), nullable=True))
    op.add_column("users", sa.Column("team_color_changed_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "team_color_changed_at")
    op.drop_column("users", "team_color")
