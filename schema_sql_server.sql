/* ============================================================
   SQL Server schema and data for the `facility_management` database
   Converted from MySQL 8.0 dump (facility.sql)
   ============================================================ */

IF DB_ID('facility_management') IS NULL
BEGIN
    CREATE DATABASE [facility_management];
    PRINT 'Database "facility_management" created.';
END
ELSE
BEGIN
    PRINT 'Database "facility_management" already exists.';
END
GO

USE [facility_management];
GO

-- ------------------------------------------------------------
-- Drop existing tables in reverse dependency order
-- ------------------------------------------------------------
IF OBJECT_ID('dbo.ticket_events', 'U') IS NOT NULL DROP TABLE dbo.ticket_events;
GO
IF OBJECT_ID('dbo.tickets', 'U') IS NOT NULL DROP TABLE dbo.tickets;
GO
IF OBJECT_ID('dbo.service_people', 'U') IS NOT NULL DROP TABLE dbo.service_people;
GO
IF OBJECT_ID('dbo.users', 'U') IS NOT NULL DROP TABLE dbo.users;
GO
IF OBJECT_ID('dbo.catalog_services', 'U') IS NOT NULL DROP TABLE dbo.catalog_services;
GO
IF OBJECT_ID('dbo.catalog_locations', 'U') IS NOT NULL DROP TABLE dbo.catalog_locations;
GO
IF OBJECT_ID('dbo.catalog_disabled_services', 'U') IS NOT NULL DROP TABLE dbo.catalog_disabled_services;
GO
IF OBJECT_ID('dbo.catalog_disabled_locations', 'U') IS NOT NULL DROP TABLE dbo.catalog_disabled_locations;
GO

-- ------------------------------------------------------------
-- catalog_disabled_locations
-- ------------------------------------------------------------
CREATE TABLE dbo.catalog_disabled_locations (
    id             int IDENTITY(1,1) NOT NULL,
    site_area      nvarchar(40)      NOT NULL,
    location_name  nvarchar(120)     NOT NULL,
    created_at     datetime2(6)      NULL DEFAULT GETDATE(),
    CONSTRAINT PK_catalog_disabled_locations PRIMARY KEY (id),
    CONSTRAINT UQ_catalog_disabled_locations_site_area_location UNIQUE (site_area, location_name)
);
GO

-- ------------------------------------------------------------
-- catalog_disabled_services
-- ------------------------------------------------------------
CREATE TABLE dbo.catalog_disabled_services (
    id             int IDENTITY(1,1) NOT NULL,
    site_area      nvarchar(40)      NOT NULL,
    service_type   nvarchar(60)      NOT NULL,
    service_name   nvarchar(80)      NOT NULL,
    created_at     datetime2(6)      NULL DEFAULT GETDATE(),
    CONSTRAINT PK_catalog_disabled_services PRIMARY KEY (id),
    CONSTRAINT UQ_catalog_disabled_services_uq UNIQUE (site_area, service_type, service_name)
);
GO

-- ------------------------------------------------------------
-- catalog_locations
-- ------------------------------------------------------------
CREATE TABLE dbo.catalog_locations (
    id             int IDENTITY(1,1) NOT NULL,
    site_area      nvarchar(40)      NOT NULL,
    location_name  nvarchar(120)     NOT NULL,
    created_at     datetime2(6)      NULL DEFAULT GETDATE(),
    CONSTRAINT PK_catalog_locations PRIMARY KEY (id),
    CONSTRAINT UQ_catalog_locations_uq UNIQUE (site_area, location_name)
);
GO

-- ------------------------------------------------------------
-- catalog_services
-- ------------------------------------------------------------
CREATE TABLE dbo.catalog_services (
    id                int IDENTITY(1,1) NOT NULL,
    site_area         nvarchar(40)      NOT NULL,
    service_type      nvarchar(60)      NOT NULL,
    service_name      nvarchar(80)      NOT NULL,
    created_at        datetime2(6)      NULL DEFAULT GETDATE(),
    time_limit_hours  int               NOT NULL DEFAULT 0,
    time_limit_value  int               NOT NULL DEFAULT 0,
    time_limit_unit   nvarchar(20)      NOT NULL DEFAULT N'hours',
    CONSTRAINT PK_catalog_services PRIMARY KEY (id),
    CONSTRAINT UQ_catalog_services_uq UNIQUE (site_area, service_type, service_name)
);
GO

-- ------------------------------------------------------------
-- users
-- ------------------------------------------------------------
CREATE TABLE dbo.users (
    id                    int IDENTITY(1,1) NOT NULL,
    external_employee_id  nvarchar(80)      NULL,
    department_name       nvarchar(150)     NULL,
    full_name             nvarchar(100)     NOT NULL,
    email                 nvarchar(120)     NOT NULL,
    password              nvarchar(120)     NOT NULL,
    role                  nvarchar(20)      NOT NULL,
    created_at            datetime2(6)      NULL DEFAULT GETDATE(),
    CONSTRAINT PK_users PRIMARY KEY (id),
    CONSTRAINT CK_users_role CHECK (role IN (N'normal_user', N'admin_user', N'admin', N'super_admin'))
);
CREATE INDEX idx_users_external_employee_id_role ON dbo.users (external_employee_id, role);
GO

