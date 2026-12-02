// Applies the active theme to the document and the 3D scene.
import { useEffect } from 'react';
import { useStore } from './store';
import { applyTheme3d } from '../viewport/theme3d';

export function useThemeSync() {
  const theme = useStore((s) => s.view.theme);
  // synchronous so the 3D scene renders with the right palette on this pass
  applyTheme3d(theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('renaissance.theme', theme); } catch { /* storage unavailable */ }
  }, [theme]);
}
