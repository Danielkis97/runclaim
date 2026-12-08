from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table("seasons", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("name", sa.String(), nullable=False), sa.Column("type", sa.String(), nullable=False), sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False), sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False), sa.Column("status", sa.String(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.add_column("activities", sa.Column("season_id", sa.Integer(), nullable=True))
    op.add_column("capture_events", sa.Column("season_id", sa.Integer(), nullable=True))
    op.create_table("point_events", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False), sa.Column("activity_id", sa.String(), sa.ForeignKey("activities.id"), nullable=True), sa.Column("h3_cell_id", sa.String(), nullable=True), sa.Column("season_id", sa.Integer(), sa.ForeignKey("seasons.id"), nullable=False), sa.Column("leaderboard_type", sa.String(), nullable=False), sa.Column("source", sa.String(), nullable=False), sa.Column("points", sa.Integer(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False), sa.Column("metadata_json", sa.Text(), nullable=True))
    op.create_table("leaderboard_entries", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("season_id", sa.Integer(), sa.ForeignKey("seasons.id"), nullable=False), sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False), sa.Column("leaderboard_type", sa.String(), nullable=False), sa.Column("points_total", sa.Integer(), nullable=False), sa.Column("capture_points", sa.Integer(), nullable=False), sa.Column("hold_points", sa.Integer(), nullable=False), sa.Column("activity_points", sa.Integer(), nullable=False), sa.Column("cells_captured", sa.Integer(), nullable=False), sa.Column("cells_taken_over", sa.Integer(), nullable=False), sa.Column("cells_held_current", sa.Integer(), nullable=False), sa.Column("distance_m", sa.Float(), nullable=False), sa.Column("activity_count", sa.Integer(), nullable=False), sa.Column("rank", sa.Integer(), nullable=True), sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_point_events_user_id", "point_events", ["user_id"])
    op.create_index("ix_point_events_season_id", "point_events", ["season_id"])
    op.create_index("ix_point_events_created_at", "point_events", ["created_at"])
    op.create_index("ix_leaderboard_entries_lookup", "leaderboard_entries", ["season_id", "user_id", "leaderboard_type"], unique=True)
    op.create_index("ix_leaderboard_entries_points", "leaderboard_entries", ["season_id", "leaderboard_type", "points_total"])
    op.create_index("ix_activities_user_started", "activities", ["user_id", "started_at"])
    op.create_index("ix_capture_events_user_created", "capture_events", ["user_id", "created_at"])
    op.create_index("ix_zone_cells_owner", "zone_cells", ["owner_user_id"])


def downgrade() -> None:
    op.drop_index("ix_zone_cells_owner", table_name="zone_cells")
    op.drop_index("ix_capture_events_user_created", table_name="capture_events")
    op.drop_index("ix_activities_user_started", table_name="activities")
    op.drop_index("ix_leaderboard_entries_points", table_name="leaderboard_entries")
    op.drop_index("ix_leaderboard_entries_lookup", table_name="leaderboard_entries")
    op.drop_index("ix_point_events_created_at", table_name="point_events")
    op.drop_index("ix_point_events_season_id", table_name="point_events")
    op.drop_index("ix_point_events_user_id", table_name="point_events")
    op.drop_table("leaderboard_entries")
    op.drop_table("point_events")
    op.drop_column("capture_events", "season_id")
    op.drop_column("activities", "season_id")
    op.drop_table("seasons")
