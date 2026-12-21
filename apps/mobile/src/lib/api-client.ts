import {
  API_PREFIX,
  archivePageSchema,
  authTokensSchema,
  errorResponseSchema,
  meSchema,
  memoPageSchema,
  memoThreadSchema,
  memoWriteResultSchema,
  nearbyResponseSchema,
  reactionSummarySchema,
  replyPageSchema,
  replyWriteResultSchema,
  scrapResultSchema,
  type ArchiveKind,
  type ArchivePage,
  type CreateMemoRequest,
  type ErrorCode,
  type LocationInput,
  type MemoThread,
  type MemoPage,
  type MemoWriteResult,
  type ModerationCategory,
  type NearbyResponse,
  type ReactionKind,
  type ReactionSummary,
  type ReplyPage,
  type ReplyWriteResult,
  type Me,
  type SocialProvider,
} from '@echo/shared';

import type { SessionStore } from './session';

/** 서버 오류 응답 또는 네트워크 오류. code가 NETWORK이면 서버에 닿지 못한 것입니다. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK',
    message: string,
    readonly retryAfterSeconds?: number,
    readonly categories?: ModerationCategory[],
  ) {
    super(message);
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  auth?: boolean;
};

type Fetch = typeof fetch;

/**
 * /api/v1 클라이언트. 액세스 토큰이 만료되면(TOKEN_EXPIRED) 리프레시 토큰으로 한 번 재발급하고 다시 요청합니다.
 * 재발급에 실패하면 세션을 지웁니다.
 */
