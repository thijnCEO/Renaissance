// The part list. Every row listens only to what it shows (its own name, mass, selection…), so editing one
// part redraws one row, not all of them (session 7: with 129 parts every edit redrew everything).

import { memo, useEffect, useRef, useState } from 'react';
import { inFocus, useStore } from '../app/store';
import { massOf, kernelOf, materialsOf } from '../app/derived';
import { massRemovedBy } from '../core/cuts';
import { nodeMassProps } from '../core/massProperties';
import { ROOT, type Project } from '../core/model';
import { mass as fmtMass } from './format';
import { Icon } from './icons';

/** id of the row being dragged onto a group */
let dragId: string | null = null;

const NO_KIDS: string[] = [];

export function Outliner() {
  const roots = useStore((s) => s.project.children[ROOT] ?? NO_KIDS);
  return (
    <div
      className="outliner"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (dragId) useStore.getState().reparent(dragId, null); dragId = null; }}
    >
      {roots.length === 0 && (
        <p className="empty">
          No parts yet. Add a shape from the toolbar, or open the Assistant (⌘K) and describe or sketch what you're building.
        </p>
      )}
      {roots.map((id) => <Row key={id} id={id} depth={0} />)}
    </div>
  );
}

/** What the mass column says: a part's or group's mass, or what a cut takes away. */
function massText(p: Project, id: string): string {
  const n = p.nodes[id];
  if (!n) return '';
  if (n.type === 'part' && n.cutFrom) {
    const density = (t: string) => { const x = p.nodes[t]; return x?.type === 'part' ? materialsOf(p).get(x.materialId)?.density ?? 0 : 0; };
    return `−${fmtMass(massRemovedBy(p, id, density))}`;
  }
  const { parts } = massOf(p);
  const m = n.type === 'group' ? nodeMassProps(p, id, parts).mass : parts[id]?.mass ?? 0;
  return m > 0 ? fmtMass(m) : '';
}

/** Rename in place: the text lives here until Enter (or clicking away); Escape keeps the old name. */
function Rename({ id, name, done }: { id: string; name: string; done: () => void }) {
  const cancelled = useRef(false);
  return (
    <input
      className="rename"
      autoFocus
      defaultValue={name}
      onFocus={(e) => e.target.select()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onBlur={(e) => {
        const t = e.target.value.trim();
        done();
        if (!cancelled.current && t && t !== name) useStore.getState().updateNode(id, { name: t });
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') cancelled.current = true;
        if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

const Row = memo(function Row({ id, depth }: { id: string; depth: number }) {
  const node = useStore((s) => s.project.nodes[id]);
  const kids = useStore((s) => s.project.children[id] ?? NO_KIDS);
  const collapsed = useStore((s) => { const n = s.project.nodes[id]; return n?.type === 'group' && n.collapsed; });
  const selected = useStore((s) => s.selection.includes(id));
  const clash = useStore((s) => s.interference?.some((p) => p.includes(id)) ?? false);
  const bodyHover = useStore((s) => depth === 0 && s.hoverBody === id);
  const mass = useStore((s) => massText(s.project, id));
  const floating = useStore((s) => kernelOf(s.project).tryGet(id, 'attached') === false);
  const renaming = useStore((s) => s.renaming === id);
  const out = useStore((s) => !!s.focus && !inFocus(s.project, s.focus.ids, id));
  const row = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  // selecting a part in the 3D view brings its row into sight
  useEffect(() => { if (selected && useStore.getState().selection.length === 1) row.current?.scrollIntoView({ block: 'nearest' }); }, [selected]);
  if (!node) return null;
  const { select, selectRange, toggleSelect, updateNode, reparent, setHoverBody, toggleCollapsed, setRenaming } = useStore.getState();
  const isGroup = node.type === 'group';

  return (
    <>
      <div
        ref={row}
        className={`row ${selected ? 'selected' : ''} ${clash ? 'clash' : ''} ${node.visible ? '' : 'hidden'} ${bodyHover ? 'body-hover' : ''} ${over ? 'drop' : ''} ${out ? 'out' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onMouseEnter={() => setHoverBody(useStore.getState().bodyOf(id))}
        onMouseLeave={() => setHoverBody(null)}
        draggable={!renaming}
        onDragStart={(e) => { e.stopPropagation(); dragId = id; }}
        onDragEnd={() => { dragId = null; }}
        onDragOver={(e) => { if (isGroup) { e.preventDefault(); e.stopPropagation(); if (!over) setOver(true); } }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { if (!isGroup) return; e.preventDefault(); e.stopPropagation(); setOver(false); if (dragId && dragId !== id) reparent(dragId, id); dragId = null; }}
        onClick={(e) => (e.shiftKey ? selectRange(id) : e.metaKey ? toggleSelect(id) : select([id]))}
        onDoubleClick={() => setRenaming(id)}
      >
        {isGroup ? (
          <button
            className="disclosure"
            title={collapsed ? 'Open (⌥ opens everything inside)' : 'Fold (⌥ folds everything inside)'}
            aria-expanded={!collapsed}
            onClick={(e) => { e.stopPropagation(); toggleCollapsed(id, e.altKey); }}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <Icon name={collapsed ? 'chevronRight' : 'chevronDown'} size={10} />
          </button>
        ) : (
          <span className="disclosure" />
        )}
        <Icon name={isGroup ? 'folder' : node.shape.kind} size={14} className="row-icon" />
        {renaming ? <Rename id={id} name={node.name} done={() => setRenaming(null)} /> : <span className="row-name" title={node.name}>{node.name}</span>}
        {Array.from({ length: depth }, (_, k) => <span key={k} className="guide" style={{ left: 15 + k * 14 }} />)}
        {clash && <span className="clash-dot" title="Overlaps another part" />}
        {!isGroup && floating && <span className="float-dot" title="Not attached to anything — it would fall off" />}
        <span className="row-mass" title={node.type === 'part' && node.cutFrom ? 'Empty space: the mass it removes from the parts it cuts' : undefined}>{mass}</span>
        <button
          className="eye"
          title={node.visible ? 'Hide' : 'Show'}
          onClick={(e) => { e.stopPropagation(); updateNode(id, { visible: !node.visible }); }}
        >
          <Icon name={node.visible ? 'eye' : 'eyeOff'} size={13} />
        </button>
      </div>
      {isGroup && !collapsed && kids.map((k) => <Row key={k} id={k} depth={depth + 1} />)}
    </>
  );
});
