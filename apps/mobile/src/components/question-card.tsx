import type { NearbyQuestion } from '@echo/shared';
import { X } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Palette } from '@/constants/theme';

/**
 * 지도 아래에 뜨는 "이 장소의 질문" 카드 (피그마 「지도 (물음표 핀)」).
 * 운영자가 쓴 질문이라 사용자 메모와 구분되게 코랄 물음표와 '이 장소의 질문' 라벨을 붙입니다.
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
          <Text style={styles.labelBrand}>이 장소의 질문</Text> {question.placeName}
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
    borderRadius: 24,
    paddingVertical: 14,
    paddingLeft: 14,
    paddingRight: 14,
    elevation: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  mark: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Palette.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: { fontFamily: Fonts.semiBold, fontSize: 17, color: '#FFFFFF' },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: Fonts.regular, fontSize: 12, color: Palette.textSecondary },
  labelBrand: { fontFamily: Fonts.semiBold, color: Palette.coralText },
  body: { fontFamily: Fonts.semiBold, fontSize: 15, color: Palette.text },
  hint: { fontFamily: Fonts.regular, fontSize: 12, color: Palette.textSecondary },
  answer: {
    backgroundColor: Palette.primary,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  answerLabel: { fontFamily: Fonts.semiBold, fontSize: 14, color: Palette.textOnPrimary },
});
