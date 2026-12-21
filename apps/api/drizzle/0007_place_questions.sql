CREATE TABLE "place_questions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"grid_id" text NOT NULL,
	"place_name" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "memos" ADD COLUMN "question_id" uuid;--> statement-breakpoint
ALTER TABLE "review_queue" ADD COLUMN "question_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "place_questions_grid_idx" ON "place_questions" USING btree ("grid_id");--> statement-breakpoint
ALTER TABLE "memos" ADD CONSTRAINT "memos_question_id_place_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."place_questions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_queue" ADD CONSTRAINT "review_queue_question_id_place_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."place_questions"("id") ON DELETE set null ON UPDATE no action;