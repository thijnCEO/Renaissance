// Keyboard-facing overlays: cheatsheet (?), add-part menu (⇧A) and the
// typed-transform prompt shown while you type "G X 20 ⏎".

import { useStore } from '../app/store';
import { BINDINGS, ADD_ITEMS, addShape, type Binding } from '../app/keymap';
import { Icon } from './icons';

export function Overlays() {
  const overlay = useStore((s) => s.overlay);
  return (
    <>
      {overlay === 'cheatsheet' && <Cheatsheet />}
      {overlay === 'add' && <AddMenu />}
      <QuickPrompt />
    </>
  );
}

function Keys({ keys }: { keys: string[] }) {
  return <span className="keys">{keys.map((k, i) => <kbd key={i}>{k}</kbd>)}</span>;
}

function Cheatsheet() {
  const close = () => useStore.getState().setOverlay(null);
  const groups = BINDINGS.reduce<Record<string, Binding[]>>((acc, b) => { (acc[b.group] ??= []).push(b); return acc; }, {});
  return (
    <div className="sheet-backdrop" onMouseDown={close}>
      <div className="cheatsheet" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Keyboard shortcuts">
        <header>
          <div>
            <span className="eyebrow">Codex of keys</span>
            <h2>Keyboard shortcuts</h2>
          </div>
          <button className="icon-button" onClick={close} aria-label="Close"><Icon name="close" size={14} /></button>
        </header>
        <div className="cheatsheet-grid">
          {Object.entries(groups).map(([group, items]) => (
            <section key={group}>
              <h3>{group}</h3>
              {items.map((b) => (
                <div key={b.label} className="cheat-row">
                  <span>{b.label}</span>
                  <Keys keys={b.keys} />
                </div>
              ))}
            </section>
          ))}
        </div>
        <footer>Press <kbd>?</kbd> any time to open this. Hover any button to see its key.</footer>
      </div>
    </div>
  );
}

function AddMenu() {
  const close = () => useStore.getState().setOverlay(null);
  return (
    <div className="sheet-backdrop light" onMouseDown={close}>
      <div className="add-menu" onMouseDown={(e) => e.stopPropagation()} role="menu" aria-label="Add part">
        <span className="eyebrow">Add part</span>
        {ADD_ITEMS.map((it) => (
          <button key={it.kind} className="add-item" onClick={() => addShape(it.kind)} role="menuitem">
            <Icon name={it.kind} size={18} />
            <span className="add-text"><strong>{it.label}</strong><small>{it.hint}</small></span>
            <kbd>{it.key}</kbd>
          </button>
        ))}
      </div>
    </div>
  );
}

function QuickPrompt() {
  const q = useStore((s) => s.quick);
  if (!q) return null;
  const unit = q.op === 'rotate' ? '°' : 'mm';
  return (
    <div className="quick-prompt" role="status">
      <span className="quick-op">{q.op === 'move' ? 'Move' : q.op === 'rotate' ? 'Rotate' : 'Extend'}</span>
      <span className={`quick-axis ${q.axis == null ? 'waiting' : `axis-${'xyz'[q.axis]}`}`}>{q.axis == null ? 'X · Y · Z ?' : 'XYZ'[q.axis]}</span>
      <span className="quick-value">{q.text || '0'}<em>{unit}</em></span>
      <span className="quick-help"><kbd>⏎</kbd> apply · <kbd>esc</kbd> cancel</span>
    </div>
  );
}
