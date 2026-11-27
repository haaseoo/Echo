import {
  REACTION_KINDS,
  REPLY_MAX_LENGTH,
  type LocationInput,
  type MemoThread,
  type ReactionKind,
  type Reply,
} from '@echo/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowUp, Bookmark, Ellipsis, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MapToast } from '@/components/map-toast';
import { MemoMenu } from '@/components/memo-menu';
import { ReactionButton } from '@/components/reaction-button';
import { RemainBadge } from '@/components/remain-badge';
import { SheetHandle } from '@/components/sheet-handle';
import { SheetKeyboardAvoider } from '@/components/sheet-keyboard-avoider';
import { Fonts, Palette } from '@/constants/theme';
import { getFreshLocation } from '@/lib/fresh-location';
import { dayLabel } from '@/lib/dates';
import { api, ApiRequestError } from '@/lib/api';
import { remainingLabel } from '@/lib/grid-overlay';
import { memoEvents } from '@/lib/memo-events';
import {
  bodyStatus,
  isAccuracyEnough,
  readErrorMessage,
  replyErrorMessage,
  scrapErrorMessage,
} from '@/lib/memo-messages';
import { toggleReaction } from '@/lib/reactions';
import { createRequestKey } from '@/lib/request-key';

/** "더 보기"에서 한 번에 받는 답장 수. 남은 답장을 끝까지 이어서 받습니다. */
const MORE_PAGE_SIZE = 50;

type State =
  { phase: 'loading' } | { phase: 'error'; message: string } | ({ phase: 'ready' } & MemoThread);

/**
 * 기기 위치를 새로 확인합니다. 정확도가 부족하거나 확인하지 못하면 undefined를 돌려주고,
 * 서버가 참여자 여부로 판단합니다(이미 답장한 사람은 위치 없이 접근 가능).
 */
async function currentLocation(): Promise<LocationInput | undefined> {
  try {
    const coords = await getFreshLocation();
    if (!isAccuracyEnough(coords.accuracy)) return undefined;
    return { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy! };
  } catch {
    return undefined;
  }
}

/**
 * 메모 상세 (장소의 메모 목록에서 여는 모달). 메모, 반응, 답장을 보여 주고 답장을 남깁니다.
 *
 * 본문은 같은 격자 안이거나 이미 답장한 참여자만 열람할 수 있어 열 때마다 위치를 새로 확인합니다.
 * URL에는 메모 ID만 넣고 위치는 요청 본문으로만 보냅니다.
 */
