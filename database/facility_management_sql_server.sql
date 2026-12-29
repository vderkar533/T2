/* ============================================================================
   FACILITY SERVICE MANAGEMENT - INTEGRATED MS SQL SERVER (T-SQL) SCRIPT
   ============================================================================
   Single consolidated, idempotent script containing everything from:
     1. facility_service_managemnet_Db.sql
     2. migration_add_hostel_assignment_escalation.sql
     3. migration_update_service_people_specifics.sql
     4. migration_add_service_person_login_and_requests.sql
     5. migration_add_staff_auth_codes.sql
     6. migration_allow_same_email_for_normal_and_admin.sql
     7. migration_add_user_managed_catalog.sql
     8. migration_cleanup_service_people_names.sql
     9. seed_service_people_dummy.sql
    10. Backend SSO & SLA schema alignment (external_employee_id, department_name,
        time_limit_*, sla_limit_*, sla_due_at, updated_at trigger)
    11. Super Admin governance schema (facility_areas, admin_area_assignments,
        escalation_matrix, dynamic site_area support, super_admin role)

   TARGET ENGINE : Microsoft SQL Server (2016+)
   DATABASE NAME : facility_management (matches backend/.env and backend/src/db.js)

   SAFETY:
     - Idempotent: safe to run on a brand-new server OR an existing database.
     - Does NOT drop existing tables or delete existing data.
     - Password columns are NVARCHAR(255) to support salted scrypt hashes.
   SECURITY NOTE:
     - Section 6 inserts default/demo accounts from the original seed files.
       Skip Section 6 in production OR change all default passwords immediately.
       The Node.js backend automatically upgrades legacy plaintext passwords
       to salted scrypt hashes upon first login.
   ============================================================================ */

SET NOCOUNT ON;
GO

IF DB_ID(N'facility_management') IS NULL
BEGIN
    CREATE DATABASE [facility_management];
    PRINT N'Database [facility_management] created.';
END
ELSE
BEGIN
    PRINT N'Database [facility_management] already exists.';
END
GO

USE [facility_management];
GO

-- ============================================================================
-- SECTION 1: CORE TABLES (Final Consolidated Schema)
-- ============================================================================

IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.users (
        id                   INT IDENTITY(1,1) NOT NULL,
        external_employee_id NVARCHAR(80)      NULL,
        department_name      NVARCHAR(150)     NULL,
        full_name            NVARCHAR(100)     NOT NULL,
        email                NVARCHAR(120)     NOT NULL,
        password             NVARCHAR(255)     NOT NULL,
        role                 NVARCHAR(20)      NOT NULL,
        created_at           DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_users PRIMARY KEY (id),
        CONSTRAINT CK_users_role CHECK (role IN (N'normal_user', N'admin_user', N'admin', N'super_admin'))
    );
END
GO

