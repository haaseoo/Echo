import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { Color } from '@/constants/theme';
import { splitLinks } from '@/lib/links';

/** 메모·답장 본문. 주소는 밑줄로 표시하고, 누르면 확인 시트(app/link.tsx)를 띄웁니다. */
export function LinkedText({
  body,
  style,
  prefix,
}: {
  body: string;
  style?: StyleProp<TextStyle>;
  /** 본문 앞에 붙는 글자 (답장의 @닉네임) */
  prefix?: ReactNode;
}) {
  const router = useRouter();
  return (
    <Text style={style}>
      {prefix}
      {splitLinks(body).map((part, index) =>
        part.href ? (
          <Text
            key={index}
            accessibilityRole="link"
            onPress={() => router.push({ pathname: '/link', params: { href: part.href } })}
            style={styles.link}
          >
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  link: { textDecorationLine: 'underline', color: Color.fg.brand },
});
