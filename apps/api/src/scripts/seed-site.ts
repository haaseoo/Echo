/**
 * 개발용: 사용성 평가 장소 한 칸을 기준으로 예시 데이터를 한 번에 넣습니다.
 *
 *   pnpm seed:site --grid 9517_19478
 *
 * - 메모: 기준 칸에 MEMOS.length개, 바로 옆 두 칸에 2개씩 (잠긴 메모와 구분되는지 보기 위함)
 * - 물음표 핀: 기준 칸과 주변 칸(NEARBY_PIN_RADIUS_CELLS 안)에 질문을 등록하고 질문마다 답 메모 3개
 * - 답장: 기준 칸 메모와 기준 칸 질문의 첫 답 메모에 답장 2~3개
 *
 * 실제 API(개발용 로그인 → 메모·답장 작성)로 넣으므로 닉네임·공개 시간이 정상 흐름대로 만들어집니다.
 * API 서버(pnpm dev:api)가 켜져 있고 DEV_LOGIN_ENABLED, DEV_AUTO_PUBLISH가 켜져 있어야 합니다.
 * 메모는 24시간 뒤 사라지므로 평가 전날 밤이나 당일에 다시 실행하세요.
 * 같은 계정은 60초 안에 메모를 다시 쓸 수 없어, 1분 안에 다시 실행하면 메모는 429로 건너뜁니다.
 * 칸 중심 좌표로 작성하며 좌표는 출력하지 않습니다.
 */
import { API_PREFIX, cellCenter, gridIdOf, parseGridId, PROVISIONAL } from '@echo/shared';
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

/** 기준 칸 메모와 메모마다 달 답장 */
const MEMOS: readonly { body: string; replies: readonly string[] }[] = [
  {
    body: '오늘 바람 엄청 차요. 목도리 꼭 하고 나오세요 🧣',
    replies: ['저도 방금 나왔다가 다시 들어갔어요 ㅋㅋ', '내일은 더 춥대요…'],
  },
  {
    body: '골목 끝 붕어빵 트럭 왔어요! 팥이랑 슈크림 둘 다 있어요.',
    replies: ['슈크림 먼저 떨어지니까 빨리 가세요', '세 개 천 원 맞나요?', '덕분에 사 먹었어요 😋'],
  },
  {
    body: '여기 앞 횡단보도 신호 진짜 길어요. 조금 돌아가는 게 빨라요.',
    replies: ['맞아요 저도 매번 기다려요', '왼쪽 육교로 가면 금방이에요'],
  },
  {
    body: '노을 지는 시간에 이 길 걸으면 하늘이 예뻐요.',
    replies: ['오늘 하늘 진짜 분홍색이었어요', '사진 찍으러 다시 와야겠어요'],
  },
];
/** 옆 칸 메모 (기준 칸에서는 잠겨 보여야 함) */
const NEIGHBOR_MEMOS = [
  '편의점 앞 고양이 오늘도 나와 있어요 🐈',
  '이 근처 카페 2층 창가 자리 비었어요.',
  '버스 정류장 의자 따뜻하게 바뀌었어요. 겨울에 최고!',
  '여기 은행나무 다 떨어져서 길이 노래요.',
];
const NEIGHBOR_OFFSETS = [
  [1, 0],
  [0, 1],
] as const;

/** 물음표 핀. 기준 칸에서 가로·세로 칸 차이와 질문, 답 3개 */
const QUESTIONS: readonly {
  offset: readonly [number, number];
  placeName: string;
  body: string;
  answers: readonly string[];
}[] = [
  {
    offset: [0, 0],
    placeName: '이 근처',
    body: '이 동네에서 제일 좋아하는 가게는?',
    answers: [
      '모퉁이 국숫집이요. 겨울엔 잔치국수가 최고예요.',
      '큰길 쪽 빵집, 아침 8시에 소금빵 나와요.',
      '작은 꽃집이요. 사장님이 포장을 예쁘게 해 주세요 💐',
    ],
  },
  {
    offset: [3, 2],
    placeName: '동네 산책길',
    body: '산책하기 제일 좋은 시간은 언제예요?',
    answers: [
      '해 질 무렵이요. 사람도 적고 하늘이 예뻐요.',
      '아침 7시쯤이요. 공기가 제일 맑아요.',
      '밤 10시 넘어서 조용할 때 좋아요 🌙',
    ],
  },
  {
    offset: [-4, 3],
    placeName: '골목 카페',
    body: '혼자 작업하기 좋은 카페 있어요?',
    answers: [
      '2층 있는 카페요. 콘센트 자리 많아요.',
      '골목 안쪽 작은 카페, 음악이 잔잔해요.',
      '평일 오후엔 거의 비어 있어서 좋아요.',
    ],
  },
  {
    offset: [5, -3],
    placeName: '버스정류장',
    body: '퇴근길에 자주 들르는 곳 있나요?',
    answers: [
      '정류장 앞 편의점에서 군고구마 사요 🍠',
      '떡볶이 포장마차요. 어묵 국물 무한리필!',
      '그냥 바로 집 가요… 너무 피곤해서요 😂',
    ],
  },
  {
    offset: [-3, -5],
    placeName: '동네 공원',
    body: '요즘 공원에서 본 제일 귀여운 장면은?',
    answers: [
      '강아지 두 마리가 서로 인사하는 거요.',
      '아이가 낙엽을 한가득 들고 뛰어다니던 거요 🍂',
      '벤치에서 꾸벅꾸벅 조는 고양이요.',
    ],
  },
];
/** 기준 칸 질문의 첫 답 메모에 달 답장 */
const ANSWER_REPLIES = ['저도 거기 좋아해요!', '다음에 꼭 가 볼게요'];

