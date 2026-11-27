const precision = {minimumSignificantDigits:3, maximumSignificantDigits:3};
export function economicDisplay(value, format = '', chart = true) {
  const percent = format.includes('%');
  const symbol = percent ? '' : format.match(/[$€£¥]/)?.[0] ?? '';
  const n = Math.abs(value) * (percent ? 100 : 1);
  const suffix = chart && !percent ? n >= 1e6 || (n >= 1e3 && Number((n/1000).toPrecision(3)) >= 1000)
    ? 'M' : n >= 1e3 ? 'K' : '' : '';
  const divisor = suffix === 'M' ? 1e6 : suffix === 'K' ? 1e3 : 1;
  const options = !chart && n >= 100 ? {maximumFractionDigits:0} : precision;
  const text = new Intl.NumberFormat('en-US', options).format(n/divisor);
  return (value < 0 ? '−' : '') + symbol + text + suffix + (percent ? '%' : '');
}

export function probabilityDisplay(value) {
  if (value > 0 && value < .005) return '<1%';
  if (value < 1 && value > .995) return '>99%';
  return new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:0}).format(value);
}
