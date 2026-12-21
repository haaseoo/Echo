import { randomInt } from 'node:crypto';

/**
 * 스레드별 익명 닉네임: 형용사 + 동물. 스레드에 처음 게시·참여할 때 만들고 그 스레드 안에서 재사용합니다.
 * 같은 스레드 안의 중복은 thread_participants의 (memo_id, nickname) 유일 제약으로 막습니다.
 * 사용자가 직접 바꿀 수 없고, 다른 스레드에서는 새로 뽑습니다.
 */
const ADJECTIVES = [
  '조용한',
  '느긋한',
  '반짝이는',
  '수줍은',
  '용감한',
  '졸린',
  '명랑한',
  '다정한',
  '엉뚱한',
  '씩씩한',
  '포근한',
  '날쌘',
  '꼼꼼한',
  '배고픈',
  '배부른',
  '신난',
  '차분한',
  '호기심 많은',
  '부지런한',
  '장난치는',
  '산책하는',
  '노래하는',
  '춤추는',
  '달리는',
  '웃는',
  '생각하는',
  '느린',
  '빠른',
  '사랑스러운',
] as const;

const ANIMALS = [
  '고양이',
  '강아지',
  '수달',
  '다람쥐',
  '토끼',
  '판다',
  '펭귄',
  '상어',
  '여우',
  '부엉이',
  '고래',
  '돌고래',
  '거북이',
  '햄스터',
  '코알라',
  '알파카',
  '참새',
  '원숭이',
  '양',
  '오리',
  '사슴',
  '너구리',
  '해달',
  '두더지',
  '고슴도치',
  '라쿤',
  '물개',
  '기린',
  '코끼리',
  '카피바라',
  '미어캣',
  '앵무새',
  '청설모',
] as const;

/** 탈퇴한 작성자의 메모가 만료 전까지 남아 있을 때 표시하는 이름 */
export const WITHDRAWN_NICKNAME = '탈퇴한 사용자';

export function randomNickname(): string {
  return `${ADJECTIVES[randomInt(ADJECTIVES.length)]} ${ANIMALS[randomInt(ANIMALS.length)]}`;
}

/** 이미 쓰인 닉네임을 피해 하나를 고릅니다. 조합(900개)이 부족하면 번호를 붙입니다. */
export function pickNickname(taken: ReadonlySet<string>): string {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const candidate = randomNickname();
    if (!taken.has(candidate)) return candidate;
  }
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${randomNickname()} ${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}
