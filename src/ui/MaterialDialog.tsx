import { useState } from 'react';
import { MATERIAL_CATEGORIES, type Material, type MaterialCategory } from '../core/materials';
import { newId } from '../core/model';
import { NumberField } from './fields';

/** Create a custom material, optionally starting from an existing one. */
export function MaterialDialog({ base, onClose, onCreate }: { base?: Material; onClose: () => void; onCreate: (m: Material) => void }) {
  const [m, setM] = useState<Material>(() => ({
    ...(base ?? {
      id: '', name: '', category: 'Metal' as MaterialCategory, density: 1000, youngsModulus: 1, yieldStrength: null, tensileStrength: null,
      poissonsRatio: 0.3, thermalConductivity: null, thermalExpansion: null, maxServiceTemp: null, color: '#8e8e93', metalness: 0, roughness: 0.6,
    }),
    id: `custom-${newId()}`,
    name: base ? `${base.name} (custom)` : 'My material',
    notes: undefined,
    custom: true,
  }));
  const set = (patch: Partial<Material>) => setM((x) => ({ ...x, ...patch }));
  const opt = (label: string, key: keyof Material, unit: string) => (
    <NumberField label={label} unit={unit} value={(m[key] as number | null) ?? 0} onChange={(v) => set({ [key]: v } as Partial<Material>)} />
  );

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <h2>New material</h2>
        <p className="hint small">Only density is needed for mass. The rest is used for strength and thermal checks.</p>
        <label className="field"><span className="field-label">Name</span><input className="text" value={m.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field">
          <span className="field-label">Category</span>
          <select value={m.category} onChange={(e) => set({ category: e.target.value as MaterialCategory })}>
            {MATERIAL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {opt('Density', 'density', 'kg/m³')}
        {opt('Young’s modulus', 'youngsModulus', 'GPa')}
        {opt('Yield strength', 'yieldStrength', 'MPa')}
        {opt('Tensile strength', 'tensileStrength', 'MPa')}
        {opt('Thermal conductivity', 'thermalConductivity', 'W/m·K')}
        {opt('Max service temp', 'maxServiceTemp', '°C')}
        <label className="field"><span className="field-label">Color</span><input type="color" value={m.color} onChange={(e) => set({ color: e.target.value })} /></label>
        <div className="button-row end">
          <button onClick={onClose}>Cancel</button>
          <button className="primary" disabled={!m.name.trim() || m.density <= 0} onClick={() => onCreate(m)}>Create</button>
        </div>
      </div>
    </div>
  );
}
