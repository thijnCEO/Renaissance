import { useEffect, useMemo, useState } from 'react';
import { partGeometry } from './viewport/geometry';
import { worldMatrix } from './viewport/interference';
import { useThemeSync } from './app/theme';
import { useStore, type RightTab } from './app/store';
import { useMass } from './app/derived';
import { saveProject, openProject, exportSTL } from './app/files';
import { handleKey } from './app/keymap';
import { usePlay, togglePlay, stepOnce, reset } from './sim/controller';
import { reset as resetSim } from './sim/controller';
import { EXAMPLES } from './app/examples';
import { MECHANISM_CARDS } from './app/mechanisms';
import { shelfList, openFromShelf, type ShelfEntry } from './app/shelf';
import { Guard } from './ui/Guard';
import { ComponentList, DriveControls, useComponentList } from './ui/Components';
import { useLayout, togglePanel, LEFT, RIGHT } from './app/layout';
import { Overlays } from './ui/Overlays';
import { WhyPanel } from './ui/Why';
import { LearnPanel } from './ui/LearnPanel';
import { AttitudeIndicator } from './ui/AttitudeIndicator';
import { Viewport } from './viewport/Viewport';
import { checkInterference, splitJoined } from './viewport/interference';
import { Outliner } from './ui/Outliner';
import { Inspector } from './ui/Inspector';
import { MassPanel } from './ui/MassPanel';
import { EnvironmentPanel } from './ui/EnvironmentPanel';
import { TunnelToggle, WindTunnelPanel } from './ui/WindTunnelPanel';
import { AssistantPanel } from './ai/AssistantPanel';
import { Icon } from './ui/icons';
import { mass as fmtMass, fixed } from './ui/format';
import type { ShapeKind } from './core/shapes';

const SHAPES: { kind: ShapeKind; label: string }[] = [
  { kind: 'box', label: 'Box' },
  { kind: 'cylinder', label: 'Cylinder' },
  { kind: 'cone', label: 'Cone' },
  { kind: 'sphere', label: 'Sphere' },
  { kind: 'profile', label: 'Profile' },
];

export default function App() {
  const rightTab = useStore((s) => s.rightTab);
  const setRightTab = useStore((s) => s.setRightTab);
  const layout = useLayout();
  useShortcuts();
  useThemeSync();

  return (
    <div className="app">
      <Guard name="toolbar"><Toolbar /></Guard>
      <div className="workspace" style={{ gridTemplateColumns: `${layout.left ? `${layout.leftWidth}px` : '0px'} minmax(0, 1fr) ${layout.right ? `${layout.rightWidth}px` : '0px'}` }}>
        <aside className="sidebar left" hidden={!layout.left} aria-label="Model">
          {layout.left && (
            <>
              <div className="sidebar-title">
                <span>Model</span>
                <span className="sidebar-tools">
                  <FoldAll />
                  <button className="icon-button" title="Hide the part list (L)" onClick={() => togglePanel('left')}><Icon name="panelLeft" size={14} /></button>
                </span>
              </div>
              <Guard name="part list"><Outliner /></Guard>
              <Splitter side="left" />
            </>
          )}
        </aside>
        <main className="stage">
          <Guard name="3D view"><Viewport /></Guard>
          {!layout.left && <button className="edge-tab left" title="Show the part list (L)" onClick={() => togglePanel('left')}><Icon name="panelLeft" size={15} /></button>}
          {!layout.right && <button className="edge-tab right" title="Show the details (P)" onClick={() => togglePanel('right')}><Icon name="panelRight" size={15} /></button>}
          <Guard name="view buttons"><ViewOverlay /></Guard>
          <Guard name="attitude instrument"><AttitudeSlot /></Guard>
          <Guard name="legend"><StructureLegend /></Guard>
          <Guard name="Play bar"><PlayBar /></Guard>
          <Guard name="controls"><DriveControls /></Guard>
          <Guard name="wind tunnel"><WindTunnelPanel /></Guard>
          <Guard name="component list"><ComponentList /></Guard>
          <Guard name="assistant"><AssistantPanel /></Guard>
          <Guard name="menus"><Overlays /></Guard>
          <Guard name="Why? panel"><WhyPanel /></Guard>
        </main>
        <aside className="sidebar right" hidden={!layout.right} aria-label="Details">
          {layout.right && <>
          <Splitter side="right" />
          <div className="segmented-row">
          <div className="segmented">
            {(['inspector', 'mass', 'environment', 'learn'] as RightTab[]).map((t) => (
              <button key={t} className={rightTab === t ? 'active' : ''} onClick={() => setRightTab(t)}>
                {t === 'inspector' ? 'Inspector' : t === 'mass' ? 'Mass' : t === 'environment' ? 'World' : 'Learn'}
              </button>
            ))}
          </div>
          <button className="icon-button" title="Hide this panel (P)" onClick={() => togglePanel('right')}><Icon name="panelRight" size={14} /></button>
          </div>
          <div className="sidebar-scroll">
            <Guard name="details" key={rightTab}>
            {rightTab === 'inspector' && <Inspector />}
            {rightTab === 'mass' && <MassPanel />}
            {rightTab === 'environment' && <EnvironmentPanel />}
            {rightTab === 'learn' && <LearnPanel />}
            </Guard>
          </div>
          </>}
        </aside>
      </div>
      <Guard name="status bar"><StatusBar /></Guard>
    </div>
  );
}

