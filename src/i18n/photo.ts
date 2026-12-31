const labels = {
  mode: ['Photo mode', '拍照模式', '拍照模式'],
  rotate: ['Rotate', '旋转视角', '旋轉視角'],
  orbit: ['Orbit', '环绕', '環繞'],
  drag: ['Left drag or arrow keys', '左键拖动或方向键', '左鍵拖曳或方向鍵'],
  pan: ['Right drag or WASD', '右键拖动或 WASD', '右鍵拖曳或 WASD'],
  zoom: ['Zoom', '变焦', '變焦'],
  frame: ['Reframe', '构图', '構圖'],
  reset: ['Reset view', '重置视角', '重設視角'],
  hide: ['Hide controls', '隐藏提示', '隱藏提示'],
  resume: ['Resume', '继续', '繼續'],
} as const;
export function photoCopy(locale: string) {
  const n = locale === 'zh-CN' ? 1 : locale === 'zh-TW' ? 2 : 0;
  return (name: keyof typeof labels) => labels[name][n];
}
