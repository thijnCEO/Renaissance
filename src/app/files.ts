// Save / open / export. Uses native macOS dialogs inside the Tauri app and
// falls back to browser downloads when running in a plain browser (dev).

import * as THREE from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import type { Project, Part } from '../core/model';
import { partGeometry } from '../viewport/geometry';
import { worldMatrix } from '../viewport/interference';
import { useStore } from './store';

const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

async function saveBytes(defaultName: string, ext: string, label: string, data: Uint8Array | string): Promise<string | null> {
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const { writeFile, writeTextFile } = await import('@tauri-apps/plugin-fs');
    const path = await save({ defaultPath: defaultName, filters: [{ name: label, extensions: [ext] }] });
    if (!path) return null;
    if (typeof data === 'string') await writeTextFile(path, data);
    else await writeFile(path, data);
    return path;
  }
  const blob = new Blob([typeof data === 'string' ? data : (data.slice().buffer as ArrayBuffer)], { type: 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = defaultName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return defaultName;
}

const safeName = (s: string) => s.replace(/[^\w\- ]+/g, '').trim() || 'model';

export async function saveProject(saveAs = false) {
  const st = useStore.getState();
  const json = JSON.stringify(st.project, null, 2);
  if (isTauri() && st.filePath && !saveAs) {
    const { writeTextFile } = await import('@tauri-apps/plugin-fs');
    await writeTextFile(st.filePath, json);
    st.markSaved(st.filePath);
    return;
  }
  const path = await saveBytes(`${safeName(st.project.name)}.renaissance`, 'renaissance', 'Renaissance project', json);
  if (path) st.markSaved(path);
}

export async function openProject() {
  let text: string | null = null;
  let path: string | null = null;
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const { readTextFile } = await import('@tauri-apps/plugin-fs');
    const picked = await open({ multiple: false, filters: [{ name: 'Renaissance project', extensions: ['renaissance', 'json'] }] });
    if (!picked || Array.isArray(picked)) return;
    path = picked;
    text = await readTextFile(picked);
  } else {
    text = await new Promise<string | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.renaissance,.json';
      input.onchange = () => input.files?.[0]?.text().then(resolve) ?? resolve(null);
      input.click();
    });
  }
  if (!text) return;
  const p = JSON.parse(text) as Project;
  if (p.version !== 1 || !p.nodes || !p.children) throw new Error('Not a Renaissance project file.');
  useStore.getState().loadProject(p, path);
}

/**
 * Export STL for 3D printing / CAD. Exports the selection if any, otherwise
 * every visible part, in millimetres, in assembled position, converted to
 * Z-up as slicers expect.
 */
export async function exportSTL() {
  const st = useStore.getState();
  const { project, selection } = st;
  const ids = new Set<string>();
  const visit = (id: string) => { ids.add(id); (project.children[id] ?? []).forEach(visit); };
  selection.forEach(visit);
  const parts = Object.values(project.nodes).filter(
    (n): n is Part => n.type === 'part' && !n.cutFrom && n.visible && (selection.length === 0 || ids.has(n.id)), // cuts are empty space: nothing to print
  );
  if (!parts.length) return;
  const root = new THREE.Group();
  const yUpToZUp = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  for (const p of parts) {
    const mesh = new THREE.Mesh(partGeometry(project, p));
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(yUpToZUp).multiply(worldMatrix(project, p.id));
    root.add(mesh);
  }
  root.updateMatrixWorld(true);
  const data = new STLExporter().parse(root, { binary: true }) as DataView;
  const name = selection.length === 1 ? project.nodes[selection[0]]?.name ?? project.name : project.name;
  await saveBytes(`${safeName(name)}.stl`, 'stl', 'STL mesh', new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
}