/** Drag the inner edge of a side panel to make it wider (long part names); double-click for the usual width. */
function Splitter({ side }: { side: 'left' | 'right' }) {
  const key = side === 'left' ? 'leftWidth' : 'rightWidth', lim = side === 'left' ? LEFT : RIGHT;
  return (
    <div className={`splitter ${side}`} role="separator" aria-orientation="vertical" title="Drag to resize · double-click to reset"
      onDoubleClick={() => useLayout.setState({ [key]: lim.start })}
      onPointerDown={(e) => {
        e.preventDefault();
        const el = e.currentTarget, x0 = e.clientX, w0 = useLayout.getState()[key];
        el.setPointerCapture(e.pointerId);
        const move = (ev: PointerEvent) => useLayout.setState({ [key]: Math.round(Math.min(lim.max, Math.max(lim.min, w0 + (ev.clientX - x0) * (side === 'left' ? 1 : -1)))) });
        const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
        el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      }} />
  );
}

/** Fold every group in the list, or open them all again. */
function FoldAll() {
  const groups = useStore((s) => Object.values(s.project.nodes).some((n) => n.type === 'group'));
  const anyOpen = useStore((s) => Object.values(s.project.nodes).some((n) => n.type === 'group' && !n.collapsed));
  if (!groups) return null;
  return <button className="icon-button" title={anyOpen ? 'Fold all groups' : 'Open all groups'} onClick={() => useStore.getState().setAllCollapsed(anyOpen)}><Icon name={anyOpen ? 'foldAll' : 'openAll'} size={14} /></button>;
}