IF OBJECT_ID(N'dbo.service_people', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.service_people (
        id            INT IDENTITY(1,1) NOT NULL,
        full_name     NVARCHAR(100)     NOT NULL,
        email         NVARCHAR(120)     NOT NULL,
        password      NVARCHAR(255)     NOT NULL DEFAULT N'service123',
        site_area     NVARCHAR(60)      NOT NULL,
        service_type  NVARCHAR(60)      NOT NULL,
        service_name  NVARCHAR(80)      NULL,
        location_name NVARCHAR(120)     NULL,
        active        BIT               NOT NULL DEFAULT 1,
        is_available  BIT               NOT NULL DEFAULT 1,
        created_at    DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_service_people PRIMARY KEY (id)
    );
END
GO

IF OBJECT_ID(N'dbo.catalog_locations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.catalog_locations (
        id            INT IDENTITY(1,1) NOT NULL,
        site_area     NVARCHAR(40)      NOT NULL,
        location_name NVARCHAR(120)     NOT NULL,
        created_at    DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_catalog_locations PRIMARY KEY (id),
        CONSTRAINT UQ_catalog_locations_uq UNIQUE (site_area, location_name)
    );
END
GO

IF OBJECT_ID(N'dbo.catalog_services', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.catalog_services (
        id               INT IDENTITY(1,1) NOT NULL,
        site_area        NVARCHAR(40)      NOT NULL,
        service_type     NVARCHAR(60)      NOT NULL,
        service_name     NVARCHAR(80)      NOT NULL,
        time_limit_hours INT               NOT NULL DEFAULT 0,
        time_limit_value INT               NOT NULL DEFAULT 0,
        time_limit_unit  NVARCHAR(20)      NOT NULL DEFAULT N'hours',
        created_at       DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_catalog_services PRIMARY KEY (id),
        CONSTRAINT UQ_catalog_services_uq UNIQUE (site_area, service_type, service_name)
    );
END
GO

IF OBJECT_ID(N'dbo.catalog_disabled_locations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.catalog_disabled_locations (
        id            INT IDENTITY(1,1) NOT NULL,
        site_area     NVARCHAR(40)      NOT NULL,
        location_name NVARCHAR(120)     NOT NULL,
        created_at    DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_catalog_disabled_locations PRIMARY KEY (id),
        CONSTRAINT UQ_catalog_disabled_locations_site_area_location UNIQUE (site_area, location_name)
    );
END
GO

IF OBJECT_ID(N'dbo.catalog_disabled_services', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.catalog_disabled_services (
        id           INT IDENTITY(1,1) NOT NULL,
        site_area    NVARCHAR(40)      NOT NULL,
        service_type NVARCHAR(60)      NOT NULL,
        service_name NVARCHAR(80)      NOT NULL,
        created_at   DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_catalog_disabled_services PRIMARY KEY (id),
        CONSTRAINT UQ_catalog_disabled_services_uq UNIQUE (site_area, service_type, service_name)
    );
END
GO

IF OBJECT_ID(N'dbo.tickets', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.tickets (
        id                         INT IDENTITY(1,1) NOT NULL,
        ticket_number              NVARCHAR(30)      NULL,
        user_id                    INT               NOT NULL,
        site_area                  NVARCHAR(60)      NOT NULL,
        service_type               NVARCHAR(60)      NOT NULL,
        service_name               NVARCHAR(80)      NOT NULL,
        location_name              NVARCHAR(120)     NOT NULL,
        remarks                    NVARCHAR(MAX)     NULL,
        status                     NVARCHAR(20)      NOT NULL DEFAULT N'Open',
        admin_remark               NVARCHAR(MAX)     NULL,
        pending_service_status     NVARCHAR(20)      NULL,
        pending_service_remark     NVARCHAR(MAX)     NULL,
        pending_service_updated_at DATETIME2(6)      NULL,
        assigned_person_id         INT               NULL,
        reopen_count               INT               NOT NULL DEFAULT 0,
        escalation_level           INT               NOT NULL DEFAULT 0,
        sla_limit_hours            INT               NOT NULL DEFAULT 0,
        sla_limit_minutes          INT               NOT NULL DEFAULT 0,
        sla_due_at                 DATETIME2(6)      NULL,
        created_at                 DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at                 DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_tickets PRIMARY KEY (id),
        CONSTRAINT UQ_tickets_ticket_number UNIQUE (ticket_number),
        CONSTRAINT FK_tickets_users_user_id FOREIGN KEY (user_id) REFERENCES dbo.users (id),
        CONSTRAINT FK_tickets_service_people_assigned_person_id FOREIGN KEY (assigned_person_id) REFERENCES dbo.service_people (id),
        CONSTRAINT CK_tickets_status CHECK (status IN (N'Open', N'Hold', N'Resolved', N'Cancelled')),
        CONSTRAINT CK_tickets_pending_service_status CHECK (pending_service_status IS NULL OR pending_service_status IN (N'Hold', N'Resolved', N'Not Resolved'))
    );
END
GO

IF OBJECT_ID(N'dbo.ticket_events', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ticket_events (
        id          INT IDENTITY(1,1) NOT NULL,
        ticket_id   INT               NOT NULL,
        actor_role  NVARCHAR(20)      NOT NULL,
        actor_id    INT               NULL,
        action      NVARCHAR(40)      NOT NULL,
        from_status NVARCHAR(20)      NULL,
        to_status   NVARCHAR(20)      NULL,
        note        NVARCHAR(MAX)     NULL,
        created_at  DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_ticket_events PRIMARY KEY (id),
        CONSTRAINT FK_ticket_events_tickets_ticket_id FOREIGN KEY (ticket_id) REFERENCES dbo.tickets (id) ON DELETE CASCADE,
        CONSTRAINT CK_ticket_events_actor_role CHECK (actor_role IN (N'normal_user', N'admin_user', N'super_admin', N'service_person', N'system'))
    );
END
GO

IF OBJECT_ID(N'dbo.facility_areas', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.facility_areas (
        id            INT IDENTITY(1,1) NOT NULL,
        area_name     NVARCHAR(60)      NOT NULL,
        description   NVARCHAR(255)     NULL,
        accent_color  NVARCHAR(20)      NOT NULL DEFAULT N'#c81e27',
        icon_name     NVARCHAR(40)      NOT NULL DEFAULT N'building',
        is_active     BIT               NOT NULL DEFAULT 1,
        display_order INT               NOT NULL DEFAULT 100,
        created_by    INT               NULL,
        created_at    DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at    DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_facility_areas PRIMARY KEY (id),
        CONSTRAINT UQ_facility_areas_name UNIQUE (area_name)
    );
END
GO

IF OBJECT_ID(N'dbo.admin_area_assignments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.admin_area_assignments (
        id          INT IDENTITY(1,1) NOT NULL,
        user_id     INT               NOT NULL,
        area_name   NVARCHAR(60)      NOT NULL,
        assigned_by INT               NULL,
        created_at  DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_admin_area_assignments PRIMARY KEY (id),
        CONSTRAINT UQ_admin_area_assignments UNIQUE (user_id, area_name),
        CONSTRAINT FK_admin_area_assignments_user FOREIGN KEY (user_id) REFERENCES dbo.users (id) ON DELETE CASCADE
    );
END
GO

IF OBJECT_ID(N'dbo.escalation_matrix', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.escalation_matrix (
        id                  INT IDENTITY(1,1) NOT NULL,
        area_name           NVARCHAR(60)      NOT NULL,
        escalation_level    INT               NOT NULL,
        level_label         NVARCHAR(80)      NOT NULL,
        recipient_name      NVARCHAR(120)     NULL,
        recipient_emails    NVARCHAR(500)     NOT NULL,
        trigger_after_value INT               NOT NULL DEFAULT 0,
        trigger_after_unit  NVARCHAR(20)      NOT NULL DEFAULT N'hours',
        is_active           BIT               NOT NULL DEFAULT 1,
        updated_by          INT               NULL,
        created_at          DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        updated_at          DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_escalation_matrix PRIMARY KEY (id),
        CONSTRAINT UQ_escalation_matrix_area_level UNIQUE (area_name, escalation_level),
        CONSTRAINT CK_escalation_matrix_level CHECK (escalation_level BETWEEN 1 AND 5),
        CONSTRAINT CK_escalation_matrix_unit CHECK (trigger_after_unit IN (N'minutes', N'hours', N'days'))
    );
END
GO

-- ============================================================================
-- SECTION 2: SAFE MIGRATION / UPGRADE GUARDS (For Existing Databases)
-- ============================================================================

-- 2.1 Widen password columns for salted scrypt hashes
IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = N'dbo' AND TABLE_NAME = N'users'
      AND COLUMN_NAME = N'password' AND CHARACTER_MAXIMUM_LENGTH < 255
)
    ALTER TABLE dbo.users ALTER COLUMN password NVARCHAR(255) NOT NULL;
GO

IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = N'dbo' AND TABLE_NAME = N'service_people'
      AND COLUMN_NAME = N'password' AND CHARACTER_MAXIMUM_LENGTH < 255
)
    ALTER TABLE dbo.service_people ALTER COLUMN password NVARCHAR(255) NOT NULL;
GO

-- 2.2 users SSO columns
IF COL_LENGTH(N'dbo.users', N'external_employee_id') IS NULL
    ALTER TABLE dbo.users ADD external_employee_id NVARCHAR(80) NULL;
GO
IF COL_LENGTH(N'dbo.users', N'department_name') IS NULL
    ALTER TABLE dbo.users ADD department_name NVARCHAR(150) NULL;
GO

-- 2.3 Allow duplicate email IDs across roles and accounts (drop any UNIQUE constraint on dbo.users.email)
DECLARE @emailUqName NVARCHAR(200);
DECLARE email_uq_cursor CURSOR LOCAL FAST_FORWARD FOR
    SELECT kc.name
    FROM sys.key_constraints kc
    INNER JOIN sys.index_columns ic
        ON ic.object_id = kc.parent_object_id AND ic.index_id = kc.unique_index_id
    INNER JOIN sys.columns c
        ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    WHERE kc.parent_object_id = OBJECT_ID(N'dbo.users')
      AND kc.type = 'UQ'
      AND c.name = N'email';
OPEN email_uq_cursor;
FETCH NEXT FROM email_uq_cursor INTO @emailUqName;
WHILE @@FETCH_STATUS = 0
BEGIN
    EXEC(N'ALTER TABLE dbo.users DROP CONSTRAINT [' + @emailUqName + N']');
    FETCH NEXT FROM email_uq_cursor INTO @emailUqName;
END
CLOSE email_uq_cursor;
DEALLOCATE email_uq_cursor;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.users')
      AND name = N'idx_users_email_role'
)
BEGIN
    CREATE INDEX idx_users_email_role ON dbo.users (email, role);
END
GO

-- 2.4 service_people columns (password, service_name, location_name, active)
IF COL_LENGTH(N'dbo.service_people', N'password') IS NULL
    ALTER TABLE dbo.service_people ADD password NVARCHAR(255) NOT NULL DEFAULT N'service123';
GO
IF COL_LENGTH(N'dbo.service_people', N'service_name') IS NULL
    ALTER TABLE dbo.service_people ADD service_name NVARCHAR(80) NULL;
GO
IF COL_LENGTH(N'dbo.service_people', N'location_name') IS NULL
    ALTER TABLE dbo.service_people ADD location_name NVARCHAR(120) NULL;
GO
IF COL_LENGTH(N'dbo.service_people', N'active') IS NULL
    ALTER TABLE dbo.service_people ADD active BIT NOT NULL DEFAULT 1;
GO
IF COL_LENGTH(N'dbo.service_people', N'is_available') IS NULL
    ALTER TABLE dbo.service_people ADD is_available BIT NOT NULL DEFAULT 1;
GO

-- 2.5 catalog_services SLA columns
IF COL_LENGTH(N'dbo.catalog_services', N'time_limit_hours') IS NULL
    ALTER TABLE dbo.catalog_services ADD time_limit_hours INT NOT NULL DEFAULT 0;
GO
IF COL_LENGTH(N'dbo.catalog_services', N'time_limit_value') IS NULL
    ALTER TABLE dbo.catalog_services ADD time_limit_value INT NOT NULL DEFAULT 0;
GO
IF COL_LENGTH(N'dbo.catalog_services', N'time_limit_unit') IS NULL
    ALTER TABLE dbo.catalog_services ADD time_limit_unit NVARCHAR(20) NOT NULL DEFAULT N'hours';
GO

-- 2.6 tickets assignment, escalation, pending service update, and SLA columns
IF COL_LENGTH(N'dbo.tickets', N'assigned_person_id') IS NULL
    ALTER TABLE dbo.tickets ADD assigned_person_id INT NULL;
GO
IF COL_LENGTH(N'dbo.tickets', N'reopen_count') IS NULL
    ALTER TABLE dbo.tickets ADD reopen_count INT NOT NULL DEFAULT 0;
GO
IF COL_LENGTH(N'dbo.tickets', N'escalation_level') IS NULL
    ALTER TABLE dbo.tickets ADD escalation_level INT NOT NULL DEFAULT 0;
GO
IF COL_LENGTH(N'dbo.tickets', N'pending_service_status') IS NULL
    ALTER TABLE dbo.tickets ADD pending_service_status NVARCHAR(20) NULL;
GO
IF COL_LENGTH(N'dbo.tickets', N'pending_service_remark') IS NULL
    ALTER TABLE dbo.tickets ADD pending_service_remark NVARCHAR(MAX) NULL;
GO
IF COL_LENGTH(N'dbo.tickets', N'pending_service_updated_at') IS NULL
    ALTER TABLE dbo.tickets ADD pending_service_updated_at DATETIME2(6) NULL;
GO
IF COL_LENGTH(N'dbo.tickets', N'sla_limit_hours') IS NULL
    ALTER TABLE dbo.tickets ADD sla_limit_hours INT NOT NULL DEFAULT 0;
GO
IF COL_LENGTH(N'dbo.tickets', N'sla_limit_minutes') IS NULL
    ALTER TABLE dbo.tickets ADD sla_limit_minutes INT NOT NULL DEFAULT 0;
GO
IF COL_LENGTH(N'dbo.tickets', N'sla_due_at') IS NULL
    ALTER TABLE dbo.tickets ADD sla_due_at DATETIME2(6) NULL;
GO

-- 2.7 Foreign key guards
IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = N'FK_tickets_service_people_assigned_person_id'
      AND parent_object_id = OBJECT_ID(N'dbo.tickets')
)
BEGIN
    ALTER TABLE dbo.tickets
    ADD CONSTRAINT FK_tickets_service_people_assigned_person_id
    FOREIGN KEY (assigned_person_id) REFERENCES dbo.service_people (id);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.foreign_keys
    WHERE name = N'FK_ticket_events_tickets_ticket_id'
      AND parent_object_id = OBJECT_ID(N'dbo.ticket_events')
)
BEGIN
    ALTER TABLE dbo.ticket_events
    ADD CONSTRAINT FK_ticket_events_tickets_ticket_id
    FOREIGN KEY (ticket_id) REFERENCES dbo.tickets (id) ON DELETE CASCADE;
END
GO

-- 2.8 Ensure check constraints cover all roles & actor roles, and support dynamic areas
IF EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_ticket_events_actor_role'
      AND parent_object_id = OBJECT_ID(N'dbo.ticket_events')
      AND (definition NOT LIKE N'%service_person%' OR definition NOT LIKE N'%super_admin%')
)
BEGIN
    ALTER TABLE dbo.ticket_events DROP CONSTRAINT CK_ticket_events_actor_role;
    ALTER TABLE dbo.ticket_events
    ADD CONSTRAINT CK_ticket_events_actor_role
    CHECK (actor_role IN (N'normal_user', N'admin_user', N'super_admin', N'service_person', N'system'));
END
GO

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
GO

IF EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_service_people_site_area'
      AND parent_object_id = OBJECT_ID(N'dbo.service_people')
)
BEGIN
    ALTER TABLE dbo.service_people DROP CONSTRAINT CK_service_people_site_area;
