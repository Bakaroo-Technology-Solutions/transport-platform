CREATE TABLE IF NOT EXISTS rbac_migration_preflight (
    check_key VARCHAR(64) NOT NULL,
    source_count BIGINT NOT NULL,
    target_count BIGINT NOT NULL,
    check_status VARCHAR(16) NOT NULL,
    detail VARCHAR(300) NOT NULL,
    checked_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_rbac_migration_preflight PRIMARY KEY (check_key)
);

CREATE UNIQUE INDEX uk_app_users_id_tenant ON app_users (id, tenant_id);

CREATE TABLE IF NOT EXISTS permissions (
    permission_key VARCHAR(120) NOT NULL,
    domain_key VARCHAR(64) NOT NULL,
    operation_key VARCHAR(64) NOT NULL,
    description VARCHAR(500) NOT NULL,
    sensitivity_codes VARCHAR(160) NOT NULL DEFAULT 'STANDARD',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_permissions PRIMARY KEY (permission_key)
);

CREATE TABLE IF NOT EXISTS roles (
    id BIGINT NOT NULL AUTO_INCREMENT,
    role_key VARCHAR(160) NOT NULL,
    template_key VARCHAR(64) NULL,
    tenant_id VARCHAR(36) NULL,
    scope_type VARCHAR(16) NOT NULL,
    display_name VARCHAR(120) NOT NULL,
    description VARCHAR(500) NOT NULL,
    system_role BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    assignable BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT NOT NULL DEFAULT 0,
    created_by VARCHAR(100) NOT NULL,
    created_at DATETIME(6) NOT NULL,
    updated_by VARCHAR(100) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_roles PRIMARY KEY (id),
    CONSTRAINT uk_roles_role_key UNIQUE (role_key),
    CONSTRAINT uk_roles_tenant_template UNIQUE (tenant_id, template_key),
    CONSTRAINT uk_roles_tenant_display_name UNIQUE (tenant_id, display_name),
    CONSTRAINT uk_roles_id_scope UNIQUE (id, scope_type),
    CONSTRAINT uk_roles_id_scope_tenant UNIQUE (id, scope_type, tenant_id),
    CONSTRAINT fk_roles_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT ck_roles_scope CHECK (
        (scope_type = 'PLATFORM' AND tenant_id IS NULL)
        OR (scope_type = 'TENANT' AND tenant_id IS NOT NULL)
    ),
    CONSTRAINT ck_roles_custom_scope CHECK (system_role OR scope_type = 'TENANT')
);

CREATE INDEX idx_roles_tenant_active ON roles (tenant_id, active, assignable);
CREATE INDEX idx_roles_template_scope ON roles (template_key, scope_type, tenant_id);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id BIGINT NOT NULL,
    permission_key VARCHAR(120) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT pk_role_permissions PRIMARY KEY (role_id, permission_key),
    CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id),
    CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_key) REFERENCES permissions(permission_key)
);

CREATE INDEX idx_role_permissions_permission ON role_permissions (permission_key, role_id);

