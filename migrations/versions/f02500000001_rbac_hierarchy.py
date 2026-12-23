"""Phase 25: multi-role RBAC, project scopes, structured hierarchy and audit details."""

import sqlalchemy as sa
from alembic import op

revision = "f02500000001"
down_revision = "e02200000001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("must_change_password", sa.Boolean(), server_default="false", nullable=False),
    )
    op.add_column(
        "projects",
        sa.Column("status", sa.String(), server_default="active", nullable=False),
    )
    op.create_index("ix_projects_status", "projects", ["status"])
    op.create_check_constraint(
        "ck_projects_status",
        "projects",
        "status in ('active','inactive','completed','archived')",
    )

    op.create_table(
        "user_roles",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("role", sa.String(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "role"),
        sa.CheckConstraint("role in ('admin','sales','accounts','attendance')"),
    )
    op.create_index("ix_user_roles_user_id", "user_roles", ["user_id"])

    op.create_table(
        "user_permissions",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("permission", sa.String(), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "permission"),
        sa.CheckConstraint("permission in ('view','create','edit','approve','archive','export')"),
    )
    op.create_index("ix_user_permissions_user_id", "user_permissions", ["user_id"])

    op.create_table(
        "user_project_scopes",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id"), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "project_id"),
    )
    op.create_index("ix_user_project_scopes_user_id", "user_project_scopes", ["user_id"])
    op.create_index("ix_user_project_scopes_project_id", "user_project_scopes", ["project_id"])

    op.create_table(
        "sites",
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("address", sa.String(), server_default="", nullable=False),
        sa.Column("status", sa.String(), server_default="active", nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("project_id", "name"),
    )
    op.create_index("ix_sites_project_id", "sites", ["project_id"])

    op.create_table(
        "buildings",
        sa.Column("project_id", sa.Uuid(), sa.ForeignKey("projects.id"), nullable=False),
        sa.Column("site_id", sa.Uuid(), sa.ForeignKey("sites.id"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("status", sa.String(), server_default="active", nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("site_id", "name"),
    )
    op.create_index("ix_buildings_project_id", "buildings", ["project_id"])
    op.create_index("ix_buildings_site_id", "buildings", ["site_id"])

    op.create_table(
        "floors",
        sa.Column("building_id", sa.Uuid(), sa.ForeignKey("buildings.id"), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("label", sa.String(), server_default="", nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("building_id", "number"),
    )
    op.create_index("ix_floors_building_id", "floors", ["building_id"])

    op.add_column("units", sa.Column("base_price_inr", sa.Integer(), nullable=True))
    op.add_column(
        "units", sa.Column("status_reason", sa.String(), server_default="", nullable=False)
    )
    op.add_column(
        "units", sa.Column("hold_expires_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("units", sa.Column("site_id", sa.Uuid(), nullable=True))
    op.add_column("units", sa.Column("building_id", sa.Uuid(), nullable=True))
    op.add_column("units", sa.Column("floor_id", sa.Uuid(), nullable=True))
    op.create_foreign_key("fk_units_site_id", "units", "sites", ["site_id"], ["id"])
    op.create_foreign_key("fk_units_building_id", "units", "buildings", ["building_id"], ["id"])
    op.create_foreign_key("fk_units_floor_id", "units", "floors", ["floor_id"], ["id"])
    op.create_index("ix_units_site_id", "units", ["site_id"])
    op.create_index("ix_units_building_id", "units", ["building_id"])
    op.create_index("ix_units_floor_id", "units", ["floor_id"])

    op.execute(
        """
        DO $$
        DECLARE cname text;
        BEGIN
          FOR cname IN
            SELECT conname FROM pg_constraint
            WHERE conrelid = 'units'::regclass
              AND contype = 'c'
              AND pg_get_constraintdef(oid) LIKE '%available%'
          LOOP
            EXECUTE format('ALTER TABLE units DROP CONSTRAINT %I', cname);
          END LOOP;
        END $$;
        """
    )
    op.create_check_constraint(
        "ck_units_status",
        "units",
        "status in ('available','on_hold','booking_pending_approval','booked','sold','blocked','unlisted')",
    )

    op.add_column("audit_logs", sa.Column("before_data", sa.JSON(), nullable=True))
    op.add_column("audit_logs", sa.Column("after_data", sa.JSON(), nullable=True))
    op.add_column(
        "audit_logs", sa.Column("reason", sa.String(), server_default="", nullable=False)
    )

    # Backfill existing accounts into user_roles so nothing breaks.
    op.execute(
        """
        INSERT INTO user_roles (id, user_id, role)
        SELECT gen_random_uuid(), id,
               CASE WHEN role = 'admin' THEN 'admin' ELSE 'sales' END
        FROM users
        ON CONFLICT (user_id, role) DO NOTHING;
        """
    )
    op.execute(
        """
        INSERT INTO user_roles (id, user_id, role)
        SELECT gen_random_uuid(), id, 'attendance'
        FROM users
        WHERE role = 'salesperson'
        ON CONFLICT (user_id, role) DO NOTHING;
        """
    )


def downgrade() -> None:
    op.drop_column("audit_logs", "reason")
    op.drop_column("audit_logs", "after_data")
    op.drop_column("audit_logs", "before_data")
    op.drop_constraint("ck_units_status", "units", type_="check")
    op.create_check_constraint(
        "ck_units_status",
        "units",
        "status in ('available','on_hold','booked','sold','unlisted')",
    )
    op.drop_index("ix_units_floor_id", table_name="units")
    op.drop_index("ix_units_building_id", table_name="units")
    op.drop_index("ix_units_site_id", table_name="units")
    op.drop_constraint("fk_units_floor_id", "units", type_="foreignkey")
    op.drop_constraint("fk_units_building_id", "units", type_="foreignkey")
    op.drop_constraint("fk_units_site_id", "units", type_="foreignkey")
    op.drop_column("units", "floor_id")
    op.drop_column("units", "building_id")
    op.drop_column("units", "site_id")
    op.drop_column("units", "hold_expires_at")
    op.drop_column("units", "status_reason")
    op.drop_column("units", "base_price_inr")
    op.drop_index("ix_floors_building_id", table_name="floors")
    op.drop_table("floors")
    op.drop_index("ix_buildings_site_id", table_name="buildings")
    op.drop_index("ix_buildings_project_id", table_name="buildings")
    op.drop_table("buildings")
    op.drop_index("ix_sites_project_id", table_name="sites")
    op.drop_table("sites")
    op.drop_index("ix_user_project_scopes_project_id", table_name="user_project_scopes")
    op.drop_index("ix_user_project_scopes_user_id", table_name="user_project_scopes")
    op.drop_table("user_project_scopes")
    op.drop_index("ix_user_permissions_user_id", table_name="user_permissions")
    op.drop_table("user_permissions")
    op.drop_index("ix_user_roles_user_id", table_name="user_roles")
    op.drop_table("user_roles")
    op.drop_constraint("ck_projects_status", "projects", type_="check")
    op.drop_index("ix_projects_status", table_name="projects")
    op.drop_column("projects", "status")
    op.drop_column("users", "must_change_password")
