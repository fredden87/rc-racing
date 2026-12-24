/** 83.456 -> "1:23.456". Null or infinite times read as dashes. */
export const formatTime = (seconds: number | null, digits = 3): string => {
  if (seconds === null || !Number.isFinite(seconds)) return '-:--.' + '-'.repeat(digits);
  const scale = 10 ** digits;
  const total = Math.round(Math.max(0, seconds) * scale);
  const m = Math.floor(total / (60 * scale));
  const s = Math.floor((total % (60 * scale)) / scale);
  return `${m}:${String(s).padStart(2, '0')}.${String(total % scale).padStart(digits, '0')}`;
};
export const ordinal = (n: number): string => {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return n + (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
};