CREATE TABLE IF NOT EXISTS user_role_assignments (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    role_id BIGINT NOT NULL,
    tenant_id VARCHAR(36) NULL,
    scope_type VARCHAR(16) NOT NULL,
    assignment_status VARCHAR(16) NOT NULL,
    reason_code VARCHAR(40) NOT NULL,
    reason_text VARCHAR(500) NULL,
    assigned_by_user_id BIGINT NULL,
    assigned_at DATETIME(6) NOT NULL,
    revoked_by_user_id BIGINT NULL,
    revoked_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_user_role_assignments PRIMARY KEY (id),
    CONSTRAINT uk_user_role_assignments_user_role UNIQUE (user_id, role_id),
    CONSTRAINT fk_user_role_assignments_user FOREIGN KEY (user_id) REFERENCES app_users(id),
    CONSTRAINT fk_user_role_assignments_user_tenant FOREIGN KEY (user_id, tenant_id)
        REFERENCES app_users(id, tenant_id),
    CONSTRAINT fk_user_role_assignments_role FOREIGN KEY (role_id) REFERENCES roles(id),
    CONSTRAINT fk_user_role_assignments_role_scope FOREIGN KEY (role_id, scope_type) REFERENCES roles(id, scope_type),
    CONSTRAINT fk_user_role_assignments_role_tenant FOREIGN KEY (role_id, scope_type, tenant_id)
        REFERENCES roles(id, scope_type, tenant_id),
    CONSTRAINT fk_user_role_assignments_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT fk_user_role_assignments_assigned_by FOREIGN KEY (assigned_by_user_id) REFERENCES app_users(id),
    CONSTRAINT fk_user_role_assignments_revoked_by FOREIGN KEY (revoked_by_user_id) REFERENCES app_users(id),
    CONSTRAINT ck_user_role_assignments_scope CHECK (
        (scope_type = 'PLATFORM' AND tenant_id IS NULL)
        OR (scope_type = 'TENANT' AND tenant_id IS NOT NULL)
    ),
    CONSTRAINT ck_user_role_assignments_status CHECK (assignment_status IN ('ACTIVE', 'INACTIVE'))
);

CREATE INDEX idx_user_role_assignments_tenant_user ON user_role_assignments (tenant_id, user_id, assignment_status);
CREATE INDEX idx_user_role_assignments_role_status ON user_role_assignments (role_id, assignment_status);