-- ------------------------------------------------------------
-- service_people
-- ------------------------------------------------------------
CREATE TABLE dbo.service_people (
    id             int IDENTITY(1,1) NOT NULL,
    full_name      nvarchar(100)     NOT NULL,
    email          nvarchar(120)     NOT NULL,
    password       nvarchar(120)     NOT NULL DEFAULT N'service123',
    site_area      nvarchar(20)      NOT NULL,
    service_type   nvarchar(60)      NOT NULL,
    active         bit               NOT NULL DEFAULT 1,
    created_at     datetime2(6)      NULL DEFAULT GETDATE(),
    service_name   nvarchar(80)      NULL,
    location_name  nvarchar(120)     NULL,
    CONSTRAINT PK_service_people PRIMARY KEY (id),
    CONSTRAINT CK_service_people_site_area CHECK (site_area IN (N'Plant', N'Guesthouse', N'Colony', N'Hostel'))
);
GO

-- ------------------------------------------------------------
-- tickets
-- ------------------------------------------------------------
CREATE TABLE dbo.tickets (
    id                          int IDENTITY(1,1) NOT NULL,
    ticket_number               nvarchar(30)      NULL,
    user_id                     int               NOT NULL,
    site_area                   nvarchar(20)      NOT NULL,
    service_type                nvarchar(60)      NOT NULL,
    service_name                nvarchar(80)      NOT NULL,
    location_name               nvarchar(120)     NOT NULL,
    remarks                     nvarchar(max)     NULL,
    status                      nvarchar(20)      NOT NULL DEFAULT N'Open',
    admin_remark                nvarchar(max)     NULL,
    pending_service_status      nvarchar(20)      NULL,
    pending_service_remark      nvarchar(max)     NULL,
    pending_service_updated_at  datetime2(6)      NULL,
    created_at                  datetime2(6)      NULL DEFAULT GETDATE(),
    updated_at                  datetime2(6)      NULL DEFAULT GETDATE(),
    assigned_person_id          int               NULL,
    reopen_count                int               NOT NULL DEFAULT 0,
    escalation_level            int               NOT NULL DEFAULT 0,
    sla_limit_hours             int               NOT NULL DEFAULT 0,
    sla_due_at                  datetime2(6)      NULL,
    sla_limit_minutes           int               NOT NULL DEFAULT 0,
    CONSTRAINT PK_tickets PRIMARY KEY (id),
    CONSTRAINT UQ_tickets_ticket_number UNIQUE (ticket_number),
    CONSTRAINT FK_tickets_users_user_id FOREIGN KEY (user_id) REFERENCES dbo.users (id),
    CONSTRAINT FK_tickets_service_people_assigned_person_id FOREIGN KEY (assigned_person_id) REFERENCES dbo.service_people (id),
    CONSTRAINT CK_tickets_site_area CHECK (site_area IN (N'Plant', N'Guesthouse', N'Colony', N'Hostel')),
    CONSTRAINT CK_tickets_status CHECK (status IN (N'Open', N'Hold', N'Resolved', N'Cancelled')),
    CONSTRAINT CK_tickets_pending_service_status CHECK (pending_service_status IN (N'Resolved', N'Not Resolved'))
);
CREATE INDEX idx_tickets_user_id ON dbo.tickets (user_id);
CREATE INDEX idx_tickets_assigned_person_id ON dbo.tickets (assigned_person_id);
GO

-- ------------------------------------------------------------
-- ticket_events
-- ------------------------------------------------------------
CREATE TABLE dbo.ticket_events (
    id           int IDENTITY(1,1) NOT NULL,
    ticket_id    int               NOT NULL,
    actor_role   nvarchar(20)      NOT NULL,
    actor_id     int               NULL,
    action       nvarchar(40)      NOT NULL,
    from_status  nvarchar(20)      NULL,
    to_status    nvarchar(20)      NULL,
    note         nvarchar(max)     NULL,
    created_at   datetime2(6)      NULL DEFAULT GETDATE(),
    CONSTRAINT PK_ticket_events PRIMARY KEY (id),
    CONSTRAINT FK_ticket_events_tickets_ticket_id FOREIGN KEY (ticket_id) REFERENCES dbo.tickets (id) ON DELETE CASCADE,
    CONSTRAINT CK_ticket_events_actor_role CHECK (actor_role IN (N'normal_user', N'admin_user', N'service_person', N'system'))
);
CREATE INDEX idx_ticket_events_ticket_id ON dbo.ticket_events (ticket_id);
GO

PRINT 'Starting data insertion...';
BEGIN TRANSACTION;
GO

