declare module '*.scss';
declare module '*.svg?raw' {
  const svg: string;
  export default svg;
}
declare module '*.scss?inline' {
  const styles: string;
  export default styles;
}
