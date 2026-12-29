const pool = require("../db");

let catalogTablesReady = null;
let userAuthSchemaReady = null;
let ticketSlaSchemaReady = null;
let governanceSchemaReady = null;
let imageAttachmentSchemaReady = null;

async function ensureColumn(tableName, columnName, ddl) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = 'dbo'
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [tableName, columnName]
  );

  if (Number(rows[0]?.total || 0) === 0) {
    await pool.query(ddl);
  }
}

async function ensurePasswordColumnWidth(tableName) {
  const [rows] = await pool.query(
    `SELECT CHARACTER_MAXIMUM_LENGTH AS maxLen
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = 'dbo'
       AND TABLE_NAME = ?
       AND COLUMN_NAME = 'password'`,
    [tableName]
  );

  const maxLen = Number(rows[0]?.maxLen || 0);
  if (maxLen > 0 && maxLen < 255) {
    await pool.query(`ALTER TABLE dbo.${tableName} ALTER COLUMN password NVARCHAR(255) NOT NULL`);
  }
}

function ensureUserAuthSchema() {
  if (!userAuthSchemaReady) {
    userAuthSchemaReady = (async () => {
      await ensureColumn(
        "users",
        "external_employee_id",
        "ALTER TABLE dbo.users ADD external_employee_id NVARCHAR(80) NULL"
      );

      const [indexRows] = await pool.query(
        `SELECT COUNT(*) AS total
         FROM sys.indexes
         WHERE object_id = OBJECT_ID('dbo.users')
           AND name = 'idx_users_external_employee_id_role'`
      );
      if (Number(indexRows[0]?.total || 0) === 0) {
        await pool.query(
          "CREATE INDEX idx_users_external_employee_id_role ON dbo.users (external_employee_id, role)"
        );
      }

      await ensureColumn(
        "users",
        "department_name",
        "ALTER TABLE dbo.users ADD department_name NVARCHAR(150) NULL"
      );

      await ensureColumn(
        "service_people",
        "is_available",
        "ALTER TABLE dbo.service_people ADD is_available BIT NOT NULL DEFAULT 1"
      );

      await ensurePasswordColumnWidth("users");
      await ensurePasswordColumnWidth("service_people");

      // Drop any UNIQUE constraint or UNIQUE index on dbo.users.email / (email, role)
      // so the same email can be shared across admin, super_admin, normal_user, and service accounts.
      await pool.query(`
        DECLARE @uqName NVARCHAR(200);
        DECLARE uq_cursor CURSOR LOCAL FAST_FORWARD FOR
          SELECT kc.name
          FROM sys.key_constraints kc
          INNER JOIN sys.index_columns ic
            ON ic.object_id = kc.parent_object_id AND ic.index_id = kc.unique_index_id
          INNER JOIN sys.columns c
            ON c.object_id = ic.object_id AND c.column_id = ic.column_id
          WHERE kc.parent_object_id = OBJECT_ID(N'dbo.users')
            AND kc.type = 'UQ'
            AND c.name = N'email';
        OPEN uq_cursor;
        FETCH NEXT FROM uq_cursor INTO @uqName;
        WHILE @@FETCH_STATUS = 0
        BEGIN
          EXEC(N'ALTER TABLE dbo.users DROP CONSTRAINT [' + @uqName + N']');
          FETCH NEXT FROM uq_cursor INTO @uqName;
        END
        CLOSE uq_cursor;
        DEALLOCATE uq_cursor;

        DECLARE @uxName NVARCHAR(200);
        DECLARE ux_cursor CURSOR LOCAL FAST_FORWARD FOR
          SELECT DISTINCT i.name
          FROM sys.indexes i
          INNER JOIN sys.index_columns ic
            ON ic.object_id = i.object_id AND ic.index_id = i.index_id
          INNER JOIN sys.columns c
            ON c.object_id = ic.object_id AND c.column_id = ic.column_id
          WHERE i.object_id = OBJECT_ID(N'dbo.users')
            AND i.is_unique = 1
            AND i.is_primary_key = 0
            AND i.is_unique_constraint = 0
            AND c.name = N'email';
        OPEN ux_cursor;
        FETCH NEXT FROM ux_cursor INTO @uxName;
        WHILE @@FETCH_STATUS = 0
        BEGIN
          EXEC(N'DROP INDEX [' + @uxName + N'] ON dbo.users');
          FETCH NEXT FROM ux_cursor INTO @uxName;
        END
        CLOSE ux_cursor;
        DEALLOCATE ux_cursor;
      `);

      const [emailIdxRows] = await pool.query(
        `SELECT COUNT(*) AS total
         FROM sys.indexes
         WHERE object_id = OBJECT_ID('dbo.users')
           AND name = 'idx_users_email_role'`
      );
      if (Number(emailIdxRows[0]?.total || 0) === 0) {
        await pool.query(
          "CREATE INDEX idx_users_email_role ON dbo.users (email, role)"
        );
      }

      // Drop any legacy UNIQUE constraint on dbo.service_people.email as well.
      await pool.query(`
        DECLARE @spUqName NVARCHAR(200);
        DECLARE sp_uq_cursor CURSOR LOCAL FAST_FORWARD FOR
          SELECT kc.name
          FROM sys.key_constraints kc
          INNER JOIN sys.index_columns ic
            ON ic.object_id = kc.parent_object_id AND ic.index_id = kc.unique_index_id
          INNER JOIN sys.columns c
            ON c.object_id = ic.object_id AND c.column_id = ic.column_id
          WHERE kc.parent_object_id = OBJECT_ID(N'dbo.service_people')
            AND kc.type = 'UQ'
            AND c.name = N'email';
        OPEN sp_uq_cursor;
        FETCH NEXT FROM sp_uq_cursor INTO @spUqName;
        WHILE @@FETCH_STATUS = 0
        BEGIN
          EXEC(N'ALTER TABLE dbo.service_people DROP CONSTRAINT [' + @spUqName + N']');
          FETCH NEXT FROM sp_uq_cursor INTO @spUqName;
        END
        CLOSE sp_uq_cursor;
        DEALLOCATE sp_uq_cursor;
      `);
    })().catch((error) => {
      userAuthSchemaReady = null;
      throw error;
    });
  }

  return userAuthSchemaReady;
}

