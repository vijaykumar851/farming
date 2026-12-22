CREATE TABLE IF NOT EXISTS help_complaints (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    phone VARCHAR(10) NOT NULL,
    topic VARCHAR(100) NOT NULL,
    message TEXT NOT NULL,
    submitted_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(30) NOT NULL DEFAULT 'Open'
);

CREATE INDEX IF NOT EXISTS idx_help_complaints_submitted_at
    ON help_complaints (submitted_at);
