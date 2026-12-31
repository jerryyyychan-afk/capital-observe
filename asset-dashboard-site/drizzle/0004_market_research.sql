CREATE TABLE `research_batches` (
	`id` text PRIMARY KEY NOT NULL,
	`digest` text NOT NULL,
	`created` text NOT NULL,
	`receipt` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `research_observations` (
	`version` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner` text NOT NULL,
	`batch` text NOT NULL,
	`series` text NOT NULL,
	`observed` text NOT NULL,
	`created` text NOT NULL,
	`digest` text NOT NULL,
	`supersedes` integer,
	`revision` integer NOT NULL,
	`payload` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `research_revision` ON `research_observations` (`owner`,`series`,`observed`,`revision`);--> statement-breakpoint
CREATE INDEX `research_batch` ON `research_observations` (`owner`,`batch`);