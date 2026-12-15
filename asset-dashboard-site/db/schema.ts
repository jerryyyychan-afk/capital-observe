import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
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
