import { describe, expect, it } from 'vitest';

import { ApiRequestError, createApiClient } from './api-client';
import { createSessionStore } from './session';

type Call = { url: string; init: RequestInit };

function json(status: number, body: unknown) {
  return new Response(body === null ? null : JSON.stringify(body), { status });
}

function setup(responses: ((call: Call) => Response)[]) {
  const calls: Call[] = [];
  const session = createSessionStore();
  const client = createApiClient({
    baseUrl: 'http://api.test',
    session,
    fetch: async (url, init) => {
      const call = { url: String(url), init: init ?? {} };
      calls.push(call);
      const next = responses.shift();
      if (!next) throw new Error('예상하지 못한 요청');
      return next(call);
    },
  });
  return { client, session, calls };
}

const tokens = (suffix: string) => ({
  data: {
    accessToken: `access-${suffix}`,
    accessTokenExpiresAt: '2026-11-07T04:00:00.000Z',
    refreshToken: `refresh-${suffix}`,
    refreshTokenExpiresAt: '2026-12-07T03:00:00.000Z',
    restored: false,
  },
});

const location = { latitude: 37.5665, longitude: 126.978, accuracy: 10 };

describe('API 클라이언트', () => {
  it('메모 작성은 위치를 본문으로만 보내고 Idempotency-Key와 토큰을 붙인다', async () => {
    const { client, session, calls } = setup([() => json(202, { data: { status: 'held' } })]);
    session.set({ accessToken: 'a1', refreshToken: 'r1' });

    const result = await client.createMemo({ body: '안녕', scrapAllowed: true, location }, 'key-1');
    expect(result).toEqual({ status: 'held' });

    const [call] = calls;
    expect(call!.url).toBe('http://api.test/api/v1/memos');
    expect(call!.url).not.toContain('37.5');
    const headers = call!.init.headers as Record<string, string>;
    expect(headers['idempotency-key']).toBe('key-1');
    expect(headers.authorization).toBe('Bearer a1');
    expect(JSON.parse(String(call!.init.body)).location).toEqual(location);
  });

  it('액세스 토큰이 만료되면 한 번 재발급하고 같은 요청을 다시 보낸다', async () => {
    const { client, session, calls } = setup([
      () => json(401, { error: { code: 'TOKEN_EXPIRED', message: '만료' } }),
      () => json(200, tokens('2')),
      () => json(200, { data: { currentGridId: '1_1', cells: [], questions: [] } }),
    ]);
    session.set({ accessToken: 'a1', refreshToken: 'r1' });

    await expect(client.nearby(location)).resolves.toEqual({
      currentGridId: '1_1',
      cells: [],
      questions: [],
    });
    expect(calls.map((call) => call.url.replace('http://api.test/api/v1', ''))).toEqual([
      '/memos/nearby',
      '/auth/refresh',
      '/memos/nearby',
    ]);
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({ refreshToken: 'r1' });
    expect((calls[2]!.init.headers as Record<string, string>).authorization).toBe(
      'Bearer access-2',
    );
    expect(session.get()).toEqual({ accessToken: 'access-2', refreshToken: 'refresh-2' });
  });

  it('재발급에 실패하면 세션을 지우고 원래 오류를 던진다', async () => {
    const { client, session } = setup([
      () => json(401, { error: { code: 'TOKEN_EXPIRED', message: '만료' } }),
      () => json(401, { error: { code: 'UNAUTHENTICATED', message: '다시 로그인' } }),
    ]);
    session.set({ accessToken: 'a1', refreshToken: 'r1' });

    await expect(client.nearby(location)).rejects.toMatchObject({ code: 'TOKEN_EXPIRED' });
    expect(session.get()).toBeNull();
  });

  it('차단 응답은 사유 범주를, 간격 제한은 남은 시간을 담아 던진다', async () => {
    const { client } = setup([
      () =>
        json(422, {
          error: { code: 'MODERATION_BLOCKED', message: '불가', categories: ['harassment'] },
        }),
      () => json(429, { error: { code: 'RATE_LIMITED', message: '대기', retryAfterSeconds: 42 } }),
    ]);

    const blocked = client.createMemo({ body: 'x', location }, 'k');
    await expect(blocked).rejects.toBeInstanceOf(ApiRequestError);
    await expect(blocked).rejects.toMatchObject({ status: 422, categories: ['harassment'] });
    await expect(client.createMemo({ body: 'x', location }, 'k')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      retryAfterSeconds: 42,
    });
  });

  it('서버에 닿지 못하면 NETWORK 오류다', async () => {
    const { client } = setup([
      () => {
        throw new TypeError('Network request failed');
      },
    ]);
    await expect(client.nearby(location)).rejects.toMatchObject({ code: 'NETWORK', status: 0 });
  });

  it('개발용 로그인은 토큰을 세션에 저장하고, 서버에서 꺼져 있으면 404를 던진다', async () => {
    const ok = setup([() => json(200, tokens('dev'))]);
    await ok.client.devLogin('tester');
    expect(ok.session.get()?.accessToken).toBe('access-dev');
    expect(JSON.parse(String(ok.calls[0]!.init.body))).toEqual({ name: 'tester' });

    const off = setup([() => json(404, null)]);
    await expect(off.client.devLogin('tester')).rejects.toMatchObject({ status: 404 });
  });

  it('소셜 로그인은 제공자 토큰을 본문으로만 보내고 Echo 토큰을 세션에 저장한다', async () => {
    const { client, session, calls } = setup([() => json(200, tokens('kakao'))]);

    const result = await client.socialLogin('kakao', 'kakao-provider-token');
    expect(result).toEqual({ restored: false });
    expect(session.get()).toEqual({ accessToken: 'access-kakao', refreshToken: 'refresh-kakao' });

    const [call] = calls;
    expect(call!.url).toBe('http://api.test/api/v1/auth/kakao');
    expect(call!.url).not.toContain('kakao-provider-token');
    expect(JSON.parse(String(call!.init.body))).toEqual({ accessToken: 'kakao-provider-token' });
    expect(new Headers(call!.init.headers).has('authorization')).toBe(false);
  });

  it('탈퇴 후 30일 안의 소셜 로그인은 복구되었다고 알려 준다', async () => {
    const body = { data: { ...tokens('back').data, restored: true } };
    const { client } = setup([() => json(200, body)]);
    await expect(client.socialLogin('kakao', 't')).resolves.toEqual({ restored: true });
  });

  it('소셜 로그인이 거절되면 세션을 만들지 않고 오류를 던진다', async () => {
    const { client, session } = setup([
      () => json(401, { error: { code: 'OAUTH_FAILED', message: '로그인을 확인하지 못했어요.' } }),
    ]);
    await expect(client.socialLogin('kakao', 'bad')).rejects.toMatchObject({
      status: 401,
      code: 'OAUTH_FAILED',
    });
    expect(session.get()).toBeNull();
  });

  it('격자 메모 목록은 격자 ID와 위치를 URL이 아닌 본문으로 보낸다', async () => {
    const { client, session, calls } = setup([
      () => json(200, { data: { items: [], nextCursor: null, featured: null } }),
    ]);
    session.set({ accessToken: 'a1', refreshToken: 'r1' });

    await client.listInCell({ gridId: '9539_19520', location, limit: 20 });
    expect(calls[0]!.url).toBe('http://api.test/api/v1/memos/in-cell');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      gridId: '9539_19520',
      location,
      limit: 20,
    });
  });
});
