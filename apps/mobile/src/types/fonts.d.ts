// Metro가 글꼴 파일을 에셋 ID로 바꿔 주므로 import한 값을 useFonts에 넘길 수 있습니다.
declare module '*.otf' {
  const source: number;
  export default source;
}
