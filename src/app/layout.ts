// How the window is arranged: which panels are folded away, how wide they are, which sections are closed.
// Remembered in this browser; never part of a project.

import { create } from 'zustand';

export interface Layout {
  /** the part list (left) and the inspector (right) */
  left: boolean; right: boolean;
  leftWidth: number; rightWidth: number;
  /** the attitude instrument shows only its numbers */
  attitudeSmall: boolean;
  /** inspector sections folded shut, by name */
  closed: Record<string, boolean>;
}
export const LEFT = { min: 180, max: 520, start: 248 }, RIGHT = { min: 260, max: 560, start: 316 };

const KEY = 'renaissance.layout';
const initial: Layout = { left: true, right: true, leftWidth: LEFT.start, rightWidth: RIGHT.start, attitudeSmall: false, closed: {} };
function load(): Layout {
  try { return { ...initial, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Layout>) }; } catch { return initial; }
}

export const useLayout = create<Layout>(() => load());
useLayout.subscribe((s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } });

export const togglePanel = (side: 'left' | 'right') => useLayout.setState((s) => ({ [side]: !s[side] }));
/** Everything away but the model — or everything back. */
export const toggleAllPanels = () => useLayout.setState((s) => { const on = !(s.left || s.right); return { left: on, right: on }; });
export const toggleSection = (id: string) => useLayout.setState((s) => ({ closed: { ...s.closed, [id]: !s.closed[id] } }));
