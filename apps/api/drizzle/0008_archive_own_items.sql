DROP INDEX "archive_items_owner_source_idx";--> statement-breakpoint
ALTER TABLE "archive_items" ADD COLUMN "author_nickname" text;--> statement-breakpoint
ALTER TABLE "archive_items" ADD COLUMN "mine" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "archive_items" ADD COLUMN "place_name" text;--> statement-breakpoint
CREATE UNIQUE INDEX "archive_items_owner_kind_source_idx" ON "archive_items" USING btree ("owner_id","kind","source_memo_id");--> statement-breakpoint
-- 이미 있는 스크랩에 원본 작성자 닉네임과 질문 장소 이름을 채웁니다.
UPDATE "archive_items" AS a SET
  "author_nickname" = tp."nickname",
  "place_name" = q."place_name"
FROM "memos" AS m
LEFT JOIN "thread_participants" AS tp ON tp."memo_id" = m."id" AND tp."is_author"
LEFT JOIN "place_questions" AS q ON q."id" = m."question_id"
WHERE a."source_memo_id" = m."id";--> statement-breakpoint
-- 이미 공개된 내 메모를 내 보관함(own)에 넣습니다.
INSERT INTO "archive_items" ("owner_id", "kind", "source_memo_id", "body", "grid_id", "mine", "place_name", "memo_date", "archived_at")
SELECT m."author_id", 'own', m."id", m."body", m."grid_id", true, q."place_name",
  (m."published_at" AT TIME ZONE 'Asia/Seoul')::date, m."published_at"
FROM "memos" AS m
LEFT JOIN "place_questions" AS q ON q."id" = m."question_id"
WHERE m."grid_id" IS NOT NULL
ON CONFLICT DO NOTHING;
