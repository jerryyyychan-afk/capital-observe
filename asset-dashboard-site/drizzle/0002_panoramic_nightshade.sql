CREATE TABLE `cost_daily` (
	`id` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`ledger` integer NOT NULL,
	`market` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cost_events` (
	`version` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`event_key` text NOT NULL,
	`day` text NOT NULL,
	`asset` text NOT NULL,
	`kind` text NOT NULL,
	`payload` text NOT NULL,
	`recorded_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cost_events_event_key_unique` ON `cost_events` (`event_key`);