END
GO

IF EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = N'CK_tickets_site_area'
      AND parent_object_id = OBJECT_ID(N'dbo.tickets')
)
BEGIN
    ALTER TABLE dbo.tickets DROP CONSTRAINT CK_tickets_site_area;
END
GO

IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = N'dbo' AND TABLE_NAME = N'service_people'
      AND COLUMN_NAME = N'site_area' AND CHARACTER_MAXIMUM_LENGTH < 60
)
BEGIN
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.service_people') AND name = N'idx_service_people_lookup')
        DROP INDEX idx_service_people_lookup ON dbo.service_people;
    ALTER TABLE dbo.service_people ALTER COLUMN site_area NVARCHAR(60) NOT NULL;
END
GO

IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = N'dbo' AND TABLE_NAME = N'tickets'
      AND COLUMN_NAME = N'site_area' AND CHARACTER_MAXIMUM_LENGTH < 60
)
BEGIN
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.tickets') AND name = N'idx_tickets_status_site')
        DROP INDEX idx_tickets_status_site ON dbo.tickets;
    ALTER TABLE dbo.tickets ALTER COLUMN site_area NVARCHAR(60) NOT NULL;
END
GO

IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = N'dbo' AND TABLE_NAME = N'catalog_locations'
      AND COLUMN_NAME = N'site_area' AND CHARACTER_MAXIMUM_LENGTH < 60
)
BEGIN
    DECLARE @locUq NVARCHAR(200) = N'UQ_catalog_locations_uq';
    IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = @locUq AND parent_object_id = OBJECT_ID(N'dbo.catalog_locations'))
        ALTER TABLE dbo.catalog_locations DROP CONSTRAINT UQ_catalog_locations_uq;
    ALTER TABLE dbo.catalog_locations ALTER COLUMN site_area NVARCHAR(60) NOT NULL;
    ALTER TABLE dbo.catalog_locations ADD CONSTRAINT UQ_catalog_locations_uq UNIQUE (site_area, location_name);
