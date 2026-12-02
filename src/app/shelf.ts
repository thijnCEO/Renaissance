// Projects kept in this browser (the web version has no files folder). Every project you change is saved
// here under its name, a moment after each edit, and the last one you changed comes back when you reopen
// the page. Examples are only saved once you change them. Inside the desktop app (Tauri) files are used instead.

import type { Project } from '../core/model';
import { useStore } from './store';

const SHELF = 'renaissance.shelf', CURRENT = 'renaissance.current';
const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export interface ShelfEntry { name: string; savedAt: number }

function read(): Record<string, { json: string; savedAt: number }> {
  try { return JSON.parse(localStorage.getItem(SHELF) ?? '{}'); } catch { return {}; }
}

export function shelfList(): ShelfEntry[] {
  return Object.entries(read()).map(([name, v]) => ({ name, savedAt: v.savedAt })).sort((a, b) => b.savedAt - a.savedAt);
}

export function openFromShelf(name: string): boolean {
  const e = read()[name];
  if (!e) return false;
  try { useStore.getState().loadProject(JSON.parse(e.json) as Project); return true; } catch { return false; }
}

export function removeFromShelf(name: string) {
  const s = read(); delete s[name];
  try { localStorage.setItem(SHELF, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

function save(p: Project) {
  const s = read();
  s[p.name || 'Untitled'] = { json: JSON.stringify(p), savedAt: Date.now() };
  try { localStorage.setItem(SHELF, JSON.stringify(s)); localStorage.setItem(CURRENT, p.name || 'Untitled'); } catch { /* full or unavailable: nothing saved */ }
}

/** Restore the last project and keep saving edits (browser only). */
export function startShelf() {
  if (isTauri()) return;
  try { const last = localStorage.getItem(CURRENT); if (last) openFromShelf(last); } catch { /* storage unavailable */ }
  let timer: ReturnType<typeof setTimeout> | null = null;
  useStore.subscribe((s, prev) => {
    if (s.project === prev.project) return;
    if (!s.dirty) return;                       // an example or a project just opened: not yours to save yet
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => save(useStore.getState().project), 800);
  });
}
