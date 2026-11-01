import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app';
import { createLogger } from './logger';

function capture() {
  const lines: string[] = [];
  return { lines, stream: { write: (line: string) => void lines.push(line) } };
}

describe('위치 정보 로그 차단', () => {
  it('깊이와 무관하게 좌표 키와 본문을 제거하고 나머지는 유지한다', () => {
    const { lines, stream } = capture();
    createLogger('info', stream).info({
      lat: 37.1,
      lng: 127.1,
      memo: { gridId: 'g1', location: { latitude: 37.1, Longitude: 127.1 } },
      points: [{ lon: 127.1, keep: 1 }],
      body: { text: 'secret' },
    });

    const entry = JSON.parse(lines[0]!);
    expect(entry.memo).toEqual({ gridId: 'g1', location: {} });
    expect(entry.points).toEqual([{ keep: 1 }]);
    expect(lines[0]).not.toContain('37.1');
    expect(lines[0]).not.toContain('127.1');
    expect(lines[0]).not.toContain('secret');
  });

  it('요청 로그에 쿼리스트링의 좌표가 남지 않는다', async () => {
    const { lines, stream } = capture();
    const app = createApp({
      logger: createLogger('info', stream),
      getPostgisVersion: async () => '3.6.0',
    });

    await request(app).get('/health?lat=37.123&lng=127.456');

    const output = lines.join('');
    expect(output).toContain('"path":"/health"');
    expect(output).not.toContain('37.123');
    expect(output).not.toContain('127.456');
  });
});
