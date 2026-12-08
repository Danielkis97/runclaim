from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table("users", sa.Column("id", sa.String(), primary_key=True), sa.Column("username", sa.String()), sa.Column("email", sa.String()), sa.Column("movement_level", sa.String()), sa.Column("privacy_mode", sa.String()), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False), sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False))
    op.create_table("activities", sa.Column("id", sa.String(), primary_key=True), sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False), sa.Column("type", sa.String(), nullable=False), sa.Column("started_at", sa.DateTime(timezone=True), nullable=False), sa.Column("ended_at", sa.DateTime(timezone=True)), sa.Column("duration_seconds", sa.Integer(), nullable=False), sa.Column("moving_duration_seconds", sa.Integer(), nullable=False), sa.Column("distance_m", sa.Float(), nullable=False), sa.Column("avg_speed_kmh", sa.Float(), nullable=False), sa.Column("max_speed_kmh", sa.Float(), nullable=False), sa.Column("avg_pace_sec_km", sa.Integer(), nullable=False), sa.Column("pause_ratio", sa.Float(), nullable=False), sa.Column("gps_quality_score", sa.Float(), nullable=False), sa.Column("sensor_quality_score", sa.Float()), sa.Column("anti_cheat_score", sa.Integer(), nullable=False), sa.Column("claim_integrity", sa.Float(), nullable=False), sa.Column("is_valid_for_capture", sa.Boolean(), nullable=False), sa.Column("analysis_status", sa.String(), nullable=False), sa.Column("invalid_reason", sa.String()), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_table("gps_points", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("activity_id", sa.String(), sa.ForeignKey("activities.id"), nullable=False), sa.Column("lat", sa.Float(), nullable=False), sa.Column("lng", sa.Float(), nullable=False), sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False), sa.Column("accuracy_m", sa.Float()), sa.Column("altitude_m", sa.Float()), sa.Column("speed_mps", sa.Float()), sa.Column("heading", sa.Float()), sa.Column("provider", sa.String()), sa.Column("is_outlier", sa.Boolean(), nullable=False, server_default=sa.false()), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_table("detected_zones", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("activity_id", sa.String(), sa.ForeignKey("activities.id"), nullable=False), sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False), sa.Column("polygon", sa.Text()), sa.Column("area_m2", sa.Float(), nullable=False), sa.Column("perimeter_m", sa.Float(), nullable=False), sa.Column("h3_resolution", sa.Integer(), nullable=False), sa.Column("cell_count", sa.Integer(), nullable=False), sa.Column("claim_integrity", sa.Float(), nullable=False), sa.Column("capture_score", sa.Float(), nullable=False), sa.Column("is_valid", sa.Boolean(), nullable=False), sa.Column("invalid_reason", sa.String()), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_table("zone_cells", sa.Column("h3_cell_id", sa.String(), primary_key=True), sa.Column("owner_user_id", sa.String(), sa.ForeignKey("users.id")), sa.Column("captured_activity_id", sa.String(), sa.ForeignKey("activities.id")), sa.Column("captured_at", sa.DateTime(timezone=True)), sa.Column("protected_until", sa.DateTime(timezone=True)), sa.Column("status", sa.String(), nullable=False), sa.Column("base_value", sa.Float(), nullable=False), sa.Column("current_multiplier", sa.Float(), nullable=False), sa.Column("last_scored_at", sa.DateTime(timezone=True)), sa.Column("lifetime_owner_count", sa.Integer(), nullable=False), sa.Column("privacy_status", sa.String()), sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False))
    op.create_table("capture_events", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("activity_id", sa.String(), sa.ForeignKey("activities.id"), nullable=False), sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False), sa.Column("h3_cell_id", sa.String(), nullable=False), sa.Column("previous_owner_id", sa.String()), sa.Column("new_owner_id", sa.String(), nullable=False), sa.Column("capture_type", sa.String(), nullable=False), sa.Column("capture_score", sa.Float(), nullable=False), sa.Column("points_awarded", sa.Integer(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_table("privacy_zones", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False), sa.Column("center_lat", sa.Float(), nullable=False), sa.Column("center_lng", sa.Float(), nullable=False), sa.Column("radius_m", sa.Float(), nullable=False), sa.Column("type", sa.String(), nullable=False), sa.Column("public_claims_allowed", sa.Boolean(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False), sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False))


def downgrade() -> None:
    op.drop_table("privacy_zones")
    op.drop_table("capture_events")
    op.drop_table("zone_cells")
    op.drop_table("detected_zones")
    op.drop_table("gps_points")
    op.drop_table("activities")
    op.drop_table("users")