END
GO

IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = N'dbo' AND TABLE_NAME = N'catalog_services'
      AND COLUMN_NAME = N'site_area' AND CHARACTER_MAXIMUM_LENGTH < 60
)
BEGIN
    IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = N'UQ_catalog_services_uq' AND parent_object_id = OBJECT_ID(N'dbo.catalog_services'))
        ALTER TABLE dbo.catalog_services DROP CONSTRAINT UQ_catalog_services_uq;
    ALTER TABLE dbo.catalog_services ALTER COLUMN site_area NVARCHAR(60) NOT NULL;
    ALTER TABLE dbo.catalog_services ADD CONSTRAINT UQ_catalog_services_uq UNIQUE (site_area, service_type, service_name);
END
GO

IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = N'dbo' AND TABLE_NAME = N'catalog_disabled_locations'
      AND COLUMN_NAME = N'site_area' AND CHARACTER_MAXIMUM_LENGTH < 60
)
BEGIN
    IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = N'UQ_catalog_disabled_locations_site_area_location' AND parent_object_id = OBJECT_ID(N'dbo.catalog_disabled_locations'))
        ALTER TABLE dbo.catalog_disabled_locations DROP CONSTRAINT UQ_catalog_disabled_locations_site_area_location;
    ALTER TABLE dbo.catalog_disabled_locations ALTER COLUMN site_area NVARCHAR(60) NOT NULL;
    ALTER TABLE dbo.catalog_disabled_locations ADD CONSTRAINT UQ_catalog_disabled_locations_site_area_location UNIQUE (site_area, location_name);
