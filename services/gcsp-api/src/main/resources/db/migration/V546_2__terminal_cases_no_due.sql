-- FUCQ-266: a resolved or closed case has no next action or due time; every other status still needs both.
ALTER TABLE renewal_cases ALTER COLUMN next_action DROP NOT NULL, ALTER COLUMN due_at DROP NOT NULL;
ALTER TABLE renewal_cases ADD CONSTRAINT renewal_cases_open_has_due
  CHECK (status IN ('resolved', 'closed') OR (next_action IS NOT NULL AND due_at IS NOT NULL));
ALTER TABLE renewal_case_history ALTER COLUMN next_action DROP NOT NULL, ALTER COLUMN due_at DROP NOT NULL;
ALTER TABLE renewal_case_history ADD CONSTRAINT renewal_case_history_open_has_due
  CHECK (status IN ('resolved', 'closed') OR (next_action IS NOT NULL AND due_at IS NOT NULL));
