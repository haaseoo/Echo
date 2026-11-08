/**
 * 작성 화면(모달)과 지도 화면 사이의 알림입니다.
 * 메모가 공개되면 지도가 주변 메모를 다시 불러오고 안내를 띄웁니다.
 */
type Listener = () => void;

const listeners = new Set<Listener>();

export const memoEvents = {
  published() {
    listeners.forEach((listener) => listener());
  },
  onPublished(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
