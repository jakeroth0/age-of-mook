CREATE TABLE `browser_actions` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`seat` integer NOT NULL,
	`nonce` text NOT NULL,
	`tick` integer NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`code`) REFERENCES `browser_rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `browser_actions_once` ON `browser_actions` (`code`,`seat`,`nonce`);--> statement-breakpoint
CREATE INDEX `browser_actions_replay` ON `browser_actions` (`code`,`seq`);--> statement-breakpoint
CREATE TABLE `browser_rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`expires` integer NOT NULL,
	`started` integer,
	`lobby` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `browser_rooms_expiry` ON `browser_rooms` (`expires`);--> statement-breakpoint
CREATE TABLE `browser_signals` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`sender` text NOT NULL,
	`nonce` text NOT NULL,
	`sent` integer NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`code`) REFERENCES `browser_rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `browser_signals_once` ON `browser_signals` (`code`,`sender`,`nonce`);--> statement-breakpoint
CREATE INDEX `browser_signals_read` ON `browser_signals` (`code`,`seq`);--> statement-breakpoint
CREATE INDEX `browser_signals_expiry` ON `browser_signals` (`sent`);
--> statement-breakpoint
CREATE TABLE `browser_checks` (
    `code` text NOT NULL REFERENCES `browser_rooms`(`code`) ON DELETE CASCADE,
    `tick` integer NOT NULL,
    `seat` integer NOT NULL,
    `digest` text NOT NULL,
    PRIMARY KEY (`code`, `tick`, `seat`)
);
--> statement-breakpoint
CREATE TABLE `browser_network` (
	`started` integer NOT NULL,
	`match_id` integer NOT NULL,
	`seat` integer NOT NULL,
	`humans` integer NOT NULL,
	`reported_at` integer NOT NULL,
	`revision` integer NOT NULL,
	`ticks` integer NOT NULL,
	`finished` integer NOT NULL,
	`refreshes` integer NOT NULL,
	`ping_samples` integer NOT NULL,
	`orders` integer NOT NULL,
	`peer_batches` integer NOT NULL,
	`http_samples` integer NOT NULL,
	`checks` integer NOT NULL,
	`desyncs` integer NOT NULL,
	`reconnects` integer NOT NULL,
	`socket_drops` integer NOT NULL,
	`up_bytes` integer NOT NULL,
	`down_bytes` integer NOT NULL,
	`ping_ms` integer,
	`ping_p95` integer,
	`jitter_p95` integer,
	`order_ms` integer,
	`order_p95` integer,
	`relay_ms` integer,
	`relay_p95` integer,
	`fps` integer,
	`fps_low` integer,
	`tick_tenths` integer,
	`buffer_ms` integer,
	PRIMARY KEY(`started`, `match_id`, `seat`)
);
--> statement-breakpoint
ALTER TABLE `browser_actions` ADD `accepted_ms` integer;