function Toolbar() {
  const { undo, redo, addGroup, setView, setAssistantOpen } = useStore.getState();
  const listOpen = useComponentList((s) => s.open);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const view = useStore((s) => s.view);
  const assistantOpen = useStore((s) => s.assistantOpen);
  const name = useStore((s) => s.project.name);
  const [shelf, setShelf] = useState<ShelfEntry[]>(() => shelfList());
  const dirty = useStore((s) => s.dirty);

  return (
    <header className="toolbar" data-tauri-drag-region>
      <div className="traffic-light-space" data-tauri-drag-region />
      <div className="tool-group">
        <button className="tool" title="Open… (⌘O)" onClick={() => openProject().catch(alert)}><Icon name="open" /></button>
        <button className="tool" title="Save (⌘S)" onClick={() => saveProject()}><Icon name="save" /></button>
        <button className="tool" title="Export STL for 3D printing (⌘E)" onClick={() => exportSTL()}><Icon name="export" /></button>
        <select className="examples" value="" title="Open an example scene or one of your projects saved in this browser" onFocus={() => setShelf(shelfList())} onChange={(e) => {
          const v = e.target.value;
          const ex = EXAMPLES.find((x) => x.id === v);
          if (ex) { resetSim(); useStore.getState().loadProject(ex.build()); useStore.getState().requestCamera({ kind: 'frame' }); if (MECHANISM_CARDS[useStore.getState().project.name]) { useStore.setState({ rightTab: 'learn', concept: null }); useStore.getState().requestCamera({ kind: 'view', dir: [0.2, 0.15, 1] }); } }
          else if (v === '__new') { resetSim(); useStore.getState().newProject(); }
          else if (v.startsWith('shelf:')) { resetSim(); if (openFromShelf(v.slice(6))) useStore.getState().requestCamera({ kind: 'frame' }); }
          e.target.blur();
        }}>
          <option value="" disabled>Examples…</option>
          {EXAMPLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          {shelf.length > 0 && <optgroup label="Your projects in this browser">{shelf.map((x) => <option key={x.name} value={`shelf:${x.name}`}>{x.name}</option>)}</optgroup>}
          <option value="__new">New empty project</option>
        </select>
      </div>
      <div className="tool-group">
        <button className="tool" disabled={!canUndo} title="Undo (⌘Z)" onClick={undo}><Icon name="undo" /></button>
        <button className="tool" disabled={!canRedo} title="Redo (⇧⌘Z)" onClick={redo}><Icon name="redo" /></button>
      </div>
      <div className="tool-group">
        {SHAPES.map((s) => (
          <button key={s.kind} className="tool labeled" title={`Add ${s.label}`} onClick={() => useStore.getState().startPlacing({ shape: s.kind })}>
            <Icon name={s.kind} /><span>{s.label}</span>
          </button>
        ))}
        <button className="tool labeled" title="Add group (sub-assembly)" onClick={() => addGroup()}>
          <Icon name="folder" /><span>Group</span>
        </button>
        <button className={`tool labeled ${listOpen ? 'on' : ''}`} title="Components: real bearings, servos, motors… (⇧N)" onClick={() => useComponentList.setState({ open: !listOpen })}>
          <Icon name="components" /><span>Components</span>
        </button>
      </div>
      <div className="title" data-tauri-drag-region>{name}{dirty && <span className="dirty" title="Unsaved changes" />}</div>
      <div className="tool-group">
        <button className={`tool ${view.gizmo === 'translate' ? 'on' : ''}`} title="Move (G)" onClick={() => setView({ gizmo: view.gizmo === 'translate' ? 'none' : 'translate' })}><Icon name="move" /></button>
        <button className={`tool ${view.gizmo === 'rotate' ? 'on' : ''}`} title="Rotate (R)" onClick={() => setView({ gizmo: view.gizmo === 'rotate' ? 'none' : 'rotate' })}><Icon name="rotate" /></button>
      </div>
      <div className="tool-group">
        <button className="tool" title="Keyboard shortcuts (?)" onClick={() => useStore.getState().setOverlay('cheatsheet')}><Icon name="keyboard" /></button>
        <button className="tool" title={view.theme === 'atelier' ? 'Codex — light parchment theme' : 'Atelier — dark theme'} onClick={() => setView({ theme: view.theme === 'atelier' ? 'codex' : 'atelier' })}>
          <Icon name={view.theme === 'atelier' ? 'sun' : 'moon'} />
        </button>
      </div>
      <button className={`assistant-button ${assistantOpen ? 'on' : ''}`} title="Assistant (⌘K)" onClick={() => setAssistantOpen(!assistantOpen)}>
        <span className="pilot" /><span>Assistant</span><kbd>⌘K</kbd>
      </button>
    </header>
  );
}

/** Floating view controls over the 3D viewport. */
function ViewOverlay() {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const interference = useStore((s) => s.interference);
  const setInterference = useStore((s) => s.setInterference);
  const notice = useStore((s) => s.notice);
  const setNotice = useStore((s) => s.setNotice);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000 + 45 * notice.length);   // long enough to read
    return () => clearTimeout(t);
  }, [notice, setNotice]);
  const project = useStore((s) => s.project);
  const lost = useStore((s) => s.lost);
  const hasCutters = useStore((s) => Object.values(s.project.nodes).some((n) => n.type === 'part' && !!n.cutFrom));
  const [checking, setChecking] = useState(false);
  // Section cut reaches the whole model, including parts flung out by the exploded view.
  const cutRange = useMemo(() => {
    let r = 100;
    for (const n of Object.values(project.nodes)) {
      if (n.type !== 'part') continue;
      const b = partGeometry(project, n).boundingBox!.clone().applyMatrix4(worldMatrix(project, n.id));
      r = Math.max(r, Math.abs(b.min.z), Math.abs(b.max.z), Math.abs(b.min.x), Math.abs(b.max.x));
    }
    return Math.ceil(r * (1 + 2.2 * view.explode) + 10);
  }, [project, view.explode]);

  const runCheck = () => {
    setChecking(true);
    requestAnimationFrame(() => {
      setInterference(checkInterference(useStore.getState().project));
      setChecking(false);
    });
  };

  return (
    <div className="view-overlay">
      <div className="hud">
        <button className="hud-button" title="Home: back to the whole model (H)" onClick={() => useStore.getState().requestCamera({ kind: 'home' })}><Icon name="home" size={15} /></button>
        <span className="hud-sep" />
        <label className="hud-slider" title="Exploded view">
          <Icon name="explode" size={15} />
          <input type="range" min={0} max={1.2} step={0.01} value={view.explode} onChange={(e) => setView({ explode: Number(e.target.value) })} />
        </label>
        <span className="hud-sep" />
        <button className={`hud-button ${view.section ? 'on' : ''}`} title="Section view — cut the model open (C)" onClick={() => setView({ section: !view.section })}><Icon name="section" size={15} /></button>
        {view.section && (
          <input className="hud-range" type="range" min={-cutRange} max={cutRange} step={1} value={Math.max(-cutRange, Math.min(cutRange, view.sectionOffset))} onChange={(e) => setView({ sectionOffset: Number(e.target.value) })} title="Cut position (front to back)" />
        )}
        <button className={`hud-button ${view.showCOM ? 'on' : ''}`} title="Show centre of mass" onClick={() => setView({ showCOM: !view.showCOM })}><Icon name="com" size={15} /></button>
        <button className={`hud-button ${view.wireframe ? 'on' : ''}`} title="Wireframe" onClick={() => setView({ wireframe: !view.wireframe })}><Icon name="wireframe" size={15} /></button>
        {hasCutters && <button className={`hud-button ${view.cutters ? 'on' : ''}`} title="Show the cutting shapes (pink, empty space) (X). The holes they make always show." onClick={() => setView({ cutters: !view.cutters })}><Icon name="cutters" size={15} /></button>}
        <button className={`hud-button labeled ${view.contact ? 'on' : ''}`} title="On: dragging and resizing stop where parts touch, as in real life. Off: parts go through each other while you move them (like Blender); Check collisions still finds overlaps. K switches it; hold ⌘ while dragging to go through once." onClick={() => setView({ contact: !view.contact })}><Icon name="contact" size={15} /> {view.contact ? 'Stop at contact: on' : 'Stop at contact: off'}</button>
        <span className="hud-sep" />
        <button className="hud-button labeled" title="Find parts that overlap or collide" onClick={runCheck} disabled={checking}>
          <Icon name="clash" size={15} /> {checking ? 'Checking…' : 'Check collisions'}
        </button>
      </div>
      <FocusBar />
      {lost && <button className="lost" onClick={() => useStore.getState().requestCamera({ kind: 'home' })}><Icon name="home" size={14} /> Back to the model <kbd>H</kbd></button>}
      {notice && (
        <div className="toast ok">
          {notice}
          <button className="toast-close" onClick={() => setNotice(null)}><Icon name="close" size={10} /></button>
        </div>
      )}
      {interference && (() => {
        const { overlaps, joined } = splitJoined(project, interference);
        const joinedNote = joined.length ? `${joined.length} joined contact${joined.length > 1 ? 's' : ''} (fused, glued, bolted or press-fit — intended).` : '';
        return (
        <div className={`toast ${overlaps.length ? 'warn' : 'ok'}`}>
          {overlaps.length === 0 ? (
            <>{joined.length ? 'No unintended overlaps.' : 'No collisions — no parts overlap or touch.'}{joinedNote && <div className="hint small">{joinedNote}</div>}</>
          ) : (
            <>
              <strong>{overlaps.length} overlap{overlaps.length > 1 ? 's' : ''} or contact{overlaps.length > 1 ? 's' : ''}</strong>
              <ul>
                {overlaps.slice(0, 6).map(([a, b]) => (
                  <li key={a + b}><button className="link" onClick={() => useStore.getState().select([a, b])}>{project.nodes[a]?.name} ↔ {project.nodes[b]?.name}</button></li>
                ))}
              </ul>
              {joinedNote && <div className="hint small">Not listed: {joinedNote}</div>}
            </>
          )}
          <button className="toast-close" onClick={() => setInterference(null)}><Icon name="close" size={10} /></button>
        </div>
        );
      })()}
    </div>
  );
}