CREATE TABLE IF NOT EXISTS role_assignment_requests (
    id BIGINT NOT NULL AUTO_INCREMENT,
    request_key VARCHAR(160) NOT NULL,
    tenant_id VARCHAR(36) NULL,
    scope_type VARCHAR(16) NOT NULL,
    role_id BIGINT NOT NULL,
    target_user_id BIGINT NOT NULL,
    requester_user_id BIGINT NOT NULL,
    reviewer_user_id BIGINT NULL,
    requested_action VARCHAR(16) NOT NULL,
    request_status VARCHAR(16) NOT NULL,
    reason_code VARCHAR(40) NOT NULL,
    reason_text VARCHAR(500) NULL,
    expected_role_version BIGINT NOT NULL,
    expected_target_security_version BIGINT NOT NULL,
    decision_reason VARCHAR(500) NULL,
    requested_at DATETIME(6) NOT NULL,
    reviewed_at DATETIME(6) NULL,
    updated_at DATETIME(6) NOT NULL,
    pending_key VARCHAR(200) NULL,
    CONSTRAINT pk_role_assignment_requests PRIMARY KEY (id),
    CONSTRAINT uk_role_assignment_requests_request_key UNIQUE (request_key),
    CONSTRAINT uk_role_assignment_requests_pending_key UNIQUE (pending_key),
    CONSTRAINT fk_role_assignment_requests_role FOREIGN KEY (role_id) REFERENCES roles(id),
    CONSTRAINT fk_role_assignment_requests_role_scope FOREIGN KEY (role_id, scope_type) REFERENCES roles(id, scope_type),
    CONSTRAINT fk_role_assignment_requests_role_tenant FOREIGN KEY (role_id, scope_type, tenant_id)
        REFERENCES roles(id, scope_type, tenant_id),
    CONSTRAINT fk_role_assignment_requests_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT fk_role_assignment_requests_target FOREIGN KEY (target_user_id) REFERENCES app_users(id),
    CONSTRAINT fk_role_assignment_requests_requester FOREIGN KEY (requester_user_id) REFERENCES app_users(id),
    CONSTRAINT fk_role_assignment_requests_reviewer FOREIGN KEY (reviewer_user_id) REFERENCES app_users(id),
    CONSTRAINT ck_role_assignment_requests_scope CHECK (
        (scope_type = 'PLATFORM' AND tenant_id IS NULL)
        OR (scope_type = 'TENANT' AND tenant_id IS NOT NULL)
    ),
    CONSTRAINT ck_role_assignment_requests_action CHECK (requested_action IN ('ASSIGN', 'REVOKE')),
    CONSTRAINT ck_role_assignment_requests_status CHECK (request_status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'))
);

CREATE INDEX idx_role_assignment_requests_scope_status ON role_assignment_requests (tenant_id, request_status, requested_at);
CREATE INDEX idx_role_assignment_requests_target ON role_assignment_requests (target_user_id, request_status);

CREATE TABLE IF NOT EXISTS role_assignment_audit_history (
    id BIGINT NOT NULL AUTO_INCREMENT,
    source_key VARCHAR(160) NULL,
    tenant_id VARCHAR(36) NULL,
    scope_type VARCHAR(16) NOT NULL,
    role_id BIGINT NOT NULL,
    target_user_id BIGINT NULL,
    actor_user_id BIGINT NULL,
    request_id BIGINT NULL,
    event_type VARCHAR(24) NOT NULL,
    previous_status VARCHAR(16) NULL,
    resulting_status VARCHAR(16) NULL,
    reason_code VARCHAR(40) NOT NULL,
    reason_text VARCHAR(500) NULL,
    created_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_role_assignment_audit_history PRIMARY KEY (id),
    CONSTRAINT uk_role_assignment_audit_source UNIQUE (source_key),
    CONSTRAINT fk_role_assignment_audit_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
    CONSTRAINT fk_role_assignment_audit_role FOREIGN KEY (role_id) REFERENCES roles(id),
    CONSTRAINT fk_role_assignment_audit_role_scope FOREIGN KEY (role_id, scope_type) REFERENCES roles(id, scope_type),
    CONSTRAINT fk_role_assignment_audit_user FOREIGN KEY (target_user_id) REFERENCES app_users(id),
    CONSTRAINT fk_role_assignment_audit_actor FOREIGN KEY (actor_user_id) REFERENCES app_users(id),
    CONSTRAINT fk_role_assignment_audit_request FOREIGN KEY (request_id) REFERENCES role_assignment_requests(id),
    CONSTRAINT ck_role_assignment_audit_scope CHECK (
        (scope_type = 'PLATFORM' AND tenant_id IS NULL)
        OR (scope_type = 'TENANT' AND tenant_id IS NOT NULL)
    )
);

CREATE INDEX idx_role_assignment_audit_target_time ON role_assignment_audit_history (target_user_id, created_at);
CREATE INDEX idx_role_assignment_audit_tenant_time ON role_assignment_audit_history (tenant_id, created_at);

INSERT IGNORE INTO roles (
    role_key, template_key, tenant_id, scope_type, display_name, description,
    system_role, active, assignable, version, created_by, created_at, updated_by, updated_at
)
VALUES (
    'platform:ROLE_PLATFORM_ADMIN', 'ROLE_PLATFORM_ADMIN', NULL, 'PLATFORM',
    'Platform Admin', 'Platform-scoped system role template.', TRUE, TRUE, TRUE, 0,
    'RBAC_MIGRATION', CURRENT_TIMESTAMP(6), 'RBAC_MIGRATION', CURRENT_TIMESTAMP(6)
);

INSERT IGNORE INTO roles (
    role_key, template_key, tenant_id, scope_type, display_name, description,
    system_role, active, assignable, version, created_by, created_at, updated_by, updated_at
)
SELECT CONCAT('tenant:', t.id, ':', templates.template_key),
       templates.template_key,
       t.id,
       'TENANT',
       templates.display_name,
       templates.description,
       TRUE,
       TRUE,
       TRUE,
       0,
       'RBAC_MIGRATION',
       CURRENT_TIMESTAMP(6),
       'RBAC_MIGRATION',
       CURRENT_TIMESTAMP(6)
FROM tenants t
CROSS JOIN (
    SELECT 'ROLE_TENANT_ADMIN' AS template_key, 'Company Admin' AS display_name,
           'Tenant-scoped system role template.' AS description
    UNION ALL SELECT 'ROLE_DISPATCHER', 'Dispatcher', 'Tenant-scoped system role template.'
    UNION ALL SELECT 'ROLE_BILLING_ADMIN', 'Billing Admin', 'Tenant-scoped system role template.'
    UNION ALL SELECT 'ROLE_COMPLIANCE_ADMIN', 'Compliance Admin', 'Tenant-scoped system role template.'
) templates;

INSERT IGNORE INTO user_role_assignments (
    user_id, role_id, tenant_id, scope_type, assignment_status, reason_code,
    assigned_by_user_id, assigned_at, created_at, updated_at
)
SELECT u.id, r.id, NULL, 'PLATFORM', 'ACTIVE', 'MIGRATED_LEGACY',
       NULL, CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6)
