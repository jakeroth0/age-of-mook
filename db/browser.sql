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