/** Shown while working on a few parts only. */
function FocusBar() {
  const focus = useStore((s) => s.focus);
  const names = useStore((s) => (s.focus?.ids ?? []).map((id) => s.project.nodes[id]?.name).filter(Boolean).slice(0, 2).join(', '));
  if (!focus) return null;
  return (
    <div className="focus-bar" role="status">
      <span>Working on <strong>{names}{focus.ids.length > 2 ? ` and ${focus.ids.length - 2} more` : ''}</strong></span>
      <button className="link" title="The rest: greyed out, or not drawn at all" onClick={() => useStore.setState({ focus: { ...focus, hide: !focus.hide } })}>{focus.hide ? 'Grey out the rest' : 'Hide the rest'}</button>
      <button className="hud-button" title="Leave (/ or Esc)" onClick={() => useStore.getState().setFocus(null)}>Show everything</button>
    </div>
  );
}

function PlayBar() {
  const { status, preparing, speed, ground, time, pace, pull, error, setSpeed, setGround } = usePlay();
  const active = status !== 'stopped';
  return (
    <div className={`playbar ${active ? 'active' : ''}`} role="toolbar" aria-label="Simulation">
      <button className={`hud-button ${status === 'playing' ? 'on' : ''}`} onClick={() => togglePlay()} title={status === 'playing' ? 'Pause (Space)' : 'Play — gravity, collisions and joints come alive (Space)'}>
        <Icon name={status === 'playing' ? 'pause' : 'play'} size={15} /> {status === 'playing' ? 'Pause' : status === 'paused' ? 'Resume' : status === 'loading' ? 'Starting…' : 'Play'}
      </button>
      {status === 'loading' && (
        <>
          <span className="play-hint wide" role="status">{preparing}</span>
          <button className="hud-button" onClick={reset} title="Stop preparing">Cancel</button>
        </>
      )}
      {active && status !== 'loading' && (
        <>
          <button className="hud-button" onClick={stepOnce} disabled={status !== 'paused'} title="Advance 1/60 s"><Icon name="step" size={15} /></button>
          <button className="hud-button" onClick={reset} title="Reset to how you built it (⇧Space)"><Icon name="reset" size={15} /></button>
          <span className="hud-sep" />
          <span className="play-time">{time.toFixed(2)} s</span>
          {status === 'playing' && pace < 0.93 && <span className="play-pace" title="Why? This model has more contacts and air to work out than your computer manages in real time. Nothing is skipped: it shows the same motion, slower.">running at {(speed * pace).toFixed(pace * speed < 0.1 ? 2 : 1)}× real time</span>}
          <span className="hud-sep" />
          {[0.1, 0.25, 0.5, 1, 2].map((v) => (
            <button key={v} className={`hud-button speed ${speed === v ? 'on' : ''}`} onClick={() => setSpeed(v)} title={v < 1 ? 'Slow motion' : v > 1 ? 'Fast forward' : 'Real time'}>{v}×</button>
          ))}
        </>
      )}
      {!active && (
        <label className="hud-button" title="A floor under the model">
          <input type="checkbox" checked={ground} onChange={(e) => setGround(e.target.checked)} /> Floor
        </label>
      )}
      {!active && <TunnelToggle />}
      {active && status !== 'loading' && <span className="play-hint" title="Why? The hand is a spring: it pulls harder the further the part lags behind your cursor, like a rubber band, up to 5 × the part's weight (at least 2 N). Physics decides how the part moves.">{pull != null ? `Pulling with ${pull < 10 ? pull.toFixed(2) : pull.toFixed(1)} N` : 'Drag a part to pull it'}</span>}
      {error && <span className="play-error">{error}</span>}
    </div>
  );
}