FROM app_users u
JOIN user_roles legacy ON legacy.user_id = u.id AND legacy.role_name = 'ROLE_PLATFORM_ADMIN'
JOIN roles r ON r.role_key = 'platform:ROLE_PLATFORM_ADMIN'
WHERE u.tenant_id IS NULL;

INSERT IGNORE INTO user_role_assignments (
    user_id, role_id, tenant_id, scope_type, assignment_status, reason_code,
    assigned_by_user_id, assigned_at, created_at, updated_at
)
SELECT u.id, r.id, u.tenant_id, 'TENANT', 'ACTIVE', 'MIGRATED_LEGACY',
       NULL, CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6), CURRENT_TIMESTAMP(6)
FROM app_users u
JOIN user_roles legacy ON legacy.user_id = u.id
JOIN roles r ON r.tenant_id = u.tenant_id AND r.template_key = legacy.role_name AND r.scope_type = 'TENANT'
WHERE u.tenant_id IS NOT NULL
  AND legacy.role_name IN ('ROLE_TENANT_ADMIN', 'ROLE_DISPATCHER', 'ROLE_BILLING_ADMIN', 'ROLE_COMPLIANCE_ADMIN');

INSERT IGNORE INTO role_assignment_audit_history (
    source_key, tenant_id, scope_type, role_id, target_user_id, actor_user_id, event_type,
    previous_status, resulting_status, reason_code, reason_text, created_at
)
SELECT CONCAT('v34-migrated-assignment:', a.user_id, ':', a.role_id),
       a.tenant_id, a.scope_type, a.role_id, a.user_id, NULL, 'MIGRATED',
       NULL, a.assignment_status, 'MIGRATED_LEGACY',
       'Imported from the existing user_roles assignment.', CURRENT_TIMESTAMP(6)
FROM user_role_assignments a
WHERE a.reason_code = 'MIGRATED_LEGACY';

