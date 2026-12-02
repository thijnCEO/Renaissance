// AI integration: turns sketches, photos and plain-language requests into
// validated model edits. Works with Claude directly (Anthropic SDK) or any
// OpenAI-compatible router (OpenRouter, OpenAI, Groq, Ollama, …).

import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import * as z from 'zod';
import { PlanSchema, type Plan } from './operations';
import type { Project } from '../core/model';
import { shapeExtents } from '../core/shapes';
import type { MassProps } from '../core/massProperties';
import { allMaterials } from '../app/store';
import { loadSettings, baseUrlOf, modelOf, PROVIDERS, type AISettings } from './providers';

export interface ImageInput { mediaType: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif'; data: string; name: string }
export interface Turn { role: 'user' | 'assistant'; text: string }

export const SYSTEM = `You are the modelling engine inside Renaissance, an aerospace engineering app for people with and without a physics background. You build and edit 3D models made of simple parts, and you explain engineering in plain language.

How the model works:
- Units are millimetres, grams and degrees. +Y is up. For aircraft, +X points to the nose, Z is the span direction.
- Parts are primitives: box (width X, height Y, depth Z, fillet = rounded edge radius), cylinder (radius, length along local Y, sides: 0 = round or 3–64 for a faceted column such as a hexagonal standoff), cone (radiusBottom at −Y, radiusTop at +Y, length, sides for pyramids), sphere (radius), torus (ring in the XZ plane: radius to the tube centre, tube radius), capsule (pill along Y: radius, tip-to-tip length), profile (any closed cross-section in the local XY plane stretched along local Z by "length", centred: give "outline" points for any section — an I-beam, a fin, a rail — or "naca" + "chord" to generate an airfoil, whose front edge faces local −X with the quarter-chord at the origin). There is no wing type: a wing is a thin profile; it lifts because of its shape.
- A cylinder lying along X needs rotation z = 90. An airfoil profile whose front edge faces +X needs rotation y = 180.
- Any part can be hollow with a wall thickness; cylinders and cones with openEnds are tubes.
- Groups hold parts and other groups. Positions and rotations are relative to the parent group (Euler XYZ degrees). Use groups for sub-assemblies (fuselage, wing, landing gear).
- Bought components (batteries, motors, electronics) should get massGrams from typical datasheet values, with a realistic box/cylinder shape so the centre of mass is right.
- Mass, centre of mass and inertia are computed by the app from shape + material; never invent them.

Where each shape's origin sits (position = this point, in the parent's frame):
- box, sphere, torus, capsule, cylinder: the geometric centre. Cylinders/capsules/cones run along local Y, so a vertical cylinder needs no rotation; a horizontal one along X needs rotation z = 90 (or along Z: x = 90).
- cone: the middle of its length; radiusBottom is at −Y. A cone pointing up therefore sits with its centre at (base height + length/2).
- profile: the outline's origin at mid-length (for a NACA outline, the quarter-chord point).
- To stack parts, add half-heights: a 40 mm tall box sitting on a part whose top is at y = 100 has its centre at y = 120.

Building multi-part objects (follow this recipe):
1. add_group for the new object (top level, name it), positioned beside existing bodies so nothing overlaps — use the scene bounds given below and leave a clear gap of about 20 % of the object’s size.
2. add_part for every component with parent = that group’s ref. Use realistic sizes in mm.
3. Rotate symmetric arms/legs explicitly: for an X-frame quadcopter, arms are boxes rotated about Y by 45°, 135°, 225°, 315°, placed at (cos θ·r/2, 0, sin θ·r/2) with motors (cylinders) at their tips.
4. Build curved bodies by stacking primitives along the axis: e.g. a cylinder or capsule body, a cone (radiusTop smaller) to taper, and a sphere or capsule end for a rounded dome tip. Make radii match where parts meet so the surface is continuous.
5. Parts that should be attached must touch or slightly overlap; never leave gaps inside one object.

Example — a vertical pod on a plate (illustrative values):
{"reply":"Built a pod: 60 mm plate, 120 mm body, domed top.","operations":[
 {"op":"add_group","ref":"pod","name":"Pod","parent":null,"position":{"x":0,"y":0,"z":400},"rotation":null,"shape":null,"dims":null,"hollow":null,"wall":null,"openEnds":null,"materialId":null,"massGrams":null},
 {"op":"add_part","ref":"plate","name":"Base plate","parent":"pod","shape":"box","dims":{"width":60,"height":4,"depth":60,"fillet":2,"radius":null,"length":null,"radiusBottom":null,"radiusTop":null,"tube":null,"sides":null,"chord":null,"span":null,"naca":null},"position":{"x":0,"y":2,"z":0},"rotation":null,"hollow":null,"wall":null,"openEnds":null,"materialId":"cfrp-qi","massGrams":null},
 {"op":"add_part","ref":"body","name":"Body","parent":"pod","shape":"cylinder","dims":{"width":null,"height":null,"depth":null,"fillet":null,"radius":20,"length":120,"radiusBottom":null,"radiusTop":null,"tube":null,"sides":null,"chord":null,"span":null,"naca":null},"position":{"x":0,"y":64,"z":0},"rotation":null,"hollow":true,"wall":1.5,"openEnds":false,"materialId":"petg","massGrams":null},
 {"op":"add_part","ref":"dome","name":"Dome","parent":"pod","shape":"sphere","dims":{"width":null,"height":null,"depth":null,"fillet":null,"radius":20,"length":null,"radiusBottom":null,"radiusTop":null,"tube":null,"sides":null,"chord":null,"span":null,"naca":null},"position":{"x":0,"y":124,"z":0},"rotation":null,"hollow":true,"wall":1.5,"openEnds":null,"materialId":"petg","massGrams":null}]}

When the user shares sketches or photos: identify the main components, estimate real-world dimensions from any annotations, proportions or typical sizes, and build the object from primitives, grouped sensibly. State the key dimensions you assumed in your reply so the user can correct them.

When editing: change only what was asked, reuse existing ids from the current model, and keep parts from intersecting unless they're meant to (a battery inside a hollow tube is fine). If the user only asks a question, answer it and return no operations. Keep replies short: a few sentences.`;

function describeModel(project: Project, parts: Record<string, MassProps>): string {
  const nodes = Object.values(project.nodes).map((n) => {
    const base = { id: n.id, name: n.name, parent: n.parentId ?? 'root', position: n.position, rotation: n.rotation };
    if (n.type === 'group') return { ...base, type: 'group' };
    const mp = parts[n.id];
    return {
      ...base, type: 'part', shape: n.shape, hollow: n.shell.hollow ? { wall: n.shell.wall, openEnds: n.shell.openEnds } : false,
      material: n.materialId, massGrams: mp ? Math.round(mp.mass * 10000) / 10 : null, knownMass: n.massOverride != null,
    };
  });
  // scene bounds (mm) so new objects can be placed beside existing ones
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const n of Object.values(project.nodes)) {
    if (n.type !== 'part') continue;
    const c = parts[n.id]?.com ?? [0, 0, 0];
    const r = Math.max(...shapeExtents(n.shape)) / 2;
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i] * 1000 - r); hi[i] = Math.max(hi[i], c[i] * 1000 + r); }
  }
  const bounds = isFinite(lo[0]) ? { min: lo.map(Math.round), max: hi.map(Math.round) } : null;
  return JSON.stringify({ name: project.name, sceneBoundsMm: bounds, nodes });
}

