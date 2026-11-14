ALTER TABLE "public_profiles" ADD COLUMN "avatar" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "public_profiles" ADD COLUMN "links" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "public_profiles" ADD COLUMN "argument_id" text;--> statement-breakpoint
ALTER TABLE "public_profiles" ADD COLUMN "backdrop" text DEFAULT 'plain' NOT NULL;--> statement-breakpoint
ALTER TABLE "public_profiles" ADD COLUMN "note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "public_profiles" ADD COLUMN "note_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "public_profiles" ADD COLUMN "note_sessions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "public_profiles" ADD COLUMN "show_note" boolean DEFAULT false NOT NULL;