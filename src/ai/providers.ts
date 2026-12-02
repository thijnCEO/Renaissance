// AI provider settings. Renaissance talks to Claude directly through the
// Anthropic SDK, or to any OpenAI-compatible router (OpenRouter, OpenAI,
// Groq, Together, a local Ollama / LM Studio server …).

export type ProviderId = 'anthropic' | 'openrouter' | 'openai' | 'custom';

export interface ProviderPreset {
  id: ProviderId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  keyPlaceholder: string;
  keyRequired: boolean;
  help: string;
}

export const PROVIDERS: Record<ProviderId, ProviderPreset> = {
  anthropic: {
    id: 'anthropic', label: 'Anthropic', baseUrl: 'https://api.anthropic.com', defaultModel: 'claude-opus-5-5',
    keyPlaceholder: 'sk-ant-…', keyRequired: true,
    help: 'Claude, direct. Best results for sketch-to-model.',
  },
  openrouter: {
    id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openrouter/auto',
    keyPlaceholder: 'sk-or-…', keyRequired: true,
    help: 'One key, hundreds of models. Pick a vision model for sketches.',
  },
  openai: {
    id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', defaultModel: '',
    keyPlaceholder: 'sk-…', keyRequired: true,
    help: 'OpenAI API. Load the list to choose a model.',
  },
  custom: {
    id: 'custom', label: 'Custom', baseUrl: 'http://localhost:11434/v1', defaultModel: '',
    keyPlaceholder: 'optional', keyRequired: false,
    help: 'Any OpenAI-compatible endpoint: Groq, Together, Mistral, Ollama, LM Studio…',
  },
};

export interface AISettings {
  provider: ProviderId;
  /** per-provider API keys */
  keys: Partial<Record<ProviderId, string>>;
  /** per-provider chosen model */
  models: Partial<Record<ProviderId, string>>;
  /** base URL for the custom provider */
  customBaseUrl: string;
}

const STORAGE = 'renaissance.ai.v1';
const LEGACY_KEY = 'renaissance.anthropicApiKey';

export function loadSettings(): AISettings {
  const fallback: AISettings = { provider: 'anthropic', keys: {}, models: {}, customBaseUrl: PROVIDERS.custom.baseUrl };
  try {
    const raw = localStorage.getItem(STORAGE);
    if (raw) return { ...fallback, ...JSON.parse(raw) };
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) return { ...fallback, keys: { anthropic: legacy } };
  } catch { /* storage unavailable */ }
  return fallback;
}

export function saveSettings(s: AISettings) {
  try { localStorage.setItem(STORAGE, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

export const baseUrlOf = (s: AISettings) =>
  (s.provider === 'custom' ? s.customBaseUrl : PROVIDERS[s.provider].baseUrl).replace(/\/+$/, '');

export const modelOf = (s: AISettings) => s.models[s.provider] || PROVIDERS[s.provider].defaultModel;

export function isConfigured(s: AISettings): boolean {
  const p = PROVIDERS[s.provider];
  return (!p.keyRequired || !!s.keys[s.provider]) && !!modelOf(s) && !!baseUrlOf(s);
}

export interface ModelInfo { id: string; name: string; vision: boolean }

/** List models from the provider (OpenAI-style GET /models; Anthropic GET /v1/models). */
export async function listModels(s: AISettings, signal?: AbortSignal): Promise<ModelInfo[]> {
  const key = s.keys[s.provider];
  if (s.provider === 'anthropic') {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    if (!key) throw new Error('Add your Anthropic API key first.');
    const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
    const out: ModelInfo[] = [];
    for await (const m of client.models.list({ limit: 100 }, { signal })) out.push({ id: m.id, name: m.display_name, vision: true });
    return out;
  }
  const res = await fetch(`${baseUrlOf(s)}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {}, signal });
  if (!res.ok) throw new Error(`Could not load models (${res.status}). Check the URL and key.`);
  const json = (await res.json()) as { data?: Array<{ id: string; name?: string; architecture?: { input_modalities?: string[]; modality?: string } }> };
  return (json.data ?? [])
    .map((m) => ({
      id: m.id,
      name: m.name ?? m.id,
      vision: !!(m.architecture?.input_modalities?.includes('image') || m.architecture?.modality?.includes('image')),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
