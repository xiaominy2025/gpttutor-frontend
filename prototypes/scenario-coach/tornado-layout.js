export function tornadoGutter(width, labelWidths) {
  const required = Math.max(8, Math.ceil(Math.max(0, ...labelWidths) / 2) + 2);
  return Math.min(required, width / 4);
}