const materialCatalog = (project: Project) =>
  allMaterials(project).map((m) => `${m.id} | ${m.name} | ${m.density} kg/m³`).join('\n');

export interface AskOptions {
  project: Project;
  parts: Record<string, MassProps>;
  history: Turn[];
  text: string;
  images: ImageInput[];
  signal?: AbortSignal;
  settings?: AISettings;
}

export async function askAI(opts: AskOptions): Promise<Plan> {
  const settings = opts.settings ?? loadSettings();
  const key = settings.keys[settings.provider] ?? '';
  if (PROVIDERS[settings.provider].keyRequired && !key) throw new Error(`Add your ${PROVIDERS[settings.provider].label} API key in the assistant settings first.`);
  if (!modelOf(settings)) throw new Error('Choose a model in the assistant settings first.');
  const requestText = `Current model:\n${describeModel(opts.project, opts.parts)}\n\nRequest:\n${opts.text || '(see the attached images — build this)'}`;
  return settings.provider === 'anthropic'
    ? askAnthropic(opts, key, modelOf(settings), requestText)
    : askOpenAICompatible(opts, settings, key, requestText);
}

// ─── Anthropic (Claude, direct) ────────────────────────────────────────────

async function askAnthropic(opts: AskOptions, apiKey: string, model: string, requestText: string): Promise<Plan> {
  // Renaissance is a local desktop app and the key is the user's own, stored on this Mac only.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const messages: Anthropic.Beta.BetaMessageParam[] = opts.history.slice(-10).map((t) => ({ role: t.role, content: t.text }));
  messages.push({
    role: 'user',
    content: [
      ...opts.images.map((img) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: img.mediaType, data: img.data } })),
      { type: 'text' as const, text: requestText },
    ],
  });
  const response = await client.beta.messages.parse(
    {
      model,
      max_tokens: 16000,
      system: [
        { type: 'text', text: SYSTEM },
        { type: 'text', text: `Available materials (id | name | density):\n${materialCatalog(opts.project)}`, cache_control: { type: 'ephemeral' } },
      ],
      messages,
      output_config: { effort: 'high', format: betaZodOutputFormat(PlanSchema) },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
    },
    { signal: opts.signal },
  );
  if (response.stop_reason === 'refusal') throw new Error('Claude declined this request.');
  if (response.stop_reason === 'max_tokens') throw new Error('The model got too large for one reply — try building it in steps.');
  if (!response.parsed_output) throw new Error('Could not read the model edits from the reply. Please try again.');
  return response.parsed_output;
}

