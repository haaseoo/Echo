import type { ErrorCode, ErrorResponse } from '@echo/shared';
import type { ErrorRequestHandler } from 'express';
import type { Logger } from 'pino';
import type { z } from 'zod';

type ErrorExtra = Omit<ErrorResponse['error'], 'code' | 'message'>;

/** API 오류. 메시지는 사용자에게 보여도 되는 내용만 담습니다. 좌표나 본문을 넣지 않습니다. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly extra: ErrorExtra = {},
  ) {
    super(message);
  }

  toResponse(): ErrorResponse {
    return { error: { code: this.code, message: this.message, ...this.extra } };
  }
}

/** 요청 본문을 검사합니다. 실패 응답과 로그에 입력값을 포함하지 않습니다. */
export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.output<T> {
  const result = schema.safeParse(body ?? {});
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.') || '본문'))];
    throw new ApiError(
      400,
      'VALIDATION_FAILED',
      `요청 형식이 올바르지 않습니다: ${fields.join(', ')}`,
    );
  }
  return result.data;
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  // Express는 인자가 4개인 함수만 오류 처리기로 인식하므로 _next를 남겨 둡니다.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return (err, _req, res, _next) => {
    if (err instanceof ApiError) {
      res.status(err.status).json(err.toResponse());
      return;
    }
    // express.json()의 파싱 오류. 원문이 담길 수 있는 err.body는 기록하지 않습니다.
    const type = (err as { type?: string }).type;
    if (type === 'entity.parse.failed' || type === 'entity.too.large') {
      const error = new ApiError(
        type === 'entity.too.large' ? 413 : 400,
        'VALIDATION_FAILED',
        type === 'entity.too.large' ? '요청이 너무 큽니다.' : 'JSON 형식이 올바르지 않습니다.',
      );
      res.status(error.status).json(error.toResponse());
      return;
    }
    logger.error(
      { err: { name: err?.name, message: err?.message, stack: err?.stack } },
      'unhandled error',
    );
    res.status(500).json(new ApiError(500, 'INTERNAL', '잠시 후 다시 시도해 주세요.').toResponse());
  };
}
