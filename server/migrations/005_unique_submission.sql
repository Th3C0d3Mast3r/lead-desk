-- One lead per form submission. Repeats already in the table are kept as leads, with their
-- submission_id marked, so nothing is deleted. To list them:
--   SELECT * FROM leads WHERE submission_id LIKE '%#duplicate-%';
UPDATE leads SET submission_id = submission_id || '#duplicate-' || id
WHERE submission_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM leads AS first WHERE first.submission_id = leads.submission_id AND first.id < leads.id);

CREATE UNIQUE INDEX leads_submission_id ON leads (submission_id);