const { values } = parseArgs({ options: { grid: { type: 'string' } } });
const base = values.grid ? parseGridId(values.grid) : null;
if (!base) {
  console.error('기준 격자 ID를 --grid로 넣어 주세요. 예: pnpm seed:site --grid 9517_19478');
  process.exit(1);
}
if (
  QUESTIONS.some(({ offset }) =>
    offset.some((d) => Math.abs(d) > PROVISIONAL.NEARBY_PIN_RADIUS_CELLS),
  )
) {
  console.error('물음표 핀이 지도에 보이는 범위를 벗어나요. QUESTIONS의 offset을 확인하세요.');
  process.exit(1);
}

const api = `http://localhost:${process.env.PORT ?? 4000}${API_PREFIX}`;
const shift = ([dx, dy]: readonly [number, number]) => ({
  column: base.column + dx,
  row: base.row + dy,
});
const gridOf = (cell: { column: number; row: number }) => gridIdOf(cell.column, cell.row);
const baseLocation = { ...cellCenter(base), accuracy: 10 };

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

async function post(name: string, path: string, body: object) {
  const res = await fetch(`${api}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${await login(name)}`,
      'idempotency-key': randomUUID(),
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as {
    data?: {
      status: string;
      memo?: { id: string; nickname: string };
      reply?: { nickname: string };
    };
    error?: { code: string };
  };
  const result =
    json.data?.memo?.nickname ??
    json.data?.reply?.nickname ??
    json.data?.status ??
    json.error?.code;
  return { status: res.status, memoId: json.data?.memo?.id, result };
}

async function writeMemo(
  name: string,
  cell: { column: number; row: number },
  body: string,
  questionId?: string,
) {
  return post(name, '/memos', {
    body,
    scrapAllowed: true,
    ...(questionId ? { questionId } : {}),
    location: { ...cellCenter(cell), accuracy: 10 },
  });
}

async function reply(name: string, memoId: string, body: string) {
  const { status, result } = await post(name, `/memos/${memoId}/replies`, {
    body,
    location: baseLocation,
  });
  console.log(`    답장 ${name}  ${status}  ${result}`);
}

const tag = values.grid!.replace('_', '-');
const database = createDb(url);
try {
  console.log(`메모 (${values.grid})`);
  for (const [n, memo] of MEMOS.entries()) {
    const name = `site-${tag}-writer-${n + 1}`;
    const { status, memoId, result } = await writeMemo(name, base, memo.body);
    console.log(`  ${name}  ${status}  ${result}`);
    if (!memoId) continue;
    for (const [m, body] of memo.replies.entries()) {
      await reply(`site-${tag}-replier-${m + 1}`, memoId, body);
    }
  }

  console.log('옆 칸 메모');
  let k = 0;
  for (const offset of NEIGHBOR_OFFSETS) {
    const cell = shift(offset);
    for (let n = 0; n < 2; n += 1, k += 1) {
      const name = `site-${tag}-neighbor-${k + 1}`;
      const { status, result } = await writeMemo(
        name,
        cell,
        NEIGHBOR_MEMOS[k % NEIGHBOR_MEMOS.length]!,
      );
      console.log(`  ${gridOf(cell)}  ${name}  ${status}  ${result}`);
    }
  }

  console.log('물음표 핀');
  const questions = createQuestionService({ db: database.db, now: () => new Date() });
  for (const q of QUESTIONS) {
    const cell = shift(q.offset);
    const row = await questions.upsert({
      place: { gridId: gridOf(cell) },
      placeName: q.placeName,
      body: q.body,
    });
    console.log(`  ${row.gridId}  [${row.placeName}] ${row.body}`);
    for (const [n, body] of q.answers.entries()) {
      const name = `site-${gridOf(cell).replace('_', '-')}-answerer-${n + 1}`;
      const { status, memoId, result } = await writeMemo(name, cell, body, row.id);
      console.log(`    답 ${name}  ${status}  ${result}`);
      if (n === 0 && memoId && q.offset[0] === 0 && q.offset[1] === 0) {
        for (const [m, text] of ANSWER_REPLIES.entries()) {
          await reply(`site-${tag}-replier-${m + 1}`, memoId, text);
        }
      }
    }
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  console.error('API 서버(pnpm dev:api)가 켜져 있는지 확인하세요.');
  process.exitCode = 1;
} finally {
  await database.close();
}
