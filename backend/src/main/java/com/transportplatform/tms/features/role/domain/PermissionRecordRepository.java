package com.transportplatform.tms.features.role.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PermissionRecordRepository extends JpaRepository<PermissionRecord, String> {

    List<PermissionRecord> findByActiveTrueOrderByDomainKeyAscPermissionKeyAsc();
}
