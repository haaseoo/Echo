// Metro가 이미지 파일을 에셋 ID로 바꿔 주므로 import한 값을 이미지 소스로 사용할 수 있습니다.
declare module '*.png' {
  import type { ImageSourcePropType } from 'react-native';

  const source: ImageSourcePropType;
  export default source;
}
