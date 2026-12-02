import { useState } from 'react';
import { useStore } from '../app/store';
import { useMass, useKernel, useMaterials } from '../app/derived';
import { massRemovedBy } from '../core/cuts';
import { nodeMassProps } from '../core/massProperties';
import { ROOT } from '../core/model';
import { mass as fmtMass } from './format';
import { Icon } from './icons';

export function Outliner() {
  const project = useStore((s) => s.project);
  const roots = project.children[ROOT] ?? [];
  const [dragId, setDragId] = useState<string | null>(null);
  const reparent = useStore((s) => s.reparent);

  return (
    <div
      className="outliner"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); if (dragId) reparent(dragId, null); setDragId(null); }}
    >
      {roots.length === 0 && (
        <p className="empty">
          No parts yet. Add a shape from the toolbar, or open the Assistant (⌘K) and describe or sketch what you're building.
        </p>
      )}
      {roots.map((id) => (
        <Row key={id} id={id} depth={0} dragId={dragId} setDragId={setDragId} />
      ))}

    </div>
  );
}

function Row({ id, depth, dragId, setDragId }: { id: string; depth: number; dragId: string | null; setDragId: (s: string | null) => void }) {
  const project = useStore((s) => s.project);
  const selected = useStore((s) => s.selection.includes(id));
  const clash = useStore((s) => s.interference?.some((p) => p.includes(id)) ?? false);
  const { select, toggleSelect, updateNode, reparent, live, setHoverBody } = useStore.getState();
  const bodyHover = useStore((s) => s.hoverBody === id && depth === 0);
  const { parts } = useMass();
  const materials = useMaterials();
  const kernel = useKernel();
  const floating = kernel.tryGet(id, 'attached') === false;
  const [editing, setEditing] = useState(false);
  const node = project.nodes[id];
  if (!node) return null;
  const isGroup = node.type === 'group';
  const kids = project.children[id] ?? [];
  const m = isGroup ? nodeMassProps(project, id, parts).mass : parts[id]?.mass ?? 0;
  const cutLoss = node.type === 'part' && node.cutFrom ? massRemovedBy(project, id, (t) => { const n = project.nodes[t]; return n?.type === 'part' ? materials.get(n.materialId)?.density ?? 0 : 0; }) : null;

  return (
    <>
      <div
        className={`row ${selected ? 'selected' : ''} ${clash ? 'clash' : ''} ${node.visible ? '' : 'hidden'} ${bodyHover ? 'body-hover' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 }}
        onMouseEnter={() => setHoverBody(useStore.getState().bodyOf(id))}
        onMouseLeave={() => setHoverBody(null)}
        draggable
        onDragStart={(e) => { e.stopPropagation(); setDragId(id); }}
        onDragOver={(e) => { if (isGroup) { e.preventDefault(); e.stopPropagation(); } }}
        onDrop={(e) => { if (!isGroup) return; e.preventDefault(); e.stopPropagation(); if (dragId && dragId !== id) reparent(dragId, id); setDragId(null); }}
        onClick={(e) => (e.metaKey || e.shiftKey ? toggleSelect(id) : select([id]))}
        onDoubleClick={() => setEditing(true)}
      >
        {isGroup ? (
          <button
            className="disclosure"
            onClick={(e) => { e.stopPropagation(); live((p) => { const g = p.nodes[id]; if (g.type === 'group') g.collapsed = !g.collapsed; }); }}
          >
            <Icon name={node.collapsed ? 'chevronRight' : 'chevronDown'} size={10} />
          </button>
        ) : (
          <span className="disclosure" />
        )}
        <Icon name={isGroup ? 'folder' : node.shape.kind} size={14} className="row-icon" />
        {editing ? (
          <input
            className="rename"
            autoFocus
            defaultValue={node.name}
            onClick={(e) => e.stopPropagation()}
            onBlur={(e) => { setEditing(false); if (e.target.value.trim() && e.target.value !== node.name) updateNode(id, { name: e.target.value.trim() }); }}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(false); e.stopPropagation(); }}
          />
        ) : (
          <span className="row-name">{node.name}</span>
        )}
        {Array.from({ length: depth }, (_, k) => <span key={k} className="guide" style={{ left: 15 + k * 14 }} />)}
        {clash && <span className="clash-dot" title="Overlaps another part" />}
        {!isGroup && floating && <span className="float-dot" title="Not attached to anything — it would fall off" />}
        <span className="row-mass" title={cutLoss != null ? 'Empty space: the mass it removes from the parts it cuts' : undefined}>{cutLoss != null ? `−${fmtMass(cutLoss)}` : m > 0 ? fmtMass(m) : ''}</span>
        <button
          className="eye"
          title={node.visible ? 'Hide' : 'Show'}
          onClick={(e) => { e.stopPropagation(); updateNode(id, { visible: !node.visible }); }}
        >
          <Icon name={node.visible ? 'eye' : 'eyeOff'} size={13} />
        </button>
      </div>
      {isGroup && !node.collapsed && kids.map((k) => <Row key={k} id={k} depth={depth + 1} dragId={dragId} setDragId={setDragId} />)}
    </>
  );
}