-- ------------------------------------------------------------
-- Inserting into table [dbo].[catalog_disabled_locations] (10 rows)
-- ------------------------------------------------------------
SET IDENTITY_INSERT [dbo].[catalog_disabled_locations] ON;
INSERT INTO [dbo].[catalog_disabled_locations] ([id], [site_area], [location_name], [created_at]) VALUES (1, N'Plant', N'Security Gate', N'2026-05-09 04:58:52');
INSERT INTO [dbo].[catalog_disabled_locations] ([id], [site_area], [location_name], [created_at]) VALUES (2, N'Plant', N'Boiler Section', N'2026-05-11 10:26:08');
INSERT INTO [dbo].[catalog_disabled_locations] ([id], [site_area], [location_name], [created_at]) VALUES (3, N'Plant', N'Control Room', N'2026-05-11 10:26:09');
INSERT INTO [dbo].[catalog_disabled_locations] ([id], [site_area], [location_name], [created_at]) VALUES (4, N'Plant', N'Plant Admin Block', N'2026-05-11 10:26:11');
INSERT INTO [dbo].[catalog_disabled_locations] ([id], [site_area], [location_name], [created_at]) VALUES (5, N'Plant', N'Production Line 1', N'2026-05-11 10:26:12');
INSERT INTO [dbo].[catalog_disabled_locations] ([id], [site_area], [location_name], [created_at]) VALUES (6, N'Plant', N'Raw Material Yard', N'2026-05-11 10:26:13');
INSERT INTO [dbo].[catalog_disabled_locations] ([id], [site_area], [location_name], [created_at]) VALUES (7, N'Plant', N'Workshop Bay', N'2026-05-11 10:26:15');
INSERT INTO [dbo].[catalog_disabled_locations] ([id], [site_area], [location_name], [created_at]) VALUES (8, N'Colony', N'Block A', N'2026-05-11 10:37:50');
INSERT INTO [dbo].[catalog_disabled_locations] ([id], [site_area], [location_name], [created_at]) VALUES (9, N'Colony', N'Block B', N'2026-05-11 10:37:53');
INSERT INTO [dbo].[catalog_disabled_locations] ([id], [site_area], [location_name], [created_at]) VALUES (10, N'Colony', N'Park Area', N'2026-05-11 10:37:59');
SET IDENTITY_INSERT [dbo].[catalog_disabled_locations] OFF;

-- Table [dbo].[catalog_disabled_services] has no rows to insert.

-- ------------------------------------------------------------
-- Inserting into table [dbo].[catalog_locations] (26 rows)
-- ------------------------------------------------------------
SET IDENTITY_INSERT [dbo].[catalog_locations] ON;
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (2, N'Plant', N'Security Main Gate', N'2026-05-11 10:27:18');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (3, N'Plant', N'Security Visitor Room', N'2026-05-11 10:27:33');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (4, N'Plant', N'Security Barrack', N'2026-05-11 10:27:52');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (5, N'Plant', N'Project Office', N'2026-05-11 10:28:48');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (6, N'Plant', N'CR-1 Ground Floor', N'2026-05-11 10:29:03');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (7, N'Plant', N'CR-1 First Floor', N'2026-05-11 10:29:37');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (8, N'Plant', N'CR-1 Second Floor', N'2026-05-11 10:29:51');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (9, N'Plant', N'CR-1 Third Floor', N'2026-05-11 10:30:10');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (10, N'Plant', N'500 TPD - Operation', N'2026-05-11 10:31:17');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (11, N'Plant', N'500 TPD - MMD Workshop', N'2026-05-11 10:32:25');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (12, N'Plant', N'Canteen', N'2026-05-11 10:32:37');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (13, N'Plant', N'RMHS : CR-02', N'2026-05-11 10:33:25');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (14, N'Plant', N'100 TPD - MMD Workshop', N'2026-05-11 10:33:46');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (15, N'Plant', N'100T Weigh Bridge', N'2026-05-11 10:34:20');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (16, N'Plant', N'HEMM', N'2026-05-11 10:34:37');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (17, N'Plant', N'CPP', N'2026-05-11 10:34:43');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (18, N'Colony', N'A1', N'2026-05-11 10:38:10');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (19, N'Colony', N'A2', N'2026-05-11 10:38:15');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (20, N'Colony', N'A3', N'2026-05-11 10:38:20');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (21, N'Colony', N'A4', N'2026-05-11 10:38:24');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (22, N'Colony', N'A5', N'2026-05-11 10:38:29');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (23, N'Colony', N'B1', N'2026-05-11 10:38:33');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (24, N'Colony', N'B2', N'2026-05-11 10:38:39');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (25, N'Colony', N'Canteen', N'2026-05-11 10:38:50');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (26, N'Plant', N'IT Container', N'2026-06-19 10:45:20');
INSERT INTO [dbo].[catalog_locations] ([id], [site_area], [location_name], [created_at]) VALUES (27, N'Plant', N'Two - Wheeler Parking', N'2026-06-30 08:11:28');
SET IDENTITY_INSERT [dbo].[catalog_locations] OFF;

