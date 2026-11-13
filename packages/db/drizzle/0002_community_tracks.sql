CREATE TABLE "shared_track_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"shared_id" text NOT NULL,
	"lineage" text NOT NULL,
	"user_id" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shared_tracks" (
	"id" text PRIMARY KEY NOT NULL,
	"lineage" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"user_id" text NOT NULL,
	"source_track_id" text,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"sections" integer NOT NULL,
	"hours" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reason" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tracks" ADD COLUMN "shared_id" text;--> statement-breakpoint
ALTER TABLE "shared_track_reports" ADD CONSTRAINT "shared_track_reports_shared_id_shared_tracks_id_fk" FOREIGN KEY ("shared_id") REFERENCES "public"."shared_tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_track_reports" ADD CONSTRAINT "shared_track_reports_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_tracks" ADD CONSTRAINT "shared_tracks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_tracks" ADD CONSTRAINT "shared_tracks_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shared_track_reports_user_lineage_idx" ON "shared_track_reports" USING btree ("user_id","lineage");--> statement-breakpoint
CREATE INDEX "shared_track_reports_shared_idx" ON "shared_track_reports" USING btree ("shared_id");--> statement-breakpoint
CREATE UNIQUE INDEX "shared_tracks_lineage_version_idx" ON "shared_tracks" USING btree ("lineage","version");--> statement-breakpoint
CREATE INDEX "shared_tracks_user_idx" ON "shared_tracks" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "shared_tracks_status_created_idx" ON "shared_tracks" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "tracks" ADD CONSTRAINT "tracks_shared_id_shared_tracks_id_fk" FOREIGN KEY ("shared_id") REFERENCES "public"."shared_tracks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tracks_shared_idx" ON "tracks" USING btree ("shared_id");