// ─── OpenAI-compatible routers ─────────────────────────────────────────────

/** JSON Schema for the plan, tightened for OpenAI strict mode. */
function planJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(PlanSchema) as Record<string, unknown>;
  delete schema.$schema;
  const tighten = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const o = node as Record<string, unknown>;
    if (o.type === 'object' || (Array.isArray(o.type) && o.type.includes('object'))) {
      o.additionalProperties = false;
      if (o.properties) o.required = Object.keys(o.properties as object);
    }
    Object.values(o).forEach((v) => (Array.isArray(v) ? v.forEach(tighten) : tighten(v)));
  };
  tighten(schema);
  return schema;
}

type ChatContent = string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;
interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: ChatContent }

class RouterError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function chat(settings: AISettings, key: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  if (settings.provider === 'openrouter') headers['X-Title'] = 'Renaissance';
  let res: Response;
  try {
    res = await fetch(`${baseUrlOf(settings)}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(body), signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new RouterError(0, `Could not reach ${baseUrlOf(settings)}. Is it running and are you online?`);
  }
  const json = (await res.json().catch(() => ({}))) as {
    error?: { message?: string } | string;
    choices?: Array<{ message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }>;
  };
  if (!res.ok) {
    const msg = typeof json.error === 'string' ? json.error : json.error?.message;
    throw new RouterError(res.status, msg || `Request failed (${res.status}).`);
  }
  const choice = json.choices?.[0];
  if (choice?.message?.refusal) throw new Error(`The model declined: ${choice.message.refusal}`);
  if (choice?.finish_reason === 'length') throw new Error('The model ran out of room — try building it in steps.');
  const content = choice?.message?.content;
  if (!content) throw new Error('The model returned an empty reply.');
  return content;
}

function parsePlan(text: string): { plan?: Plan; error?: string } {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < start) return { error: 'No JSON object found.' };
  let data: unknown;
  try { data = JSON.parse(cleaned.slice(start, end + 1)); } catch (e) { return { error: `Invalid JSON: ${(e as Error).message}` }; }
  const r = PlanSchema.safeParse(data);
  return r.success ? { plan: r.data } : { error: z.prettifyError(r.error) };
}

async function askOpenAICompatible(opts: AskOptions, settings: AISettings, key: string, requestText: string): Promise<Plan> {
  const schema = planJsonSchema();
  const system = `${SYSTEM}\n\nAvailable materials (id | name | density):\n${materialCatalog(opts.project)}`;
  const messages: ChatMessage[] = [
    { role: 'system', content: system },
    ...opts.history.slice(-10).map((t) => ({ role: t.role, content: t.text }) as ChatMessage),
    {
      role: 'user',
      content: [
        ...opts.images.map((img) => ({ type: 'image_url' as const, image_url: { url: `data:${img.mediaType};base64,${img.data}` } })),
        { type: 'text' as const, text: requestText },
      ],
    },
  ];
  const base = { model: modelOf(settings), messages, max_tokens: 16000 };

  // 1) Strict JSON-schema output where supported.
  let text: string;
  try {
    text = await chat(settings, key, { ...base, response_format: { type: 'json_schema', json_schema: { name: 'renaissance_plan', strict: true, schema } } }, opts.signal);
  } catch (e) {
    if (!(e instanceof RouterError) || e.status !== 400) throw e;
    // 2) Router/model without schema support: ask for JSON and validate ourselves.
    const jsonMessages: ChatMessage[] = [
      { role: 'system', content: `${system}\n\nRespond with ONLY a JSON object matching this JSON Schema:\n${JSON.stringify(schema)}` },
      ...messages.slice(1),
    ];
    text = await chat(settings, key, { ...base, messages: jsonMessages, response_format: { type: 'json_object' } }, opts.signal)
      .catch((err) => {
        if (err instanceof RouterError && err.status === 400) return chat(settings, key, { ...base, messages: jsonMessages }, opts.signal);
        throw err;
      });
  }

  let { plan, error } = parsePlan(text);
  if (!plan) {
    // 3) One repair round with the validation errors.
    const repaired = await chat(settings, key, {
      ...base,
      messages: [
        ...messages,
        { role: 'assistant', content: text },
        { role: 'user', content: `That reply did not match the required JSON schema:\n${error}\nReturn ONLY the corrected JSON object.` },
      ],
    }, opts.signal);
    ({ plan, error } = parsePlan(repaired));
  }
  if (!plan) throw new Error(`The model's reply couldn't be turned into model edits (${error}). Try a more capable model.`);
  return plan;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

export function describeError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'That API key was rejected. Check it in the assistant settings.';
  if (e instanceof Anthropic.RateLimitError) return 'Rate limited by the API — wait a moment and try again.';
  if (e instanceof Anthropic.APIConnectionError) return 'Could not reach the Anthropic API. Are you online?';
  if (e instanceof Anthropic.APIError) return `API error ${e.status ?? ''}: ${e.message}`;
  if (e instanceof RouterError) {
    if (e.status === 401 || e.status === 403) return 'That API key was rejected. Check it in the assistant settings.';
    if (e.status === 402) return 'The provider says the account is out of credits.';
    if (e.status === 429) return 'Rate limited — wait a moment and try again.';
    return e.message;
  }
  if (e instanceof Error) return e.message;
  return String(e);
}

/** Read an image file, downscale to ≤1568 px on the long edge, return base64 JPEG. */
export async function loadImage(file: File): Promise<ImageInput> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1568 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return { mediaType: 'image/jpeg', data: dataUrl.split(',')[1], name: file.name };
}
