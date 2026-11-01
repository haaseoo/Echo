import { PlaceholderScreen } from '@/components/placeholder-screen';
import { ServerStatus } from '@/components/server-status';

export default function MapScreen() {
  return (
    <PlaceholderScreen title="지도" description="카카오 지도와 주변 메모가 들어갈 화면입니다.">
      <ServerStatus />
    </PlaceholderScreen>
  );
}
