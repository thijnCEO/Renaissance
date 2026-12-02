// Human-friendly engineering number formatting.

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

export function sci(x: number, digits = 3): string {
  if (x === 0 || !isFinite(x)) return String(x === 0 ? 0 : '—');
  const exp = Math.floor(Math.log10(Math.abs(x)));
  if (exp >= -2 && exp < 5) return fixed(x, digits);
  const mant = x / 10 ** exp;
  return `${mant.toFixed(digits - 1)} × 10${String(exp).split('').map((c) => SUP[c]).join('')}`;
}

export function fixed(x: number, sig = 4): string {
  if (!isFinite(x)) return '—';
  if (x === 0) return '0';
  const d = Math.max(0, sig - 1 - Math.floor(Math.log10(Math.abs(x))));
  return x.toLocaleString('en-US', { maximumFractionDigits: Math.min(d, 6), minimumFractionDigits: 0 });
}

export function mass(kg: number): string {
  if (kg === 0) return '0 g';
  if (Math.abs(kg) < 1) return `${fixed(kg * 1000, 4)} g`;
  return `${fixed(kg, 4)} kg`;
}

export const mm = (m: number) => `${fixed(m * 1000, 4)} mm`;

export function volume(m3: number): string {
  const cm3 = m3 * 1e6;
  return cm3 < 1000 ? `${fixed(cm3, 4)} cm³` : `${fixed(m3 * 1000, 4)} L`;
}

export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
