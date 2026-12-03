// The Renaissance keymap. One table drives both the shortcuts and the
// cheatsheet (press ?), so they can never disagree.
// Conventions follow Blender / Plasticity where it helps muscle memory.

import { useStore, type GizmoMode } from './store';
import { replanLine } from '../viewport/SectionLines';
import { saveProject, openProject, exportSTL } from './files';
import { checkInterference } from '../viewport/interference';
import { rigidRiders } from '../core/structure';
import { rotationFromEulerDeg, m3, v3, type Vec3 } from '../core/math';
import { worldTransform } from '../core/model';
import { eulerFromMatrix } from './store';
import type { ShapeKind } from '../core/shapes';
import { handlesFor } from '../viewport/ResizeHandles';
import { useLayout, togglePanel, toggleAllPanels } from './layout';
import { useComponentList } from '../ui/Components';
import { togglePlay, reset as resetSim } from '../sim/controller';

export interface Binding {
  keys: string[];          // display, e.g. ['⌘', 'Z']
  label: string;
  group: 'Create' | 'Transform' | 'Select & edit' | 'View' | 'Analyse' | 'File & app';
  match: (e: KeyboardEvent) => boolean;
  run: (e: KeyboardEvent) => void;
}

const st = () => useStore.getState();
const plain = (e: KeyboardEvent) => !e.metaKey && !e.ctrlKey && !e.altKey;
const k = (e: KeyboardEvent) => e.key.toLowerCase();
const cmd = (e: KeyboardEvent) => e.metaKey || e.ctrlKey;

function setGizmo(g: GizmoMode) { st().setView({ gizmo: g }); }

function startQuick(op: 'move' | 'rotate' | 'size', gizmo: GizmoMode) {
  setGizmo(gizmo);
  if (st().selection.length) st().setQuick({ op, axis: null, text: '' });
}

/** Move selected nodes along a world axis by mm, keeping the transform relative to the parent. */
export function nudge(axis: 0 | 1 | 2, mm: number) {
  const { selection, commit, project } = st();
  if (!selection.length) return;
  // parts rigidly joined to the selection come along (one solid thing)
  const nodes = [...selection, ...rigidRiders(project, selection).riders];
  commit((p) => {
    for (const id of nodes) {
      const n = p.nodes[id];
      if (!n || (n.parentId && nodes.includes(n.parentId))) continue;
      const parentR = n.parentId ? worldTransform(project.nodes, n.parentId).R : m3.identity();
      const d: Vec3 = [0, 0, 0]; d[axis] = mm;
      n.position = v3.add(n.position, m3.mulVec(m3.transpose(parentR), d)).map((x) => Math.round(x * 1000) / 1000) as Vec3;
    }
  });
}

export function turn(axis: 0 | 1 | 2, deg: number) {
  const { selection, commit, project } = st();
  if (!selection.length) return;
  const e: Vec3 = [0, 0, 0]; e[axis] = deg;
  const Rw = rotationFromEulerDeg(e);
  const riders = rigidRiders(project, selection).riders;
  // with joined parts, everything turns rigidly about the selection's centre; otherwise each turns in place
  const pivot: Vec3 | null = riders.length
    ? v3.scale(selection.reduce((a, id) => v3.add(a, worldTransform(project.nodes, id).t), [0, 0, 0] as Vec3), 1 / selection.length)
    : null;
  const nodes = [...selection, ...riders];
  commit((p) => {
    for (const id of nodes) {
      const n = p.nodes[id];
      if (!n || (n.parentId && nodes.includes(n.parentId))) continue;
      const parent = n.parentId ? worldTransform(project.nodes, n.parentId) : { R: m3.identity(), t: [0, 0, 0] as Vec3 };
      const w = worldTransform(project.nodes, id);
      n.rotation = eulerFromMatrix(m3.mul(m3.transpose(parent.R), m3.mul(Rw, w.R))).map((x) => Math.round(x * 1000) / 1000) as Vec3;
      if (pivot) {
        const wt = v3.add(pivot, m3.mulVec(Rw, v3.sub(w.t, pivot)));
        n.position = m3.mulVec(m3.transpose(parent.R), v3.sub(wt, parent.t)).map((x) => Math.round(x * 1000) / 1000) as Vec3;
      }
    }
  });
}

