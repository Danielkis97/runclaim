from __future__ import annotations

from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


CASCADE_FKS: list[tuple[str, str, str | None]] = [
    ("activities", "user_id", "activities_user_id_fkey"),
    ("detected_zones", "user_id", "detected_zones_user_id_fkey"),
    ("capture_events", "user_id", "capture_events_user_id_fkey"),
    ("privacy_zones", "user_id", "privacy_zones_user_id_fkey"),
    ("point_events", "user_id", "point_events_user_id_fkey"),
    ("leaderboard_entries", "user_id", "leaderboard_entries_user_id_fkey"),
]

SET_NULL_FKS: list[tuple[str, str, str | None]] = [
    ("zone_cells", "owner_user_id", "zone_cells_owner_user_id_fkey"),
]


def upgrade() -> None:
    if op.get_context().dialect.name != "postgresql":
        return
    for table, column, fk_name in CASCADE_FKS:
        _replace_fk(table, column, fk_name, "users", "id", "CASCADE")
    for table, column, fk_name in SET_NULL_FKS:
        _replace_fk(table, column, fk_name, "users", "id", "SET NULL")


def downgrade() -> None:
    if op.get_context().dialect.name != "postgresql":
        return
    for table, column, fk_name in CASCADE_FKS + SET_NULL_FKS:
        _replace_fk(table, column, fk_name, "users", "id", None)


def _replace_fk(table: str, column: str, fk_name: str | None, ref_table: str, ref_column: str, ondelete: str | None) -> None:
    if fk_name:
        try:
            op.drop_constraint(fk_name, table, type_="foreignkey")
        except Exception:
            pass
    new_name = f"{table}_{column}_fkey"
    kwargs: dict = {}
    if ondelete:
        kwargs["ondelete"] = ondelete
    op.create_foreign_key(new_name, table, ref_table, [column], [ref_column], **kwargs)
