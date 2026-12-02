import { useEffect, useRef, useState } from 'react';
import { useStore, materialLookup } from '../app/store';
import { useMass } from '../app/derived';
import { askAI, describeError, loadImage, type ImageInput, type Turn } from './assistant';
import { loadSettings, isConfigured, modelOf, PROVIDERS, type AISettings } from './providers';
import { ProviderSettings } from './ProviderSettings';
import { applyOperations } from './operations';
import { Icon } from '../ui/icons';

interface Message { role: 'user' | 'assistant' | 'error'; text: string; images?: string[]; meta?: string; skipped?: string[] }

const SUGGESTIONS = [
  'Build a 1.2 m wingspan foam glider with a carbon spar',
  'Add a 3S 2200 mAh battery in the nose',
  'Make the body tube 2 mm aluminium instead of carbon',
  'Why would my CG be too far back, and how do I fix it?',
];

export function AssistantPanel() {
  const open = useStore((s) => s.assistantOpen);
  const setOpen = useStore((s) => s.setAssistantOpen);
  const { parts } = useMass();
  const [messages, setMessages] = useState<Message[]>([]);
  const [history, setHistory] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [images, setImages] = useState<ImageInput[]>([]);
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<AISettings>(loadSettings);
  const [keyOpen, setKeyOpen] = useState(() => !isConfigured(loadSettings()));
  const [dragOver, setDragOver] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { listRef.current?.scrollTo({ top: 1e9, behavior: 'smooth' }); }, [messages, busy]);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 50); }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, setOpen]);

  if (!open) return null;

  const addFiles = async (files: FileList | File[]) => {
    const imgs = await Promise.all([...files].filter((f) => f.type.startsWith('image/')).map(loadImage));
    setImages((x) => [...x, ...imgs].slice(0, 6));
  };

  const send = async (prompt = text) => {
    if (busy || (!prompt.trim() && !images.length)) return;
    const st = useStore.getState();
    const sentImages = images;
    setMessages((m) => [...m, { role: 'user', text: prompt, images: sentImages.map((i) => `data:${i.mediaType};base64,${i.data}`) }]);
    setText(''); setImages([]); setBusy(true);
    abort.current = new AbortController();
    try {
      const signal = abort.current.signal;
      let plan = await askAI({ project: st.project, parts, history, text: prompt, images: sentImages, signal, settings });
      const lookup = materialLookup(st.project);
      const before = useStore.getState().project;
      const run = (ops: typeof plan.operations) => {
        let r = { applied: 0, skipped: [] as string[], created: [] as string[] };
        useStore.getState().commit((p) => { r = applyOperations(p, ops, (id) => !!lookup(id)); });
        return r;
      };
      let result = plan.operations.length ? run(plan.operations) : { applied: 0, skipped: [] as string[], created: [] as string[] };
      // One automatic repair round: tell the model exactly what didn't apply.
      if (result.skipped.length) {
        if (result.applied) useStore.getState().undo();
        else useStore.setState({ project: before });
        const fix = await askAI({
          project: before, parts, history: [...history, { role: 'user', text: prompt }, { role: 'assistant', text: plan.reply }],
          text: `Some of your operations could not be applied:\n- ${result.skipped.join('\n- ')}\nReturn the complete corrected set of operations for the original request (the model is unchanged).`,
          images: [], signal, settings,
        });
        const retry = run(fix.operations);
        if (retry.skipped.length <= result.skipped.length) { plan = fix; result = retry; }
      }
      const tops = result.created.filter((id) => useStore.getState().project.nodes[id]?.parentId == null);
      if (tops.length) { useStore.getState().select(tops.slice(0, 1)); useStore.getState().requestCamera({ kind: 'frame' }); }
      const meta = plan.operations.length
        ? `${result.applied} change${result.applied === 1 ? '' : 's'} applied${result.applied ? ' · ⌘Z to undo' : ''}`
        : undefined;
      setMessages((m) => [...m, { role: 'assistant', text: plan.reply, meta, skipped: result.skipped }]);
      setHistory((h) => [...h, { role: 'user', text: prompt || '(images)' }, { role: 'assistant', text: plan.reply }]);
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setMessages((m) => [...m, { role: 'error', text: describeError(e) }]);
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  return (
    <aside
      className={`assistant ${dragOver ? 'drag-over' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }}
    >
      <header>
        <span className={`pilot ${busy ? 'busy' : ''}`} />
        <h2>Assistant</h2>
        <button className="model-chip" title="AI provider & model" onClick={() => setKeyOpen((k) => !k)}>
          {PROVIDERS[settings.provider].label} · {modelOf(settings) || 'choose model'}
        </button>
        <button className="icon-button" title="Close (⌘K)" onClick={() => setOpen(false)}><Icon name="close" size={14} /></button>
      </header>

      {keyOpen && <ProviderSettings settings={settings} onChange={setSettings} onDone={() => setKeyOpen(false)} />}

      <div className="assistant-messages" ref={listRef}>
        {messages.length === 0 && (
          <div className="assistant-empty">
            <p className="lead">What shall we build?</p>
            <p>Describe it, or drop sketches and photos here. The assistant builds it from parts you can edit, and every change can be undone.</p>
            <div className="chips">
              {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.images?.length ? <div className="msg-images">{m.images.map((src, k) => <img key={k} src={src} alt="" />)}</div> : null}
            {m.text && <p>{m.text}</p>}
            {m.meta && <span className="msg-meta">{m.meta}</span>}
            {m.skipped && m.skipped.length > 0 && (
              <details className="msg-skipped"><summary>{m.skipped.length} couldn’t be applied</summary><ul>{m.skipped.map((x, k) => <li key={k}>{x}</li>)}</ul></details>
            )}
          </div>
        ))}
        {busy && (
          <div className="msg assistant thinking">
            <span className="dots"><i /><i /><i /></span> Working on it…
            <button className="link" onClick={() => abort.current?.abort()}>Stop</button>
          </div>
        )}
      </div>

      <div className="assistant-input">
        {images.length > 0 && (
          <div className="attachments">
            {images.map((img, i) => (
              <div key={i} className="attachment">
                <img src={`data:${img.mediaType};base64,${img.data}`} alt={img.name} />
                <button onClick={() => setImages((x) => x.filter((_, k) => k !== i))}><Icon name="close" size={10} /></button>
              </div>
            ))}
          </div>
        )}
        <textarea
          ref={inputRef}
          rows={3}
          value={text}
          placeholder="Ask or describe a change…   ⌘↩ to send"
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } }}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } e.stopPropagation(); }}
        />
        <div className="assistant-actions">
          <button className="icon-button" title="Attach sketch or photo" onClick={() => fileRef.current?.click()}><Icon name="image" size={16} /></button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
          <span className="spacer" />
          <button className="primary" disabled={busy || (!text.trim() && !images.length)} onClick={() => send()}>
            <Icon name="send" size={14} /> Send
          </button>
        </div>
      </div>
    </aside>
  );
}