END
GO

IF EXISTS (
    SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = N'dbo' AND TABLE_NAME = N'catalog_disabled_services'
      AND COLUMN_NAME = N'site_area' AND CHARACTER_MAXIMUM_LENGTH < 60
)
BEGIN
    IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = N'UQ_catalog_disabled_services_uq' AND parent_object_id = OBJECT_ID(N'dbo.catalog_disabled_services'))
        ALTER TABLE dbo.catalog_disabled_services DROP CONSTRAINT UQ_catalog_disabled_services_uq;
    ALTER TABLE dbo.catalog_disabled_services ALTER COLUMN site_area NVARCHAR(60) NOT NULL;
    ALTER TABLE dbo.catalog_disabled_services ADD CONSTRAINT UQ_catalog_disabled_services_uq UNIQUE (site_area, service_type, service_name);
END
GO

-- ============================================================================
-- SECTION 3: PERFORMANCE INDEXES (Idempotent)
-- ============================================================================

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.users') AND name = N'idx_users_external_employee_id_role')
    CREATE INDEX idx_users_external_employee_id_role ON dbo.users (external_employee_id, role);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.service_people') AND name = N'idx_service_people_lookup')
    CREATE INDEX idx_service_people_lookup ON dbo.service_people (site_area, service_type, active);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.service_people') AND name = N'idx_service_people_email')
    CREATE INDEX idx_service_people_email ON dbo.service_people (email);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.tickets') AND name = N'idx_tickets_user_id')
    CREATE INDEX idx_tickets_user_id ON dbo.tickets (user_id);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.tickets') AND name = N'idx_tickets_assigned_person_id')
    CREATE INDEX idx_tickets_assigned_person_id ON dbo.tickets (assigned_person_id);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.tickets') AND name = N'idx_tickets_status_site')
    CREATE INDEX idx_tickets_status_site ON dbo.tickets (status, site_area);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.tickets') AND name = N'idx_tickets_sla_due')
    CREATE INDEX idx_tickets_sla_due ON dbo.tickets (status, sla_due_at, escalation_level);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.ticket_events') AND name = N'idx_ticket_events_ticket_id')
    CREATE INDEX idx_ticket_events_ticket_id ON dbo.ticket_events (ticket_id);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.facility_areas') AND name = N'idx_facility_areas_active_order')
    CREATE INDEX idx_facility_areas_active_order ON dbo.facility_areas (is_active, display_order, area_name);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.admin_area_assignments') AND name = N'idx_admin_area_assignments_user')
    CREATE INDEX idx_admin_area_assignments_user ON dbo.admin_area_assignments (user_id);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.admin_area_assignments') AND name = N'idx_admin_area_assignments_area')
    CREATE INDEX idx_admin_area_assignments_area ON dbo.admin_area_assignments (area_name);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.escalation_matrix') AND name = N'idx_escalation_matrix_area')
    CREATE INDEX idx_escalation_matrix_area ON dbo.escalation_matrix (area_name, escalation_level);
