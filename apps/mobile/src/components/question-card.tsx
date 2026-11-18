import type { NearbyQuestion } from '@echo/shared';
import { X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Palette } from '@/constants/theme';

/**
 * 지도 아래에 뜨는 "이 장소의 질문" 카드 (피그마 「지도 (물음표 핀)」).
 * 운영자가 쓴 질문이라 사용자 메모와 구분되게 노랑 물음표와 '이 장소의 질문' 라벨을 붙입니다.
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
  return (
    <View style={styles.card} accessibilityRole="summary">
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
        <Pressable accessibilityRole="button" onPress={onAnswer} style={styles.answer}>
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
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.surface,
    borderRadius: 22,
    padding: 14,
  },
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
  answer: {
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
