import type { NearbyQuestion } from '@echo/shared';

/**
 * 지도에서 누른 물음표 핀의 질문을 질문 시트(app/question.tsx)에 넘깁니다.
 * 질문 본문·답 미리보기는 지도가 이미 받아 둔 값이라, 경로 파라미터에는 질문 ID만 넣고 내용은 여기서 꺼냅니다.
 */
let current: NearbyQuestion | null = null;

export const questionStore = {
  set(question: NearbyQuestion) {
    current = question;
  },
  get(id: string | undefined): NearbyQuestion | null {
    return current && current.id === id ? current : null;
  },
};