/** Push the +axis face (part's own axes) out by mm — the keyboard version of the resize handles. */
export function extend(axis: 0 | 1 | 2, mm: number) {
  const { selection, commit, project } = st();
  const id = selection[0];
  const n = id ? project.nodes[id] : undefined;
  if (!n || n.type !== 'part') return;
  const defs = handlesFor(n.shape);
  const h = defs.find((d) => d.dir[axis] === 1) ?? defs.find((d) => d.dir[axis] !== 0);
  if (!h) return;
  const { shape, shift, wall } = h.apply(n.shape, mm * h.dir[axis], false, n.shell.wall);
  const R = rotationFromEulerDeg(n.rotation);
  const pos = v3.add(n.position, m3.mulVec(R, v3.scale(h.dir as Vec3, shift)));
  commit((p) => { const t = p.nodes[id]; if (t.type === 'part') { t.shape = shape; t.position = pos; if (wall !== undefined) t.shell = { ...t.shell, wall }; } });
}

/** adding a shape: click where it goes (owner #143) */
function addShape(kind: ShapeKind) { st().startPlacing({ shape: kind }); }

export const ADD_ITEMS: { kind: ShapeKind; label: string; key: string; hint: string; sides?: number }[] = [
  { kind: 'box', label: 'Box', key: '1', hint: 'Plates, casings, blocks — with rounded edges' },
  { kind: 'cylinder', label: 'Cylinder', key: '2', hint: 'Rods, tubes, motors, columns (set sides for hex/octagonal)' },
  { kind: 'cone', label: 'Cone', key: '3', hint: 'Nose cones, nozzles, pyramids' },
  { kind: 'sphere', label: 'Sphere', key: '4', hint: 'Tanks, domes, ball joints' },
  { kind: 'torus', label: 'Torus', key: '5', hint: 'Rings, O-rings, duct lips' },
  { kind: 'capsule', label: 'Capsule', key: '6', hint: 'Fuselages, pods, cells' },
  { kind: 'profile', label: 'Profile', key: '7', hint: 'Any outline stretched along a length — an airfoil, an I-beam, a fin' },
  { kind: 'turned', label: 'Turned part', key: '8', hint: 'Round, with sections of their own width: a flared foot, a stepped shaft' },
  { kind: 'stacked', label: 'Stepped block', key: '9', hint: 'Square, with sections of their own size: a step, a wedge, a tapered post' },
];

