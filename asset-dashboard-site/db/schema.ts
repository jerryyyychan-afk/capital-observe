import { integer, index, uniqueIndex, sqliteTable, text } from 'drizzle-orm/sqlite-core';
export const capital = sqliteTable('capital', {
 id: integer('id').primaryKey(), payload: text('payload').notNull(),
 updatedAt: text('updated_at').notNull(), revision: integer('revision').notNull(),
});
export const revisions = sqliteTable('capital_revisions', {
 revision: integer('revision').primaryKey(), payload: text('payload').notNull(), updatedAt: text('updated_at').notNull(),
});

// Execution is isolated from the capital snapshot authority. Decimal values are
// validated strings inside payloads; money is integer minor-unit strings.
export const investmentProducts = sqliteTable('investment_products', {id:text('id').primaryKey(),payload:text('payload').notNull()});
export const investmentPlans = sqliteTable('investment_plans', {id:text('id').primaryKey(),payload:text('payload').notNull()});
export const planVersions = sqliteTable('plan_versions', {id:text('id').primaryKey(),payload:text('payload').notNull()});
export const tradeRecords = sqliteTable('trade_records', {id:text('id').primaryKey(),payload:text('payload').notNull(),eventKey:text('event_key').unique()});
export const tradeAuditEvents = sqliteTable('trade_audit_events', {id:text('id').primaryKey(),payload:text('payload').notNull()});
export const calendarOverrides = sqliteTable('calendar_overrides', {id:text('id').primaryKey(),payload:text('payload').notNull()});
export const assetSnapshotLinks = sqliteTable('asset_snapshot_links', {id:text('id').primaryKey(),payload:text('payload').notNull()});
export const executionCommits = sqliteTable('execution_commits', {revision:integer('revision').primaryKey(),createdAt:text('created_at').notNull()});
export const executionRequests = sqliteTable('execution_requests', {id:text('id').primaryKey(),hash:text('hash').notNull(),revision:integer('revision').notNull()});

// Append-only reference prices and calibration revisions. The daily cache is replaceable.
export const costEvents=sqliteTable('cost_events',{
 version:integer('version').primaryKey({autoIncrement:true}),eventKey:text('event_key').notNull().unique(),
 day:text('day').notNull(),asset:text('asset').notNull(),kind:text('kind').notNull(),
 payload:text('payload').notNull(),recordedAt:text('recorded_at').notNull()
});
export const costDaily=sqliteTable('cost_daily',{
 id:text('id').primaryKey(),payload:text('payload').notNull(),ledger:integer('ledger').notNull(),market:integer('market').notNull()
});

// One private workspace per deployment. The event is the transactional outbox.
// Only leases change in-place. Inputs, decisions and settlement revisions are append-only.
export const battleProfiles=sqliteTable('battle_profiles',{id:text('id').primaryKey(),payload:text('payload').notNull(),created:text('created').notNull()});
export const battleEvents=sqliteTable('battle_events',{
 id:text('id').primaryKey(), owner:text('owner').notNull(), entry:text('entry').notNull(),rev:integer('rev').notNull(),kind:text('kind').notNull(),
 created:text('created').notNull(), deadline:text('deadline').notNull(), active:integer('active').notNull(),
 frozen:text('frozen').notNull(),digest:text('digest').notNull(),lease:text('lease'),until:text('until'),attempts:integer('attempts').notNull().default(0),error:text('error')
});
export const battleReviews=sqliteTable('battle_reviews',{id:text('id').primaryKey(),job:text('job').notNull().unique(),created:text('created').notNull(),payload:text('payload').notNull(),signature:text('signature').notNull(),receipt:text('receipt').notNull().unique()});
export const battleAudit=sqliteTable('battle_audit',{id:text('id').primaryKey(),job:text('job').notNull(),created:text('created').notNull(),reason:text('reason').notNull()});
export const battleResults=sqliteTable('battle_results',{id:text('id').primaryKey(),caseId:text('case_id').notNull(),horizon:integer('horizon').notNull(),created:text('created').notNull(),payload:text('payload').notNull()});

export const researchBatches=sqliteTable('research_batches',{
 id:text('id').primaryKey(),digest:text('digest').notNull(),created:text('created').notNull(),receipt:text('receipt').notNull()
})
export const researchData=sqliteTable('research_observations',{
 version:integer('version').primaryKey({autoIncrement:true}),owner:text('owner').notNull(),batch:text('batch').notNull(),
 series:text('series').notNull(),observed:text('observed').notNull(),created:text('created').notNull(),
 digest:text('digest').notNull(),supersedes:integer('supersedes'),revision:integer('revision').notNull(),
 payload:text('payload').notNull()
},t=>[uniqueIndex('research_revision').on(t.owner,t.series,t.observed,t.revision),index('research_batch').on(t.owner,t.batch)])
