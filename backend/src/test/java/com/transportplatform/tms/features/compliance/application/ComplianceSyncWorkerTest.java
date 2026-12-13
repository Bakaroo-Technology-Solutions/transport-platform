package com.transportplatform.tms.features.compliance.application;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class ComplianceSyncWorkerTest {
    @Test
    void vehicleSyncContinuesWhenDriverTenantQueryFails() {
        JdbcTemplate db = mock(JdbcTemplate.class);
        ComplianceIssueSyncService service = mock(ComplianceIssueSyncService.class);
        when(db.queryForList(
                "SELECT id FROM tenants WHERE id>? AND status='ACTIVE' ORDER BY id" + " LIMIT 100",
                String.class,
                ""))
                .thenReturn(List.of("tenant-a"), List.of());
        when(db.queryForList(
                "SELECT id FROM drivers WHERE tenant_id=? AND id>? ORDER BY id LIMIT 100",
                Long.class,
                "tenant-a",
                0L))
                .thenThrow(new IllegalStateException("driver query failed"));
        when(db.queryForList(
                "SELECT id FROM vehicles WHERE tenant_id=? AND id>? ORDER BY id LIMIT 100",
                Long.class,
                "tenant-a",
                0L))
                .thenReturn(List.of());

        new ComplianceSyncWorker(db, service).run();

        verify(db).queryForList(
                "SELECT id FROM vehicles WHERE tenant_id=? AND id>? ORDER BY id LIMIT 100",
                Long.class,
                "tenant-a",
                0L);
    }
}
