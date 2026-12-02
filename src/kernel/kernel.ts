// The Renaissance kernel.
//
// Everything the app knows about a model is a *quantity* (mass of the battery,
// air density, centre of gravity …). Quantities come either from the user
// (inputs) or from a *law* (m = ρ·V, the ideal-gas law, …).
//
// Laws don't declare their inputs: the kernel watches which quantities a law
// reads while it runs, so the dependency graph — and the explanation of every
// number — builds itself. Asking for any quantity pulls in exactly the laws it
// needs, each evaluated once (memoized). Several laws may offer the same
// quantity; the first one that is switched on and applicable wins, so turning a
// law off falls back to a simpler one (inverse-square gravity → uniform g).

export type Value = number | string | boolean | number[];

export type Domain = 'Geometry' | 'Mass' | 'Gravity' | 'Atmosphere' | 'Flow' | 'Materials' | 'Thermal' | 'Motion';
export type Confidence = 'exact' | 'standard' | 'estimate';
export type Scope = 'world' | 'part' | 'assembly';

export interface OutputSpec { key: string; label: string; unit: string }

export interface Law<C = unknown> {
  id: string;
  name: string;
  domain: Domain;
  scope: Scope;
  /** symbolic form, shown in Why? and Learn */
  formula: string;
  /** one or two plain-language sentences */
  explain: string;
  /** link to a concept card */
  concept?: string;
  confidence: Confidence;
  /** false for bookkeeping laws that can't sensibly be turned off */
  toggleable: boolean;
  produces: OutputSpec[];
  /** auto-wiring: does this law apply to this entity? (default yes) */
  applies?: (ctx: C, read: Reader) => boolean;
  run: (ctx: C, read: Reader) => Record<string, Value>;
}

export type Reader = (entity: string, key: string) => Value;

export interface Quantity {
  id: string;
  entity: string;
  key: string;
  label: string;
  unit: string;
  value: Value;
  /** producing law, or null for a user input */
  law: string | null;
  /** quantity ids read to compute it */
  inputs: string[];
}

export interface InputSeed { label: string; unit: string; value: Value }

export interface KernelSetup<C> {
  /** entity id → scope + context passed to laws */
  entities: Map<string, { scope: Scope; ctx: C }>;
  /** user-provided values: "entity.key" → seed */
  inputs: Map<string, InputSeed>;
  laws: Law<C>[];
  /** ids of laws the user switched off */
  disabled: Set<string>;
}

export class KernelError extends Error {}

export class Kernel<C> {
  readonly quantities = new Map<string, Quantity>();
  /** law instance id ("law@entity") → quantity ids it produced */
  readonly firings = new Map<string, string[]>();
  private producers = new Map<string, Law<C>[]>(); // "scope:key" → candidate laws
  private stack: string[] = [];
  private reads: string[][] = [];

  constructor(private setup: KernelSetup<C>) {
    for (const law of setup.laws)
      for (const out of law.produces) {
        const k = `${law.scope}:${out.key}`;
        (this.producers.get(k) ?? this.producers.set(k, []).get(k)!).push(law);
      }
  }

  /** Read a quantity, computing it (and everything it depends on) if needed. */
  get = (entity: string, key: string): Value => {
    const id = `${entity}.${key}`;
    this.reads.at(-1)?.push(id);
    const hit = this.quantities.get(id);
    if (hit) return hit.value;

    const seed = this.setup.inputs.get(id);
    if (seed) {
      this.quantities.set(id, { id, entity, key, label: seed.label, unit: seed.unit, value: seed.value, law: null, inputs: [] });
      return seed.value;
    }

    const ent = this.setup.entities.get(entity);
    if (!ent) throw new KernelError(`Unknown entity "${entity}" (needed for ${key})`);
    if (this.stack.includes(id)) throw new KernelError(`Circular dependency: ${[...this.stack, id].join(' → ')}`);

    const candidates = this.producers.get(`${ent.scope}:${key}`) ?? [];
    for (const law of candidates) {
      if (this.setup.disabled.has(law.id) && law.toggleable) continue;
      this.stack.push(id);
      try {
        if (law.applies && !this.silently(() => law.applies!(ent.ctx, this.get))) continue;
        this.fire(law, entity, ent.ctx);
      } finally {
        this.stack.pop();
      }
      const q = this.quantities.get(id);
      if (q) return q.value;
    }
    throw new KernelError(`No active law produces "${key}" for ${entity}`);
  };

  /** Read without failing: undefined when nothing can produce it. */
  tryGet(entity: string, key: string): Value | undefined {
    try { return this.get(entity, key); } catch (e) { if (e instanceof KernelError) return undefined; throw e; }
  }

  quantity(entity: string, key: string): Quantity | undefined {
    if (this.tryGet(entity, key) === undefined) return undefined;
    return this.quantities.get(`${entity}.${key}`);
  }

  lawById(id: string) { return this.setup.laws.find((l) => l.id === id); }
  isDisabled(id: string) { return this.setup.disabled.has(id); }
  get laws() { return this.setup.laws; }

  /** Explanation tree for a quantity: the laws and inputs behind it. */
  explain(id: string, depth = 4): ExplainNode | null {
    const q = this.quantities.get(id);
    if (!q) return null;
    const law = (q.law ? this.lawById(q.law) ?? null : null) as Law<unknown> | null;
    return {
      quantity: q,
      law,
      inputs: depth > 0 ? q.inputs.map((i) => this.explain(i, depth - 1)).filter((n): n is ExplainNode => !!n) : [],
    };
  }

  private silently<T>(fn: () => T): T {
    this.reads.push([]);
    try { return fn(); } finally { this.reads.pop(); }
  }

  private fire(law: Law<C>, entity: string, ctx: C) {
    const frame: string[] = [];
    this.reads.push(frame);
    let out: Record<string, Value>;
    try {
      out = law.run(ctx, this.get);
    } finally {
      this.reads.pop();
    }
    const inputs = [...new Set(frame)];
    const ids: string[] = [];
    for (const spec of law.produces) {
      if (!(spec.key in out)) continue;
      const id = `${entity}.${spec.key}`;
      this.quantities.set(id, { id, entity, key: spec.key, label: spec.label, unit: spec.unit, value: out[spec.key], law: law.id, inputs: inputs.filter((i) => i !== id) });
      ids.push(id);
    }
    this.firings.set(`${law.id}@${entity}`, ids);
  }
}

export interface ExplainNode { quantity: Quantity; law: Law<unknown> | null; inputs: ExplainNode[] }