GO

-- ============================================================================
-- SECTION 4: UPDATED_AT TRIGGER (Equivalent to MySQL ON UPDATE CURRENT_TIMESTAMP)
-- ============================================================================

IF OBJECT_ID(N'dbo.trg_tickets_set_updated_at', N'TR') IS NULL
EXEC(N'
CREATE TRIGGER dbo.trg_tickets_set_updated_at
ON dbo.tickets
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF TRIGGER_NESTLEVEL() > 1 RETURN;
    UPDATE t
    SET updated_at = SYSUTCDATETIME()
    FROM dbo.tickets t
    INNER JOIN inserted i ON i.id = t.id;
END
');
GO

-- ============================================================================
-- SECTION 5: DATA HYGIENE & BACKFILL (From Migration & Cleanup Files)
-- ============================================================================

-- Normalize legacy 'admin' role to 'admin_user' (migration_add_staff_auth_codes.sql)
UPDATE dbo.users
SET role = N'admin_user'
WHERE role = N'admin';
GO

-- Fill missing/empty service_people passwords & active flag
UPDATE dbo.service_people
SET password = N'service123'
WHERE password IS NULL OR LTRIM(RTRIM(password)) = N'';
GO

UPDATE dbo.service_people
SET active = 1
WHERE active IS NULL;
GO

-- Strip prefixes like "Plant Housekeeping - Ramesh" -> "Ramesh"
-- (T-SQL equivalent of migration_cleanup_service_people_names.sql)
UPDATE dbo.service_people
SET full_name = LTRIM(RTRIM(RIGHT(full_name, CHARINDEX(N'-', REVERSE(full_name)) - 1)))
WHERE full_name LIKE N'%-%'
  AND CHARINDEX(N'-', REVERSE(full_name)) > 1;
GO

-- Backfill ticket SLA minutes from legacy hours
UPDATE dbo.tickets
SET sla_limit_minutes = sla_limit_hours * 60
WHERE COALESCE(sla_limit_minutes, 0) = 0 AND COALESCE(sla_limit_hours, 0) > 0;
GO

-- Backfill catalog_services time_limit_value/unit from legacy hours
UPDATE dbo.catalog_services
SET time_limit_value = CASE
        WHEN COALESCE(time_limit_value, 0) = 0 AND COALESCE(time_limit_hours, 0) > 0 THEN time_limit_hours
        ELSE COALESCE(time_limit_value, 0)
    END,
    time_limit_unit = CASE
        WHEN time_limit_unit IS NULL OR LTRIM(RTRIM(time_limit_unit)) = N'' THEN N'hours'
        ELSE LOWER(time_limit_unit)
    END;
GO

-- ============================================================================
-- SECTION 6: DEFAULT & DUMMY SEED DATA (Idempotent)
-- ============================================================================
-- Combined from facility_service_managemnet_Db.sql and seed_service_people_dummy.sql.
-- WARNING: Change or remove these demo accounts in production environments!

-- 6.1 Default users (including Super Admin)
INSERT INTO dbo.users (full_name, email, password, role)
SELECT s.full_name, s.email, s.password, s.role
FROM (VALUES
    (N'Normal User', N'user@fsm.com',       N'user123',  N'normal_user'),
    (N'Admin User',  N'admin@fsm.com',      N'admin123', N'admin_user'),
    (N'Super Admin', N'superadmin@fsm.com', N'scrypt$0b22a3ef84c9725be695aba013ef372e$d27745d9801c7d144eb8ec663cfa83f4b637008cfd5a5d8f76ca101c43458936', N'super_admin')
) AS s (full_name, email, password, role)
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.users u
    WHERE u.email = s.email AND u.role = s.role
);
GO

-- 6.1b Default facility areas
INSERT INTO dbo.facility_areas (area_name, description, accent_color, icon_name, is_active, display_order)
SELECT s.area_name, s.description, s.accent_color, s.icon_name, 1, s.display_order
FROM (VALUES
    (N'Plant',      N'Plant production, utilities, and workshop facilities', N'#c81e27', N'industry', 1),
    (N'Guesthouse', N'Guest rooms, dining, and conference lounge services',  N'#231f20', N'hotel',    2),
    (N'Colony',     N'Residential colony blocks, parks, and utilities',      N'#8e1318', N'city',     3),
    (N'Hostel',     N'Hostel accommodation and common area maintenance',     N'#b9191e', N'building', 4)
) AS s (area_name, description, accent_color, icon_name, display_order)
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.facility_areas fa
    WHERE LOWER(fa.area_name) = LOWER(s.area_name)
);
GO