export function createApiClient(options: {
  baseUrl: string;
  session: SessionStore;
  fetch?: Fetch;
}) {
  const fetchImpl = options.fetch ?? ((...args: Parameters<Fetch>) => fetch(...args));
  let refreshing: Promise<boolean> | null = null;

  async function send(
    path: string,
    { method = 'GET', body, headers = {}, auth = true }: RequestOptions,
  ) {
    const session = options.session.get();
    const allHeaders: Record<string, string> = { ...headers };
    if (body !== undefined) allHeaders['content-type'] = 'application/json';
    if (auth && session) allHeaders.authorization = `Bearer ${session.accessToken}`;

    let response: Response;
    try {
      response = await fetchImpl(`${options.baseUrl}${API_PREFIX}${path}`, {
        method,
        headers: allHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiRequestError(0, 'NETWORK', '서버에 연결할 수 없어요.');
    }
    const json: unknown = response.status === 204 ? null : await response.json().catch(() => null);
    return { status: response.status, json };
  }

  function toError(status: number, json: unknown) {
    const parsed = errorResponseSchema.safeParse(json);
    if (!parsed.success)
      return new ApiRequestError(status, 'INTERNAL', '잠시 후 다시 시도해 주세요.');
    const { code, message, retryAfterSeconds, categories } = parsed.data.error;
    return new ApiRequestError(
      status,
      code,
      message,
      retryAfterSeconds,
      categories as ModerationCategory[] | undefined,
    );
  }

  async function refresh(): Promise<boolean> {
    const session = options.session.get();
    if (!session) return false;
    const { status, json } = await send('/auth/refresh', {
      method: 'POST',
      body: { refreshToken: session.refreshToken },
      auth: false,
    });
    const tokens =
      status === 200 ? authTokensSchema.safeParse((json as { data?: unknown })?.data) : null;
    if (!tokens?.success) {
      options.session.set(null);
      return false;
    }
    options.session.set({
      accessToken: tokens.data.accessToken,
      refreshToken: tokens.data.refreshToken,
    });
    return true;
  }

  /** 성공하면 상태 코드와 `data`를, 실패하면 ApiRequestError를 던집니다. */
  async function request(path: string, init: RequestOptions = {}) {
    let result = await send(path, init);
    if (
      result.status === 401 &&
      init.auth !== false &&
      toError(401, result.json).code === 'TOKEN_EXPIRED'
    ) {
      // 동시에 여러 요청이 만료되어도 재발급은 한 번만 합니다.
      refreshing ??= refresh().finally(() => {
        refreshing = null;
      });
      if (await refreshing) result = await send(path, init);
    }
    if (result.status >= 400) throw toError(result.status, result.json);
    return { status: result.status, data: (result.json as { data?: unknown } | null)?.data };
  }

  return {
    request,

    /** 개발용 로그인. 서버의 DEV_LOGIN_ENABLED가 꺼져 있으면 404입니다. */
    async devLogin(name: string) {
      const { data } = await request('/auth/dev', { method: 'POST', body: { name }, auth: false });
      const tokens = authTokensSchema.parse(data);
      options.session.set({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
    },

    /**
     * 카카오·네이버 로그인. 앱이 제공자 SDK에서 받은 액세스 토큰을 서버에 보내면 서버가 검증한 뒤 Echo 토큰을 줍니다.
     * 탈퇴 후 30일 안에 같은 계정으로 들어오면 계정이 복구되고 `restored`가 true입니다.
     * 제공자 토큰은 요청 본문으로만 보내며 어디에도 남기지 않습니다.
     */
    async socialLogin(
      provider: SocialProvider,
      accessToken: string,
    ): Promise<{ restored: boolean }> {
      const { data } = await request(`/auth/${provider}`, {
        method: 'POST',
        body: { accessToken },
        auth: false,
      });
      const tokens = authTokensSchema.parse(data);
      options.session.set({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
      return { restored: tokens.restored };
    },

    /** 로그아웃. 서버의 세션을 폐기하고 기기의 세션을 지웁니다. 서버 요청이 실패해도 기기에서는 로그아웃합니다. */
    async logout() {
      const current = options.session.get();
      options.session.set(null);
      if (!current) return;
      await request('/auth/logout', {
        method: 'POST',
        body: { refreshToken: current.refreshToken },
        auth: false,
      }).catch(() => undefined);
    },

    /** 내 계정 정보 (로그인 수단, 가입일, 답장 알림 설정) */
    async me(): Promise<Me> {
      const { data } = await request('/me');
      return meSchema.parse(data);
    },

    /** 회원 탈퇴. 성공하면 기기의 세션도 지웁니다. */
    async deleteAccount() {
      await request('/me', { method: 'DELETE' });
      options.session.set(null);
    },

    /** 메모 작성. 같은 제출을 다시 보낼 때는 같은 requestKey를 씁니다. */
    async createMemo(input: CreateMemoRequest, requestKey: string): Promise<MemoWriteResult> {
      const { data } = await request('/memos', {
        method: 'POST',
        body: input,
        headers: { 'idempotency-key': requestKey },
      });
      return memoWriteResultSchema.parse(data);
    },

    /** 내 메모 수정 (작성자만, 공개 후 10분 안). 본문이 바뀌면 다시 검토합니다. */
    async updateMemo(memoId: string, body: string): Promise<MemoWriteResult> {
      const { data } = await request(`/memos/${encodeURIComponent(memoId)}`, {
        method: 'PATCH',
        body: { body },
      });
      return memoWriteResultSchema.parse(data);
    },

    /** 내 메모 삭제 */
    async deleteMemo(memoId: string) {
      await request(`/memos/${encodeURIComponent(memoId)}`, { method: 'DELETE' });
    },

    /** 내 답장 삭제 */
    async deleteReply(memoId: string, replyId: string) {
      await request(`/memos/${encodeURIComponent(memoId)}/replies/${encodeURIComponent(replyId)}`, {
        method: 'DELETE',
      });
    },

    /** 내가 있는 격자의 메모 목록. 격자 ID와 위치는 본문으로만 보냅니다. */
    async listInCell(input: {
      gridId: string;
      location: LocationInput;
      cursor?: string;
      limit?: number;
    }): Promise<MemoPage> {
      const { data } = await request('/memos/in-cell', { method: 'POST', body: input });
      return memoPageSchema.parse(data);
    },

    /**
     * 메모 상세(메모, 반응, 답장 미리보기). 같은 격자 안이거나 이미 답장한 참여자여야 합니다.
     * 위치는 본문으로만 보내며, 위치를 확인하지 못했으면 생략합니다(참여자만 통과).
     */
    async thread(memoId: string, location?: LocationInput): Promise<MemoThread> {
      const { data } = await request(`/memos/${encodeURIComponent(memoId)}/thread`, {
        method: 'POST',
        body: { location },
      });
      return memoThreadSchema.parse(data);
    },

    /** 답장 목록 (오래된 순). 미리보기 다음부터 cursor로 이어서 받습니다. */
    async listReplies(
      memoId: string,
      input: { location?: LocationInput; cursor?: string; limit?: number },
    ): Promise<ReplyPage> {
      const { data } = await request(`/memos/${encodeURIComponent(memoId)}/replies/list`, {
        method: 'POST',
        body: input,
      });
      return replyPageSchema.parse(data);
    },

    /** 답장 작성. 같은 제출을 다시 보낼 때는 같은 requestKey를 씁니다. */
    async createReply(
      memoId: string,
      input: { body: string; parentReplyId?: string; location?: LocationInput },
      requestKey: string,
    ): Promise<ReplyWriteResult> {
      const { data } = await request(`/memos/${encodeURIComponent(memoId)}/replies`, {
        method: 'POST',
        body: input,
        headers: { 'idempotency-key': requestKey },
      });
      return replyWriteResultSchema.parse(data);
    },

    /** 내 보관함(아카이브) 목록. own: 내 메모(검토 중 포함), scrap: 스크랩. 최신 보관순 */
    async listArchive(kind: ArchiveKind, cursor?: string, limit = 20): Promise<ArchivePage> {
      const query = new URLSearchParams({ kind, limit: String(limit) });
      if (cursor) query.set('cursor', cursor);
      const { data } = await request(`/me/archive?${query.toString()}`);
      return archivePageSchema.parse(data);
    },

    /** 스크랩(내 아카이브에 보관)·취소. 보관은 위치 또는 참여자 확인이 필요하고, 취소는 필요 없습니다. */
    async setScrap(memoId: string, scrapped: boolean, location?: LocationInput): Promise<boolean> {
      const path = `/memos/${encodeURIComponent(memoId)}/scrap`;
      const { data } = scrapped
        ? await request(path, { method: 'PUT', body: { location } })
        : await request(path, { method: 'DELETE' });
      return scrapResultSchema.parse(data).scrapped;
    },

    /** 반응 남기기·바꾸기. kind가 null이면 취소합니다. */
    async setReaction(
      memoId: string,
      input: { kind: ReactionKind; active: boolean; location?: LocationInput },
    ): Promise<ReactionSummary> {
      const { data } = await request(`/memos/${encodeURIComponent(memoId)}/reaction`, {
        method: 'PUT',
        body: input,
      });
      return reactionSummarySchema.parse(data);
    },

    async nearby(location: LocationInput): Promise<NearbyResponse> {
      const { data } = await request('/memos/nearby', { method: 'POST', body: { location } });
      return nearbyResponseSchema.parse(data);
    },
  };
}
