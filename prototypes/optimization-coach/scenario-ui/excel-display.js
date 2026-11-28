export function formatExcelValue(value, format = '') {
  if (typeof value !== 'number') return value == null ? '' : String(value);
  const pattern = format.split(';')[0].replace(/"[^"]*"|\[[^\]]*\]/g, '');
  const percent = pattern.includes('%');
  const rawCurrency = format.match(/[$€£¥]/)?.[0];
  const currency = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY' }[rawCurrency];
  const decimals = pattern.match(/\.([0#]+)/)?.[1];
  const max = decimals?.length ?? (/0/.test(pattern) ? 0 : 6);
  const min = decimals?.replaceAll('#', '').length ?? 0;
  const options = { minimumFractionDigits: Math.min(12, min), maximumFractionDigits: Math.min(12, max),
    useGrouping: !pattern || pattern.includes(',') };
  if (percent) options.style = 'percent';
  else if (currency) { options.style = 'currency'; options.currency = currency; }
  return new Intl.NumberFormat('en-US', options).format(value);
}
