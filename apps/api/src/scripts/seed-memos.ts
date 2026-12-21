/**
 * 개발용: 다른 사람이 쓴 테스트 메모를 격자(100m 칸)에 넣습니다. 칸마다 2개, 메모마다 다른 개발용 계정입니다.
 *
 *   pnpm seed:memos --grid 9517_19478
 *   pnpm seed:memos --grid 9517_19478 --grid 9539_19520
 *
 * 실제 API(개발용 로그인 → 메모 작성)로 넣으므로 닉네임·작성자 보관함이 정상 흐름대로 만들어집니다.
 * API 서버(pnpm dev:api)가 켜져 있고 DEV_LOGIN_ENABLED, DEV_AUTO_PUBLISH가 켜져 있어야 합니다.
 * 사용자마다 작성 간격(60초)이 있어, 1분 안에 다시 실행하면 일부는 429로 건너뜁니다.
 * 칸 중심 좌표로 작성하며 좌표는 출력하지 않습니다.
 */
import { API_PREFIX, cellCenter, parseGridId } from '@echo/shared';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';

if (process.env.NODE_ENV === 'production') {
  console.error('운영 환경에서는 실행할 수 없어요.');
  process.exit(1);
}

const SAMPLES: readonly { body: string; scrapAllowed: boolean }[] = [
  { body: '여기 앞 벤치 햇볕 잘 들어요. 잠깐 앉았다 가기 좋아요.', scrapAllowed: true },
  { body: '편의점 옆 골목 고양이 오늘도 나와 있어요 🐈', scrapAllowed: false },
  { body: '저녁엔 이 길 가로등이 예뻐요. 산책 추천!', scrapAllowed: true },
  { body: '카페 2층 창가 자리 비었어요. 콘센트도 있어요.', scrapAllowed: true },
];
const PER_GRID = 2;

const { values } = parseArgs({ options: { grid: { type: 'string', multiple: true } } });
const grids = values.grid ?? [];
const cells = grids.map((grid) => parseGridId(grid));
if (grids.length === 0 || cells.some((cell) => !cell)) {
  console.error('격자 ID를 --grid로 넣어 주세요. 예: pnpm seed:memos --grid 9517_19478');
  process.exit(1);
}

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

let index = 0;
try {
  for (const [at, cell] of cells.entries()) {
    for (let n = 0; n < PER_GRID; n += 1, index += 1) {
      const sample = SAMPLES[index % SAMPLES.length]!;
      const name = `tester-${index + 1}`;
      const res = await fetch(`${api}/memos`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${await login(name)}`,
          'idempotency-key': randomUUID(),
        },
        body: JSON.stringify({ ...sample, location: { ...cellCenter(cell!), accuracy: 10 } }),
      });
      const json = (await res.json()) as {
        data?: { status: string; memo?: { nickname: string } };
        error?: { code: string };
      };
      const result = json.data?.memo?.nickname ?? json.data?.status ?? json.error?.code;
      console.log(`${grids[at]}  ${name}  ${res.status}  ${result}`);
    }
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  console.error('API 서버(pnpm dev:api)가 켜져 있는지 확인하세요.');
  process.exit(1);
}
