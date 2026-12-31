package com.transportplatform.tms.features.role.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers(disabledWithoutDocker = true)
class RbacMigrationMySqlTest {

    @Container
    private static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.0.45");

    @Test
    void migrationPreservesLegacyStaffAssignmentsAndExcludesPortalIdentityRoles() {
        flyway().target(MigrationVersion.fromVersion("33")).load().migrate();
        JdbcTemplate jdbc = jdbcTemplate();
        insertTenant(jdbc, "tenant-a", "TNA");
        insertTenant(jdbc, "tenant-b", "TNB");
        long platformUser = insertUser(jdbc, null, "platform@example.test");
        long tenantAdmin = insertUser(jdbc, "tenant-a", "admin-a@example.test");
        long portalUser = insertUser(jdbc, "tenant-a", "driver-a@example.test");
        long secondTenantUser = insertUser(jdbc, "tenant-b", "admin-b@example.test");
        assignLegacyRole(jdbc, platformUser, "ROLE_PLATFORM_ADMIN");
        assignLegacyRole(jdbc, tenantAdmin, "ROLE_TENANT_ADMIN");
        assignLegacyRole(jdbc, portalUser, "ROLE_DRIVER");
        assignLegacyRole(jdbc, portalUser, "ROLE_ORGANIZATION_USER");
        assignLegacyRole(jdbc, secondTenantUser, "ROLE_TENANT_ADMIN");

        flyway().load().migrate();

        assertThat(jdbc.queryForObject("select count(*) from user_role_assignments", Long.class)).isEqualTo(3L);
        assertThat(jdbc.queryForObject("select count(*) from user_roles", Long.class)).isEqualTo(5L);
        assertThat(jdbc.queryForObject(
                "select count(*) from user_role_assignments where user_id = ?", Long.class, portalUser)).isZero();
        assertThat(jdbc.queryForObject(
                "select count(*) from user_role_assignments a join roles r on r.id = a.role_id "
                        + "where a.user_id = ? and r.template_key = 'ROLE_PLATFORM_ADMIN'",
                Long.class, platformUser)).isEqualTo(1L);
        assertThat(jdbc.queryForObject(
                "select count(*) from user_role_assignments a join roles r on r.id = a.role_id "
                        + "where a.user_id = ? and r.template_key = 'ROLE_TENANT_ADMIN' and r.tenant_id = 'tenant-a'",
                Long.class, tenantAdmin)).isEqualTo(1L);
        assertThat(jdbc.queryForObject(
                "select count(*) from role_assignment_audit_history where event_type = 'MIGRATED'",
                Long.class)).isEqualTo(3L);
        assertThat(jdbc.queryForObject(
                "select count(*) from user_role_assignments where reason_code = 'ACCESS_CORRECTION'",
                Long.class)).isEqualTo(3L);
        assertThat(jdbc.queryForObject(
                "select count(*) from rbac_migration_preflight where check_status <> 'PASS'",
                Long.class)).isZero();

        long tenantARole = jdbc.queryForObject(
                "select id from roles where tenant_id = 'tenant-a' and template_key = 'ROLE_DISPATCHER'",
                Long.class);
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update("""
                insert into user_role_assignments
                    (user_id, role_id, tenant_id, scope_type, assignment_status, reason_code,
                     assigned_at, created_at, updated_at)
                values (?, ?, 'tenant-a', 'TENANT', 'ACTIVE', 'RESPONSIBILITY_CHANGE',
                        current_timestamp(6), current_timestamp(6), current_timestamp(6))
                """, secondTenantUser, tenantARole));
        jdbc.update("""
                insert into permissions
                    (permission_key, domain_key, operation_key, description, updated_at)
                values ('RIDE_VIEW', 'RIDES', 'VIEW', 'View tenant rides.', current_timestamp(6))
                """);
        jdbc.update("insert into role_permissions (role_id, permission_key) values (?, 'RIDE_VIEW')", tenantARole);
        jdbc.update("""
                insert into user_role_assignments
                    (user_id, role_id, tenant_id, scope_type, assignment_status, reason_code,
                     assigned_at, created_at, updated_at)
                values (?, ?, 'tenant-a', 'TENANT', 'ACTIVE', 'RESPONSIBILITY_CHANGE',
                        current_timestamp(6), current_timestamp(6), current_timestamp(6))
                """, tenantAdmin, tenantARole);
        assertThat(jdbc.queryForList("""
                select permission_record.permission_key
                from user_role_assignments assignment
                join roles rbac_role on rbac_role.id = assignment.role_id
                join role_permissions grant_row on grant_row.role_id = rbac_role.id
                join permissions permission_record on permission_record.permission_key = grant_row.permission_key
                where assignment.user_id = ?
                  and assignment.assignment_status = 'ACTIVE'
                  and rbac_role.active = true
                  and permission_record.active = true
                  and ((rbac_role.scope_type = 'PLATFORM' and rbac_role.tenant_id is null and ? is null)
                       or (rbac_role.scope_type = 'TENANT' and rbac_role.tenant_id = ?
                           and assignment.tenant_id = ?))
                for update
                """, String.class, tenantAdmin, "tenant-a", "tenant-a", "tenant-a"))
                .contains("RIDE_VIEW");
        assertThrows(DataIntegrityViolationException.class, () -> jdbc.update("""
                insert into user_role_assignments
                    (user_id, role_id, tenant_id, scope_type, assignment_status, reason_code,
                     assigned_at, created_at, updated_at)
                values (?, ?, 'tenant-b', 'TENANT', 'ACTIVE', 'RESPONSIBILITY_CHANGE',
                        current_timestamp(6), current_timestamp(6), current_timestamp(6))
                """, secondTenantUser, tenantARole));
    }

    private FluentConfiguration flyway() {
        return Flyway.configure()
                .dataSource(MYSQL.getJdbcUrl(), MYSQL.getUsername(), MYSQL.getPassword())
                .locations("classpath:db/migration")
                .cleanDisabled(true);
    }

    private JdbcTemplate jdbcTemplate() {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                MYSQL.getJdbcUrl(), MYSQL.getUsername(), MYSQL.getPassword());
        dataSource.setDriverClassName(MYSQL.getDriverClassName());
        return new JdbcTemplate(dataSource);
    }

    private void insertTenant(JdbcTemplate jdbc, String id, String code) {
        jdbc.update("""
                insert into tenants
                    (id, code, name, active, tenant_code, company_name, legal_name, email, phone,
                     address_line1, city, state, zip_code, country, business_type, subscription_plan,
                     status, created_by, created_at, updated_by, updated_at)
                values (?, ?, ?, true, ?, ?, ?, ?, '5550100', '1 Main St', 'Springfield', 'IL',
                        '62701', 'US', 'Transport', 'standard', 'ACTIVE', 'TEST',
                        current_timestamp(6), 'TEST', current_timestamp(6))
                """, id, code, "Test " + code, code, "Test " + code, "Test " + code,
                code.toLowerCase() + "@example.test");
    }

    private long insertUser(JdbcTemplate jdbc, String tenantId, String email) {
        jdbc.update("""
                insert into app_users
                    (tenant_id, email, password_hash, created_by, created_at, updated_by, updated_at)
                values (?, ?, 'not-a-real-password-hash', 'TEST', current_timestamp(6),
                        'TEST', current_timestamp(6))
                """, tenantId, email);
        return jdbc.queryForObject("select id from app_users where email = ?", Long.class, email);
    }

    private void assignLegacyRole(JdbcTemplate jdbc, long userId, String roleName) {
        jdbc.update("insert into user_roles (user_id, role_name) values (?, ?)", userId, roleName);
    }
}