-- ------------------------------------------------------------
-- Inserting into table [dbo].[catalog_services] (40 rows)
-- ------------------------------------------------------------
SET IDENTITY_INSERT [dbo].[catalog_services] ON;
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (1, N'Plant', N'Housekeeping', N'Chair Cleaning', N'2026-05-21 07:23:10', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (3, N'Plant', N'Housekeeping', N'Desk Cleaning', N'2026-05-21 12:14:02', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (4, N'Plant', N'Housekeeping', N'Floor Cleaning', N'2026-05-21 12:14:10', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (5, N'Plant', N'Housekeeping', N'Others', N'2026-05-21 12:14:18', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (6, N'Plant', N'Housekeeping', N'Peripheral Cleaning', N'2026-05-21 12:14:25', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (7, N'Plant', N'Housekeeping', N'Sofa Cleaning', N'2026-05-21 12:14:32', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (8, N'Plant', N'Housekeeping', N'Washroom Cleaning', N'2026-05-21 12:14:41', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (9, N'Plant', N'Plumbing', N'Drain Choke', N'2026-05-21 12:14:59', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (10, N'Plant', N'Plumbing', N'External Plumbing', N'2026-05-21 12:15:08', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (11, N'Plant', N'Plumbing', N'Floor Area', N'2026-05-21 12:15:15', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (12, N'Plant', N'Plumbing', N'Others', N'2026-05-21 12:15:26', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (13, N'Plant', N'Plumbing', N'Tank Cleaning', N'2026-05-21 12:15:34', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (14, N'Plant', N'Plumbing', N'Washroom', N'2026-05-21 12:15:41', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (15, N'Plant', N'Plumbing', N'Water Leakage', N'2026-05-21 12:15:50', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (16, N'Plant', N'Pest Control', N'Bedbug', N'2026-05-21 12:16:07', 24, 24, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (17, N'Plant', N'Pest Control', N'General Pest Control', N'2026-05-21 12:16:16', 24, 24, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (18, N'Plant', N'Pest Control', N'Honeybee Control', N'2026-05-21 12:16:23', 24, 24, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (19, N'Plant', N'Pest Control', N'Insect Control', N'2026-05-21 12:16:30', 24, 24, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (20, N'Plant', N'Pest Control', N'Others', N'2026-05-21 12:16:39', 24, 24, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (21, N'Plant', N'Pest Control', N'Snake Control', N'2026-05-21 12:16:46', 24, 24, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (22, N'Plant', N'Carpenter', N'Door', N'2026-05-21 12:17:14', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (23, N'Plant', N'Carpenter', N'Furniture', N'2026-05-21 12:17:20', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (24, N'Plant', N'Carpenter', N'Others', N'2026-05-21 12:17:30', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (25, N'Plant', N'Carpenter', N'Sliding-Balcony', N'2026-05-21 12:17:37', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (26, N'Plant', N'Carpenter', N'Window', N'2026-05-21 12:17:44', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (27, N'Plant', N'Electrical', N'AC', N'2026-05-21 12:18:15', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (28, N'Plant', N'Electrical', N'Additional Work', N'2026-05-21 12:18:22', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (29, N'Plant', N'Electrical', N'Fan', N'2026-05-21 12:18:29', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (30, N'Plant', N'Electrical', N'Gyser', N'2026-05-21 12:18:37', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (31, N'Plant', N'Electrical', N'Lights', N'2026-05-21 12:18:44', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (32, N'Plant', N'Electrical', N'Others', N'2026-05-21 12:18:50', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (33, N'Plant', N'Electrical', N'Power Failure', N'2026-05-21 12:18:57', 8, 8, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (34, N'Plant', N'Water', N'Drinking Water', N'2026-05-21 12:19:13', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (35, N'Plant', N'Water', N'Flush Water', N'2026-05-21 12:19:20', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (36, N'Plant', N'Water', N'Kitchen Water', N'2026-05-21 12:19:29', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (37, N'Plant', N'Water', N'Others', N'2026-05-21 12:19:37', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (38, N'Plant', N'Water', N'Raw Water', N'2026-05-21 12:19:46', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (40, N'Plant', N'Water', N'STP', N'2026-05-21 12:19:55', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (41, N'Plant', N'Others', N'Others', N'2026-05-21 12:20:07', 4, 4, N'hours');
INSERT INTO [dbo].[catalog_services] ([id], [site_area], [service_type], [service_name], [created_at], [time_limit_hours], [time_limit_value], [time_limit_unit]) VALUES (46, N'Hostel', N'Laundry', N'Laundry Service', N'2026-06-25 06:08:18', 24, 24, N'hours');
SET IDENTITY_INSERT [dbo].[catalog_services] OFF;

-- ------------------------------------------------------------
-- Inserting into table [dbo].[users] (46 rows)
-- ------------------------------------------------------------
SET IDENTITY_INSERT [dbo].[users] ON;
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (1, NULL, N'admin', N'admin@lloyds.in', N'admin123', N'admin_user', N'2026-05-23 09:11:46');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (2, NULL, N'Vivek Derkar', N'vvd@lloyds.in', N'qwert', N'admin_user', N'2026-05-23 09:18:26');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (3, NULL, N'Chinmaya Samal', N'cks@lloyds.in', N'qwert123', N'admin_user', N'2026-05-23 09:19:45');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (4, N'71002125', N'VIVEK DEORAO DERKAR', N'vvd@lloyds.in', N'external-auth', N'normal_user', N'2026-05-23 09:40:56');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (5, N'71005239', N'AdityaPratap Singh Baghel', N'agl@lloyds.in', N'external-auth', N'normal_user', N'2026-05-25 12:02:15');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (6, NULL, N'Shritesh Vinayak Bucche', N'shrb@lloyds.in', N'external-auth', N'normal_user', N'2026-06-17 03:56:14');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (7, N'71002761', N'Ajinkya Pramod Nagture', N'ajn@lloyds.in', N'external-auth', N'normal_user', N'2026-06-17 04:43:49');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (8, NULL, N'Chandan Surendra Jogi', N'csjogi@lloyds.in', N'external-auth', N'normal_user', N'2026-06-17 05:04:10');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (9, NULL, N'Suraj Gulab Rasekar', N'sjj@lloyds.in', N'external-auth', N'normal_user', N'2026-06-17 05:05:03');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (10, NULL, N'Sandipan Bagchi', N'sdb@lloyds.in', N'external-auth', N'normal_user', N'2026-06-17 06:02:23');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (11, NULL, N'Nishant Shankar Bobade', N'onboardingghugus@lloyds.in', N'external-auth', N'normal_user', N'2026-06-17 06:17:20');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (12, NULL, N'Yogesh Burde', N'ybburde@lloyds.in', N'external-auth', N'normal_user', N'2026-06-17 06:21:57');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (13, NULL, N'Vaishnavi Taranath Dhale', N'vtd@lloyds.in', N'external-auth', N'normal_user', N'2026-06-17 06:22:31');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (14, NULL, N'Harshda Gurudev Mogare', N'hgm@lloyds.in', N'external-auth', N'normal_user', N'2026-06-17 06:37:13');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (15, NULL, N'Abhimanyu Swain', N'abhi@lloyds.in', N'external-auth', N'normal_user', N'2026-06-24 06:57:41');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (16, NULL, N'Vasudeva Karukundi', N'vai@lloyds.in', N'external-auth', N'normal_user', N'2026-06-24 09:25:44');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (17, NULL, N'Prashant Bhale', N'pkbhale@lloyds.in', N'external-auth', N'normal_user', N'2026-06-27 11:38:41');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (18, NULL, N'Sagar Urgonda', N'sburgonda@lloyds.in', N'external-auth', N'normal_user', N'2026-06-27 11:49:19');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (19, NULL, N'Abhishek Gohane', N'argohane@lloyds.in', N'external-auth', N'normal_user', N'2026-06-27 12:08:56');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (20, N'71003801', N'Susanta Kumar Mishra', N'sukm@lloyds.in', N'external-auth', N'normal_user', N'2026-06-29 05:23:28');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (21, NULL, N'Amarjeet Choudhury', N'acy@lloyds.in', N'external-auth', N'normal_user', N'2026-07-06 05:09:23');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (22, NULL, N'Mohammad Hasan RizwanulHasan Sheikh', N'mdsh@lloyds.in', N'external-auth', N'normal_user', N'2026-07-06 05:16:55');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (23, NULL, N'Vipin Raikwar', N'vipinraikwar@lloyds.in', N'external-auth', N'normal_user', N'2026-07-06 05:22:46');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (24, NULL, N'Abhijeet Ajay Shrivastava', N'abv@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 11:09:58');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (25, NULL, N'Akansha Purushottam Tumsarkar', N'aatr@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 11:17:35');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (26, NULL, N'Yellapantula GouriSurya Prasad', N'ygsprasad@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 11:18:11');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (27, NULL, N'Tejas Bandu Sontakke', N'tbs@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 11:23:44');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (28, NULL, N'Aditi Gajanan Gohane', N'agn@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 11:28:21');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (29, NULL, N'Tarun Keshwani', N'tjkeshwani@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 11:29:57');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (30, NULL, N'Shradha Mande', N'svmande@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 11:37:22');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (31, NULL, N'Nitin Dattatray More', N'ndo@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 12:00:04');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (32, NULL, N'Jagruti Vinod There', N'jvthere@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 12:01:06');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (33, NULL, N'Irshad Sheikh', N'irshad@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 12:07:39');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (34, NULL, N'Ganesh Sahu', N'grsahu@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 12:08:51');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (35, NULL, N'Noman Mustaque Khan', N'nmkhan@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 12:13:04');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (36, NULL, N'Praveen Singh', N'pksingh@lloyds.in', N'external-auth', N'normal_user', N'2026-07-07 12:23:49');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (37, NULL, N'Tejaswini Deorao Derkar', N'ndd@lloyds.in', N'external-auth', N'normal_user', N'2026-07-08 03:49:13');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (38, NULL, N'Monu Vaidya', N'mkvaidya@lloyds.in', N'external-auth', N'normal_user', N'2026-07-08 04:38:17');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (39, NULL, N'Rajesh Kumar', N'rur@lloyds.in', N'external-auth', N'normal_user', N'2026-07-10 11:03:32');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (40, NULL, N'Raju Labhane', N'rjlabhane@lloyds.in', N'external-auth', N'normal_user', N'2026-07-11 07:17:44');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (41, NULL, N'Rehan Firoj Sheikh', N'rfs@lloyds.in', N'external-auth', N'normal_user', N'2026-07-11 11:03:50');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (42, NULL, N'Abhisekkumar Tiwari', N'abti@lloyds.in', N'external-auth', N'normal_user', N'2026-07-13 09:02:09');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (43, NULL, N'Prakash Khamankar', N'pmkhamankar@lloyds.in', N'external-auth', N'normal_user', N'2026-07-14 04:09:34');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (44, NULL, N'Nitin Bandupant Rasekar', N'nbr@lloyds.in', N'external-auth', N'normal_user', N'2026-07-14 11:37:19');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (45, N'71004275', N'Manisha Ganpatrao Thakre', N'mat@lloyds.in', N'external-auth', N'normal_user', N'2026-07-18 04:54:59');
INSERT INTO [dbo].[users] ([id], [external_employee_id], [full_name], [email], [password], [role], [created_at]) VALUES (46, N'2002240', N'Akshay Thete', N'asthete@lloyds.in', N'external-auth', N'normal_user', N'2026-07-18 07:33:20');
SET IDENTITY_INSERT [dbo].[users] OFF;

-- ------------------------------------------------------------
-- Inserting into table [dbo].[service_people] (21 rows)
-- ------------------------------------------------------------
SET IDENTITY_INSERT [dbo].[service_people] ON;
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (7, N'FFS Site Incharge', N'asranjangaon@ffservices.co.in', N'service123', N'Plant', N'Housekeeping', 1, N'2026-05-23 10:35:30', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (8, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Colony', N'All Services', 1, N'2026-06-25 05:24:23', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (9, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Guesthouse', N'Housekeeping', 1, N'2026-06-25 05:26:54', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (10, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Colony', N'Housekeeping', 1, N'2026-06-25 05:28:28', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (11, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Colony', N'Plumbing', 1, N'2026-06-25 05:29:50', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (12, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Colony', N'Pest Control', 1, N'2026-06-25 05:33:37', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (13, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Colony', N'Carpenter', 1, N'2026-06-25 05:35:30', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (14, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Colony', N'Electrical', 1, N'2026-06-25 05:37:02', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (15, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Colony', N'Water', 1, N'2026-06-25 05:38:24', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (16, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Colony', N'Others', 1, N'2026-06-25 05:40:56', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (17, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Hostel', N'All Services', 1, N'2026-06-25 05:43:28', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (18, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Hostel', N'Housekeeping', 1, N'2026-06-25 05:44:21', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (19, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Hostel', N'Plumbing', 1, N'2026-06-25 05:45:33', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (20, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Hostel', N'Pest Control', 1, N'2026-06-25 05:46:56', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (21, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Hostel', N'Carpenter', 1, N'2026-06-25 05:47:45', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (22, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Hostel', N'Electrical', 1, N'2026-06-25 05:48:44', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (23, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Plant', N'Electrical', 1, N'2026-06-25 05:59:33', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (24, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Hostel', N'Water', 1, N'2026-06-25 06:04:29', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (25, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Plant', N'Others', 1, N'2026-06-25 06:06:01', NULL, NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (26, N'Nikhil Nagpurkar', N'nikhil.nagpurkar@smc-india.com', N'service123', N'Hostel', N'Laundry', 1, N'2026-06-25 06:09:31', N'Laundry Service', NULL);
INSERT INTO [dbo].[service_people] ([id], [full_name], [email], [password], [site_area], [service_type], [active], [created_at], [service_name], [location_name]) VALUES (27, N'SRIKANT WAGHMARE', N'swwaghmare@lloyds.in', N'275276', N'Plant', N'Electrical', 1, N'2026-06-30 04:48:33', NULL, NULL);
SET IDENTITY_INSERT [dbo].[service_people] OFF;

-- ------------------------------------------------------------
-- Inserting into table [dbo].[tickets] (10 rows)
-- ------------------------------------------------------------
SET IDENTITY_INSERT [dbo].[tickets] ON;
INSERT INTO [dbo].[tickets] ([id], [ticket_number], [user_id], [site_area], [service_type], [service_name], [location_name], [remarks], [status], [admin_remark], [pending_service_status], [pending_service_remark], [pending_service_updated_at], [created_at], [updated_at], [assigned_person_id], [reopen_count], [escalation_level], [sla_limit_hours], [sla_due_at], [sla_limit_minutes]) VALUES (1, N'PLA-20260523-00001', 4, N'Plant', N'Housekeeping', N'Chair Cleaning', N'CR-1 Third Floor', N'chair is dusty.', N'Resolved', N'resolved', NULL, NULL, NULL, N'2026-05-23 04:36:29', N'2026-06-18 03:45:31', NULL, 0, 3, 1, N'2026-05-23 10:08:30', 2);
INSERT INTO [dbo].[tickets] ([id], [ticket_number], [user_id], [site_area], [service_type], [service_name], [location_name], [remarks], [status], [admin_remark], [pending_service_status], [pending_service_remark], [pending_service_updated_at], [created_at], [updated_at], [assigned_person_id], [reopen_count], [escalation_level], [sla_limit_hours], [sla_due_at], [sla_limit_minutes]) VALUES (2, N'PLA-20260617-00002', 8, N'Plant', N'Others', N'Others', N'CR-1 Third Floor', N'One AC is not working in 3rd floor.', N'Resolved', NULL, NULL, NULL, NULL, N'2026-06-17 05:06:53', N'2026-06-18 03:44:59', NULL, 0, 3, 4, N'2026-06-17 14:36:54', 240);
INSERT INTO [dbo].[tickets] ([id], [ticket_number], [user_id], [site_area], [service_type], [service_name], [location_name], [remarks], [status], [admin_remark], [pending_service_status], [pending_service_remark], [pending_service_updated_at], [created_at], [updated_at], [assigned_person_id], [reopen_count], [escalation_level], [sla_limit_hours], [sla_due_at], [sla_limit_minutes]) VALUES (3, N'PLA-20260617-00003', 14, N'Plant', N'Plumbing', N'Washroom', N'CR-1 Third Floor', N'WASHROOM FLUSH IS NOT WORKING PROPERLY', N'Resolved', N'Issue resolved', NULL, NULL, NULL, N'2026-06-17 06:42:09', N'2026-06-18 03:37:15', NULL, 0, 2, 8, N'2026-06-17 20:12:09', 480);
INSERT INTO [dbo].[tickets] ([id], [ticket_number], [user_id], [site_area], [service_type], [service_name], [location_name], [remarks], [status], [admin_remark], [pending_service_status], [pending_service_remark], [pending_service_updated_at], [created_at], [updated_at], [assigned_person_id], [reopen_count], [escalation_level], [sla_limit_hours], [sla_due_at], [sla_limit_minutes]) VALUES (4, N'PLA-20260619-00004', 4, N'Plant', N'Water', N'Drinking Water', N'IT Container', N'Water Quality is bad', N'Resolved', NULL, NULL, NULL, NULL, N'2026-06-19 10:47:54', N'2026-06-19 10:50:45', NULL, 0, 0, 4, N'2026-06-19 20:17:54', 240);
INSERT INTO [dbo].[tickets] ([id], [ticket_number], [user_id], [site_area], [service_type], [service_name], [location_name], [remarks], [status], [admin_remark], [pending_service_status], [pending_service_remark], [pending_service_updated_at], [created_at], [updated_at], [assigned_person_id], [reopen_count], [escalation_level], [sla_limit_hours], [sla_due_at], [sla_limit_minutes]) VALUES (5, N'COL-20260620-00005', 12, N'Colony', N'Plumbing', N'Floor Area', N'A3', N'Water tank leakage: continuous flow of water from the water tank. Qtr. No. 2208, Mr. Yogesh Burde.', N'Resolved', N'Issue resolved', NULL, NULL, NULL, N'2026-06-20 04:39:37', N'2026-06-25 05:20:14', NULL, 0, 0, 0, NULL, 0);
INSERT INTO [dbo].[tickets] ([id], [ticket_number], [user_id], [site_area], [service_type], [service_name], [location_name], [remarks], [status], [admin_remark], [pending_service_status], [pending_service_remark], [pending_service_updated_at], [created_at], [updated_at], [assigned_person_id], [reopen_count], [escalation_level], [sla_limit_hours], [sla_due_at], [sla_limit_minutes]) VALUES (6, N'PLA-20260622-00006', 9, N'Plant', N'Others', N'Others', N'CR-1 Third Floor', N'The AC unit is leaking water. Kindly check and resolve the issue as soon as possible.', N'Resolved', N'Resolved', NULL, NULL, NULL, N'2026-06-22 08:02:24', N'2026-06-25 05:19:38', NULL, 0, 3, 4, N'2026-06-22 17:32:24', 240);
INSERT INTO [dbo].[tickets] ([id], [ticket_number], [user_id], [site_area], [service_type], [service_name], [location_name], [remarks], [status], [admin_remark], [pending_service_status], [pending_service_remark], [pending_service_updated_at], [created_at], [updated_at], [assigned_person_id], [reopen_count], [escalation_level], [sla_limit_hours], [sla_due_at], [sla_limit_minutes]) VALUES (7, N'PLA-20260627-00007', 18, N'Plant', N'Housekeeping', N'Others', N'CR-1 Third Floor', N'AC not working from last 2 months . I discuss issue with electrical department & Ir Department but issue not resloved yet.', N'Open', NULL, NULL, NULL, NULL, N'2026-06-27 11:55:00', N'2026-06-27 23:55:10', NULL, 0, 3, 4, N'2026-06-27 21:25:00', 240);
INSERT INTO [dbo].[tickets] ([id], [ticket_number], [user_id], [site_area], [service_type], [service_name], [location_name], [remarks], [status], [admin_remark], [pending_service_status], [pending_service_remark], [pending_service_updated_at], [created_at], [updated_at], [assigned_person_id], [reopen_count], [escalation_level], [sla_limit_hours], [sla_due_at], [sla_limit_minutes]) VALUES (8, N'PLA-20260629-00008', 20, N'Plant', N'Electrical', N'AC', N'CR-1 Third Floor', N'My AC is not working. Please check', N'Open', NULL, N'Not Resolved', N'PSB card not available right now, take some time to resolve.', N'2026-06-30 05:51:39', N'2026-06-29 05:24:29', N'2026-06-30 05:51:39', 27, 0, 3, 8, N'2026-06-29 18:54:29', 480);
INSERT INTO [dbo].[tickets] ([id], [ticket_number], [user_id], [site_area], [service_type], [service_name], [location_name], [remarks], [status], [admin_remark], [pending_service_status], [pending_service_remark], [pending_service_updated_at], [created_at], [updated_at], [assigned_person_id], [reopen_count], [escalation_level], [sla_limit_hours], [sla_due_at], [sla_limit_minutes]) VALUES (9, N'PLA-20260714-00009', 44, N'Plant', N'Electrical', N'Fan', N'Project Office', N'At Project Container Office Container no.14. A fan in the container is without a switch, So Please provide.', N'Open', NULL, NULL, NULL, NULL, N'2026-07-14 11:41:27', N'2026-07-15 11:42:02', NULL, 0, 3, 8, N'2026-07-15 01:11:28', 480);
INSERT INTO [dbo].[tickets] ([id], [ticket_number], [user_id], [site_area], [service_type], [service_name], [location_name], [remarks], [status], [admin_remark], [pending_service_status], [pending_service_remark], [pending_service_updated_at], [created_at], [updated_at], [assigned_person_id], [reopen_count], [escalation_level], [sla_limit_hours], [sla_due_at], [sla_limit_minutes]) VALUES (10, N'PLA-20260718-00010', 45, N'Plant', N'Others', N'Others', N'IT Container', N'Dear Sir,
We kindly request you to provided cups (12) and bottle (6) for our department at the earliest.', N'Open', NULL, NULL, NULL, NULL, N'2026-07-18 04:56:40', N'2026-07-18 16:57:23', NULL, 0, 3, 4, N'2026-07-18 14:26:40', 240);
SET IDENTITY_INSERT [dbo].[tickets] OFF;

-- ------------------------------------------------------------
-- Inserting into table [dbo].[ticket_events] (42 rows)
-- ------------------------------------------------------------
SET IDENTITY_INSERT [dbo].[ticket_events] ON;
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (1, 1, N'normal_user', 4, N'CREATED', NULL, N'Open', N'chair is dusty.', N'2026-05-23 04:36:29');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (2, 1, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 1.', N'2026-05-23 04:39:18');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (3, 1, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 2.', N'2026-05-23 04:41:18');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (4, 1, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 3.', N'2026-05-23 04:43:18');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (5, 2, N'normal_user', 8, N'CREATED', NULL, N'Open', N'One AC is not working in 3rd floor.', N'2026-06-17 05:06:53');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (6, 3, N'normal_user', 14, N'CREATED', NULL, N'Open', N'WASHROOM FLUSH IS NOT WORKING PROPERLY', N'2026-06-17 06:42:09');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (7, 2, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 1.', N'2026-06-17 09:07:10');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (8, 2, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 2.', N'2026-06-17 13:07:15');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (9, 3, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 1.', N'2026-06-17 14:42:16');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (10, 2, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 3.', N'2026-06-17 17:07:19');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (11, 3, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 2.', N'2026-06-17 22:42:24');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (12, 3, N'admin_user', 3, N'STATUS_CHANGED', N'Open', N'Resolved', N'Issue resolved', N'2026-06-18 03:37:15');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (13, 2, N'admin_user', 3, N'STATUS_CHANGED', N'Open', N'Resolved', NULL, N'2026-06-18 03:44:59');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (14, 1, N'admin_user', 3, N'STATUS_CHANGED', N'Open', N'Resolved', N'resolved', N'2026-06-18 03:45:31');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (15, 4, N'normal_user', 4, N'CREATED', NULL, N'Open', N'Water Quality is bad', N'2026-06-19 10:47:54');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (16, 4, N'admin_user', 2, N'STATUS_CHANGED', N'Open', N'Hold', NULL, N'2026-06-19 10:49:38');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (17, 4, N'admin_user', 2, N'STATUS_CHANGED', N'Hold', N'Resolved', NULL, N'2026-06-19 10:50:45');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (18, 5, N'normal_user', 12, N'CREATED', NULL, N'Open', N'Water tank leakage: continuous flow of water from the water tank. Qtr. No. 2208, Mr. Yogesh Burde.', N'2026-06-20 04:39:38');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (19, 6, N'normal_user', 9, N'CREATED', NULL, N'Open', N'The AC unit is leaking water. Kindly check and resolve the issue as soon as possible.', N'2026-06-22 08:02:24');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (20, 6, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 1.', N'2026-06-22 12:02:34');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (21, 6, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 2.', N'2026-06-22 16:02:40');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (22, 6, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 3.', N'2026-06-22 20:02:45');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (23, 6, N'admin_user', 3, N'STATUS_CHANGED', N'Open', N'Resolved', N'Resolved', N'2026-06-25 05:19:38');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (24, 5, N'admin_user', 3, N'STATUS_CHANGED', N'Open', N'Resolved', N'Issue resolved', N'2026-06-25 05:20:14');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (25, 7, N'normal_user', 18, N'CREATED', NULL, N'Open', N'AC not working from last 2 months . I discuss issue with electrical department & Ir Department but issue not resloved yet.', N'2026-06-27 11:55:00');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (26, 7, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 1.', N'2026-06-27 15:55:07');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (27, 7, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 2.', N'2026-06-27 19:55:09');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (28, 7, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 3.', N'2026-06-27 23:55:10');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (29, 8, N'normal_user', 20, N'CREATED', NULL, N'Open', N'My AC is not working. Please check', N'2026-06-29 05:24:29');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (30, 8, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 1.', N'2026-06-29 13:24:33');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (31, 8, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 2.', N'2026-06-29 21:24:34');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (32, 8, N'admin_user', 3, N'ASSIGNED', N'Open', N'Open', N'Assigned to SRIKANT WAGHMARE (swwaghmare@lloyds.in)', N'2026-06-30 04:49:05');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (33, 8, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 3.', N'2026-06-30 05:24:58');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (34, 8, N'service_person', 27, N'SERVICE_STATUS_REQUESTED', N'Open', N'Not Resolved', N'PSB card not available right now, take some time to resolve.', N'2026-06-30 05:51:39');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (35, 9, N'normal_user', 44, N'CREATED', NULL, N'Open', N'At Project Container Office Container no.14. A fan in the container is without a switch, So Please provide.', N'2026-07-14 11:41:27');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (36, 9, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 1.', N'2026-07-14 19:41:50');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (37, 9, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 2.', N'2026-07-15 03:41:52');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (38, 9, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 3.', N'2026-07-15 11:42:02');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (39, 10, N'normal_user', 45, N'CREATED', NULL, N'Open', N'Dear Sir,
We kindly request you to provided cups (12) and bottle (6) for our department at the earliest.', N'2026-07-18 04:56:40');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (40, 10, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 1.', N'2026-07-18 08:57:23');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (41, 10, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 2.', N'2026-07-18 12:57:23');
INSERT INTO [dbo].[ticket_events] ([id], [ticket_id], [actor_role], [actor_id], [action], [from_status], [to_status], [note], [created_at]) VALUES (42, 10, N'system', NULL, N'AUTO_ESCALATED', N'Open', N'Open', N'Automatic escalation triggered after SLA breach. Level 3.', N'2026-07-18 16:57:23');
SET IDENTITY_INSERT [dbo].[ticket_events] OFF;

COMMIT TRANSACTION;
GO

PRINT 'Data insertion completed successfully.';
GO
