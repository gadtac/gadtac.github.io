export function formatScientific(num: number): string {
  if (!Number.isFinite(num)) return "0*10^0";
  if (num === 0) return "0*10^0";
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  const exponent = Math.floor(Math.log10(abs));
  const mantissa = Number((abs / Math.pow(10, exponent)).toFixed(2));
  return `${sign}${mantissa}*10^${exponent}`;
}
