/**
 * 물음표 핀 질문 관리 명령어 (운영자용).
 *
 *   pnpm question list
 *   pnpm question add --place 학생식당 --body "오늘의 추천 학식 메뉴는?" --lat 37.5665 --lng 126.978
 *   pnpm question add --place 도서관 --body "오늘 추천하는 도서는?" --grid 9539_19520
 *   pnpm question remove <질문 ID>
 *
 * 좌표를 넣으면 100m 격자 ID로 바꿔 저장하고 좌표는 저장하지 않습니다. 출력에도 좌표를 남기지 않습니다.
 */
import { parseArgs } from 'node:util';

import { createDb } from '../db';
import { createQuestionService } from '../questions/service';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL이 없습니다. 루트 .env를 확인하세요.');
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    place: { type: 'string' },
    body: { type: 'string' },
    grid: { type: 'string' },
    lat: { type: 'string' },
    lng: { type: 'string' },
  },
});
const [command, id] = positionals;
const database = createDb(url);
const questions = createQuestionService({ db: database.db, now: () => new Date() });

try {
  if (command === 'list') {
    const rows = await questions.list();
    if (rows.length === 0) console.log('등록된 질문이 없어요.');
    for (const row of rows) console.log(`${row.id}  ${row.gridId}  [${row.placeName}] ${row.body}`);
  } else if (command === 'add') {
    if (!values.place || !values.body) throw new Error('--place와 --body가 필요해요.');
    const place = values.grid
      ? { gridId: values.grid }
      : { latitude: Number(values.lat), longitude: Number(values.lng) };
    if (!values.grid && (!Number.isFinite(place.latitude) || !Number.isFinite(place.longitude))) {
      throw new Error('--grid 또는 --lat, --lng가 필요해요.');
    }
    const row = await questions.upsert({ place, placeName: values.place, body: values.body });
    console.log(`등록했어요: ${row.id}  ${row.gridId}  [${row.placeName}] ${row.body}`);
  } else if (command === 'remove' && id) {
    console.log((await questions.remove(id)) ? '지웠어요.' : '그런 질문이 없어요.');
  } else {
    console.log(
      '사용법: pnpm question list | add --place 이름 --body 질문 (--grid ID | --lat --lng) | remove ID',
    );
    process.exitCode = 1;
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await database.close();
}