export default function MemoScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [loadingMore, setLoadingMore] = useState(false);

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Reply | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; warning: boolean } | null>(null);
  // 답장을 남긴 직후 안내 카드와 남은 시간 배지 강조 (피그마 「메모 상세 - 답장 보낸 직후 (v2)」)
  const [replyToast, setReplyToast] = useState<string | null>(null);
  const [extendedKey, setExtendedKey] = useState(0);
  useEffect(() => {
    if (!replyToast) return;
    const timer = setTimeout(() => setReplyToast(null), REPLY_TOAST_MS);
    return () => clearTimeout(timer);
  }, [replyToast]);
  // 네트워크 오류 뒤 같은 내용을 다시 보낼 때 같은 키를 써서 답장이 두 번 생기지 않게 합니다.
  const pendingKey = useRef<{ key: string; signature: string } | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id) {
      setState({
        phase: 'error',
        message: readErrorMessage({ code: 'MEMO_NOT_FOUND', message: '' }),
      });
      return;
    }
    try {
      const thread = await api.thread(id, await currentLocation());
      setState({ phase: 'ready', ...thread });
    } catch (err) {
      setState({
        phase: 'error',
        message:
          err instanceof ApiRequestError
            ? readErrorMessage(err)
            : readErrorMessage({ code: '', message: '' }),
      });
    }
  }, [id]);

  // 메모 수정 화면에서 돌아오면 고친 내용을 다시 불러옵니다.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (state.phase !== 'ready') {
    return (
      <SafeAreaView style={styles.container}>
        <Header onClose={() => router.back()} />
        <View style={styles.center}>
          {state.phase === 'loading' ? (
            <>
              <ActivityIndicator color={Palette.green} />
              <Text style={styles.caption}>위치를 확인하고 있어요.</Text>
            </>
          ) : (
            <>
              <Text style={[styles.body, styles.centerText]}>{state.message}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setState({ phase: 'loading' });
                  void load();
                }}
                hitSlop={8}
              >
                <Text style={styles.action}>다시 시도</Text>
              </Pressable>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const { memo, reactions, replies, replyCount, scrapped } = state;
  const hiddenCount = replyCount - replies.items.length;
  const body = bodyStatus(text);
  const canSend = body.length > 0 && body.length <= REPLY_MAX_LENGTH && !sending;

  const react = async (kind: ReactionKind) => {
    const previous = reactions;
    const { active, optimistic } = toggleReaction(previous, kind);
    setState((s) => (s.phase === 'ready' ? { ...s, reactions: optimistic } : s));
    try {
      const summary = await api.setReaction(memo.id, {
        kind,
        active,
        location: await currentLocation(),
      });
      setState((s) => (s.phase === 'ready' ? { ...s, reactions: summary } : s));
    } catch (err) {
      setState((s) => (s.phase === 'ready' ? { ...s, reactions: previous } : s));
      setNotice({
        text:
          err instanceof ApiRequestError
            ? readErrorMessage(err)
            : readErrorMessage({ code: '', message: '' }),
        warning: true,
      });
    }
  };

  const toggleScrap = async () => {
    if (!memo.scrapAllowed) {
      setNotice({
        text: scrapErrorMessage({ code: 'SCRAP_NOT_ALLOWED', message: '' }),
        warning: true,
      });
      return;
    }
    const next = !scrapped;
    setState((s) => (s.phase === 'ready' ? { ...s, scrapped: next } : s));
    try {
      const saved = await api.setScrap(memo.id, next, next ? await currentLocation() : undefined);
      setState((s) => (s.phase === 'ready' ? { ...s, scrapped: saved } : s));
      setNotice({
        text: saved ? '아카이브에 보관했어요.' : '스크랩을 취소했어요.',
        warning: false,
      });
    } catch (err) {
      setState((s) => (s.phase === 'ready' ? { ...s, scrapped: !next } : s));
      setNotice({
        text: scrapErrorMessage(
          err instanceof ApiRequestError ? err : { code: 'INTERNAL', message: '' },
        ),
        warning: true,
      });
    }
  };

  const loadAll = async () => {
    if (loadingMore || !replies.nextCursor) return;
    setLoadingMore(true);
    try {
      const location = await currentLocation();
      let cursor: string | null = replies.nextCursor;
      const items: Reply[] = [];
      while (cursor) {
        const page = await api.listReplies(memo.id, { location, cursor, limit: MORE_PAGE_SIZE });
        items.push(...page.items);
        cursor = page.nextCursor;
      }
      setState((s) =>
        s.phase === 'ready'
          ? { ...s, replies: { items: [...s.replies.items, ...items], nextCursor: null } }
          : s,
      );
    } catch (err) {
      setNotice({
        text:
          err instanceof ApiRequestError
            ? readErrorMessage(err)
            : readErrorMessage({ code: '', message: '' }),
        warning: true,
      });
    } finally {
      setLoadingMore(false);
    }
  };

  const startReply = (reply: Reply | null) => {
    setReplyTo(reply);
    setNotice(null);
    inputRef.current?.focus();
  };

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setNotice(null);
    const signature = JSON.stringify([text, replyTo?.id ?? null]);
    if (pendingKey.current?.signature !== signature) {
      pendingKey.current = { key: createRequestKey(), signature };
    }
    try {
      const result = await api.createReply(
        memo.id,
        { body: text, parentReplyId: replyTo?.id, location: await currentLocation() },
        pendingKey.current.key,
      );
      pendingKey.current = null;
      setText('');
      setReplyTo(null);
      if (result.status === 'published') {
        const addedHours = Math.round(
          (new Date(result.expiresAt).getTime() - new Date(memo.expiresAt).getTime()) / 3_600_000,
        );
        setReplyToast(
          addedHours > 0
            ? `메모가 ${addedHours}시간 더 머물러요.`
            : '메모는 이미 가장 오래 머무는 중이에요.',
        );
        if (addedHours > 0) setExtendedKey((key) => key + 1);
        setState((s) => {
          if (s.phase !== 'ready') return s;
          // 아직 펼치지 않은 답장이 있으면 목록 끝이 아니므로 개수만 늘립니다.
          const items = s.replies.nextCursor ? s.replies.items : [...s.replies.items, result.reply];
          return {
            ...s,
            memo: { ...s.memo, expiresAt: result.expiresAt },
            replies: { ...s.replies, items },
            replyCount: s.replyCount + 1,
          };
        });
      } else {
        setNotice({ text: '답장을 검토하고 있어요. 검토를 통과하면 공개돼요.', warning: false });
      }
    } catch (err) {
      const error =
        err instanceof ApiRequestError ? err : { code: 'INTERNAL', message: '', categories: [] };
      // 결과가 확정된 오류면 다음 시도는 새 요청으로 보냅니다.
      if (error.code !== 'NETWORK' && error.code !== 'REQUEST_IN_PROGRESS') {
        pendingKey.current = null;
      }
      setNotice({ text: replyErrorMessage(error), warning: true });
    } finally {
      setSending(false);
    }
  };

  const deleteMemo = () =>
    Alert.alert('메모를 삭제할까요?', '삭제하면 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제하기',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteMemo(memo.id);
            memoEvents.published();
            router.back();
          } catch {
            Alert.alert('삭제하지 못했어요', '잠시 뒤 다시 시도해 주세요.');
          }
        },
      },
    ]);
  // 신고·숨기기(뮤트)는 2단계 기능으로 서버에 아직 없습니다 (mvp-policies "반응·뮤트·신고").
  const notReady = () => Alert.alert('준비 중이에요', '곧 열어 둘게요.');

  return (
    <SafeAreaView style={styles.container}>
      {/* 모달 시트에서는 KeyboardAvoidingView가 시트 위치를 계산하지 못해 답장 입력창이 키보드에 가려집니다. */}
      <SheetKeyboardAvoider>
        <Header onClose={() => router.back()} onMore={() => setMenuOpen(true)} />
        <MemoMenu
          visible={menuOpen}
          isMine={memo.isMine}
          onClose={() => setMenuOpen(false)}
          onEdit={() =>
            router.push({ pathname: '/memo-edit', params: { id: memo.id, body: memo.body } })
          }
          onDelete={deleteMemo}
          onReport={notReady}
          onHide={notReady}
        />

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* 원본 메모는 흰 카드, 답장은 카드 밖 목록으로 나눕니다 (피그마 「메모 상세 (시트)」). */}
          <View style={styles.card}>
            <View style={styles.info}>
              <Text style={styles.nickname}>{memo.nickname}</Text>
              <Text style={styles.caption}>
                {[dayLabel(memo.createdDate, new Date())]
                  .concat(memo.isMine ? ['내 메모'] : [])
                  .concat(memo.edited ? ['수정됨'] : [])
                  .join(' · ')}
              </Text>
              <View style={styles.flex} />
              <RemainBadge
                label={remainingLabel(memo.expiresAt, new Date())}
                highlightKey={extendedKey}
              />
            </View>
            {memo.question && (
              <Text style={styles.questionLine}>
                {memo.question.placeName} · {memo.question.body}
              </Text>
            )}
            <Text style={styles.memoBody}>{memo.body}</Text>

            <View style={styles.reactions}>
              {REACTION_KINDS.map((kind) => (
                <ReactionButton
                  key={kind}
                  kind={kind}
                  count={reactions.counts[kind]}
                  selected={reactions.mine.includes(kind)}
                  onPress={() => void react(kind)}
                />
              ))}
              <View style={styles.flex} />
              {!memo.isMine && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={scrapped ? '스크랩 취소' : '스크랩'}
                  accessibilityState={{ selected: scrapped, disabled: !memo.scrapAllowed }}
                  onPress={() => void toggleScrap()}
                  hitSlop={8}
                  style={[
                    styles.scrap,
                    scrapped && styles.reactionOn,
                    !memo.scrapAllowed && styles.disabled,
                  ]}
                >
                  <Bookmark
                    size={16}
                    strokeWidth={2}
                    color={scrapped ? Palette.textOnPrimary : Palette.text}
                    fill={scrapped ? Palette.textOnPrimary : 'none'}
                  />
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.replies}>
            <Text style={styles.sectionTitle}>
              답장 <Text style={styles.sectionCount}>{replyCount}</Text>
            </Text>
            {replyCount === 0 && (
              <Text style={[styles.caption, styles.empty]}>첫 답장을 남겨 보세요.</Text>
            )}

            {replies.items.map((reply, index) => (
              <View key={reply.id} style={[styles.reply, index > 0 && styles.replyDivider]}>
                <View style={styles.info}>
                  <Text style={styles.replyNickname}>{reply.nickname}</Text>
                  {reply.isAuthor && (
                    <View style={styles.authorBadge}>
                      <Text style={styles.authorBadgeText}>작성자</Text>
                    </View>
                  )}
                  {reply.isMine && !reply.isAuthor && <Text style={styles.caption}>나</Text>}
                </View>
                {reply.parent && (
                  <Text style={styles.caption} numberOfLines={1}>
                    ↳ {reply.parent.nickname}: {reply.parent.excerpt}
                  </Text>
                )}
                <Text style={styles.body}>{reply.body}</Text>
                <View style={styles.info}>
                  <Text style={styles.caption}>{dayLabel(reply.createdDate, new Date())}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${reply.nickname}에게 답장`}
                    onPress={() => startReply(reply)}
                    hitSlop={8}
                  >
                    <Text style={styles.caption}>답장</Text>
                  </Pressable>
                </View>
              </View>
            ))}

            {hiddenCount > 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => void loadAll()}
                disabled={loadingMore}
                style={[styles.more, styles.replyDivider]}
              >
                {loadingMore ? (
                  <ActivityIndicator color={Palette.green} />
                ) : (
                  <Text style={styles.moreLabel}>답장 {hiddenCount}개 더 보기</Text>
                )}
              </Pressable>
            )}
          </View>
        </ScrollView>

        <View style={styles.composer}>
          {replyToast && (
            <View style={styles.toast} pointerEvents="none">
              <MapToast icon="check" title="답장을 남겼어요" description={replyToast} />
            </View>
          )}
          {notice && (
            <Text style={[styles.caption, notice.warning && styles.warning]}>{notice.text}</Text>
          )}
          {replyTo && (
            <View style={styles.info}>
              <Text style={[styles.caption, styles.flex]} numberOfLines={1}>
                {replyTo.nickname}에게 답장
              </Text>
              <Pressable accessibilityRole="button" onPress={() => setReplyTo(null)} hitSlop={8}>
                <Text style={styles.caption}>취소</Text>
              </Pressable>
            </View>
          )}
          <View style={styles.inputRow}>
            {/* 입력창 높이를 감싸는 View가 정해 iOS·Android 모두 보내기 버튼과 높이가 맞습니다. */}
            <View style={styles.inputBox}>
              <TextInput
                ref={inputRef}
                value={text}
                onChangeText={(value) => {
                  setText(value);
                  setNotice(null);
                }}
                placeholder="답장 남기기"
                placeholderTextColor={Palette.textSecondary}
                multiline
                editable={!sending}
                textAlignVertical="center"
                style={styles.input}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={sending ? '보내는 중' : '보내기'}
              accessibilityState={{ disabled: !canSend }}
              onPress={() => void send()}
              disabled={!canSend}
              style={[styles.send, !canSend && styles.sendDisabled]}
            >
              {sending ? (
                <ActivityIndicator color={Palette.textOnPrimary} />
              ) : (
                <ArrowUp size={22} color={Palette.textOnPrimary} strokeWidth={2.2} />
              )}
            </Pressable>
          </View>
          {body.length > REPLY_MAX_LENGTH - 20 && (
            <Text
              style={[
                styles.caption,
                styles.counter,
                body.length > REPLY_MAX_LENGTH && styles.warning,
              ]}
            >
              {body.length} / {REPLY_MAX_LENGTH}
            </Text>
          )}
        </View>
      </SheetKeyboardAvoider>
    </SafeAreaView>
  );
}

function Header({ onClose, onMore }: { onClose: () => void; onMore?: () => void }) {
  return (
    <>
      <SheetHandle />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          onPress={onClose}
          style={styles.circle}
        >
          <X size={22} color={Palette.text} strokeWidth={2} />
        </Pressable>
        {onMore && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="메모 더보기"
            onPress={onMore}
            style={styles.circle}
          >
            <Ellipsis size={22} color={Palette.text} strokeWidth={2} />
          </Pressable>
        )}
      </View>
    </>
  );
}

/** 답장을 남긴 뒤 안내 카드를 보여 주는 시간 */
const REPLY_TOAST_MS = 3000;

/** 답장 입력창(한 줄)과 보내기 버튼의 공통 높이. */
const COMPOSER_HEIGHT = 48;
const INPUT_LINE_HEIGHT = 20;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Palette.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 16,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Palette.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  centerText: { textAlign: 'center' },
  action: { color: Palette.textBrand, fontSize: 15, fontFamily: Fonts.semiBold },
  content: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  card: {
    backgroundColor: Palette.surface,
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 20,
    gap: 16,
  },
  info: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nickname: { fontFamily: Fonts.semiBold, fontSize: 16, color: Palette.text },
  caption: {
    fontFamily: Fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: Palette.textSecondary,
  },
  authorBadge: {
    backgroundColor: Palette.brandSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  authorBadgeText: { fontFamily: Fonts.semiBold, fontSize: 12, color: Palette.textBrand },
  // 답장 입력줄 바로 위에 뜨는 안내 카드. 입력줄(composer 좌우 여백 16)과 양 끝을 맞춥니다.
  toast: { position: 'absolute', left: 16, right: 16, bottom: '100%', marginBottom: 16 },
  questionLine: { fontSize: 13, fontFamily: Fonts.semiBold, color: Palette.textSecondary },
  memoBody: { fontFamily: Fonts.regular, fontSize: 16, lineHeight: 24, color: Palette.text },
  body: { fontFamily: Fonts.regular, fontSize: 15, lineHeight: 22, color: Palette.text },
  reactions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  reactionOn: { backgroundColor: Palette.primary },
  scrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Palette.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
  replies: { paddingHorizontal: 4 },
  sectionTitle: { fontFamily: Fonts.semiBold, fontSize: 16, color: Palette.text, marginBottom: 8 },
  sectionCount: { color: Palette.textSecondary },
  empty: { paddingVertical: 12 },
  reply: { paddingVertical: 12, gap: 4 },
  replyDivider: { borderTopWidth: 1, borderTopColor: Palette.divider },
  replyNickname: { fontFamily: Fonts.semiBold, fontSize: 13, color: Palette.text },
  more: { alignItems: 'center', justifyContent: 'center', height: 48 },
  moreLabel: { fontFamily: Fonts.regular, fontSize: 14, color: Palette.textSecondary },
  composer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 8,
    backgroundColor: Palette.background,
  },
  warning: { color: Palette.error },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  inputBox: {
    flex: 1,
    minHeight: COMPOSER_HEIGHT,
    maxHeight: 120,
    justifyContent: 'center',
    borderRadius: COMPOSER_HEIGHT / 2,
    paddingHorizontal: 20,
    backgroundColor: Palette.surface,
  },
  input: {
    fontFamily: Fonts.regular,
    fontSize: 15,
    lineHeight: INPUT_LINE_HEIGHT,
    color: Palette.text,
    paddingTop: (COMPOSER_HEIGHT - INPUT_LINE_HEIGHT) / 2 - 2,
    paddingBottom: (COMPOSER_HEIGHT - INPUT_LINE_HEIGHT) / 2 - 2,
  },
  send: {
    width: COMPOSER_HEIGHT,
    height: COMPOSER_HEIGHT,
    borderRadius: COMPOSER_HEIGHT / 2,
    backgroundColor: Palette.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.3 },
  counter: { alignSelf: 'flex-end' },
});
