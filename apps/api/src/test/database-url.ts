/**
 * 테스트 전용 DB 주소. 개발 DB(echo)에 쌓인 데이터가 테스트 결과에 영향을 주지 않도록
 * 같은 서버의 echo_test 데이터베이스를 씁니다. TEST_DATABASE_URL로 바꿀 수 있습니다.
 */
export const DEFAULT_ADMIN_URL = 'postgres://echo:echo_dev@127.0.0.1:5432/echo';

export function testDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const url = new URL(process.env.DATABASE_URL ?? DEFAULT_ADMIN_URL);
  url.pathname = '/echo_test';
  return url.toString();
}
