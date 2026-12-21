import type { Me } from '@echo/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useSession } from '@/hooks/use-session';
import { api } from '@/lib/api';

/** 내 계정 정보. 화면에 들어올 때마다 다시 받아옵니다. 로그인하지 않았으면 null입니다. */
export function useMe() {
  const session = useSession();
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!session) {
        setMe(null);
        return;
      }
      let active = true;
      setFailed(false);
      api.me().then(
        (value) => active && setMe(value),
        () => active && setFailed(true),
      );
      return () => {
        active = false;
      };
    }, [session]),
  );

  return { me: session ? me : null, loggedIn: session !== null, failed };
}

export const PROVIDER_LABELS = { kakao: '카카오', naver: '네이버', dev: '개발용 계정' } as const;

/** 마이페이지 계정 줄. 받침에 따라 조사가 달라 문장째 둡니다 (계정으로, 카카오로). */
export const PROVIDER_LOGIN_LABELS = {
  kakao: '카카오로 로그인함',
  naver: '네이버로 로그인함',
  dev: '개발용 계정으로 로그인함',
} as const;

/** '2026-11-02T…' → '2026년 11월 2일' (한국 시간) */
export function joinedLabel(createdAt: string): string {
  const parts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(createdAt));
  return parts;
}
