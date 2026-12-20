CREATE TABLE `desktop_actions` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`seat` integer NOT NULL,
	`nonce` text NOT NULL,
	`tick` integer NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`code`) REFERENCES `desktop_rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `desktop_actions_once` ON `desktop_actions` (`code`,`seat`,`nonce`);--> statement-breakpoint
CREATE INDEX `desktop_actions_replay` ON `desktop_actions` (`code`,`seq`);--> statement-breakpoint
CREATE TABLE `desktop_rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`expires` integer NOT NULL,
	`started` integer,
	`lobby` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `desktop_rooms_expiry` ON `desktop_rooms` (`expires`);--> statement-breakpoint
CREATE TABLE `desktop_signals` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`sender` text NOT NULL,
	`nonce` text NOT NULL,
	`sent` integer NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`code`) REFERENCES `desktop_rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `desktop_signals_once` ON `desktop_signals` (`code`,`sender`,`nonce`);--> statement-breakpoint
CREATE INDEX `desktop_signals_read` ON `desktop_signals` (`code`,`seq`);--> statement-breakpoint
CREATE INDEX `desktop_signals_expiry` ON `desktop_signals` (`sent`);