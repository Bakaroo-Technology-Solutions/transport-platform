SET @profile_charset=(SELECT character_set_name FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='tenants' AND column_name='id');
SET @profile_collation=(SELECT collation_name FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='tenants' AND column_name='id');

SET @profile_ddl=CONCAT('CREATE TABLE IF NOT EXISTS tenant_service_configurations (
 tenant_id VARCHAR(36) NOT NULL PRIMARY KEY,
 configuration_json LONGTEXT NOT NULL,
 entity_version BIGINT NOT NULL DEFAULT 0,
 created_by VARCHAR(100) NOT NULL,
 created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 updated_by VARCHAR(100) NOT NULL,
 updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
 CONSTRAINT fk_service_configuration_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARACTER SET ',@profile_charset,' COLLATE ',@profile_collation);
PREPARE profile_stmt FROM @profile_ddl;
EXECUTE profile_stmt;
DEALLOCATE PREPARE profile_stmt;

ALTER TABLE rides
    ADD COLUMN trip_purpose VARCHAR(50) NULL,
    ADD COLUMN funding_source VARCHAR(50) NULL;

ALTER TABLE recurring_ride_schedules
    ADD COLUMN trip_purpose VARCHAR(50) NULL,
    ADD COLUMN funding_source VARCHAR(50) NULL;

ALTER TABLE riders
    ADD COLUMN medicaid_eligibility_verified VARCHAR(512) NULL,
    ADD COLUMN medicaid_eligibility_through VARCHAR(512) NULL;
