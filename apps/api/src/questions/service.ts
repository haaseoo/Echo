import { cellOf, isWithinServiceArea, parseGridId, type LatLng } from '@echo/shared';
import { asc, eq } from 'drizzle-orm';

import type { Database } from '../db';
import { placeQuestions } from '../db/schema';

export const QUESTION_MAX_LENGTH = 40;
export const PLACE_NAME_MAX_LENGTH = 20;

/**
 * 물음표 핀 질문 관리 (운영자용). 운영자 화면이 생기기 전까지 명령어(src/scripts/questions.ts)로만 씁니다.
 * 장소는 격자 ID로 저장하며, 좌표를 받으면 격자 ID로 바꾼 뒤 좌표는 버립니다.
 */
export function createQuestionService({ db, now }: { db: Database; now: () => Date }) {
  return {
    /** 질문을 추가합니다. 같은 격자에 질문이 이미 있으면 바꿉니다 (격자당 하나). */
    async upsert(input: { place: { gridId: string } | LatLng; placeName: string; body: string }) {
      const gridId = resolveGridId(input.place);
      const placeName = input.placeName.trim();
      const body = input.body.trim();
      if (!placeName || [...placeName].length > PLACE_NAME_MAX_LENGTH) {
        throw new Error(`장소 이름은 1~${PLACE_NAME_MAX_LENGTH}자로 써 주세요.`);
      }
      if (!body || [...body].length > QUESTION_MAX_LENGTH) {
        throw new Error(`질문은 1~${QUESTION_MAX_LENGTH}자로 써 주세요.`);
      }
      const [row] = await db
        .insert(placeQuestions)
        .values({ gridId, placeName, body, createdAt: now() })
        .onConflictDoUpdate({
          target: placeQuestions.gridId,
          set: { placeName, body, createdAt: now() },
        })
        .returning();
      return row!;
    },

    list() {
      return db.select().from(placeQuestions).orderBy(asc(placeQuestions.createdAt));
    },

    /** 질문을 지웁니다. 이 질문에 답한 메모는 남고 질문 연결만 끊깁니다. */
    async remove(id: string): Promise<boolean> {
      const deleted = await db
        .delete(placeQuestions)
        .where(eq(placeQuestions.id, id))
        .returning({ id: placeQuestions.id });
      return deleted.length > 0;
    },
  };
}

function resolveGridId(place: { gridId: string } | LatLng): string {
  if ('gridId' in place) {
    const cell = parseGridId(place.gridId);
    if (!cell) throw new Error('격자 ID 형식이 올바르지 않아요. 예: 9539_19520');
    return cell.gridId;
  }
  if (!isWithinServiceArea(place)) throw new Error('서비스 지역(대한민국) 밖의 좌표예요.');
  return cellOf(place).gridId;
}
