// Tiny arithmetic parser for number fields: + - * / ^ parentheses, unary minus.
// Lets users type "200/2", "3*25.4" or "45-2*1.5" without using eval.

export function evaluate(text: string): number | null {
  const s = text.replace(/,/g, '.').replace(/\s+/g, '');
  if (!s) return null;
  let i = 0;
  const peek = () => s[i];
  const num = (): number => {
    const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (!m) throw new Error('number');
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const atom = (): number => {
    if (peek() === '-') { i++; return -atom(); }
    if (peek() === '+') { i++; return atom(); }
    if (peek() === '(') { i++; const v = sum(); if (s[i++] !== ')') throw new Error(')'); return v; }
    return num();
  };
  const power = (): number => {
    const b = atom();
    if (peek() === '^') { i++; return b ** power(); }
    return b;
  };
  const product = (): number => {
    let v = power();
    while (peek() === '*' || peek() === '/') v = s[i++] === '*' ? v * power() : v / power();
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (peek() === '+' || peek() === '-') v = s[i++] === '+' ? v + product() : v - product();
    return v;
  };
  try {
    const v = sum();
    return i === s.length && isFinite(v) ? v : null;
  } catch {
    return null;
  }
}
