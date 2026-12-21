/**
 * 개발용: 물음표 핀 질문마다 답 메모를 넣습니다. 답마다 다른 개발용 계정으로 씁니다.
 *
 *   pnpm seed:answers                 # 등록된 질문 전부
 *   pnpm seed:answers --place 무교동  # 장소 이름으로 골라서
 *
 * 실제 API(개발용 로그인 → 메모 작성, questionId 포함)로 넣으므로 정상 흐름과 같습니다.
 * API 서버(pnpm dev:api)가 켜져 있고 DEV_LOGIN_ENABLED, DEV_AUTO_PUBLISH가 켜져 있어야 합니다.
 * 사용자마다 작성 간격(60초)이 있어, 1분 안에 다시 실행하면 429로 건너뜁니다.
 * 질문 칸 중심 좌표로 작성하며 좌표는 출력하지 않습니다.
 */
import { API_PREFIX, cellCenter, parseGridId } from '@echo/shared';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

import { createDb } from '../db';
import { createQuestionService } from '../questions/service';

if (process.env.NODE_ENV === 'production') {
  console.error('운영 환경에서는 실행할 수 없어요.');
  process.exit(1);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL이 없습니다. 루트 .env를 확인하세요.');
  process.exit(1);
}

/** 장소 이름별 답. 없는 장소는 GENERIC을 씁니다. */
const ANSWERS: Record<string, readonly string[]> = {
  무교동: [
    '무교동 북엇국이요. 해장엔 이만한 게 없어요.',
    '골목 안쪽 칼국수집! 줄 서도 금방 빠져요.',
    '바쁠 땐 그냥 김밥 한 줄 들고 청계천 가요 😅',
  ],
  시티스타몰: [
    '지하 서점 구석 의자요. 한 시간은 금방 가요.',
    '무교동 쪽 출구 앞 카페 2층, 혼자 오는 사람 많아요.',
    '비 오는 날엔 지하상가 한 바퀴 걷는 것도 좋아요 ☔',
  ],
  을지로입구: [
    '노가리 골목 끝 집이요. 저녁에 야외 테이블 최고예요.',
    '2층에 숨은 LP바 있어요. 간판이 작아서 잘 봐야 해요.',
    '오래된 인쇄소 옆 커피집, 사장님이 친절해요.',
  ],
  서울시청: [
    '시청 하늘광장(8층)이요. 조용하고 창밖이 좋아요.',
    '서울도서관 3층 창가 자리 추천해요.',
    '덕수궁 돌담길 벤치에 잠깐 앉아 있으면 좋아요.',
  ],
  서울광장: [
    '겨울 스케이트장이요! 매년 한 번은 꼭 와요.',
    '여름 잔디밭 책 읽는 행사, 빈백이 편했어요.',
    '크리스마스 트리 점등할 때 사람 엄청 많았어요 🎄',
  ],
  청계천: [
    '광통교에서 삼일교까지요. 밤에 불빛이 예뻐요.',
    '광화문 쪽 시작점보다 조금 내려와야 덜 붐벼요.',
    '징검다리 건너는 구간이 제일 재밌어요.',
  ],
  용산역: [
    '강릉이요. 바다 보면서 커피 한 잔 하고 싶어요.',
    '여수 밤바다 보러 가고 싶네요 🌊',
    '부산 가서 돼지국밥 먹고 오고 싶어요.',
  ],
  학생식당: [
    '오늘 돈가스 바삭해서 좋았어요!',
    '제육덮밥이 제일 무난하게 맛있었어요.',
    '국물 떡볶이 나오는 날이 제일 좋아요.',
  ],
  학술정보관: [
    '3층 창가 1인석이요. 콘센트도 있어요.',
    '지하 열람실 구석이 제일 조용해요.',
    '그룹스터디룸은 아침 일찍 예약해야 해요.',
  ],
  성결관: [
    '성결관 뒤 벤치요. 오후에 그늘져서 좋아요.',
    '1층 자판기 앞 소파에서 자주 쉬어요.',
    '옥상 쪽 계단참이 은근 조용해요.',
  ],
};
const GENERIC = [
  '여기 처음 와 봤는데 생각보다 좋네요.',
  '지나갈 때마다 궁금했는데 다음엔 들러 볼게요.',
  '저는 저녁에 오는 걸 추천해요!',
];

const { values } = parseArgs({ options: { place: { type: 'string' } } });
const api = `http://localhost:${process.env.PORT ?? 4000}${API_PREFIX}`;

async function login(name: string): Promise<string> {
  const res = await fetch(`${api}/auth/dev`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok)
    throw new Error(`개발용 로그인 실패 (${res.status}). DEV_LOGIN_ENABLED를 확인하세요.`);
  const json = (await res.json()) as { data: { accessToken: string } };
  return json.data.accessToken;
}

const database = createDb(url);
try {
  const all = await createQuestionService({ db: database.db, now: () => new Date() }).list();
  const questions = values.place ? all.filter((q) => q.placeName === values.place) : all;
  if (questions.length === 0) {
    console.error('답을 넣을 질문이 없어요. pnpm question list로 확인하세요.');
    process.exitCode = 1;
  }
  for (const question of questions) {
    const cell = parseGridId(question.gridId)!;
    const answers = ANSWERS[question.placeName] ?? GENERIC;
    for (const [n, body] of answers.entries()) {
      // 질문·순번마다 다른 계정이라 작성 간격(60초)에 걸리지 않습니다.
      const name = `answerer-${question.gridId.replace('_', '-')}-${n + 1}`;
      const res = await fetch(`${api}/memos`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${await login(name)}`,
          'idempotency-key': randomUUID(),
        },
        body: JSON.stringify({
          body,
          scrapAllowed: true,
          questionId: question.id,
          location: { ...cellCenter(cell), accuracy: 10 },
        }),
      });
      const json = (await res.json()) as {
        data?: { status: string; memo?: { nickname: string } };
        error?: { code: string };
      };
      const result = json.data?.memo?.nickname ?? json.data?.status ?? json.error?.code;
      console.log(`[${question.placeName}] ${name}  ${res.status}  ${result}`);
    }
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  console.error('API 서버(pnpm dev:api)가 켜져 있는지 확인하세요.');
  process.exitCode = 1;
} finally {
  await database.close();
}
