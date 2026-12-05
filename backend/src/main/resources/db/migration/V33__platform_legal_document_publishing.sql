CREATE TABLE legal_document_drafts (
    document_type VARCHAR(32) NOT NULL,
    revision BIGINT NOT NULL,
    published_revision BIGINT NOT NULL DEFAULT 0,
    title VARCHAR(200) NOT NULL,
    effective_date VARCHAR(100) NOT NULL,
    draft BOOLEAN NOT NULL DEFAULT TRUE,
    draft_notice VARCHAR(500) NULL,
    sections_json JSON NOT NULL,
    updated_by BIGINT NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_legal_document_drafts PRIMARY KEY (document_type),
    CONSTRAINT fk_legal_document_drafts_user FOREIGN KEY (updated_by) REFERENCES app_users(id)
);

CREATE TABLE legal_document_versions (
    id BIGINT NOT NULL AUTO_INCREMENT,
    document_type VARCHAR(32) NOT NULL,
    version_number BIGINT NOT NULL,
    title VARCHAR(200) NOT NULL,
    effective_date VARCHAR(100) NOT NULL,
    draft BOOLEAN NOT NULL,
    draft_notice VARCHAR(500) NULL,
    sections_json JSON NOT NULL,
    published_by BIGINT NOT NULL,
    published_at DATETIME(6) NOT NULL,
    CONSTRAINT pk_legal_document_versions PRIMARY KEY (id),
    CONSTRAINT uk_legal_document_versions_type_version UNIQUE (document_type, version_number),
    CONSTRAINT fk_legal_document_versions_user FOREIGN KEY (published_by) REFERENCES app_users(id)
);

CREATE INDEX idx_legal_document_versions_current ON legal_document_versions (document_type, version_number);
