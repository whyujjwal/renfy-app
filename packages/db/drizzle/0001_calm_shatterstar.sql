CREATE TABLE "connect_devices" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"providers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "connect_devices_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "connect_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"seq" integer NOT NULL,
	"event" jsonb NOT NULL,
	"bytes" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "connect_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"request" jsonb NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"device_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "connect_devices" ADD CONSTRAINT "connect_devices_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connect_events" ADD CONSTRAINT "connect_events_job_id_connect_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."connect_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connect_jobs" ADD CONSTRAINT "connect_jobs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connect_jobs" ADD CONSTRAINT "connect_jobs_device_id_connect_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."connect_devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "connect_devices_user_idx" ON "connect_devices" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "connect_events_job_seq_idx" ON "connect_events" USING btree ("job_id","seq");--> statement-breakpoint
CREATE INDEX "connect_jobs_user_status_idx" ON "connect_jobs" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "connect_jobs_created_idx" ON "connect_jobs" USING btree ("created_at");