// Colours used inside the 3D scene (WebGL can't read CSS variables).
// Mirrors the "Ink & Instrument" tokens in docs/design-system.md §1.6.

export type ThemeName = 'atelier' | 'codex';

const THEMES = {
  atelier: {
    bgCenter: '#1A1816', bgEdge: '#0C0B0A',
    gridCell: 'rgba(237,231,220,0.10)', gridSection: 'rgba(237,231,220,0.17)',
    gridCellHex: '#2a2724', gridSectionHex: '#3b3631',
    edge: '#070605', edgeOpacity: 0.65,
    axis: ['#F0645A', '#B8DC6A', '#5B92F2'] as [string, string, string],
    axisHover: ['#F59A94', '#D1E89E', '#94B8F7'] as [string, string, string],
    selection: '#E27A5F', sanguine: '#B94A31', danger: '#FF4F7B', gilt: '#D9B26F',
    instrument: '#5CC6B4', text1: '#EDE7DC', text2: '#ABA294', halo: '#0F0E0D',
    keyLight: '#FFF1E0', rimLight: '#BFD8FF', envIntensity: 0.55,
  },
  codex: {
    bgCenter: '#F3ECDD', bgEdge: '#E6DCC8',
    gridCell: 'rgba(42,33,25,0.10)', gridSection: 'rgba(42,33,25,0.18)',
    gridCellHex: '#d9cfbd', gridSectionHex: '#c9bda7',
    edge: '#2A2119', edgeOpacity: 0.9,
    axis: ['#CC4E3E', '#355F17', '#3B66D0'] as [string, string, string],
    axisHover: ['#993B2E', '#284711', '#2C4D9C'] as [string, string, string],
    selection: '#9A3B26', sanguine: '#A8432D', danger: '#B01E4A', gilt: '#86611C',
    instrument: '#1D6B60', text1: '#2A2119', text2: '#5A4D3F', halo: '#F6F1E6',
    keyLight: '#FFF6E8', rimLight: '#DDE6F0', envIntensity: 0.75,
  },
};

type Theme3D = (typeof THEMES)['atelier'] & {
  name: ThemeName;
  /** annotation lines (dimensions, guides) */
  ink: string;
  /** gizmo: active handle / snap */
  highlight: string;
  /** brass hub and handles */
  brass: string;
};

const derive = (name: ThemeName): Theme3D => ({ ...THEMES[name], name, ink: THEMES[name].text1, highlight: THEMES[name].gilt, brass: THEMES[name].gilt });

/** Live theme object — mutated in place when the theme changes, so imports stay valid. */
export const theme3d: Theme3D = derive('atelier');

export function applyTheme3d(name: ThemeName) {
  Object.assign(theme3d, derive(name));
}
