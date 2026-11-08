CREATE TYPE "public"."archive_kind" AS ENUM('own', 'scrap');--> statement-breakpoint
CREATE TABLE "archive_items" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"owner_id" uuid NOT NULL,
	"kind" "archive_kind" NOT NULL,
	"source_memo_id" uuid,
	"body" text NOT NULL,
	"grid_id" text NOT NULL,
	"memo_date" date NOT NULL,
	"archived_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "archive_items" ADD CONSTRAINT "archive_items_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "archive_items" ADD CONSTRAINT "archive_items_source_memo_id_memos_id_fk" FOREIGN KEY ("source_memo_id") REFERENCES "public"."memos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "archive_items_owner_source_idx" ON "archive_items" USING btree ("owner_id","source_memo_id");--> statement-breakpoint
CREATE INDEX "archive_items_owner_idx" ON "archive_items" USING btree ("owner_id","archived_at");