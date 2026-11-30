-- FUCQ-541: one durable, immutable refusal per lifecycle event that belongs to another renewal of the employee.
-- Keyed by the digest of employee, other renewal and event, so a later tick finds the receipt and skips it.

CREATE TABLE renewal_case_refusals (
  environment_id text NOT NULL,
  run_id text NOT NULL,
  consumer_id text NOT NULL CHECK (consumer_id = 'renewal-case-trigger'),
  refusal_id text NOT NULL,
  event_type text NOT NULL CHECK (event_type = 'renewal-case-unsupported-renewal'),
  code text NOT NULL,
  reason text NOT NULL,
  employee_id text NOT NULL,
  renewal_id text NOT NULL CHECK (length(renewal_id) BETWEEN 1 AND 128),
  order_uuid text NOT NULL,
  lifecycle_event_type text NOT NULL,
  source_id text NOT NULL,
  policy_version text NOT NULL,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (environment_id, run_id, consumer_id, refusal_id),
  FOREIGN KEY (environment_id, run_id) REFERENCES runs (environment_id, run_id)
);
CREATE TRIGGER renewal_case_refusals_immutable BEFORE UPDATE OR DELETE ON renewal_case_refusals
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
