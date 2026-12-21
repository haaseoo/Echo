import {
  REACTION_KINDS,
  REPLY_MAX_LENGTH,
  type LocationInput,
  type MemoThread,
  type ReactionKind,
  type Reply,
} from '@echo/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowUp, Bookmark, CornerDownRight, Ellipsis } from 'lucide-react-native';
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

import { CloseButton } from '@/components/close-button';
import { LinkedText } from '@/components/linked-text';
import { MapToast } from '@/components/map-toast';
import { MemoMenu } from '@/components/memo-menu';
import { ReactionButton } from '@/components/reaction-button';
import { RemainBadge } from '@/components/remain-badge';
import { SheetHandle } from '@/components/sheet-handle';
import { SheetKeyboardAvoider } from '@/components/sheet-keyboard-avoider';
import { Color, Fonts, Radius, Space, Typography } from '@/constants/theme';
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
import { groupReplies } from '@/lib/reply-thread';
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
  // 답장을 남긴 직후 안내 카드와 남은 시간 배지 강조 (피그마 「메모 상세 - 답장 보낸 직후 (v2)」).
  // 스크랩·스크랩 취소 결과도 같은 큰 안내 카드로 보여 줍니다.
  const [toast, setToast] = useState<ToastContent | null>(null);
  const [extendedKey, setExtendedKey] = useState(0);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  // 네트워크 오류 뒤 같은 내용을 다시 보낼 때 같은 키를 써서 답장이 두 번 생기지 않게 합니다.
  const pendingKey = useRef<{ key: string; signature: string } | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // 점 세 개를 누른 답장. 내 답장은 삭제, 다른 사람 답장은 신고·숨기기입니다.
  const [replyMenu, setReplyMenu] = useState<Reply | null>(null);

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
              <ActivityIndicator color={Color.fg.brandVivid} />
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

  const canScrap = memo.isMine || memo.scrapAllowed;
  const toggleScrap = async () => {
    // 내 메모는 스크랩 허용과 관계없이 스크랩할 수 있습니다 (정책 2026-11-14).
    if (!canScrap) {
      setToast({
        icon: 'alert',
        title: scrapErrorMessage({ code: 'SCRAP_NOT_ALLOWED', message: '' }),
      });
      return;
    }
    const next = !scrapped;
    setState((s) => (s.phase === 'ready' ? { ...s, scrapped: next } : s));
    try {
      const saved = await api.setScrap(memo.id, next, next ? await currentLocation() : undefined);
      setState((s) => (s.phase === 'ready' ? { ...s, scrapped: saved } : s));
      setNotice(null);
      setToast(
        saved
          ? {
              icon: 'bookmark',
              title: '스크랩했어요',
              description: '메모가 사라져도 아카이브에서 다시 볼 수 있어요.',
            }
          : { icon: 'check', title: '스크랩을 취소했어요', description: '아카이브에서 뺐어요.' },
      );
    } catch (err) {
      setState((s) => (s.phase === 'ready' ? { ...s, scrapped: !next } : s));
      setToast({
        icon: 'alert',
        title: scrapErrorMessage(
          err instanceof ApiRequestError ? err : { code: 'INTERNAL', message: '' },
        ),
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
        setToast({
          icon: 'check',
          title: '답장을 남겼어요',
          description:
            addedHours > 0
              ? `메모가 ${addedHours}시간 더 머물러요.`
              : '메모는 이미 가장 오래 머무는 중이에요.',
        });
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
  const deleteReply = (reply: Reply) =>
    Alert.alert('답장을 삭제할까요?', '삭제하면 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제하기',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteReply(memo.id, reply.id);
            if (replyTo?.id === reply.id) setReplyTo(null);
            // 지운 답장에 달린 답장은 남고, 서버처럼 대상 요약만 "볼 수 없는 답장"으로 바뀝니다.
            setState((s) =>
              s.phase === 'ready'
                ? {
                    ...s,
                    replyCount: Math.max(0, s.replyCount - 1),
                    replies: {
                      ...s.replies,
                      items: s.replies.items
                        .filter((item) => item.id !== reply.id)
                        .map((item) =>
                          item.parent?.id === reply.id
                            ? {
                                ...item,
                                parent: { ...item.parent, excerpt: '볼 수 없는 답장이에요.' },
                              }
                            : item,
                        ),
                    },
                  }
                : s,
            );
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
        <MemoMenu
          visible={replyMenu !== null}
          isMine={replyMenu?.isMine ?? false}
          onClose={() => setReplyMenu(null)}
          onDelete={() => replyMenu && deleteReply(replyMenu)}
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
            <LinkedText style={styles.memoBody} body={memo.body} />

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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={scrapped ? '스크랩 취소' : '스크랩'}
                accessibilityState={{ selected: scrapped, disabled: !canScrap }}
                onPress={() => void toggleScrap()}
                hitSlop={8}
                style={[styles.scrap, scrapped && styles.reactionOn, !canScrap && styles.disabled]}
              >
                <Bookmark
                  size={16}
                  strokeWidth={2}
                  color={scrapped ? Color.fg.onSolid : Color.fg.neutral}
                  fill={scrapped ? Color.fg.onSolid : 'none'}
                />
              </Pressable>
            </View>
          </View>

          <View style={styles.replies}>
            <Text style={styles.sectionTitle}>
              답장 <Text style={styles.sectionCount}>{replyCount}</Text>
            </Text>
            {replyCount === 0 && (
              <Text style={[styles.caption, styles.empty]}>첫 답장을 남겨 보세요.</Text>
            )}

            {groupReplies(replies.items).map((group, index) => (
              <View
                key={group.root.id}
                style={[styles.replyGroup, index > 0 && styles.replyDivider]}
              >
                <ReplyItem
                  reply={group.root}
                  onReply={() => startReply(group.root)}
                  onMore={() => setReplyMenu(group.root)}
                />
                {group.children.map((child) => (
                  <ReplyItem
                    key={child.id}
                    reply={child}
                    nested
                    mention={
                      child.parent?.id !== group.root.id ? child.parent?.nickname : undefined
                    }
                    onReply={() => startReply(child)}
                    onMore={() => setReplyMenu(child)}
                  />
                ))}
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
                  <ActivityIndicator color={Color.fg.brandVivid} />
                ) : (
                  <Text style={styles.moreLabel}>답장 {hiddenCount}개 더 보기</Text>
                )}
              </Pressable>
            )}
          </View>
        </ScrollView>

        <View style={styles.composer}>
          {toast && (
            <View style={styles.toast} pointerEvents="none">
              <MapToast icon={toast.icon} title={toast.title} description={toast.description} />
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
                placeholderTextColor={Color.fg.neutralMuted}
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
                <ActivityIndicator color={Color.fg.onSolid} />
              ) : (
                <ArrowUp size={22} color={Color.fg.onSolid} strokeWidth={2.2} />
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
        {/* 닫기는 모든 화면에서 좌측 상단. 더보기는 오른쪽에 둡니다. */}
        <CloseButton onPress={onClose} />
        {onMore && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="메모 더보기"
            onPress={onMore}
            style={styles.circle}
          >
            <Ellipsis size={22} color={Color.fg.neutral} strokeWidth={2} />
          </Pressable>
        )}
      </View>
    </>
  );
}

/** 답장을 남긴 뒤 안내 카드를 보여 주는 시간 */
const TOAST_MS = 3000;

type ToastContent = {
  icon: 'check' | 'bookmark' | 'alert';
  title: string;
  description?: string;
};

/** 답장 입력창(한 줄)과 보내기 버튼의 공통 높이. */
const COMPOSER_HEIGHT = 48;
const INPUT_LINE_HEIGHT = 20;

/**
 * 답장 한 개: 닉네임·배지 … 날짜·더보기(점 세 개), 본문, 답장달기.
 * 답장의 답장(nested)은 ↳ 표시와 카드로 맨 위 답장 아래에 쌓고, 더 깊은 답장이면 대상 닉네임을 앞에 붙입니다.
 */
function ReplyItem({
  reply,
  nested = false,
  mention,
  onReply,
  onMore,
}: {
  reply: Reply;
  nested?: boolean;
  mention?: string;
  onReply: () => void;
  onMore: () => void;
}) {
  // 대상 답장이 지워졌거나 아직 받지 않은 맨 위 답장은 무엇에 대한 답인지 요약을 보여 줍니다.
  const orphanParent = !nested ? reply.parent : null;
  const content = (
    <View style={[styles.reply, nested && styles.replyNestedCard]}>
      <View style={[styles.info, !nested && styles.replyInfoInset]}>
        <Text style={styles.replyNickname} numberOfLines={1}>
          {reply.nickname}
        </Text>
        {reply.isAuthor && (
          <View style={styles.authorBadge}>
            <Text style={styles.authorBadgeText}>작성자</Text>
          </View>
        )}
        {reply.isMine && !reply.isAuthor && <Text style={styles.caption}>나</Text>}
        <View style={styles.flex} />
        <Text style={styles.caption}>{dayLabel(reply.createdDate, new Date())}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="답장 더보기"
          onPress={onMore}
          hitSlop={10}
          style={styles.replyMore}
        >
          <Ellipsis size={18} color={Color.fg.neutralMuted} strokeWidth={2} />
        </Pressable>
      </View>
      {orphanParent && (
        <Text style={styles.caption} numberOfLines={1}>
          ↳ {orphanParent.nickname}: {orphanParent.excerpt}
        </Text>
      )}
      <LinkedText
        style={styles.body}
        body={reply.body}
        prefix={mention ? <Text style={styles.mention}>@{mention} </Text> : null}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${reply.nickname}에게 답장달기`}
        onPress={onReply}
        hitSlop={8}
        style={styles.replyAction}
      >
        <Text style={styles.replyActionLabel}>답장달기</Text>
      </Pressable>
    </View>
  );
  if (!nested) return content;
  // 답장의 답장: ↳ 표시와 함께 흰 카드에 하나씩 담습니다 (회색 바탕 위라 흰 카드로 구분).
  return (
    <View style={styles.replyNestedRow}>
      <CornerDownRight
        size={18}
        color={Color.fg.neutralSubtle}
        strokeWidth={1.8}
        style={styles.replyArrow}
      />
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Color.bg.layerBasement },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Space.x5,
    paddingTop: Space.x3,
    paddingBottom: Space.x4,
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.layerDefault,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.x4,
    padding: Space.x6,
  },
  centerText: { textAlign: 'center' },
  action: { color: Color.fg.brand, ...Typography.body2, fontFamily: Fonts.semiBold },
  content: { paddingHorizontal: Space.x5, paddingBottom: Space.x6, gap: Space.x4 },
  card: {
    backgroundColor: Color.bg.layerDefault,
    borderRadius: Radius.card,
    paddingHorizontal: Space.x5,
    paddingTop: 22,
    paddingBottom: Space.x5,
    gap: Space.x4,
  },
  info: { flexDirection: 'row', alignItems: 'center', gap: Space.x2 },
  nickname: { fontFamily: Fonts.semiBold, ...Typography.body1, color: Color.fg.neutral },
  caption: {
    fontFamily: Fonts.regular,
    ...Typography.label2,
    lineHeight: 22,
    color: Color.fg.neutralMuted,
  },
  authorBadge: {
    backgroundColor: Color.bg.brandWeak,
    borderRadius: Radius.full,
    paddingHorizontal: Space.x2_5,
    paddingVertical: Space.x1,
  },
  authorBadgeText: { fontFamily: Fonts.semiBold, ...Typography.caption1, color: Color.fg.brand },
  // 답장 입력줄 바로 위에 뜨는 안내 카드. 입력줄(composer 좌우 여백 16)과 양 끝을 맞춥니다.
  toast: { position: 'absolute', left: 16, right: 16, bottom: '100%', marginBottom: Space.x4 },
  questionLine: { ...Typography.label2, fontFamily: Fonts.semiBold, color: Color.fg.neutralMuted },
  memoBody: {
    fontFamily: Fonts.regular,
    ...Typography.body1,
    lineHeight: 26,
    color: Color.fg.neutral,
  },
  body: { fontFamily: Fonts.regular, ...Typography.body2, lineHeight: 23, color: Color.fg.neutral },
  reactions: { flexDirection: 'row', alignItems: 'center', gap: Space.x2, marginTop: Space.x2 },
  reactionOn: { backgroundColor: Color.bg.neutralSolid },
  scrap: {
    width: 36,
    height: 36,
    borderRadius: Radius.full,
    backgroundColor: Color.bg.neutralWeak,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
  replies: { paddingHorizontal: Space.x1 },
  sectionTitle: {
    fontFamily: Fonts.semiBold,
    ...Typography.body1,
    color: Color.fg.neutral,
    marginBottom: Space.x2,
  },
  sectionCount: { color: Color.fg.neutralMuted },
  empty: { paddingVertical: Space.x3 },
  replyGroup: { paddingVertical: Space.x1 },
  reply: { paddingVertical: Space.x2_5, gap: Space.x1 },
  // 답장의 답장: ↳ 옆에 흰 카드로 하나씩
  replyNestedRow: { flexDirection: 'row', gap: Space.x2, marginBottom: Space.x2 },
  replyArrow: { marginTop: Space.x3 },
  // 맨 위 답장의 날짜·더보기를 카드 안 답장(안쪽 여백 x4)과 같은 세로줄에 맞춥니다.
  replyInfoInset: { paddingRight: Space.x4 },
  replyNestedCard: {
    flex: 1,
    backgroundColor: Color.bg.layerDefault,
    borderRadius: Radius.r4,
    paddingHorizontal: Space.x4,
    paddingVertical: Space.x3,
  },
  replyMore: { marginLeft: Space.x1 },
  replyAction: { alignSelf: 'flex-start', marginTop: Space.x0_5 },
  replyActionLabel: {
    fontFamily: Fonts.semiBold,
    ...Typography.label2,
    color: Color.fg.neutralMuted,
  },
  mention: { fontFamily: Fonts.semiBold, color: Color.fg.brand },
  replyDivider: { borderTopWidth: 1, borderTopColor: Color.stroke.neutral },
  replyNickname: {
    fontFamily: Fonts.semiBold,
    ...Typography.body1,
    color: Color.fg.neutral,
    flexShrink: 1,
  },
  more: { alignItems: 'center', justifyContent: 'center', height: 48 },
  moreLabel: { fontFamily: Fonts.regular, ...Typography.label1, color: Color.fg.neutralMuted },
  composer: {
    paddingHorizontal: Space.x4,
    paddingTop: Space.x3,
    paddingBottom: Space.x2,
    gap: Space.x2,
    backgroundColor: Color.bg.layerBasement,
  },
  warning: { color: Color.fg.critical },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Space.x2 },
  inputBox: {
    flex: 1,
    minHeight: COMPOSER_HEIGHT,
    maxHeight: 120,
    justifyContent: 'center',
    borderRadius: COMPOSER_HEIGHT / 2,
    paddingHorizontal: Space.x5,
    backgroundColor: Color.bg.layerDefault,
  },
  input: {
    fontFamily: Fonts.regular,
    ...Typography.body2,
    lineHeight: INPUT_LINE_HEIGHT,
    color: Color.fg.neutral,
    paddingTop: (COMPOSER_HEIGHT - INPUT_LINE_HEIGHT) / 2 - 2,
    paddingBottom: (COMPOSER_HEIGHT - INPUT_LINE_HEIGHT) / 2 - 2,
  },
  send: {
    width: COMPOSER_HEIGHT,
    height: COMPOSER_HEIGHT,
    borderRadius: COMPOSER_HEIGHT / 2,
    backgroundColor: Color.bg.neutralSolid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.3 },
  counter: { alignSelf: 'flex-end' },
});
