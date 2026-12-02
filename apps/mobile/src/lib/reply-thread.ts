import type { Reply } from '@echo/shared';

export type ReplyGroup = {
  /** 메모에 바로 단 답장. 대상 답장을 볼 수 없거나(삭제·숨김) 아직 받지 않았으면 그 답장이 맨 위가 됩니다. */
  root: Reply;
  /** root 아래에 쌓이는 답장의 답장들 (깊이와 관계없이 한 단계 들여쓰기, 시간순) */
  children: Reply[];
};

/**
 * 답장 목록(시간순)을 댓글 묶음으로 나눕니다. 답장의 답장은 맨 위 답장 아래에 시간순으로 쌓습니다.
 * 받은 목록 안에서 대상을 찾지 못한 답장은 따로 맨 위 답장으로 둡니다(화면에서 대상 요약을 보여 줌).
 */
export function groupReplies(items: readonly Reply[]): ReplyGroup[] {
  const byId = new Map(items.map((reply) => [reply.id, reply]));
  const groups = new Map<string, ReplyGroup>();
  const order: ReplyGroup[] = [];

  const rootOf = (reply: Reply): Reply => {
    let current = reply;
    const seen = new Set<string>();
    while (current.parent && byId.has(current.parent.id) && !seen.has(current.id)) {
      seen.add(current.id);
      current = byId.get(current.parent.id)!;
    }
    return current;
  };

  for (const reply of items) {
    const root = rootOf(reply);
    if (root.id === reply.id) {
      const group = { root: reply, children: [] };
      groups.set(reply.id, group);
      order.push(group);
    } else {
      groups.get(root.id)?.children.push(reply);
    }
  }
  return order;
}
