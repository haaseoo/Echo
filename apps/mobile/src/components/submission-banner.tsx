import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { MapToast } from '@/components/map-toast';
import { useSubmission } from '@/hooks/use-submission';
import { submissions } from '@/lib/api';

/** 공개 토스트를 보여 주는 시간 (피그마 「게시 흐름 (v2)」: 2~3초) */
const PUBLISHED_VISIBLE_MS = 3000;

/** 지도에 게시 안내 카드가 떠 있는지. 지도는 카드를 한 번에 하나만 띄우므로 다른 카드를 가릴 때 씁니다. */
export function isSubmissionBannerShown(submission: ReturnType<typeof useSubmission>): boolean {
  if (!submission) return false;
  if (submission.status === 'published') return true;
  return (
    (submission.status === 'sending' || submission.status === 'failed') && submission.background
  );
}

/**
 * 지도 위에 내 메모 게시 결과를 안내합니다 (피그마 「게시 완료 - 지도 + 토스트」「게시 - 확인이 길어질 때」).
 * 작성 시트에서 기다리는 동안은 시트가 안내하므로 지도에는 띄우지 않습니다.
 * 보류·차단은 결과 시트(submission-result)로 안내합니다.
 */
export function SubmissionBanner() {
  const router = useRouter();
  const submission = useSubmission();

  useEffect(() => {
    if (submission?.status !== 'published') return;
    const timer = setTimeout(() => submissions.dismiss(), PUBLISHED_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [submission]);

  if (!submission) return null;

  switch (submission.status) {
    case 'sending':
      if (!submission.background) return null;
      return (
        <MapToast
          emphasis
          icon="bell"
          title="확인이 끝나면 알려드릴게요"
          description="공개되면 지도에 바로 보여요."
        />
      );
    case 'published': {
      const { memoId } = submission;
      return (
        <MapToast
          emphasis
          icon="check"
          title="메모를 남겼어요"
          description="24시간 동안 이 근처에서 볼 수 있어요."
          action={{
            label: '보기',
            onPress: () => {
              submissions.dismiss();
              router.push({ pathname: '/memo', params: { id: memoId } });
            },
          }}
        />
      );
    }
    case 'failed':
      if (!submission.background) return null;
      return (
        <MapToast
          icon="alert"
          title="메모를 남기지 못했어요"
          description={submission.message}
          action={
            submission.retryable
              ? { label: '다시', onPress: () => void submissions.retry() }
              : { label: '닫기', onPress: submissions.dismiss }
          }
          onClose={submission.retryable ? submissions.dismiss : undefined}
        />
      );
    default:
      return null;
  }
}