function ensureCatalogTables() {
  if (!catalogTablesReady) {
    catalogTablesReady = (async () => {
      await Promise.all([
        pool.query(`
          IF OBJECT_ID('dbo.catalog_locations', 'U') IS NULL
          CREATE TABLE dbo.catalog_locations (
            id int IDENTITY(1,1) NOT NULL PRIMARY KEY,
            site_area nvarchar(40) NOT NULL,
            location_name nvarchar(120) NOT NULL,
            created_at datetime2(0) NOT NULL DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_catalog_locations_uq UNIQUE (site_area, location_name)
          );
        `),
        pool.query(`
          IF OBJECT_ID('dbo.catalog_services', 'U') IS NULL
          CREATE TABLE dbo.catalog_services (
            id int IDENTITY(1,1) NOT NULL PRIMARY KEY,
            site_area nvarchar(40) NOT NULL,
            service_type nvarchar(60) NOT NULL,
            service_name nvarchar(80) NOT NULL,
            time_limit_hours int NOT NULL DEFAULT 0,
            time_limit_value int NOT NULL DEFAULT 0,
            time_limit_unit nvarchar(20) NOT NULL DEFAULT N'hours',
            created_at datetime2(0) NOT NULL DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_catalog_services_uq UNIQUE (site_area, service_type, service_name)
          );
        `),
        pool.query(`
          IF OBJECT_ID('dbo.catalog_disabled_locations', 'U') IS NULL
          CREATE TABLE dbo.catalog_disabled_locations (
            id int IDENTITY(1,1) NOT NULL PRIMARY KEY,
            site_area nvarchar(40) NOT NULL,
            location_name nvarchar(120) NOT NULL,
            created_at datetime2(0) NOT NULL DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_catalog_disabled_locations_site_area_location UNIQUE (site_area, location_name)
          );
        `),
        pool.query(`
          IF OBJECT_ID('dbo.catalog_disabled_services', 'U') IS NULL
          CREATE TABLE dbo.catalog_disabled_services (
            id int IDENTITY(1,1) NOT NULL PRIMARY KEY,
            site_area nvarchar(40) NOT NULL,
            service_type nvarchar(60) NOT NULL,
            service_name nvarchar(80) NOT NULL,
            created_at datetime2(0) NOT NULL DEFAULT SYSUTCDATETIME(),
            CONSTRAINT UQ_catalog_disabled_services_uq UNIQUE (site_area, service_type, service_name)
          );
        `),
      ]);

      await ensureColumn(
        "catalog_services",
        "time_limit_hours",
        "ALTER TABLE dbo.catalog_services ADD time_limit_hours INT NOT NULL DEFAULT 0"
      );
      await ensureColumn(
        "catalog_services",
        "time_limit_value",
        "ALTER TABLE dbo.catalog_services ADD time_limit_value INT NOT NULL DEFAULT 0"
      );
      await ensureColumn(
        "catalog_services",
        "time_limit_unit",
        "ALTER TABLE dbo.catalog_services ADD time_limit_unit NVARCHAR(20) NOT NULL DEFAULT 'hours'"
      );

      await pool.query(
        `UPDATE catalog_services
         SET time_limit_value = CASE
               WHEN COALESCE(time_limit_value, 0) = 0 AND COALESCE(time_limit_hours, 0) > 0 THEN time_limit_hours
               ELSE COALESCE(time_limit_value, 0)
             END,
             time_limit_unit = CASE
               WHEN time_limit_unit IS NULL OR TRIM(time_limit_unit) = '' THEN 'hours'
               ELSE LOWER(time_limit_unit)
             END`
      );
    })().catch((error) => {
      catalogTablesReady = null;
      throw error;
    });
  }

  return catalogTablesReady;
}

