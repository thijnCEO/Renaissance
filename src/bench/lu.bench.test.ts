import { it } from 'vitest';
import { luFactor } from '../core/panel';
const on = (globalThis as { process?: { env: Record<string, string> } }).process?.env.REPORT ? it : it.skip;
on('LU', () => { for (const n of [400, 800, 1200, 1600]) { const A = new Float64Array(n * n).map((_, i) => Math.sin(i * 1.37)); for (let i = 0; i < n; i++) A[i * n + i] += 3; const B = A.slice(); luFactor(A.slice(0), n); const t = performance.now(); luFactor(B, n); console.log('LU', n, (performance.now() - t).toFixed(0), 'ms'); } });
