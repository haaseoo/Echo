import type { ArchiveItem, ArchiveKind, ArchiveRegion } from '@echo/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useCallback, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { ArchiveCard } from '@/components/archive-card';
import { SettingsScreen } from '@/components/settings';
import { Color, Fonts, Space, Typography } from '@/constants/theme';
import { api } from '@/lib/api';
import { dayTitle, groupBy, itemsInPlace, monthTitle } from '@/lib/archive';
import { REGIONS } from '@/lib/korea-map';

/** 아카이브 지도와 같은 범위까지만 받습니다 (50개 × 10쪽). */
const PAGE_SIZE = 50;
const MAX_PAGES = 10;

/**
 * 아카이브 지도에서 고른 장소(예: 경기 › 만안구)의 내 메모 또는 스크랩 목록.
 * 공개 중인 메모는 눌러서 상세로 갑니다. 서버의 개인 보관함 API만 씁니다.
 */
export default function ArchivePlaceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ kind?: string; region?: string; place?: string }>();
  const kind: ArchiveKind = params.kind === 'scrap' ? 'scrap' : 'own';
  const region = REGIONS.find((item) => item.id === params.region);
  const place = params.place ?? '';

  const [items, setItems] = useState<ArchiveItem[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const generation = useRef(0);

  // 상세에서 돌아올 때 남은 시간·답장 수가 바뀌었을 수 있어 다시 받습니다.
  useFocusEffect(
    useCallback(() => {
      if (!region) return;
      const run = ++generation.current;
      void (async () => {
        try {
          const loaded: ArchiveItem[] = [];
          let cursor: string | undefined;
          for (let page = 0; page < MAX_PAGES; page += 1) {
            const result = await api.listArchive(kind, cursor, PAGE_SIZE);
            loaded.push(...result.items);
            cursor = result.nextCursor ?? undefined;
            if (!cursor) break;
          }
          if (run !== generation.current) return;
          setItems(itemsInPlace(loaded, region.id as ArchiveRegion, place));
          setState('ready');
        } catch {
          if (run !== generation.current) return;
          setState((previous) => (previous === 'ready' ? 'ready' : 'error'));
        }
      })();
    }, [kind, region, place]),
  );

  const openMemo = (item: ArchiveItem) => {
    if (item.memoId) router.push({ pathname: '/memo', params: { id: item.memoId } });
  };

  const now = new Date();
  // 아카이브 목록과 같게: 내 메모는 날짜별, 스크랩은 달별로 묶습니다.
  const sections = groupBy(items, (item) =>
    kind === 'own' ? dayTitle(item.date, now) : monthTitle(item.date, now),
  );

  return (
    <SettingsScreen title={place || '장소'}>
      <Text style={styles.summary}>
        {region?.name ?? ''}
        {state === 'ready' ? ` · ${kind === 'own' ? '내 메모' : '스크랩'} ${items.length}` : ''}
      </Text>
      {!region ? (
        <Text style={styles.message}>장소를 찾지 못했어요.</Text>
      ) : state === 'loading' ? (
        <Text style={styles.message}>불러오는 중…</Text>
      ) : state === 'error' ? (
        <Text style={styles.message}>불러오지 못했어요. 다시 들어와 주세요.</Text>
      ) : items.length === 0 ? (
        <Text style={styles.message}>
          {kind === 'own' ? '이곳에 남긴 메모가 없어요.' : '이곳에서 스크랩한 메모가 없어요.'}
        </Text>
      ) : (
        sections.map((section) => (
          <Fragment key={section.title}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            {section.data.map((item) => (
              <ArchiveCard key={item.id} item={item} now={now} onPress={openMemo} inset={false} />
            ))}
          </Fragment>
        ))
      )}
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  summary: {
    fontFamily: Fonts.regular,
    ...Typography.label1,
    color: Color.fg.neutralMuted,
  },
  sectionTitle: {
    fontFamily: Fonts.semiBold,
    ...Typography.body1,
    color: Color.fg.neutralMuted,
    marginTop: Space.x3,
  },
  message: {
    fontFamily: Fonts.regular,
    ...Typography.label1,
    color: Color.fg.neutralMuted,
    textAlign: 'center',
    paddingTop: 60,
  },
});
