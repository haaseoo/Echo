import type { NearbyQuestion } from '@echo/shared';
import { X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Palette } from '@/constants/theme';

/**
 * 지도 아래에 뜨는 "이 장소의 질문" 카드 (피그마 「지도 (물음표 핀)」).
 * 운영자가 쓴 질문이라 사용자 메모와 구분되게 노랑 물음표와 '이 장소의 질문' 라벨을 붙입니다.
 * 아래에 최신 답 몇 개를 거리와 관계없이 보여 주고, 나머지는 가까이 가야 볼 수 있다고 안내합니다.
 */
export function QuestionCard({
  question,
  onAnswer,
  onClose,
}: {
  question: NearbyQuestion;
  onAnswer: () => void;
  onClose: () => void;
}) {
  const rest = question.answerCount - question.answers.length;
  return (
    <View style={styles.card} accessibilityRole="summary">
      <View style={styles.head}>
        <View style={styles.mark}>
          <Text style={styles.markText}>?</Text>
        </View>
        <View style={styles.text}>
          <Text style={styles.label} numberOfLines={1}>
            이 장소의 질문 {question.placeName}
          </Text>
          <Text style={styles.body} numberOfLines={2}>
            {question.body}
          </Text>
          {!question.accessible && <Text style={styles.hint}>가까이 가면 답할 수 있어요</Text>}
        </View>
        {question.accessible ? (
          <Pressable accessibilityRole="button" onPress={onAnswer} style={styles.answerButton}>
            <Text style={styles.answerLabel}>답하기</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="닫기"
            onPress={onClose}
            hitSlop={10}
          >
            <X size={20} color={Palette.textSecondary} strokeWidth={2} />
          </Pressable>
        )}
      </View>
      {question.answers.length > 0 && (
        <View style={styles.answers}>
          <Text style={styles.label}>답 {question.answerCount}개</Text>
          {question.answers.map((answer) => (
            <View key={answer.id} style={styles.answer}>
              <Text style={styles.nickname} numberOfLines={1}>
                {answer.nickname}
              </Text>
              <Text style={styles.answerBody} numberOfLines={2}>
                {answer.body}
              </Text>
            </View>
          ))}
          {rest > 0 && !question.accessible && (
            <Text style={styles.hint}>나머지 {rest}개는 가까이 가면 볼 수 있어요</Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    backgroundColor: Palette.surface,
    borderRadius: 22,
    padding: 14,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  answers: {
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Palette.divider,
    paddingTop: 12,
  },
  answer: { gap: 2 },
  nickname: { fontFamily: Fonts.semiBold, fontSize: 12, color: Palette.textSecondary },
  answerBody: { fontFamily: Fonts.regular, fontSize: 14, lineHeight: 20, color: Palette.text },
  mark: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Palette.question,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { fontFamily: Fonts.semiBold, fontSize: 20, color: Palette.questionText },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: Fonts.semiBold, fontSize: 12, lineHeight: 14, color: Palette.textSecondary },
  body: { fontFamily: Fonts.semiBold, fontSize: 16, lineHeight: 22, color: Palette.text },
  hint: { fontFamily: Fonts.regular, fontSize: 12, color: Palette.textSecondary },
  answerButton: {
    backgroundColor: Palette.primary,
    borderRadius: 999,
    minWidth: 72,
    height: 36,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  answerLabel: { fontFamily: Fonts.semiBold, fontSize: 14, color: Palette.textOnPrimary },
});
