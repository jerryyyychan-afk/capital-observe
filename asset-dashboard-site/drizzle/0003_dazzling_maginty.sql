CREATE TABLE `battle_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`job` text NOT NULL,
	`created` text NOT NULL,
	`reason` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `battle_events` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`entry` text NOT NULL,
	`rev` integer NOT NULL,
	`kind` text NOT NULL,
	`created` text NOT NULL,
	`deadline` text NOT NULL,
	`active` integer NOT NULL,
	`frozen` text NOT NULL,
	`digest` text NOT NULL,
	`lease` text,
	`until` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`error` text
);
--> statement-breakpoint
CREATE TABLE `battle_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `battle_results` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`horizon` integer NOT NULL,
	`created` text NOT NULL,
	`payload` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `battle_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`job` text NOT NULL,
	`created` text NOT NULL,
	`payload` text NOT NULL,
	`signature` text NOT NULL,
	`receipt` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `battle_reviews_job_unique` ON `battle_reviews` (`job`);--> statement-breakpoint
CREATE UNIQUE INDEX `battle_reviews_receipt_unique` ON `battle_reviews` (`receipt`);