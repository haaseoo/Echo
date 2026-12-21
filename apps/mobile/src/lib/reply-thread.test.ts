import type { Reply } from '@echo/shared';
import { describe, expect, it } from 'vitest';

import { groupReplies } from './reply-thread';

const reply = (id: string, parentId?: string): Reply => ({
  id,
  body: id,
  nickname: `닉-${id}`,
  isMine: false,
  isAuthor: false,
  parent: parentId ? { id: parentId, nickname: `닉-${parentId}`, excerpt: parentId } : null,
  createdDate: '2026-12-02',
});

const shape = (items: Reply[]) =>
  groupReplies(items).map((group) => [group.root.id, group.children.map((child) => child.id)]);

describe('답장 묶기', () => {
  it('답장의 답장은 깊이와 관계없이 맨 위 답장 아래에 시간순으로 쌓는다', () => {
    expect(
      shape([reply('a'), reply('b'), reply('a1', 'a'), reply('a1x', 'a1'), reply('b1', 'b')]),
    ).toEqual([
      ['a', ['a1', 'a1x']],
      ['b', ['b1']],
    ]);
  });

  it('대상을 받은 목록에서 찾지 못하면 따로 맨 위 답장으로 둔다', () => {
    expect(shape([reply('x', 'gone'), reply('x1', 'x')])).toEqual([['x', ['x1']]]);
  });
});
