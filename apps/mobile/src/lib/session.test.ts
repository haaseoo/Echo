import { describe, expect, it } from 'vitest';

import { createSessionStore, type Session, type SessionStorage } from './session';

const saved: Session = { accessToken: 'saved-access', refreshToken: 'saved-refresh' };
const fresh: Session = { accessToken: 'fresh-access', refreshToken: 'fresh-refresh' };

/** 가짜 저장 장치. 불러오기를 직접 풀어 줄 수 있어 순서를 시험하기 좋습니다. */
function fakeStorage(initial: Session | null) {
  const writes: (Session | null)[] = [];
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const storage: SessionStorage = {
    async load() {
      await gate;
      return initial;
    },
    async save(session) {
      writes.push(session);
    },
  };
  return { storage, writes, release };
}

describe('세션 저장소', () => {
  it('저장 장치가 없으면 처음부터 준비된 메모리 저장소다', () => {
    const store = createSessionStore();
    expect(store.isReady()).toBe(true);
    expect(store.get()).toBeNull();
    store.set(fresh);
    expect(store.get()).toEqual(fresh);
  });

  it('연결하면 저장된 세션을 불러오고 그동안은 준비되지 않은 상태다', async () => {
    const store = createSessionStore();
    const { storage, release } = fakeStorage(saved);

    const connecting = store.connect(storage);
    expect(store.isReady()).toBe(false);
    expect(store.get()).toBeNull();

    release();
    await connecting;
    expect(store.isReady()).toBe(true);
    expect(store.get()).toEqual(saved);
  });

  it('불러오기가 끝나면 구독자에게 알린다', async () => {
    const store = createSessionStore();
    const { storage, release } = fakeStorage(saved);
    let calls = 0;
    store.subscribe(() => {
      calls += 1;
    });

    const connecting = store.connect(storage);
    const afterConnect = calls;
    release();
    await connecting;
    expect(calls).toBeGreaterThan(afterConnect);
  });

  it('저장된 세션이 없으면 로그아웃 상태로 준비된다', async () => {
    const store = createSessionStore();
    const { storage, release } = fakeStorage(null);
    const connecting = store.connect(storage);
    release();
    await connecting;
    expect(store.isReady()).toBe(true);
    expect(store.get()).toBeNull();
  });

  it('값이 바뀔 때마다 저장하고, 로그아웃하면 지운다', async () => {
    const store = createSessionStore();
    const { storage, writes, release } = fakeStorage(null);
    const connecting = store.connect(storage);
    release();
    await connecting;

    store.set(fresh);
    store.set(null);
    expect(writes).toEqual([fresh, null]);
  });

  it('불러오는 중에 로그인하면 불러온 값이 덮어쓰지 않는다', async () => {
    const store = createSessionStore();
    const { storage, release } = fakeStorage(saved);

    const connecting = store.connect(storage);
    store.set(fresh);
    release();
    await connecting;

    expect(store.get()).toEqual(fresh);
    expect(store.isReady()).toBe(true);
  });

  it('불러오기에 실패하면 로그아웃 상태로 준비된다', async () => {
    const store = createSessionStore();
    await store.connect({
      load: () => Promise.reject(new Error('읽기 실패')),
      save: async () => {},
    });
    expect(store.isReady()).toBe(true);
    expect(store.get()).toBeNull();
  });

  it('저장에 실패해도 이번 실행의 로그인은 유지된다', async () => {
    const store = createSessionStore();
    const { storage, release } = fakeStorage(null);
    const failing: SessionStorage = {
      load: storage.load,
      save: () => Promise.reject(new Error('쓰기 실패')),
    };
    const connecting = store.connect(failing);
    release();
    await connecting;

    store.set(fresh);
    expect(store.get()).toEqual(fresh);
    // 거부된 저장이 처리되지 않은 오류로 번지지 않는지 한 턴 기다려 확인합니다.
    await Promise.resolve();
  });
});