INSERT INTO rbac_migration_preflight (check_key, source_count, target_count, check_status, detail, checked_at)
SELECT 'LEGACY_STAFF_ASSIGNMENTS',
       (SELECT COUNT(*)
          FROM user_roles legacy
          JOIN app_users u ON u.id = legacy.user_id
         WHERE (legacy.role_name = 'ROLE_PLATFORM_ADMIN' AND u.tenant_id IS NULL)
            OR (legacy.role_name IN ('ROLE_TENANT_ADMIN', 'ROLE_DISPATCHER', 'ROLE_BILLING_ADMIN', 'ROLE_COMPLIANCE_ADMIN')
                AND u.tenant_id IS NOT NULL)),
       (SELECT COUNT(*)
          FROM user_roles legacy
          JOIN app_users u ON u.id = legacy.user_id
          JOIN roles r ON r.template_key = legacy.role_name
                     AND r.scope_type = CASE WHEN u.tenant_id IS NULL THEN 'PLATFORM' ELSE 'TENANT' END
                     AND ((u.tenant_id IS NULL AND r.tenant_id IS NULL) OR r.tenant_id = u.tenant_id)
          JOIN user_role_assignments a ON a.user_id = u.id AND a.role_id = r.id
                                       AND a.assignment_status = 'ACTIVE'
         WHERE (legacy.role_name = 'ROLE_PLATFORM_ADMIN' AND u.tenant_id IS NULL)
            OR (legacy.role_name IN ('ROLE_TENANT_ADMIN', 'ROLE_DISPATCHER', 'ROLE_BILLING_ADMIN', 'ROLE_COMPLIANCE_ADMIN')
                AND u.tenant_id IS NOT NULL)),
       CASE
           WHEN (SELECT COUNT(*)
                   FROM user_roles legacy
                   JOIN app_users u ON u.id = legacy.user_id
                  WHERE (legacy.role_name = 'ROLE_PLATFORM_ADMIN' AND u.tenant_id IS NULL)
                     OR (legacy.role_name IN ('ROLE_TENANT_ADMIN', 'ROLE_DISPATCHER', 'ROLE_BILLING_ADMIN', 'ROLE_COMPLIANCE_ADMIN')
                         AND u.tenant_id IS NOT NULL))
              = (SELECT COUNT(*)
                   FROM user_roles legacy
                   JOIN app_users u ON u.id = legacy.user_id
                   JOIN roles r ON r.template_key = legacy.role_name
                              AND r.scope_type = CASE WHEN u.tenant_id IS NULL THEN 'PLATFORM' ELSE 'TENANT' END
                              AND ((u.tenant_id IS NULL AND r.tenant_id IS NULL) OR r.tenant_id = u.tenant_id)
                   JOIN user_role_assignments a ON a.user_id = u.id AND a.role_id = r.id
                                                AND a.assignment_status = 'ACTIVE'
                  WHERE (legacy.role_name = 'ROLE_PLATFORM_ADMIN' AND u.tenant_id IS NULL)
                     OR (legacy.role_name IN ('ROLE_TENANT_ADMIN', 'ROLE_DISPATCHER', 'ROLE_BILLING_ADMIN', 'ROLE_COMPLIANCE_ADMIN')
                         AND u.tenant_id IS NOT NULL))
           THEN 'PASS' ELSE 'FAIL'
       END,
       'Every eligible legacy staff assignment must have one matching active RBAC assignment.',
       CURRENT_TIMESTAMP(6)
ON DUPLICATE KEY UPDATE source_count = VALUES(source_count), target_count = VALUES(target_count),
                        check_status = VALUES(check_status), detail = VALUES(detail), checked_at = VALUES(checked_at);

INSERT INTO rbac_migration_preflight (check_key, source_count, target_count, check_status, detail, checked_at)
SELECT 'LEGACY_STAFF_SCOPE_VALID',
       (SELECT COUNT(*)
          FROM user_roles legacy
          JOIN app_users u ON u.id = legacy.user_id
         WHERE (legacy.role_name = 'ROLE_PLATFORM_ADMIN' AND u.tenant_id IS NOT NULL)
            OR (legacy.role_name IN ('ROLE_TENANT_ADMIN', 'ROLE_DISPATCHER', 'ROLE_BILLING_ADMIN', 'ROLE_COMPLIANCE_ADMIN')
                AND u.tenant_id IS NULL)),
       0,
       CASE WHEN (SELECT COUNT(*)
                    FROM user_roles legacy
                    JOIN app_users u ON u.id = legacy.user_id
                   WHERE (legacy.role_name = 'ROLE_PLATFORM_ADMIN' AND u.tenant_id IS NOT NULL)
                      OR (legacy.role_name IN ('ROLE_TENANT_ADMIN', 'ROLE_DISPATCHER', 'ROLE_BILLING_ADMIN', 'ROLE_COMPLIANCE_ADMIN')
                          AND u.tenant_id IS NULL)) = 0
            THEN 'PASS' ELSE 'FAIL' END,
       'Legacy staff assignments with an incompatible platform or tenant scope require manual remediation.',
       CURRENT_TIMESTAMP(6)
ON DUPLICATE KEY UPDATE source_count = VALUES(source_count), target_count = VALUES(target_count),
                        check_status = VALUES(check_status), detail = VALUES(detail), checked_at = VALUES(checked_at);
