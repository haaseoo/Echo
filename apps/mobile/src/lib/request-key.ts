/**
 * 메모 작성 요청의 Idempotency-Key (UUID v4 형식).
 *
 * 같은 제출을 다시 보낼 때(네트워크 오류 후 재시도) 같은 키를 써서 메모가 두 번 생기지 않게 합니다.
 * 보안용 값이 아니라 사용자 안에서 요청을 구분하는 값이므로 Math.random으로 충분합니다.
 */
export function createRequestKey(random: () => number = Math.random): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(random() * 16).toString(16));
  hex[12] = '4';
  hex[16] = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  const s = hex.join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
