import {
  ACCOUNT_DELETION_GRACE_DAYS,
  MODERATION_LOG_RETENTION_DAYS,
  PROVISIONAL,
} from '@echo/shared';
import { and, inArray, isNotNull, lt, lte } from 'drizzle-orm';

import type { Database } from '../db';
import {
  authSessions,
  memoRequests,
  memos,
  moderationLogs,
  reactions,
  replies,
  users,
} from '../db/schema';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 정리 작업. 공개 접근 차단은 이 작업과 무관하게 모든 조회에서 만료 시각으로 판단합니다.
 * - 만료된 공개 메모의 격자 연결 제거 (grid_id = null), 답장·반응 삭제 (보관함에 보존하지 않음)
 * - 만료 7일 뒤 공개 메모 행 삭제 (스레드 참여자 등 연관 행 함께 삭제)
 * - 30일 지난 판정 이력, 하루 지난 중복 요청 기록, 만료된 세션 삭제
 * - 탈퇴 30일 지난 사용자 삭제 (소셜 계정·세션 등 연관 행 함께 삭제)
 * 개인 보관함(3단계)은 공개 메모와 별도 테이블이라 이 작업으로 지워지지 않게 설계합니다.
 */
export async function runCleanup(db: Database, now: Date) {
  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS);

  const unlinked = await db
    .update(memos)
    .set({ gridId: null })
    .where(and(lte(memos.expiresAt, now), isNotNull(memos.gridId)))
    .returning({ id: memos.id });
  const expired = db.select({ id: memos.id }).from(memos).where(lte(memos.expiresAt, now));
  const purgedReplies = await db
    .delete(replies)
    .where(inArray(replies.memoId, expired))
    .returning({ id: replies.id });
  await db.delete(reactions).where(inArray(reactions.memoId, expired));
  const purgedMemos = await db
    .delete(memos)
    .where(lt(memos.expiresAt, daysAgo(PROVISIONAL.EXPIRED_MEMO_PURGE_DAYS)))
    .returning({ id: memos.id });
  const purgedLogs = await db
    .delete(moderationLogs)
    .where(lt(moderationLogs.createdAt, daysAgo(MODERATION_LOG_RETENTION_DAYS)))
    .returning({ id: moderationLogs.id });
  await db.delete(memoRequests).where(lt(memoRequests.createdAt, daysAgo(1)));
  await db.delete(authSessions).where(lt(authSessions.expiresAt, now));
  const purgedUsers = await db
    .delete(users)
    .where(lt(users.withdrawnAt, daysAgo(ACCOUNT_DELETION_GRACE_DAYS)))
    .returning({ id: users.id });

  return {
    unlinkedMemos: unlinked.length,
    purgedReplies: purgedReplies.length,
    purgedMemos: purgedMemos.length,
    purgedLogs: purgedLogs.length,
    purgedUsers: purgedUsers.length,
  };
}
