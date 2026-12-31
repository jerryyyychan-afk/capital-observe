-- Only the transient state of already sealed work can be retired.
INSERT OR IGNORE INTO battle_audit(id,job,created,reason)
SELECT 'sealed:' || e.id,e.id,r.created,e.error FROM battle_events e
JOIN battle_reviews r ON r.job=e.id WHERE e.error IS NOT NULL;
--> statement-breakpoint
UPDATE battle_events SET error=NULL,lease=NULL,until=NULL
WHERE (error IS NOT NULL OR lease IS NOT NULL OR until IS NOT NULL)
AND EXISTS (SELECT 1 FROM battle_reviews r WHERE r.job=battle_events.id);