function ensureTicketSlaSchema() {
  if (!ticketSlaSchemaReady) {
    ticketSlaSchemaReady = (async () => {
      await ensureColumn(
        "tickets",
        "sla_limit_hours",
        "ALTER TABLE dbo.tickets ADD sla_limit_hours INT NOT NULL DEFAULT 0"
      );
      await ensureColumn("tickets", "sla_due_at", "ALTER TABLE dbo.tickets ADD sla_due_at DATETIME NULL");
      await ensureColumn(
        "tickets",
        "sla_limit_minutes",
        "ALTER TABLE dbo.tickets ADD sla_limit_minutes INT NOT NULL DEFAULT 0"
      );

      await pool.query(
        `UPDATE tickets
         SET sla_limit_minutes = CASE
               WHEN COALESCE(sla_limit_minutes, 0) = 0 AND COALESCE(sla_limit_hours, 0) > 0 THEN sla_limit_hours * 60
               ELSE COALESCE(sla_limit_minutes, 0)
             END`
      );

      // Ensure pending_service_status CHECK constraint allows 'Hold'
      await pool.query(`
        IF EXISTS (
          SELECT 1 FROM sys.check_constraints
          WHERE name = N'CK_tickets_pending_service_status'
            AND parent_object_id = OBJECT_ID(N'dbo.tickets')
            AND definition NOT LIKE N'%Hold%'
        )
        BEGIN
          ALTER TABLE dbo.tickets DROP CONSTRAINT CK_tickets_pending_service_status;
          ALTER TABLE dbo.tickets
          ADD CONSTRAINT CK_tickets_pending_service_status
          CHECK (pending_service_status IS NULL OR pending_service_status IN (N'Hold', N'Resolved', N'Not Resolved'));
        END
      `);
    })().catch((error) => {
      ticketSlaSchemaReady = null;
      throw error;
    });
  }

  return ticketSlaSchemaReady;
}