-- 6.1c Default area assignments for demo admin@fsm.com (only if no areas assigned yet)
DECLARE @demoAdminId INT = (SELECT TOP (1) id FROM dbo.users WHERE email = N'admin@fsm.com' AND role = N'admin_user');
IF @demoAdminId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dbo.admin_area_assignments WHERE user_id = @demoAdminId)
BEGIN
    INSERT INTO dbo.admin_area_assignments (user_id, area_name)
    SELECT @demoAdminId, fa.area_name
    FROM dbo.facility_areas fa
    WHERE fa.area_name IN (N'Plant', N'Guesthouse', N'Colony', N'Hostel');
END
GO

-- 6.1d Default escalation matrix (L1-L3) for each default area
INSERT INTO dbo.escalation_matrix (area_name, escalation_level, level_label, recipient_name, recipient_emails, trigger_after_value, trigger_after_unit, is_active)
SELECT s.area_name, s.escalation_level, s.level_label, s.recipient_name, s.recipient_emails, s.trigger_after_value, s.trigger_after_unit, 1
FROM (
    SELECT fa.area_name, lvl.escalation_level, lvl.level_label, lvl.recipient_name, lvl.recipient_emails, lvl.trigger_after_value, lvl.trigger_after_unit
    FROM (VALUES (N'Plant'), (N'Guesthouse'), (N'Colony'), (N'Hostel')) AS fa (area_name)
    CROSS JOIN (VALUES
        (1, N'Level 1 Escalation', N'Area Supervisor',    N'cks@lloyds.in',       2,  N'hours'),
        (2, N'Level 2 Escalation', N'Department Head',    N'bmk@lloyds.in',       6,  N'hours'),
        (3, N'Level 3 Escalation', N'Senior Management',  N'pkmeshram@lloyds.in', 12, N'hours')
    ) AS lvl (escalation_level, level_label, recipient_name, recipient_emails, trigger_after_value, trigger_after_unit)
) AS s
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.escalation_matrix em
    WHERE em.area_name = s.area_name AND em.escalation_level = s.escalation_level
);
GO

-- 6.2 Service people (base schema entries + full dummy seed entries)
INSERT INTO dbo.service_people (full_name, email, password, site_area, service_type, service_name, location_name, active)
SELECT s.full_name, s.email, s.password, s.site_area, s.service_type, s.service_name, s.location_name, 1
FROM (VALUES
    -- From facility_service_managemnet_Db.sql
    (N'Ramesh',  N'plant.housekeeping1@fsm.com', N'service123', N'Plant',      N'Housekeeping',  NULL,                   NULL),
    (N'Suresh',  N'plant.plumbing1@fsm.com',     N'service123', N'Plant',      N'Plumbing',      NULL,                   NULL),
    (N'Raju',    N'plant.electrical1@fsm.com',   N'service123', N'Plant',      N'Electrical',    NULL,                   NULL),
    (N'Anita',   N'guest.housekeeping1@fsm.com', N'service123', N'Guesthouse', N'Housekeeping',  NULL,                   NULL),
    (N'Sunita',  N'guest.plumbing1@fsm.com',     N'service123', N'Guesthouse', N'Plumbing',      NULL,                   NULL),
    (N'Asha',    N'colony.housekeeping1@fsm.com',N'service123', N'Colony',     N'Housekeeping',  NULL,                   NULL),
    (N'Priya',   N'hostel.booking1@fsm.com',     N'service123', N'Hostel',     N'Accommodation', N'Book Hostel Room',    NULL),

    -- From seed_service_people_dummy.sql - Plant
    (N'Ramesh',  N'plant.hk1@fsm.com',           N'service123', N'Plant',      N'Housekeeping',  NULL,                   NULL),
    (N'Suresh',  N'plant.pl1@fsm.com',           N'service123', N'Plant',      N'Plumbing',      NULL,                   NULL),
    (N'Mahesh',  N'plant.pc1@fsm.com',           N'service123', N'Plant',      N'Pest Control',  NULL,                   NULL),
    (N'Dinesh',  N'plant.cp1@fsm.com',           N'service123', N'Plant',      N'Carpenter',     NULL,                   NULL),
    (N'Raju',    N'plant.el1@fsm.com',           N'service123', N'Plant',      N'Electrical',    NULL,                   NULL),
    (N'Ganesh',  N'plant.wt1@fsm.com',           N'service123', N'Plant',      N'Water',         NULL,                   NULL),

    -- Guesthouse
    (N'Anita',   N'guest.hk1@fsm.com',           N'service123', N'Guesthouse', N'Housekeeping',  NULL,                   NULL),
    (N'Sunita',  N'guest.pl1@fsm.com',           N'service123', N'Guesthouse', N'Plumbing',      NULL,                   NULL),
    (N'Kavita',  N'guest.pc1@fsm.com',           N'service123', N'Guesthouse', N'Pest Control',  NULL,                   NULL),
    (N'Rohit',   N'guest.cp1@fsm.com',           N'service123', N'Guesthouse', N'Carpenter',     NULL,                   NULL),
    (N'Mohan',   N'guest.el1@fsm.com',           N'service123', N'Guesthouse', N'Electrical',    NULL,                   NULL),
    (N'Nilesh',  N'guest.wt1@fsm.com',           N'service123', N'Guesthouse', N'Water',         NULL,                   NULL),

    -- Colony
    (N'Asha',    N'colony.hk1@fsm.com',          N'service123', N'Colony',     N'Housekeeping',  NULL,                   NULL),
    (N'Rekha',   N'colony.pl1@fsm.com',          N'service123', N'Colony',     N'Plumbing',      NULL,                   NULL),
    (N'Seema',   N'colony.pc1@fsm.com',          N'service123', N'Colony',     N'Pest Control',  NULL,                   NULL),
    (N'Prakash', N'colony.cp1@fsm.com',          N'service123', N'Colony',     N'Carpenter',     NULL,                   NULL),
    (N'Deepak',  N'colony.el1@fsm.com',          N'service123', N'Colony',     N'Electrical',    NULL,                   NULL),
    (N'Kiran',   N'colony.wt1@fsm.com',          N'service123', N'Colony',     N'Water',         NULL,                   NULL),

    -- Hostel
    (N'Imran',   N'hostel.hk1@fsm.com',          N'service123', N'Hostel',     N'Housekeeping',  NULL,                   NULL),
    (N'Farhan',  N'hostel.pl1@fsm.com',          N'service123', N'Hostel',     N'Plumbing',      NULL,                   NULL),
    (N'Salim',   N'hostel.pc1@fsm.com',          N'service123', N'Hostel',     N'Pest Control',  NULL,                   NULL),
    (N'Aarav',   N'hostel.cp1@fsm.com',          N'service123', N'Hostel',     N'Carpenter',     NULL,                   NULL),
    (N'Vivek',   N'hostel.el1@fsm.com',          N'service123', N'Hostel',     N'Electrical',    NULL,                   NULL),
    (N'Sameer',  N'hostel.wt1@fsm.com',          N'service123', N'Hostel',     N'Water',         NULL,                   NULL),

    -- Hostel booking (specific service / location)
    (N'Priya',   N'hostel.book1@fsm.com',        N'service123', N'Hostel',     N'Accommodation', N'Book Hostel Room',    NULL),
    (N'Neha',    N'hostel.book2@fsm.com',        N'service123', N'Hostel',     N'Accommodation', N'Book Hostel Room',    N'Hostel Reception')
) AS s (full_name, email, password, site_area, service_type, service_name, location_name)
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.service_people sp
    WHERE sp.email = s.email
      AND sp.site_area = s.site_area
      AND sp.service_type = s.service_type
      AND COALESCE(sp.service_name, N'') = COALESCE(s.service_name, N'')
      AND COALESCE(sp.location_name, N'') = COALESCE(s.location_name, N'')
);
GO

