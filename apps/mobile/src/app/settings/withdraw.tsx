import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Card,
  CheckLine,
  PrimaryButton,
  SettingsScreen,
  settingsText,
} from '@/components/settings';
import { Color, Fonts, Space, Typography } from '@/constants/theme';
import { api } from '@/lib/api';

/** 회원 탈퇴. 즉시 로그아웃되고 계정은 30일 보관 후 삭제됩니다 (mvp-policies "인증과 계정"). */
export default function WithdrawScreen() {
  const [agreed, setAgreed] = useState(false);
  const [sending, setSending] = useState(false);
  // 피그마 「회원 탈퇴 - 체크 전/후」: 확인 전에는 회색 체크, 확인하면 빨간 체크·상자·버튼
  const checkColor = agreed ? Color.fg.critical : Color.fg.neutralMuted;

  const withdraw = () =>
    Alert.alert('정말 탈퇴할까요?', '30일 안에 다시 로그인하면 되살릴 수 있어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '탈퇴하기',
        style: 'destructive',
        onPress: async () => {
          setSending(true);
          try {
            // 세션이 지워지면 탭 레이아웃이 열린 화면을 모두 닫고 시작하기(로그인)를 띄웁니다.
            await api.deleteAccount();
          } catch {
            Alert.alert('탈퇴하지 못했어요', '잠시 뒤 다시 시도해 주세요.');
          } finally {
            setSending(false);
          }
        },
      },
    ]);

  return (
    <SettingsScreen
      title="회원 탈퇴"
      footer={
        <PrimaryButton
          label="탈퇴하기"
          onPress={withdraw}
          disabled={!agreed || sending}
          destructive
        />
      }
    >
      <Text style={settingsText.big}>탈퇴하기 전에 확인해 주세요</Text>
      <Card padded>
        <CheckLine color={checkColor}>탈퇴하면 모든 기기에서 바로 로그아웃 돼요.</CheckLine>
        <CheckLine color={checkColor}>
          공개 중인 메모는 공개 시간이 끝날 때까지 남고, 닉네임은 “탈퇴한 사용자”로 보여요.
        </CheckLine>
        <CheckLine color={checkColor}>아카이브(내 메모·스크랩)는 바로 지워져요.</CheckLine>
        <CheckLine color={checkColor}>
          30일 안에 같은 계정으로 로그인하면 계정을 되살릴 수 있어요. 30일이 지나면 모두 지워져요.
        </CheckLine>
      </Card>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agreed }}
        onPress={() => setAgreed((value) => !value)}
        style={styles.agree}
      >
        <View style={[styles.box, agreed && styles.boxOn]}>
          {agreed && <Check size={16} color="#FFFFFF" strokeWidth={3} />}
        </View>
        <Text style={styles.agreeText}>위 내용을 확인했어요</Text>
      </Pressable>
    </SettingsScreen>
  );
}

const styles = StyleSheet.create({
  agree: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.x2_5,
    paddingVertical: Space.x1_5,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: Color.stroke.neutral,
    backgroundColor: Color.bg.layerDefault,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: Color.bg.criticalSolid, borderColor: Color.stroke.critical },
  agreeText: { fontFamily: Fonts.regular, ...Typography.body1, color: Color.fg.neutral },
});
