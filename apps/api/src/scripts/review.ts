/**
 * 보류된 글 검토 명령어 (운영자용).
 *
 *   pnpm review list               처리 안 된 항목 (오래된 순)
 *   pnpm review approve <검토 ID>  승인해 공개
 *   pnpm review reject <검토 ID>   반려
 *
 * 출력은 운영자 터미널에만 보입니다. 서버 로그로 보내지 않습니다.
 */
import { createDb } from '../db';
import { createReviewService } from '../review/service';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL이 없습니다. 루트 .env를 확인하세요.');
  process.exit(1);
}

const [command, id] = process.argv.slice(2);
const database = createDb(url);
const review = createReviewService({ db: database.db, now: () => new Date() });

const MESSAGES = {
  approved: '승인해 공개했어요.',
  rejected: '반려했어요.',
  stale: '원본 메모가 끝났거나 작성자가 탈퇴해서 공개하지 않고 닫았어요.',
  superseded: '작성자가 더 새로 고친 수정본이 있어서 이 수정본은 닫았어요.',
} as const;

try {
  if (command === 'list') {
    const rows = await review.list();
    if (rows.length === 0) console.log('검토할 항목이 없어요.');
    for (const row of rows) {
      const reason = [row.stage, ...row.categories].join(', ');
      const target = row.memoId ? `  메모 ${row.memoId}` : '';
      console.log(`${row.id}  ${row.kind}  ${row.createdAt.toISOString()}  [${reason}]${target}`);
      console.log(`    ${row.body}`);
    }
  } else if (command === 'approve' && id) {
    const result = await review.approve(id);
    console.log(MESSAGES[result.resolution] + (result.memoId ? `  메모 ${result.memoId}` : ''));
  } else if (command === 'reject' && id) {
    console.log(MESSAGES[(await review.reject(id)).resolution]);
  } else {
    console.log('사용법: pnpm review list | approve ID | reject ID');
    process.exitCode = 1;
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await database.close();
}
