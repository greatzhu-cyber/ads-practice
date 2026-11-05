ALTER TABLE `attempts` ADD `mode` text DEFAULT 'full' NOT NULL;--> statement-breakpoint
ALTER TABLE `attempts` ADD `scope` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `attempts` ADD `parent_id` text;