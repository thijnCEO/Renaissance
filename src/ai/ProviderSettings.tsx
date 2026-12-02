import { useState } from 'react';
import { PROVIDERS, listModels, saveSettings, modelOf, type AISettings, type ModelInfo, type ProviderId } from './providers';

/** Choose the AI provider, key, endpoint and model. */
export function ProviderSettings({ settings, onChange, onDone }: { settings: AISettings; onChange: (s: AISettings) => void; onDone: () => void }) {
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const p = PROVIDERS[settings.provider];

  const update = (patch: Partial<AISettings>) => {
    const next = { ...settings, ...patch };
    onChange(next);
    saveSettings(next);
  };

  const load = async () => {
    setLoading(true); setStatus(null);
    try {
      const list = await listModels(settings);
      setModels(list);
      setStatus({ kind: 'ok', text: `Connected · ${list.length} models` });
    } catch (e) {
      setStatus({ kind: 'err', text: (e as Error).message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="provider-settings">
      <div className="segmented small">
        {(Object.keys(PROVIDERS) as ProviderId[]).map((id) => (
          <button key={id} className={settings.provider === id ? 'active' : ''} onClick={() => { update({ provider: id }); setModels(null); setStatus(null); }}>
            {PROVIDERS[id].label}
          </button>
        ))}
      </div>
      <p className="hint small">{p.help}</p>

      {settings.provider === 'custom' && (
        <label className="stack-field">
          <span>Endpoint</span>
          <input className="text" value={settings.customBaseUrl} placeholder="https://…/v1" onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => update({ customBaseUrl: e.target.value })} />
        </label>
      )}

      <label className="stack-field">
        <span>API key{p.keyRequired ? '' : ' (optional)'}</span>
        <input className="text" type="password" placeholder={p.keyPlaceholder} value={settings.keys[settings.provider] ?? ''} onKeyDown={(e) => e.stopPropagation()}
          onChange={(e) => update({ keys: { ...settings.keys, [settings.provider]: e.target.value.trim() } })} />
      </label>

      <label className="stack-field">
        <span>Model</span>
        <div className="model-row">
          <input className="text" list={`models-${settings.provider}`} value={modelOf(settings)} placeholder="model id" onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => update({ models: { ...settings.models, [settings.provider]: e.target.value.trim() } })} />
          <button className="ghost" onClick={load} disabled={loading}>{loading ? 'Loading…' : 'Load list'}</button>
        </div>
        {models && (
          <datalist id={`models-${settings.provider}`}>
            {models.map((m) => <option key={m.id} value={m.id}>{m.name}{m.vision ? ' · vision' : ''}</option>)}
          </datalist>
        )}
      </label>
      {status && <p className={`status-line ${status.kind}`}>{status.text}</p>}
      <p className="hint small">Keys stay on this Mac. Sketches need a model that accepts images.</p>
      <div className="button-row end"><button className="primary" onClick={onDone}>Done</button></div>
    </div>
  );
}
