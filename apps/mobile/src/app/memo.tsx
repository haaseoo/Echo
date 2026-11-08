import {
  REACTION_KINDS,
  REPLY_MAX_LENGTH,
  type LocationInput,
  type MemoThread,
  type ReactionKind,
  type Reply,
} from '@echo/shared';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bookmark, HeartHandshake, PawPrint, Rose, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { api, ApiRequestError } from '@/lib/api';
import { remainingLabel } from '@/lib/grid-overlay';
import {
  bodyStatus,
  isAccuracyEnough,
  readErrorMessage,
  replyErrorMessage,
  scrapErrorMessage,
} from '@/lib/memo-messages';
import { REACTION_LABELS, toggleReaction } from '@/lib/reactions';
import { createRequestKey } from '@/lib/request-key';

const REACTION_ICONS: Record<ReactionKind, LucideIcon> = {
  hug_heart: HeartHandshake,
  paw: PawPrint,
  rose: Rose,
};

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
    const { coords } = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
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
  const theme = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [loadingMore, setLoadingMore] = useState(false);

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Reply | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ text: string; warning: boolean } | null>(null);
  // 네트워크 오류 뒤 같은 내용을 다시 보낼 때 같은 키를 써서 답장이 두 번 생기지 않게 합니다.
  const pendingKey = useRef<{ key: string; signature: string } | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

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

  useEffect(() => {
    void load();
  }, [load]);

  if (state.phase !== 'ready') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <Header onClose={() => router.back()} />
        <View style={styles.center}>
          {state.phase === 'loading' ? (
            <>
              <ActivityIndicator color={Colors.brand} />
              <Text style={[styles.caption, { color: theme.textSecondary }]}>
                위치를 확인하고 있어요.
              </Text>
            </>
          ) : (
            <>
              <Text style={[styles.body, styles.centerText, { color: theme.text }]}>
                {state.message}
              </Text>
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
  const secondary = { color: theme.textSecondary };

  const react = async (kind: ReactionKind) => {
    const previous = reactions;
    const { next, optimistic } = toggleReaction(previous, kind);
    setState((s) => (s.phase === 'ready' ? { ...s, reactions: optimistic } : s));
    try {
      const summary = await api.setReaction(memo.id, {
        kind: next,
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
        text: saved ? '스크랩북에 보관했어요.' : '스크랩을 취소했어요.',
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
        setNotice({ text: '답장을 남겼어요. 메모 공개 시간이 3시간 늘었어요.', warning: false });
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

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Header onClose={() => router.back()} />

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* 원본 메모는 카드로 묶어 아래 답장 목록과 구분합니다. */}
          <View style={[styles.memoCard, { backgroundColor: theme.surface }]}>
            <View style={styles.meta}>
              <Text style={[styles.memoNickname, { color: theme.text }]}>{memo.nickname}</Text>
              {memo.isMine && <Text style={styles.badge}>내 메모</Text>}
            </View>
            <Text style={[styles.memoBody, { color: theme.text }]}>{memo.body}</Text>
            <Text style={[styles.caption, secondary]}>
              {[memo.createdDate.replaceAll('-', '.'), remainingLabel(memo.expiresAt, new Date())]
                .concat(memo.edited ? ['수정됨'] : [])
                .join(' · ')}
            </Text>

            <View style={styles.reactions}>
              {REACTION_KINDS.map((kind) => {
                const Icon = REACTION_ICONS[kind];
                const selected = reactions.mine === kind;
                const color = selected ? Colors.brand : theme.textSecondary;
                return (
                  <Pressable
                    key={kind}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${REACTION_LABELS[kind]} ${reactions.counts[kind]}개`}
                    onPress={() => void react(kind)}
                    style={[
                      styles.reaction,
                      {
                        backgroundColor: theme.background,
                        borderColor: selected ? Colors.brand : theme.background,
                      },
                    ]}
                  >
                    <Icon size={20} color={color} strokeWidth={1.75} />
                    <Text style={[styles.reactionCount, { color }]}>{reactions.counts[kind]}</Text>
                  </Pressable>
                );
              })}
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
                    { backgroundColor: theme.background },
                    !memo.scrapAllowed && styles.disabled,
                  ]}
                >
                  <Bookmark
                    size={20}
                    strokeWidth={1.75}
                    color={scrapped ? Colors.brand : theme.textSecondary}
                    fill={scrapped ? Colors.brand : 'none'}
                  />
                </Pressable>
              )}
            </View>
          </View>

          <Text style={[styles.sectionTitle, { color: theme.text }]}>답장 {replyCount}</Text>
          {replyCount === 0 && (
            <Text style={[styles.caption, secondary]}>첫 답장을 남겨 보세요.</Text>
          )}

          {replies.items.map((reply, index) => (
            <View
              key={reply.id}
              style={[
                styles.reply,
                index > 0 && { borderTopWidth: 1, borderTopColor: theme.surface },
              ]}
            >
              <View style={styles.meta}>
                <Text style={[styles.nickname, { color: theme.text }]}>{reply.nickname}</Text>
                {reply.isAuthor && <Text style={styles.badge}>작성자</Text>}
                {reply.isMine && !reply.isAuthor && <Text style={styles.badge}>나</Text>}
              </View>
              {reply.parent && (
                <Text style={[styles.caption, secondary]} numberOfLines={1}>
                  ↳ {reply.parent.nickname}: {reply.parent.excerpt}
                </Text>
              )}
              <Text style={[styles.body, { color: theme.text }]}>{reply.body}</Text>
              <View style={styles.meta}>
                <Text style={[styles.caption, secondary]}>
                  {reply.createdDate.replaceAll('-', '.')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${reply.nickname}에게 답장`}
                  onPress={() => startReply(reply)}
                  hitSlop={8}
                >
                  <Text style={[styles.caption, secondary]}>답장</Text>
                </Pressable>
              </View>
            </View>
          ))}

          {hiddenCount > 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => void loadAll()}
              disabled={loadingMore}
              style={[styles.more, { borderColor: theme.surface }]}
            >
              {loadingMore ? (
                <ActivityIndicator color={Colors.brand} />
              ) : (
                <Text style={[styles.moreLabel, { color: theme.text }]}>
                  답장 {hiddenCount}개 더 보기
                </Text>
              )}
            </Pressable>
          )}
        </ScrollView>

        <View style={[styles.composer, { borderTopColor: theme.surface }]}>
          {notice && (
            <Text style={[styles.caption, notice.warning ? styles.warning : secondary]}>
              {notice.text}
            </Text>
          )}
          {replyTo && (
            <View style={styles.meta}>
              <Text style={[styles.caption, secondary, styles.flex]} numberOfLines={1}>
                {replyTo.nickname}에게 답장
              </Text>
              <Pressable accessibilityRole="button" onPress={() => setReplyTo(null)} hitSlop={8}>
                <Text style={[styles.caption, secondary]}>취소</Text>
              </Pressable>
            </View>
          )}
          <View style={styles.inputRow}>
            <TextInput
              ref={inputRef}
              value={text}
              onChangeText={(value) => {
                setText(value);
                setNotice(null);
              }}
              placeholder="답장을 남겨 주세요"
              placeholderTextColor={theme.textSecondary}
              multiline
              editable={!sending}
              style={[styles.input, { color: theme.text, backgroundColor: theme.surface }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSend }}
              onPress={() => void send()}
              disabled={!canSend}
              style={[styles.send, !canSend && styles.sendDisabled]}
            >
              <Text style={styles.sendLabel}>{sending ? '보내는 중' : '보내기'}</Text>
            </Pressable>
          </View>
          {body.length > REPLY_MAX_LENGTH - 20 && (
            <Text
              style={[
                styles.caption,
                styles.counter,
                body.length > REPLY_MAX_LENGTH ? styles.warning : secondary,
              ]}
            >
              {body.length} / {REPLY_MAX_LENGTH}
            </Text>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Header({ onClose }: { onClose: () => void }) {
  const theme = useTheme();
  return (
    <View style={styles.header}>
      <Text style={[styles.title, { color: theme.text }]}>메모</Text>
      <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12}>
        <Text style={[styles.close, { color: theme.textSecondary }]}>닫기</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.three,
  },
  title: { fontSize: 20, fontFamily: Fonts.semiBold },
  close: { fontSize: 16, fontFamily: Fonts.regular },
  caption: { fontSize: 13, lineHeight: 19, fontFamily: Fonts.regular },
  body: { fontSize: 15, lineHeight: 22, fontFamily: Fonts.regular },
  memoBody: { fontSize: 17, lineHeight: 26, fontFamily: Fonts.regular },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  centerText: { textAlign: 'center' },
  action: { color: Colors.brand, fontSize: 15, fontFamily: Fonts.semiBold },
  content: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.four, gap: Spacing.three },
  meta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  // 닉네임은 바로 아래 본문과 같은 크기로 씁니다.
  memoNickname: { fontSize: 17, lineHeight: 26, fontFamily: Fonts.semiBold },
  nickname: { fontSize: 15, lineHeight: 22, fontFamily: Fonts.semiBold },
  badge: { fontSize: 12, fontFamily: Fonts.semiBold, color: Colors.brand },
  reactions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  reaction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
  },
  reactionCount: { fontSize: 14, fontFamily: Fonts.regular },
  memoCard: { borderRadius: 16, padding: Spacing.three, gap: Spacing.two },
  scrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.4 },
  sectionTitle: { fontSize: 15, fontFamily: Fonts.semiBold, marginTop: Spacing.two },
  reply: { gap: Spacing.one, paddingVertical: Spacing.three },
  more: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  moreLabel: { fontSize: 14, fontFamily: Fonts.regular },
  composer: {
    borderTopWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
  },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 15,
    lineHeight: 20,
    fontFamily: Fonts.regular,
  },
  send: {
    height: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.brand,
  },
  sendDisabled: { opacity: 0.4 },
  sendLabel: { color: '#FFFFFF', fontSize: 15, fontFamily: Fonts.semiBold },
  counter: { alignSelf: 'flex-end' },
  warning: { color: Colors.accent },
});
