CREATE TYPE "public"."reaction_kind" AS ENUM('hug_heart', 'paw', 'rose');--> statement-breakpoint
ALTER TYPE "public"."moderation_subject" ADD VALUE 'reply';--> statement-breakpoint
ALTER TYPE "public"."review_kind" ADD VALUE 'reply';--> statement-breakpoint
CREATE TABLE "reactions" (
	"memo_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" "reaction_kind" NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "reactions_memo_id_user_id_pk" PRIMARY KEY("memo_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "replies" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"memo_id" uuid NOT NULL,
	"parent_reply_id" uuid,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"hidden_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "review_queue" ADD COLUMN "parent_reply_id" uuid;--> statement-breakpoint
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_memo_id_memos_id_fk" FOREIGN KEY ("memo_id") REFERENCES "public"."memos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "replies" ADD CONSTRAINT "replies_memo_id_memos_id_fk" FOREIGN KEY ("memo_id") REFERENCES "public"."memos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "replies" ADD CONSTRAINT "replies_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "replies_memo_id_idx" ON "replies" USING btree ("memo_id","id");--> statement-breakpoint
ALTER TABLE "replies" ADD CONSTRAINT "replies_parent_same_thread_fk" FOREIGN KEY ("memo_id","parent_reply_id") REFERENCES "public"."replies"("memo_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "replies_thread_idx" ON "replies" USING btree ("memo_id","published_at");--> statement-breakpoint
CREATE INDEX "replies_author_idx" ON "replies" USING btree ("author_id");--> statement-breakpoint
ALTER TABLE "review_queue" ADD CONSTRAINT "review_queue_parent_reply_id_replies_id_fk" FOREIGN KEY ("parent_reply_id") REFERENCES "public"."replies"("id") ON DELETE cascade ON UPDATE no action;