export const BINDINGS: Binding[] = [
  // Simulate
  { group: 'View', keys: ['Space'], label: 'Play / pause the simulation', match: (e) => e.key === ' ' && !e.shiftKey && !cmd(e), run: () => { togglePlay(); } },
  { group: 'View', keys: ['⇧', 'Space'], label: 'Reset the simulation', match: (e) => e.key === ' ' && e.shiftKey, run: () => resetSim() },
  // Create
  { group: 'Create', keys: ['N'], label: 'New part menu', match: (e) => plain(e) && !e.shiftKey && k(e) === 'n', run: () => st().setOverlay('add') },
  { group: 'Create', keys: ['⇧', 'N'], label: 'Component list: real bearings, servos, motors…', match: (e) => e.shiftKey && plain(e) && k(e) === 'n', run: () => useComponentList.setState((s) => ({ open: !s.open })) },
  { group: 'Create', keys: ['⌘', 'G'], label: 'Group selection', match: (e) => cmd(e) && !e.shiftKey && k(e) === 'g', run: () => st().groupSelection() },
  { group: 'Create', keys: ['⇧', '⌘', 'G'], label: 'Ungroup (keep the parts)', match: (e) => cmd(e) && e.shiftKey && k(e) === 'g', run: () => st().ungroup(st().selection) },
  { group: 'Create', keys: ['⌘', 'J'], label: 'Join the selected parts to the last one (one piece), where they touch', match: (e) => cmd(e) && k(e) === 'j', run: () => {
    const sel = st().selection, last = sel[sel.length - 1];
    if (sel.length < 2) return;
    const r = st().connectAll(sel.slice(0, -1), last, 'fused'), name = st().project.nodes[last]?.name;
    st().setNotice(r.apart.length ? `${r.joined} joined to ${name}; ${r.apart.length} not touching it: ${r.apart.slice(0, 4).map((id) => st().project.nodes[id]?.name).join(', ')}.` : `${r.joined} joined to ${name}.`);
  } },
  { group: 'Create', keys: ['⌘', 'C'], label: 'Copy', match: (e) => cmd(e) && !e.shiftKey && k(e) === 'c', run: () => st().copy() },
  { group: 'Create', keys: ['⌘', 'V'], label: 'Paste (in place)', match: (e) => cmd(e) && !e.shiftKey && k(e) === 'v', run: () => st().paste() },
  { group: 'Create', keys: ['⌘', 'D'], label: 'Duplicate — again repeats your last offset', match: (e) => cmd(e) && k(e) === 'd', run: () => st().duplicate(st().selection) },
  { group: 'Create', keys: ['⌘', 'K'], label: 'AI assistant', match: (e) => cmd(e) && k(e) === 'k', run: () => st().setAssistantOpen(!st().assistantOpen) },

  // Transform
  { group: 'Transform', keys: [','], label: 'Select only (hide handles)', match: (e) => plain(e) && e.key === ',', run: () => setGizmo('none') },
  { group: 'Transform', keys: ['V'], label: 'Resize handles (push / pull)', match: (e) => plain(e) && !e.shiftKey && k(e) === 'v', run: () => startQuick('size', 'size') },
  { group: 'Transform', keys: ['V', 'X', '40', '⏎'], label: 'Type an extend: V, axis, mm, Enter', match: () => false, run: () => {} },
  { group: 'Transform', keys: ['G', 'X', '20', '⏎'], label: 'Move handles; or type a move: G, axis, mm, Enter', match: (e) => plain(e) && !e.shiftKey && k(e) === 'g', run: () => startQuick('move', 'translate') },
  { group: 'Transform', keys: ['R', 'Z', '90', '⏎'], label: 'Rotate rings; or type a rotation: R, axis, degrees, Enter', match: (e) => plain(e) && !e.shiftKey && k(e) === 'r', run: () => startQuick('rotate', 'rotate') },
  { group: 'Transform', keys: ['←', '→'], label: 'Nudge along X (⇧ ×10, ⌥ ×0.1)', match: (e) => !cmd(e) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'), run: (e) => nudge(0, (e.key === 'ArrowRight' ? 1 : -1) * step(e)) },
  { group: 'Transform', keys: ['↑', '↓'], label: 'Nudge along Z', match: (e) => !cmd(e) && (e.key === 'ArrowUp' || e.key === 'ArrowDown'), run: (e) => nudge(2, (e.key === 'ArrowDown' ? 1 : -1) * step(e)) },
  { group: 'Transform', keys: ['PgUp', 'PgDn'], label: 'Nudge up / down (Y)', match: (e) => e.key === 'PageUp' || e.key === 'PageDown', run: (e) => nudge(1, (e.key === 'PageUp' ? 1 : -1) * step(e)) },
  { group: 'Transform', keys: ['[', ']'], label: 'Turn 15° about vertical (⇧ 5°)', match: (e) => !cmd(e) && (e.key === '[' || e.key === ']' || e.key === '{' || e.key === '}'), run: (e) => {
    const by = (e.key === ']' || e.key === '}' ? -1 : 1) * (e.shiftKey ? 5 : 15);
    // while placing a section line, the keys turn the line (owner #142)
    if (st().splitPick) { const t = (((st().splitTurn + by) % 180) + 270) % 180 - 90; useStore.setState({ splitTurn: t }); replanLine(); st().setNotice(`Line turned ${t}° from where it first went. [ ] turn it 15° (⇧ 5°).`); return; }
    turn(1, by);
  } },
  ...(['X', 'Y', 'Z'] as const).map((ax, i): Binding => ({ group: 'Transform', keys: ['⌥', ax], label: `Turn 90° about ${ax} (⇧ the other way)`, match: (e) => e.altKey && !cmd(e) && e.code === `Key${ax}`, run: (e) => st().turnSelection(i as 0 | 1 | 2, e.shiftKey ? -90 : 90) })),
  { group: 'Transform', keys: ['Drag ⇧'], label: 'Coarse steps while dragging (10 mm / 15°)', match: () => false, run: () => {} },
  { group: 'Transform', keys: ['Drag ⌥'], label: 'Fine steps — press ⌥ once the drag has started (0.1 mm)', match: () => false, run: () => {} },
  { group: 'Transform', keys: ['Drag while playing'], label: 'Pull a part with a spring hand (also while paused) — physics decides how it moves', match: () => false, run: () => {} },
  { group: 'Transform', keys: ['⌥ + drag'], label: 'Move a joined part on its own: hold ⌥ as you start. A red line shows a connection that lost touch; let go there and it is broken (⌘Z brings it back)', match: () => false, run: () => {} },
  { group: 'Transform', keys: ['Drag'], label: 'Joined parts move together (fused, glued, bolted, press-fit = one solid thing)', match: () => false, run: () => {} },
  { group: 'Transform', keys: ['Drag ⌘'], label: 'No snapping, and go through other parts (to sink one into another)', match: () => false, run: () => {} },
  { group: 'Transform', keys: ['K'], label: 'Dragging stops where parts touch: on / off', match: (e) => plain(e) && !e.shiftKey && k(e) === 'k', run: () => { const on = !st().view.contact; st().setView({ contact: on }); st().setNotice(on ? 'Dragging stops where parts touch.' : 'Dragging goes through other parts.'); } },
  { group: 'Transform', keys: ['Smart guides'], label: 'Moving parts snap into line with other parts’ centres', match: () => false, run: () => {} },
  { group: 'Transform', keys: ['Resize ⌥'], label: 'Resize symmetrically (push/pull handles)', match: () => false, run: () => {} },

  // Select & edit
  { group: 'Select & edit', keys: ['⌘', 'A'], label: 'Select all', match: (e) => cmd(e) && k(e) === 'a', run: () => st().select(Object.keys(st().project.nodes)) },
  { group: 'Select & edit', keys: ['Esc'], label: 'Deselect / cancel', match: (e) => e.key === 'Escape', run: () => { if (st().placing) { st().startPlacing(null); st().setNotice(null); return; } if (useComponentList.getState().open) { useComponentList.setState({ open: false }); return; } if (st().splitPick || st().warpPick) { useStore.setState({ splitPick: null, warpPick: null }); return; } st().setOverlay(null); if (!st().selection.length && st().focus) st().setFocus(null); st().select([]); } },
  { group: 'Select & edit', keys: ['⌫'], label: 'Delete', match: (e) => !cmd(e) && (e.key === 'Backspace' || e.key === 'Delete'), run: () => st().selection.length && st().deleteNodes(st().selection) },
  { group: 'Select & edit', keys: ['⇧', 'H'], label: 'Hide selected', match: (e) => plain(e) && e.shiftKey && k(e) === 'h', run: () => st().selection.forEach((id) => st().updateNode(id, { visible: false })) },
  { group: 'Select & edit', keys: ['⌥', 'H'], label: 'Show everything', match: (e) => e.altKey && !cmd(e) && (k(e) === 'h' || e.code === 'KeyH'), run: () => st().commit((p) => Object.values(p.nodes).forEach((n) => { n.visible = true; })) },
  { group: 'Select & edit', keys: ['⌘', 'Z'], label: 'Undo', match: (e) => cmd(e) && !e.shiftKey && k(e) === 'z', run: () => st().undo() },
  { group: 'Select & edit', keys: ['⇧', '⌘', 'Z'], label: 'Redo', match: (e) => cmd(e) && e.shiftKey && k(e) === 'z', run: () => st().redo() },
  { group: 'Select & edit', keys: ['Drag label'], label: 'Scrub any number field', match: () => false, run: () => {} },

  { group: 'Select & edit', keys: ['⏎'], label: 'Rename the selected part (or double-click its name)', match: (e) => !cmd(e) && e.key === 'Enter' && st().selection.length === 1, run: () => { useLayout.setState({ left: true }); st().reveal(st().selection[0]); st().setRenaming(st().selection[0]); } },
  { group: 'Select & edit', keys: ['⇧', 'click'], label: 'In the list: select everything from the last one to this one', match: () => false, run: () => {} },

  // View
  { group: 'View', keys: ['W', 'A', 'S', 'D'], label: 'Fly: forward, left, back, right (hold)', match: () => false, run: () => {} },
  { group: 'View', keys: ['E', 'Q'], label: 'Fly up, down; ⇧ goes four times as fast', match: () => false, run: () => {} },
  { group: 'View', keys: ['Scroll'], label: 'Zoom to where you point', match: () => false, run: () => {} },
  { group: 'View', keys: ['/'], label: 'Work on the selection only (the rest greyed out); again: everything', match: (e) => plain(e) && e.key === '/', run: () => st().setFocus(st().focus ? null : st().selection) },
  { group: 'View', keys: ['L'], label: 'Part list: hide / show', match: (e) => plain(e) && !e.shiftKey && k(e) === 'l', run: () => togglePanel('left') },
  { group: 'View', keys: ['P'], label: 'Details panel: hide / show', match: (e) => plain(e) && !e.shiftKey && k(e) === 'p', run: () => togglePanel('right') },
  { group: 'View', keys: ['\\'], label: 'Only the model: hide / show both panels', match: (e) => plain(e) && e.key === '\\', run: () => toggleAllPanels() },
  { group: 'View', keys: ['H'], label: 'Home: back to the whole model', match: (e) => (plain(e) && !e.shiftKey && k(e) === 'h') || e.key === 'Home', run: () => st().requestCamera({ kind: 'home' }) },
  { group: 'View', keys: ['F'], label: 'Frame selection (or everything)', match: (e) => plain(e) && !e.shiftKey && k(e) === 'f', run: () => st().requestCamera({ kind: 'frame' }) },
  { group: 'View', keys: ['1'], label: 'Front view (from the nose)', match: (e) => plain(e) && e.key === '1', run: () => st().requestCamera({ kind: 'view', dir: [1, 0, 0] }) },
  { group: 'View', keys: ['3'], label: 'Side view (right wing)', match: (e) => plain(e) && e.key === '3', run: () => st().requestCamera({ kind: 'view', dir: [0, 0, 1] }) },
  { group: 'View', keys: ['7'], label: 'Top view', match: (e) => plain(e) && e.key === '7', run: () => st().requestCamera({ kind: 'view', dir: [0, 1, 0] }) },
  { group: 'View', keys: ['0'], label: 'Three-quarter view', match: (e) => plain(e) && e.key === '0', run: () => st().requestCamera({ kind: 'view', dir: [0.6, 0.45, 0.66] }) },
  { group: 'View', keys: ['⇧', 'G'], label: 'Grid on / off', match: (e) => e.shiftKey && plain(e) && k(e) === 'g', run: () => st().setView({ grid: !st().view.grid }) },
  { group: 'View', keys: ['⇧', 'V'], label: 'Grid snap: off → 1 → 5 → 10 mm', match: (e) => e.shiftKey && plain(e) && k(e) === 'v', run: () => { const steps = [0, 1, 5, 10]; st().setView({ snap: steps[(steps.indexOf(st().view.snap) + 1) % steps.length] }); } },
  { group: 'View', keys: ['B'], label: 'Exploded view on / off', match: (e) => plain(e) && !e.shiftKey && k(e) === 'b', run: () => st().setView({ explode: st().view.explode > 0 ? 0 : 0.8 }) },
  { group: 'View', keys: ['C'], label: 'Cut-away section view', match: (e) => plain(e) && !e.shiftKey && k(e) === 'c', run: () => st().setView({ section: !st().view.section }) },
  { group: 'View', keys: ['Z'], label: 'Wireframe', match: (e) => plain(e) && !e.shiftKey && k(e) === 'z', run: () => st().setView({ wireframe: !st().view.wireframe }) },
  { group: 'View', keys: ['X'], label: 'Cutting shapes (empty space): show / hide', match: (e) => plain(e) && !e.shiftKey && k(e) === 'x', run: () => st().setView({ cutters: !st().view.cutters }) },
  { group: 'View', keys: ['M'], label: 'Measurements — one part: its sizes; several or a group: the overall size', match: (e) => plain(e) && !e.shiftKey && k(e) === 'm', run: () => st().setView({ dimensions: !st().view.dimensions }) },

  // Analyse
  { group: 'Analyse', keys: ['O'], label: 'Centre of mass marker', match: (e) => plain(e) && !e.shiftKey && k(e) === 'o', run: () => st().setView({ showCOM: !st().view.showCOM }) },
  { group: 'Analyse', keys: ['J'], label: 'Connections view (joints, floating parts)', match: (e) => plain(e) && !e.shiftKey && k(e) === 'j', run: () => st().setView({ connections: !st().view.connections }) },
  { group: 'Analyse', keys: ['T'], label: 'Structure view (safety factor colours)', match: (e) => plain(e) && !e.shiftKey && k(e) === 't', run: () => st().setView({ structure: !st().view.structure, connections: !st().view.structure || st().view.connections }) },
  { group: 'Analyse', keys: ['I'], label: 'Check collisions / overlaps', match: (e) => plain(e) && !e.shiftKey && k(e) === 'i', run: () => st().setInterference(checkInterference(st().project)) },
  { group: 'Analyse', keys: ['U'], label: 'Attitude instrument (pitch / roll / yaw)', match: (e) => plain(e) && !e.shiftKey && k(e) === 'u', run: () => st().setView({ attitude: !st().view.attitude }) },
  { group: 'Analyse', keys: ['Tab'], label: 'Next panel (Inspector → Mass → World → Learn)', match: (e) => e.key === 'Tab' && !cmd(e), run: (e) => { const order = ['inspector', 'mass', 'environment', 'learn'] as const; const i = order.indexOf(st().rightTab); st().setRightTab(order[(i + (e.shiftKey ? 3 : 1)) % 4]); } },

  // File & app
  { group: 'File & app', keys: ['⌘', 'S'], label: 'Save (⇧ Save as)', match: (e) => cmd(e) && k(e) === 's', run: (e) => { saveProject(e.shiftKey); } },
  { group: 'File & app', keys: ['⌘', 'O'], label: 'Open', match: (e) => cmd(e) && k(e) === 'o', run: () => { openProject().catch(alert); } },
  { group: 'File & app', keys: ['⌘', 'E'], label: 'Export STL for 3D printing', match: (e) => cmd(e) && k(e) === 'e', run: () => { exportSTL(); } },
  { group: 'File & app', keys: ['?'], label: 'This cheatsheet', match: (e) => e.key === '?', run: () => st().setOverlay(st().overlay === 'cheatsheet' ? null : 'cheatsheet') },
];

function step(e: KeyboardEvent) { return e.shiftKey ? 10 : e.altKey ? 0.1 : 1; }

/** Typed transform: after G or R, X/Y/Z picks the axis, digits type the amount, Enter applies. */
function handleQuick(e: KeyboardEvent): boolean {
  const q = st().quick;
  if (!q) return false;
  const key = e.key;
  e.preventDefault();
  if (key === 'Escape') { st().setQuick(null); return true; }
  if ('xyz'.includes(key.toLowerCase()) && key.length === 1) { st().setQuick({ ...q, axis: 'xyz'.indexOf(key.toLowerCase()) as 0 | 1 | 2 }); return true; }
  if (/^[0-9.]$/.test(key)) { st().setQuick({ ...q, text: q.text + key }); return true; }
  if (key === '-') { st().setQuick({ ...q, text: q.text.startsWith('-') ? q.text.slice(1) : '-' + q.text }); return true; }
  if (key === 'Backspace') { st().setQuick({ ...q, text: q.text.slice(0, -1) }); return true; }
  if (key === 'Enter') {
    const v = parseFloat(q.text);
    if (q.axis != null && isFinite(v)) {
      if (q.op === 'move') nudge(q.axis, v); else if (q.op === 'rotate') turn(q.axis, v); else extend(q.axis, v);
    }
    st().setQuick(null);
    return true;
  }
  return true; // swallow other keys while typing
}

const TEXT_TYPES = new Set(['', 'text', 'number', 'search', 'email', 'password', 'url', 'tel']);

/** Only fields you type into should swallow shortcuts — not sliders, toggles or buttons. */
function isTextEntry(t: HTMLElement | null): boolean {
  if (!t) return false;
  if (t.isContentEditable || t.tagName === 'TEXTAREA') return true;
  if (t.tagName === 'INPUT') return TEXT_TYPES.has(((t as HTMLInputElement).getAttribute('type') ?? '').toLowerCase());
  return false;
}

/** Keys that fly the camera while they are held (viewport/Fly.tsx). */
export const FLY = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE']);
/** Is this key press for the 3D view (not for a field, a menu or a typed move)? */
export const forView = (e: KeyboardEvent) => !e.metaKey && !e.ctrlKey && !e.altKey && !isTextEntry(e.target as HTMLElement) && !st().quick && !st().overlay;

export function handleKey(e: KeyboardEvent) {
  const t = e.target as HTMLElement;
  if (isTextEntry(t)) {
    if (e.key === 'Escape') t.blur();
    return;
  }
  // a focused dropdown keeps its arrow keys; everything else goes to the app
  if (t.tagName === 'SELECT' && (e.key.startsWith('Arrow') || e.key === ' ' || e.key === 'Enter')) return;
  // don't let a slider or toggle keep stealing arrow keys after you've used it
  if (t.tagName === 'INPUT' || t.tagName === 'SELECT') t.blur();
  // Enter and Space on a button you reached with the keyboard press that button
  if (t.tagName === 'BUTTON' && e.key === 'Enter') return;
  if (handleQuick(e)) return;
  if (FLY.has(e.code) && forView(e)) { e.preventDefault(); return; }
  const overlay = st().overlay;
  if (overlay === 'add') {
    const item = ADD_ITEMS.find((i) => i.key === e.key);
    if (item) { e.preventDefault(); addShape(item.kind); return; }
  }
  for (const b of BINDINGS) {
    if (b.match(e)) { e.preventDefault(); b.run(e); return; }
  }
}

export { addShape };