function ensureGovernanceSchema() {
  if (!governanceSchemaReady) {
    governanceSchemaReady = (async () => {
      // Create facility_areas, admin_area_assignments, escalation_matrix tables if missing
      await pool.query(`
        IF OBJECT_ID('dbo.facility_areas', 'U') IS NULL
        CREATE TABLE dbo.facility_areas (
          id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
          area_name NVARCHAR(60) NOT NULL,
          description NVARCHAR(255) NULL,
          accent_color NVARCHAR(20) NOT NULL DEFAULT N'#c81e27',
          icon_name NVARCHAR(40) NOT NULL DEFAULT N'building',
          is_active BIT NOT NULL DEFAULT 1,
          display_order INT NOT NULL DEFAULT 100,
          created_by INT NULL,
          created_at DATETIME2(6) NOT NULL DEFAULT SYSUTCDATETIME(),
          updated_at DATETIME2(6) NOT NULL DEFAULT SYSUTCDATETIME(),
          CONSTRAINT UQ_facility_areas_name UNIQUE (area_name)
        );
      `);

      await pool.query(`
        IF OBJECT_ID('dbo.admin_area_assignments', 'U') IS NULL
        CREATE TABLE dbo.admin_area_assignments (
          id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
          user_id INT NOT NULL,
          area_name NVARCHAR(60) NOT NULL,
          assigned_by INT NULL,
          created_at DATETIME2(6) NOT NULL DEFAULT SYSUTCDATETIME(),
          CONSTRAINT UQ_admin_area_assignments UNIQUE (user_id, area_name),
          CONSTRAINT FK_admin_area_assignments_user FOREIGN KEY (user_id) REFERENCES dbo.users (id) ON DELETE CASCADE
        );
      `);

      await pool.query(`
        IF OBJECT_ID('dbo.escalation_matrix', 'U') IS NULL
        CREATE TABLE dbo.escalation_matrix (
          id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
          area_name NVARCHAR(60) NOT NULL,
          escalation_level INT NOT NULL,
          level_label NVARCHAR(80) NOT NULL,
          recipient_name NVARCHAR(120) NULL,
          recipient_emails NVARCHAR(500) NOT NULL,
          trigger_after_value INT NOT NULL DEFAULT 0,
          trigger_after_unit NVARCHAR(20) NOT NULL DEFAULT N'hours',
          is_active BIT NOT NULL DEFAULT 1,
          updated_by INT NULL,
          created_at DATETIME2(6) NOT NULL DEFAULT SYSUTCDATETIME(),
          updated_at DATETIME2(6) NOT NULL DEFAULT SYSUTCDATETIME(),
          CONSTRAINT UQ_escalation_matrix_area_level UNIQUE (area_name, escalation_level),
          CONSTRAINT CK_escalation_matrix_level CHECK (escalation_level BETWEEN 1 AND 5),
          CONSTRAINT CK_escalation_matrix_unit CHECK (trigger_after_unit IN (N'minutes', N'hours', N'days'))
        );
      `);

      // Drop legacy hardcoded site_area CHECK constraints so custom areas work
      await pool.query(`
        IF EXISTS (
          SELECT 1 FROM sys.check_constraints
          WHERE name = N'CK_service_people_site_area' AND parent_object_id = OBJECT_ID(N'dbo.service_people')
        )
        ALTER TABLE dbo.service_people DROP CONSTRAINT CK_service_people_site_area;
      `);
      await pool.query(`
        IF EXISTS (
          SELECT 1 FROM sys.check_constraints
          WHERE name = N'CK_tickets_site_area' AND parent_object_id = OBJECT_ID(N'dbo.tickets')
        )
        ALTER TABLE dbo.tickets DROP CONSTRAINT CK_tickets_site_area;
      `);

      // Allow super_admin in ticket_events.actor_role
      await pool.query(`
        IF EXISTS (
          SELECT 1 FROM sys.check_constraints
          WHERE name = N'CK_ticket_events_actor_role'
            AND parent_object_id = OBJECT_ID(N'dbo.ticket_events')
            AND definition NOT LIKE N'%super_admin%'
        )
        BEGIN
          ALTER TABLE dbo.ticket_events DROP CONSTRAINT CK_ticket_events_actor_role;
          ALTER TABLE dbo.ticket_events ADD CONSTRAINT CK_ticket_events_actor_role
            CHECK (actor_role IN (N'normal_user', N'admin_user', N'super_admin', N'service_person', N'system'));
        END
      `);

      // Widen site_area columns to NVARCHAR(60) where needed
      const widenStatements = [
        {
          table: "service_people",
          ddl: `
            IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.service_people') AND name = N'idx_service_people_lookup')
              DROP INDEX idx_service_people_lookup ON dbo.service_people;
            ALTER TABLE dbo.service_people ALTER COLUMN site_area NVARCHAR(60) NOT NULL;
            CREATE INDEX idx_service_people_lookup ON dbo.service_people (site_area, service_type, active);
          `,
        },
        {
          table: "tickets",
          ddl: `
            IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.tickets') AND name = N'idx_tickets_status_site')
              DROP INDEX idx_tickets_status_site ON dbo.tickets;
            ALTER TABLE dbo.tickets ALTER COLUMN site_area NVARCHAR(60) NOT NULL;
            CREATE INDEX idx_tickets_status_site ON dbo.tickets (status, site_area);
          `,
        },
      ];
      for (const item of widenStatements) {
        const [cols] = await pool.query(
          `SELECT CHARACTER_MAXIMUM_LENGTH AS maxLen
           FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = ? AND COLUMN_NAME = 'site_area'`,
          [item.table]
        );
        const maxLen = Number(cols[0]?.maxLen || 0);
        if (maxLen > 0 && maxLen < 60) {
          await pool.query(item.ddl);
        }
      }

      // Seed default 4 facility areas if table is empty
      const [areaCountRows] = await pool.query("SELECT COUNT(*) AS total FROM dbo.facility_areas");
      if (Number(areaCountRows[0]?.total || 0) === 0) {
        const defaults = [
          ["Plant", "Plant production, utilities, and workshop facilities", "#c81e27", "industry", 1],
          ["Guesthouse", "Guest rooms, dining, and conference lounge services", "#231f20", "hotel", 2],
          ["Colony", "Residential colony blocks, parks, and utilities", "#8e1318", "city", 3],
          ["Hostel", "Hostel accommodation and common area maintenance", "#b9191e", "building", 4],
        ];
        for (const [name, desc, color, icon, order] of defaults) {
          await pool.insertIfMissing(
            "dbo.facility_areas",
            ["area_name", "description", "accent_color", "icon_name", "is_active", "display_order"],
            [name, desc, color, icon, 1, order],
            "LOWER(area_name) = LOWER(@p1)"
          );
        }
      }

      // Ensure default demo admin@fsm.com has default area assignments if none exist yet
      await pool.query(`
        DECLARE @demoAdminId INT = (SELECT TOP (1) id FROM dbo.users WHERE email = N'admin@fsm.com' AND role = N'admin_user');
        IF @demoAdminId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.admin_area_assignments WHERE user_id = @demoAdminId)
        BEGIN
          INSERT INTO dbo.admin_area_assignments (user_id, area_name)
          SELECT @demoAdminId, fa.area_name
          FROM dbo.facility_areas fa
          WHERE fa.is_active = 1;
        END
      `);
    })().catch((error) => {
      governanceSchemaReady = null;
      throw error;
    });
  }

  return governanceSchemaReady;
}

