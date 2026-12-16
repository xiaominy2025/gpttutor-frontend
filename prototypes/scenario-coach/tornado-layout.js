export function tornadoGutter(width, labelWidths) {
  const required = Math.max(8, Math.ceil(Math.max(0, ...labelWidths) / 2) + 2);
  return Math.min(required, width / 4);
}

export function tornadoBaselinePlacement(width, gutter, fraction, labelWidth) {
  const marker = gutter + (width - 2 * gutter) * fraction;
  const half = Math.min(labelWidth, width) / 2;
  const center = Math.max(half, Math.min(width - half, marker));
  return { marker, center };
}