function StructureLegend() {
  const on = useStore((s) => s.view.structure);
  if (!on) return null;
  return (
    <div className="structure-legend" aria-label="Safety factor colours">
      <strong style={{ color: 'var(--text-1)', fontWeight: 600 }}>Safety factor</strong>
      <span><i style={{ background: 'var(--danger)' }} />below 1 · fails</span>
      <span><i style={{ background: 'var(--warn)' }} />1 – 1.5 · marginal</span>
      <span><i style={{ background: 'var(--ok)' }} />1.5 – 3 · OK</span>
      <span><i style={{ background: 'var(--instrument)' }} />above 3 · heavy</span>
      <span><i style={{ background: 'var(--surface-4)' }} />not a beam / not loaded</span>
    </div>
  );
}

function AttitudeSlot() {
  const on = useStore((s) => s.view.attitude);
  return on ? <AttitudeIndicator /> : null;
}

function StatusBar() {
  const { total } = useMass();
  const parts = useStore((s) => Object.values(s.project.nodes).filter((n) => n.type === 'part' && !n.cutFrom).length);
  const cuts = useStore((s) => Object.values(s.project.nodes).filter((n) => n.type === 'part' && !!n.cutFrom).length);
  const selection = useStore((s) => s.selection.length);
  const placing = useStore((s) => s.placing != null);
  return (
    <footer className="statusbar">
      {placing && <span className="placing-hint">Placing: click a face or the floor · <kbd>⇧</kbd>-click for another · <kbd>Esc</kbd> stops</span>}
      <span>{parts} parts{cuts ? ` · ${cuts} cut${cuts > 1 ? 's' : ''}` : ''}</span>
      {selection > 0 && <span>{selection} selected</span>}
      <span className="spacer" />
      <span className="keys-hint">Fly <kbd>W A S D</kbd> · up, down <kbd>E Q</kbd> · faster <kbd>⇧</kbd> · all keys <kbd>?</kbd></span>
      <span className="spacer" />
      <span>Mass <strong>{fmtMass(total.mass)}</strong></span>
      <span>CoM <strong>{total.com.map((c) => fixed(c * 1000, 4)).join(', ')}</strong> mm</span>
      <span className="units">mm · g · °</span>
    </footer>
  );
}

function useShortcuts() {
  useEffect(() => {
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);
}
