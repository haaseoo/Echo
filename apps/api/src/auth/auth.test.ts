import { authTokensSchema, meSchema } from '@echo/shared';
import { afterAll, describe, expect, it } from 'vitest';

import { closeDb, createHarness, DAY, HOUR, withRollback } from '../test/harness';
import { createKakaoVerifier, createNaverVerifier } from './providers';

afterAll(closeDb);

describe('소셜 로그인과 토큰', () => {
  it('처음 로그인하면 가입되고, 같은 소셜 계정으로 다시 로그인하면 같은 계정이다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const first = await h.login('kakao-1');
      expect(authTokensSchema.parse(first.tokens).restored).toBe(false);

      const me = await first.get('/me');
      expect(me.status).toBe(200);
      // 내부 사용자 ID, 소셜 고유 ID, 이름·이메일을 응답에 넣지 않습니다.
      expect(meSchema.strict().parse(me.body.data)).toMatchObject({ providers: ['kakao'] });
      expect(JSON.stringify(me.body)).not.toContain('kakao-1');

      const second = await h.login('kakao-1');
      const created = (await second.get('/me')).body.data.createdAt;
      expect(created).toBe(me.body.data.createdAt);
    }));

  it('토큰이 없거나 잘못되면 401, 만료되면 TOKEN_EXPIRED', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      expect((await h.http.get('/api/v1/me')).body.error.code).toBe('UNAUTHENTICATED');
      expect(
        (await h.http.get('/api/v1/me').set('authorization', 'Bearer nope')).body.error.code,
      ).toBe('UNAUTHENTICATED');

      const user = await h.login();
      h.clock.advance(HOUR + 1000);
      const res = await user.get('/me');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('TOKEN_EXPIRED');
    }));

  it('리프레시 토큰은 한 번만 쓸 수 있고, 재사용되면 해당 사용자의 모든 세션을 폐기한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const original = user.tokens.refreshToken as string;

      const rotated = await h.http.post('/api/v1/auth/refresh').send({ refreshToken: original });
      expect(rotated.status).toBe(200);
      const next = rotated.body.data.refreshToken as string;
      expect(next).not.toBe(original);

      const reused = await h.http.post('/api/v1/auth/refresh').send({ refreshToken: original });
      expect(reused.status).toBe(401);
      // 탈취 의심: 새로 받은 토큰까지 폐기됩니다.
      const afterReuse = await h.http.post('/api/v1/auth/refresh').send({ refreshToken: next });
      expect(afterReuse.status).toBe(401);
    }));

  it('로그아웃한 리프레시 토큰은 쓸 수 없다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      const refreshToken = user.tokens.refreshToken as string;
      expect((await h.http.post('/api/v1/auth/logout').send({ refreshToken })).status).toBe(204);
      expect((await h.http.post('/api/v1/auth/refresh').send({ refreshToken })).status).toBe(401);
    }));
});

describe('탈퇴', () => {
  it('탈퇴하면 액세스·리프레시 토큰이 즉시 무효가 된다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login();
      expect((await user.delete('/me')).status).toBe(204);

      expect((await user.get('/me')).status).toBe(401);
      const refresh = await h.http
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: user.tokens.refreshToken });
      expect(refresh.status).toBe(401);
    }));

  it('30일 안에 다시 로그인하면 계정을 복구하고, 30일이 지나면 새 계정으로 가입한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const user = await h.login('naver-1', 'naver');
      const createdAt = (await user.get('/me')).body.data.createdAt;
      await user.delete('/me');

      h.clock.advance(29 * DAY);
      const restored = await h.login('naver-1', 'naver');
      expect(restored.tokens.restored).toBe(true);
      expect((await restored.get('/me')).body.data.createdAt).toBe(createdAt);

      await restored.delete('/me');
      h.clock.advance(31 * DAY);
      const fresh = await h.login('naver-1', 'naver');
      expect(fresh.tokens.restored).toBe(false);
      expect((await fresh.get('/me')).body.data.createdAt).not.toBe(createdAt);
    }));
});

describe('제공자 토큰 검증', () => {
  const respond = (status: number, body: unknown) => async () =>
    new Response(JSON.stringify(body), { status });

  it('카카오: 앱 ID가 Echo 앱과 같을 때만 사용자 ID를 반환한다', async () => {
    const ok = createKakaoVerifier({ appId: '123', fetch: respond(200, { id: 42, app_id: 123 }) });
    await expect(ok('token')).resolves.toBe('42');

    const otherApp = createKakaoVerifier({
      appId: '123',
      fetch: respond(200, { id: 42, app_id: 999 }),
    });
    await expect(otherApp('token')).rejects.toMatchObject({ code: 'OAUTH_FAILED' });

    const invalid = createKakaoVerifier({ appId: '123', fetch: respond(401, {}) });
    await expect(invalid('token')).rejects.toMatchObject({ code: 'OAUTH_FAILED' });

    const unset = createKakaoVerifier({ fetch: respond(200, { id: 42, app_id: 123 }) });
    await expect(unset('token')).rejects.toMatchObject({ code: 'OAUTH_FAILED', status: 503 });
  });

  it('네이버: 프로필 API의 고유 ID만 사용한다', async () => {
    const ok = createNaverVerifier({
      fetch: respond(200, { resultcode: '00', response: { id: 'abc', email: 'a@b.c' } }),
    });
    await expect(ok('token')).resolves.toBe('abc');

    const failed = createNaverVerifier({ fetch: respond(200, { resultcode: '024' }) });
    await expect(failed('token')).rejects.toMatchObject({ code: 'OAUTH_FAILED' });
  });

  it('지원하지 않는 제공자는 404', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const res = await h.http.post('/api/v1/auth/google').send({ accessToken: 'x' });
      expect(res.status).toBe(404);
    }));
});

describe('개발용 로그인', () => {
  it('꺼져 있으면 404이고 계정을 만들지 않는다', () =>
    withRollback(async (db) => {
      const h = createHarness(db);
      const res = await h.http.post('/api/v1/auth/dev').send({ name: 'tester' });
      expect(res.status).toBe(404);
    }));

  it('켜져 있으면 같은 이름으로 같은 개발 계정에 로그인하고, 제공자는 dev로 표시한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db, { devLoginEnabled: true });
      const first = await h.http.post('/api/v1/auth/dev').send({ name: 'tester' });
      expect(first.status).toBe(200);
      const token = first.body.data.accessToken as string;
      const me = await h.http.get('/api/v1/me').set('authorization', `Bearer ${token}`);
      expect(me.body.data.providers).toEqual(['dev']);

      const second = await h.http.post('/api/v1/auth/dev').send({ name: 'tester' });
      const me2 = await h.http
        .get('/api/v1/me')
        .set('authorization', `Bearer ${second.body.data.accessToken}`);
      expect(me2.body.data.createdAt).toBe(me.body.data.createdAt);
    }));

  it('이름 형식이 맞지 않으면 거절한다', () =>
    withRollback(async (db) => {
      const h = createHarness(db, { devLoginEnabled: true });
      const res = await h.http.post('/api/v1/auth/dev').send({ name: 'Tester!' });
      expect(res.status).toBe(400);
    }));
});