-- ============================================================================
-- SECTION 7: IMAGE ATTACHMENT SETTINGS & TICKET ATTACHMENTS
-- ============================================================================

IF OBJECT_ID(N'dbo.app_settings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.app_settings (
        setting_key   NVARCHAR(80)  NOT NULL,
        setting_value NVARCHAR(255) NOT NULL,
        updated_by    INT           NULL,
        updated_at    DATETIME2(6)  NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_app_settings PRIMARY KEY (setting_key)
    );
END
GO

INSERT INTO dbo.app_settings (setting_key, setting_value)
SELECT s.setting_key, s.setting_value
FROM (VALUES
    (N'image_upload_enabled',        N'true'),
    (N'image_required_for_service',  N'false'),
    (N'image_max_size_mb',           N'10')
) AS s (setting_key, setting_value)
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.app_settings a WHERE a.setting_key = s.setting_key
);
GO

IF OBJECT_ID(N'dbo.ticket_attachments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ticket_attachments (
        id               INT IDENTITY(1,1) NOT NULL,
        ticket_id        INT               NOT NULL,
        ticket_event_id  INT               NULL,
        uploaded_by_role NVARCHAR(20)      NOT NULL,
        uploaded_by_id   INT               NULL,
        uploaded_by_name NVARCHAR(120)     NULL,
        original_name    NVARCHAR(255)     NOT NULL,
        storage_name     NVARCHAR(120)     NOT NULL,
        mime_type        NVARCHAR(80)      NOT NULL,
        file_size_bytes  INT               NOT NULL,
        created_at       DATETIME2(6)      NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_ticket_attachments PRIMARY KEY (id),
        CONSTRAINT FK_ticket_attachments_ticket FOREIGN KEY (ticket_id) REFERENCES dbo.tickets (id) ON DELETE CASCADE,
        CONSTRAINT FK_ticket_attachments_event FOREIGN KEY (ticket_event_id) REFERENCES dbo.ticket_events (id),
        CONSTRAINT CK_ticket_attachments_role CHECK (uploaded_by_role IN (N'normal_user', N'admin_user', N'super_admin', N'service_person'))
    );
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.ticket_attachments')
      AND name = N'idx_ticket_attachments_ticket_id'
)
BEGIN
    CREATE INDEX idx_ticket_attachments_ticket_id ON dbo.ticket_attachments (ticket_id);
END
GO

PRINT N'Facility Service Management MS SQL Server database setup complete.';
GO
