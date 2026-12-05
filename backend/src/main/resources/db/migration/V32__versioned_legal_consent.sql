CREATE TABLE user_legal_consents (
    id BIGINT NOT NULL AUTO_INCREMENT,
    app_user_id BIGINT NOT NULL,
    tenant_id VARCHAR(36) NULL,
    document_type VARCHAR(32) NOT NULL,
    document_version VARCHAR(40) NOT NULL,
    accepted_at DATETIME(6) NOT NULL,
    client_platform VARCHAR(16) NOT NULL,
    CONSTRAINT pk_user_legal_consents PRIMARY KEY (id),
    CONSTRAINT uk_user_legal_consents_version UNIQUE (app_user_id, document_type, document_version),
    -- Keep tenant_id as acceptance-time audit context; tenant deletion must not erase consent history.
    CONSTRAINT fk_user_legal_consents_user FOREIGN KEY (app_user_id) REFERENCES app_users(id)
);

CREATE INDEX idx_user_legal_consents_tenant ON user_legal_consents (tenant_id, app_user_id);