function ensureImageAttachmentSchema() {
  if (!imageAttachmentSchemaReady) {
    imageAttachmentSchemaReady = (async () => {
      await pool.query(`
        IF OBJECT_ID('dbo.app_settings', 'U') IS NULL
        CREATE TABLE dbo.app_settings (
          setting_key NVARCHAR(80) NOT NULL PRIMARY KEY,
          setting_value NVARCHAR(255) NOT NULL,
          updated_by INT NULL,
          updated_at DATETIME2(6) NOT NULL DEFAULT SYSUTCDATETIME()
        );
      `);

      const defaultSettings = [
        ["image_upload_enabled", "true"],
        ["image_required_for_service", "false"],
        ["image_max_size_mb", "10"],
      ];
      for (const [key, value] of defaultSettings) {
        await pool.insertIfMissing(
          "dbo.app_settings",
          ["setting_key", "setting_value"],
          [key, value],
          "setting_key = @p1"
        );
      }

      await pool.query(`
        IF OBJECT_ID('dbo.ticket_attachments', 'U') IS NULL
        CREATE TABLE dbo.ticket_attachments (
          id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
          ticket_id INT NOT NULL,
          ticket_event_id INT NULL,
          uploaded_by_role NVARCHAR(20) NOT NULL,
          uploaded_by_id INT NULL,
          uploaded_by_name NVARCHAR(120) NULL,
          original_name NVARCHAR(255) NOT NULL,
          storage_name NVARCHAR(120) NOT NULL,
          mime_type NVARCHAR(80) NOT NULL,
          file_size_bytes INT NOT NULL,
          created_at DATETIME2(6) NOT NULL DEFAULT SYSUTCDATETIME(),
          CONSTRAINT FK_ticket_attachments_ticket FOREIGN KEY (ticket_id) REFERENCES dbo.tickets (id) ON DELETE CASCADE,
          CONSTRAINT FK_ticket_attachments_event FOREIGN KEY (ticket_event_id) REFERENCES dbo.ticket_events (id),
          CONSTRAINT CK_ticket_attachments_role CHECK (uploaded_by_role IN (N'normal_user', N'admin_user', N'super_admin', N'service_person'))
        );
      `);

      const [idxRows] = await pool.query(
        `SELECT COUNT(*) AS total
         FROM sys.indexes
         WHERE object_id = OBJECT_ID('dbo.ticket_attachments')
           AND name = 'idx_ticket_attachments_ticket_id'`
      );
      if (Number(idxRows[0]?.total || 0) === 0) {
        await pool.query(
          "CREATE INDEX idx_ticket_attachments_ticket_id ON dbo.ticket_attachments (ticket_id)"
        );
      }
    })().catch((error) => {
      imageAttachmentSchemaReady = null;
      throw error;
    });
  }

  return imageAttachmentSchemaReady;
}

module.exports = {
  ensureCatalogTables,
  ensureGovernanceSchema,
  ensureImageAttachmentSchema,
  ensureTicketSlaSchema,
  ensureUserAuthSchema,
};
