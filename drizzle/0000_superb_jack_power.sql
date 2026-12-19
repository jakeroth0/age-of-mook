CREATE TABLE `actions` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`seat` integer NOT NULL,
	`nonce` text NOT NULL,
	`tick` integer NOT NULL,
	`body` text NOT NULL,
	FOREIGN KEY (`code`) REFERENCES `rooms`(`code`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `actions_once` ON `actions` (`code`,`seat`,`nonce`);--> statement-breakpoint
CREATE INDEX `actions_replay` ON `actions` (`code`,`seq`);--> statement-breakpoint
CREATE TABLE `rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`expires` integer NOT NULL,
	`started` integer,
	`lobby` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `rooms_expiry` ON `rooms` (`expires`);