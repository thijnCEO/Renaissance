# Renaissance Design System: "Ink & Instrument"

> Version 1.0 · 2026-12-01 · Status: ready to implement
> Themes: **Atelier** (dark, default) and **Codex** (light, parchment)
> Raw research and the colour-check script are in `research_notes/Design system/`.

---

## 0. Thesis

**Ink & Instrument** combines two traditions. The first is the *engineering notebook*: Leonardo's sheets, where a machine is
drawn in iron-gall ink, its construction lines and annotations are left visible, tone is built with left-handed
hatching, and one stroke of red chalk marks what matters. The second is the *flight instrument*: the graduated rings of an
armillary sphere and the calm, dense, monospaced telemetry of a modern defense or flight console. Renaissance should feel like
a precision instrument made by an artisan. The surfaces are warm graphite, the lines are hairlines, there is one sanguine
accent, and the numbers are exact. Ornament comes only from *function made visible*: graduations, leader lines,
construction geometry. Ornament is never decoration. Two metaphors run through the whole product. **Sketch → Ink**: proposals, previews
and AI suggestions are drawn in red chalk (sanguine, dashed). Committed geometry is inked. **Instrument**: anything
that measures (gizmos, attitude, mass, flight state) is a graduated scale with a pointer and a mono readout.

### Five principles
1. **Earn attention** (after Linear's "Don't compete for attention you haven't earned"). Chrome recedes, and the model and its numbers lead.
2. **One chalk mark per view.** Sanguine is the only brand colour. If two things are sanguine, one of them is wrong.
3. **Show the construction.** Grids, extension lines, plumb lines and graduations stay faintly visible. They teach physics to
   non-experts without extra text.
4. **Every number is an instrument reading.** It uses a mono font with tabular figures, its unit in a quieter tone, and it moves smoothly.
5. **Easy first, exact always.** Every drag snaps gently and accepts a typed value. Every angle and axis has a plain-language name
   (for example, "Nose up 4.5°" alongside "θ +4.5°").

---

## 1. Colour

All tokens are CSS custom properties on `:root[data-theme="atelier"]` and `:root[data-theme="codex"]`. 3D code mirrors
them in `src/viewport/theme3d.ts` (WebGL can't read CSS variables). Section 1.6 gives a drop-in object.

### 1.1 Atelier (dark, default): warm graphite

| Token | Hex / value | Use |
|---|---|---|
| `--surface-0` | `#0F0E0D` | Window background, viewport base, status bar |
| `--surface-1` | `#161513` | Sidebars, title bar |
| `--surface-2` | `#1E1C1A` | Cards, fields, segmented-control track |
| `--surface-3` | `#282523` | Popovers, menus, hover on cards, toasts |
| `--surface-4` | `#34302C` | Pressed state, selected segment, slider track |
| `--hairline` | `rgba(240,228,210,0.07)` | Dividers, row separators |
| `--hairline-strong` | `rgba(240,228,210,0.13)` | Control borders, card borders |
| `--hairline-bold` | `rgba(240,228,210,0.22)` | Focused or hovered control border, tick marks |
| `--text-1` | `#EDE7DC` | Primary text, values ("vellum") |
| `--text-2` | `#ABA294` | Secondary text, labels, icons |
| `--text-3` | `#948C80` | Units, captions, placeholders, disabled-but-legible |
| `--sanguine` | `#B94A31` | Brand fill: primary button, toggle-on, slider fill, selection bar |
| `--sanguine-text` | `#E27A5F` | Sanguine used as text, icons or lines on dark (selected icon, links, selection outline) |
| `--sanguine-wash` | `rgba(185,74,49,0.16)` | Selected row background, focus halo |
| `--on-sanguine` | `#FFF7EE` | Text on a sanguine fill |
| `--instrument` | `#5CC6B4` | Verdigris: live telemetry, AI activity, simulation running, sparklines |
| `--instrument-wash` | `rgba(92,198,180,0.14)` | Value-changed flash, AI message rule |
| `--gilt` | `#D9B26F` | Brass: snap confirmation, measurement callouts, the "found it" moment |
| `--ok` | `#7DBF7F` | Within limits, CG in stable range |
| `--warn` | `#E3A94B` | Ochre: marginal, approaching limit |
| `--danger` | `#FF4F7B` | Rose-alarm: collision, invalid, out of range |
| `--axis-x` | `#F0645A` | Cinnabar: X, nose/forward, roll axis |
| `--axis-y` | `#B8DC6A` | Verdigris-leaf: Y, up, yaw axis |
| `--axis-z` | `#5B92F2` | Lapis: Z, span/right wing, pitch axis |
| `--hover` | `rgba(240,228,210,0.04)` | Row and tool hover fill |
| `--press` | `rgba(240,228,210,0.08)` | Active or pressed fill |
| `--selection-fill` | `var(--sanguine-wash)` | List selection; computes to about `#301D18` on surface-1 |
| `--scrim` | `rgba(8,7,6,0.56)` | Behind modals |

### 1.2 Codex (light): aged rag paper and iron-gall ink

| Token | Hex / value | Use |
|---|---|---|
| `--surface-0` | `#EFE7D7` | Viewport "paper", window background |
| `--surface-1` | `#E9E0CD` | Sidebars, title bar (slightly darker than content, so chrome recedes) |
| `--surface-2` | `#F6F1E6` | Cards, fields |
| `--surface-3` | `#FCFAF4` | Popovers, menus, toasts |
| `--surface-4` | `#DED2BB` | Pressed, selected segment, slider track |
| `--hairline` | `rgba(60,40,20,0.10)` | |
| `--hairline-strong` | `rgba(60,40,20,0.18)` | |
| `--hairline-bold` | `rgba(60,40,20,0.30)` | |
| `--text-1` | `#2A2119` | Iron-gall ink |
| `--text-2` | `#5A4D3F` | |
| `--text-3` | `#6A5D50` | |
| `--sanguine` | `#A8432D` | Fill |
| `--sanguine-text` | `#9A3B26` | Text, icons and lines |
| `--sanguine-wash` | `rgba(168,67,45,0.12)` | Computes to about `#E1CDBA` on surface-1 |
| `--on-sanguine` | `#FFF7EE` | |
| `--instrument` | `#1D6B60` | |
| `--instrument-wash` | `rgba(29,107,96,0.12)` | |
| `--gilt` | `#86611C` | Graphics only (4.28:1 on surface-1, so use it for non-text) |
| `--ok` | `#336C33` | |
| `--warn` | `#84530A` | |
| `--danger` | `#B01E4A` | |
| `--axis-x` | `#CC4E3E` | Coral-cinnabar (deliberately *lighter* than Y, for CVD) |
| `--axis-y` | `#355F17` | Olive-ink (deliberately *darker*) |
| `--axis-z` | `#3B66D0` | Lapis |
| `--hover` | `rgba(60,40,20,0.05)` | |
| `--press` | `rgba(60,40,20,0.09)` | |
| `--scrim` | `rgba(42,33,25,0.32)` | |

### 1.3 Measured contrast (WCAG 2.x ratio; computed with `research_notes/Design system/palette_check.py`)

**Atelier**

| Token | on s0 | on s1 | on s2 | on s3 | Verdict |
|---|---|---|---|---|---|
| text-1 `#EDE7DC` | 15.67 | 14.83 | 13.80 | 12.37 | AAA everywhere |
| text-2 `#ABA294` | 7.65 | 7.24 | 6.74 | 6.04 | AA (AAA on s0–s1) |
| text-3 `#948C80` | 5.81 | 5.49 | 5.11 | 4.58 | AA on all surfaces |
| sanguine-text `#E27A5F` | 6.60 | 6.24 | 5.81 | 5.21 | AA for text |
| sanguine fill `#B94A31` | 3.75 | 3.55 | 3.31 | 2.96 | ≥3:1 non-text (1.4.11) on s0–s2. **Not for text** |
| on-sanguine label on fill | 4.84 | | | | AA |
| instrument `#5CC6B4` | 9.36 | 8.86 | 8.24 | 7.39 | AAA |
| gilt `#D9B26F` | 9.69 | 9.17 | 8.53 | 7.65 | AAA |
| ok / warn / danger | 8.84 / 9.22 / 6.11 | 8.37 / 8.73 / 5.78 | 7.79 / 8.12 / 5.38 | 6.98 / 7.28 / 4.83 | AA |
| axis X / Y / Z | 6.13 / 12.38 / 6.28 | 5.80 / 11.72 / 5.94 | 5.40 / 10.91 / 5.53 | 4.84 / 9.78 / 4.96 | All ≥4.5 |
| text-1 on selected row (`#301D18`) | | 12.98 | | | text-2 6.33 |

**Codex**

| Token | on s0 | on s1 | on s2 | on s3 | Verdict |
|---|---|---|---|---|---|
| text-1 `#2A2119` | 12.84 | 12.04 | 14.02 | 15.13 | AAA |
| text-2 `#5A4D3F` | 6.65 | 6.23 | 7.26 | 7.83 | AA |
| text-3 `#6A5D50` | 5.19 | 4.86 | 5.66 | 6.11 | AA |
| sanguine-text `#9A3B26` | 5.64 | 5.29 | 6.16 | 6.65 | AA |
| sanguine fill `#A8432D` | 4.87 | 4.57 | 5.32 | 5.74 | Also AA as text |
| on-sanguine label | 5.65 | | | | AA |
| instrument `#1D6B60` | 5.14 | 4.82 | 5.61 | 6.05 | AA |
| gilt `#86611C` | 4.57 | 4.28 | 4.98 | 5.38 | Graphics only on s1 |
| ok / warn / danger | 5.12 / 5.30 / 5.46 | 4.80 / 4.97 / 5.11 | 5.59 / 5.78 / 5.96 | 6.04 / 6.24 / 6.43 | AA |
| axis X / Y / Z | 3.61 / 6.10 / 4.27 | 3.39 / 5.72 / 4.00 | 3.94 / 6.66 / 4.66 | 4.26 / 7.18 / 5.03 | ≥3:1 graphics. Axis **letters** use text-1 on an axis-tinted chip |
| text-1 on selected row (`#E1CDBA`) | | 10.26 | | | text-2 5.31 |

Surface steps: in Atelier, s2 vs s1 = 1.07 and s3 vs s1 = 1.20. These steps are deliberately small, and structure comes from hairlines and spacing
(in the spirit of Linear's "felt not seen").

### 1.4 Axis colours and colour-vision deficiency

The hues follow convention (X red, Y green, Z blue) so that Blender, Fusion and three.js users feel at home. Each also maps to a
Renaissance pigment: cinnabar, verdigris and lapis. To make them CVD-robust, they are separated by **lightness**, not only hue.
Separation is OKLab ΔE×100 after Machado-2009 simulation at full severity:

| Theme | Normal X↔Y / X↔Z / Y↔Z | Protanopia | Deuteranopia | Tritanopia |
|---|---|---|---|---|
| Atelier | 29.4 / 29.4 / 33.2 | 27.5 / 22.4 / 32.1 | **16.2** / 25.3 / 33.9 | 29.7 / 33.1 / 20.5 |
| Codex | 26.7 / 30.1 / 27.5 | **6.1** / 23.2 / 27.4 | 16.4 / 28.0 / 26.2 | 29.8 / 30.6 / 12.6 |

(The first-draft Codex reds and greens collapsed to ΔE 1.8 under deuteranopia. That is why Codex X is a light coral and Y a dark olive.)
On light paper, red and green cannot be fully separated for both protan and deutan at ≥3:1. So **redundant coding is
mandatory in both themes**:
- Every axis glyph carries its letter (X/Y/Z) on gizmo tips, in the orientation widget, on field prefixes and on ADI readouts.
- The order is fixed everywhere: X, Y, Z (left→right, top→bottom).
- Shapes are distinct: translate X/Y/Z arrows share a shape, but plane handles use the *normal* axis colour plus a corner-bracket
  shape. Rotation rings show their letter at the 0° graduation when hovered.
- Hover never relies on colour alone. Line width grows by 1 px and the head scales ×1.15.

### 1.5 Status and state rules
- **Danger is not sanguine.** Danger is a rose-alarm hue (ΔE 16 from sanguine in Atelier) and *always* comes with a glyph or a
  hatch pattern. Collision = rose cross-hatch. A sanguine element is never an error.
- **Instrument (verdigris)** means "live/computed/AI is working". Never use it for buttons.
- **Gilt** appears for at most about 600 ms at a time (snap flash, measurement highlight) or on measurement callouts. It is the
  "brass pointer", not a second brand colour.
- **Selection**: list selection = `--selection-fill` plus a 2 px `--sanguine` left bar. 3D selection = sanguine-text outline (section 6.5).
- **Hover**: neutral only (`--hover`). Never coloured.
- **Disabled**: 40% opacity on the whole control. Keep text-3 for "quiet but readable".
- **Focus (keyboard)**: `box-shadow: 0 0 0 1px var(--sanguine-text), 0 0 0 4px var(--sanguine-wash)`. Visible only on `:focus-visible`.

### 1.6 Drop-in tokens

```css
:root, :root[data-theme="atelier"] {
  color-scheme: dark;
  --surface-0:#0F0E0D; --surface-1:#161513; --surface-2:#1E1C1A; --surface-3:#282523; --surface-4:#34302C;
  --hairline:rgba(240,228,210,.07); --hairline-strong:rgba(240,228,210,.13); --hairline-bold:rgba(240,228,210,.22);
  --text-1:#EDE7DC; --text-2:#ABA294; --text-3:#948C80;
  --sanguine:#B94A31; --sanguine-text:#E27A5F; --sanguine-wash:rgba(185,74,49,.16); --on-sanguine:#FFF7EE;
  --instrument:#5CC6B4; --instrument-wash:rgba(92,198,180,.14); --gilt:#D9B26F;
  --ok:#7DBF7F; --warn:#E3A94B; --danger:#FF4F7B;
  --axis-x:#F0645A; --axis-y:#B8DC6A; --axis-z:#5B92F2;
  --hover:rgba(240,228,210,.04); --press:rgba(240,228,210,.08); --scrim:rgba(8,7,6,.56);
  --shadow-1: 0 1px 0 rgba(255,255,255,.03) inset, 0 1px 2px rgba(0,0,0,.40);
  --shadow-2: 0 0 0 .5px rgba(240,228,210,.10), 0 8px 24px -6px rgba(0,0,0,.55);
  --shadow-3: 0 0 0 .5px rgba(240,228,210,.12), 0 24px 64px -12px rgba(0,0,0,.65);
}
:root[data-theme="codex"] {
  color-scheme: light;
  --surface-0:#EFE7D7; --surface-1:#E9E0CD; --surface-2:#F6F1E6; --surface-3:#FCFAF4; --surface-4:#DED2BB;
  --hairline:rgba(60,40,20,.10); --hairline-strong:rgba(60,40,20,.18); --hairline-bold:rgba(60,40,20,.30);
  --text-1:#2A2119; --text-2:#5A4D3F; --text-3:#6A5D50;
  --sanguine:#A8432D; --sanguine-text:#9A3B26; --sanguine-wash:rgba(168,67,45,.12); --on-sanguine:#FFF7EE;
  --instrument:#1D6B60; --instrument-wash:rgba(29,107,96,.12); --gilt:#86611C;
  --ok:#336C33; --warn:#84530A; --danger:#B01E4A;
  --axis-x:#CC4E3E; --axis-y:#355F17; --axis-z:#3B66D0;
  --hover:rgba(60,40,20,.05); --press:rgba(60,40,20,.09); --scrim:rgba(42,33,25,.32);
  --shadow-1: 0 1px 0 rgba(255,255,255,.6) inset, 0 1px 2px rgba(60,40,20,.10);
  --shadow-2: 0 0 0 .5px rgba(60,40,20,.14), 0 8px 24px -8px rgba(60,40,20,.22);
  --shadow-3: 0 0 0 .5px rgba(60,40,20,.16), 0 24px 64px -16px rgba(60,40,20,.30);
}
```

```ts
// src/viewport/theme3d.ts: values mirrored from the CSS tokens
export const theme3d = {
  atelier: {
    bgCenter: '#1A1816', bgEdge: '#0C0B0A',               // radial viewport backdrop
    gridMinor: [0.929, 0.906, 0.863, 0.045], gridMajor: [0.929, 0.906, 0.863, 0.085], // rgb 0..1 + alpha
    ink: '#070605', inkOpacity: 0.65,                      // crease / silhouette edges
    axis: ['#F0645A', '#B8DC6A', '#5B92F2'] as const,
    axisHover: ['#F59A94', '#D1E89E', '#94B8F7'] as const, // axis mixed 35% toward white
    selection: '#E27A5F', proposal: '#E27A5F', danger: '#FF4F7B', gilt: '#D9B26F',
    instrument: '#5CC6B4', text1: '#EDE7DC', text2: '#ABA294', halo: '#0F0E0D',
    keyLight: '#FFF1E0', rimLight: '#BFD8FF', shadow: '#000000', shadowOpacity: 0.35,
  },
  codex: {
    bgCenter: '#F3ECDD', bgEdge: '#E6DCC8',
    gridMinor: [0.165, 0.129, 0.098, 0.07], gridMajor: [0.165, 0.129, 0.098, 0.13],
    ink: '#2A2119', inkOpacity: 0.9,
    axis: ['#CC4E3E', '#355F17', '#3B66D0'] as const,
    axisHover: ['#993B2E', '#284711', '#2C4D9C'] as const, // axis mixed 25% toward black
    selection: '#9A3B26', proposal: '#A8432D', danger: '#B01E4A', gilt: '#86611C',
    instrument: '#1D6B60', text1: '#2A2119', text2: '#5A4D3F', halo: '#F6F1E6',
    keyLight: '#FFF6E8', rimLight: '#DDE6F0', shadow: '#2A2119', shadowOpacity: 0.22,
  },
};
```

---

## 2. Typography

### 2.1 Families (all SIL OFL 1.1, bundled offline via Fontsource v5.3.0, checked on npm)

| Role | Family (CSS name) | Package and import | Why |
|---|---|---|---|
| Display serif | **Cormorant Garamond** (`'Cormorant Garamond Variable'`) | `@fontsource-variable/cormorant-garamond/wght.css` + `/wght-italic.css` (wght 300–700) | A Garamond revival with high contrast and an unmistakably Renaissance feel, elegant at display sizes. **Only at ≥ 20 px.** Too thin below that. |
| Display small caps | **Cormorant SC** (`'Cormorant SC'`) | `@fontsource/cormorant-sc/500.css`, `/600.css` (static; no variable package exists) | True small caps for the wordmark and chapter labels at ≥ 13 px |
| UI sans | **Inter** (`'Inter Variable'`) | `@fontsource-variable/inter/opsz.css` (opsz 14–32 + wght 100–900) and `/opsz-italic.css` if needed | Best legibility at 11–13 px. The optical-size axis tightens display sizes automatically |
| Telemetry mono | **Geist Mono** (`'Geist Mono Variable'`) | `@fontsource-variable/geist-mono` (wght 100–900) | Sleek, narrow-feeling, contemporary "AI/defense" mono. Clean digits |
| Alternates | EB Garamond Variable (sturdier serif); Fraunces Variable (opsz/SOFT/WONK, *too whimsical here*); IBM Plex Sans/Mono (engineering tone); JetBrains Mono (wider, code-ish) | all OFL-1.1 | Swap only as a whole set |

```css
--font-display: 'Cormorant Garamond Variable', 'Cormorant Garamond', 'Iowan Old Style', Georgia, serif;
--font-caps:    'Cormorant SC', 'Cormorant Garamond Variable', Georgia, serif;
--font-ui:      'Inter Variable', -apple-system, 'SF Pro Text', system-ui, sans-serif;
--font-mono:    'Geist Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace;
body { font-family: var(--font-ui); font-optical-sizing: auto; -webkit-font-smoothing: antialiased; }
.num, .mono { font-family: var(--font-mono); font-variant-numeric: tabular-nums slashed-zero; }
```

### 2.2 Scale (px; line-height / weight / tracking)

| Token | Family | Size / LH | Weight | Tracking | Use |
|---|---|---|---|---|---|
| `display-xl` | Cormorant Garamond | 40 / 44 | 500 | −0.010em | Welcome, empty canvas headline |
| `display-l` | Cormorant Garamond | 28 / 32 | 500 | −0.005em | Dialog titles, onboarding, About |
| `display-m` | Cormorant Garamond *italic* | 22 / 28 | 500 | 0 | Assistant name, section "chapter" openers, empty-state subtitles |
| `caps-m` | Cormorant SC | 15 / 18 | 600 | +0.08em | Wordmark "RENAISSANCE" (+0.18em), panel chapter headers in onboarding |
| `title` | Inter | 15 / 20 | 600 | −0.011em | Panel headings, card titles |
| `body` | Inter | 13 / 18 | 430 | −0.003em | Default UI text |
| `body-s` | Inter | 12 / 16 | 450 | 0 | Secondary rows, help text |
| `caption` | Inter | 11 / 14 | 500 | +0.005em | Captions, tooltips |
| `label-caps` | Inter | 10.5 / 12 | 600 | +0.09em, `text-transform: uppercase` | Section labels ("MASS & BALANCE"), the "engraved" label. Colour text-3 |
| `mono-xl` | Geist Mono | 28 / 32 | 400 | −0.02em | Hero metric (total mass) |
| `mono-l` | Geist Mono | 20 / 24 | 420 | −0.015em | Card metrics |
| `mono-m` | Geist Mono | 13 / 18 | 450 | 0 | Field values, table numbers |
| `mono-s` | Geist Mono | 11 / 14 | 500 | +0.01em | Gizmo readouts, dimension labels, status bar |
| `mono-xs` | Geist Mono | 9.5 / 12 | 500 | +0.03em | Graduation numbers (ADI ladder, rings, heading tape) |

Rules:
- **Serif = voice, sans = interface, mono = measurement.** Serif never appears inside controls, tables or the viewport.
- **Units** use the same mono family at 0.85em in text-3, separated from the value by a thin space U+2009: `1.284 kg`, `412.0 mm`,
  `+4.5°`. Signs are always explicit on deltas and angles (`+`, U+2212 `−`).
- **Greek symbols** (φ θ ψ α β) appear only next to a plain word: `Roll φ`, `Nose up θ`. Non-physics users read the word.
- Numbers never reflow. Tabular figures are mandatory wherever a value updates.
- Maximum of 2 weights per view in Inter (430/600). Headings are never bolder than 600. This follows the defense-UI restraint: "400 weight, never bold".

---

## 3. Space, shape, depth

| Token group | Values |
|---|---|
| Spacing (4 px base) | `--sp-0_5:2` `--sp-1:4` `--sp-1_5:6` `--sp-2:8` `--sp-3:12` `--sp-4:16` `--sp-5:20` `--sp-6:24` `--sp-8:32` `--sp-12:48` |
| Control heights | `--h-xs:20` (chips) `--h-s:24` (tree rows 26 ✱) `--h-m:28` (fields, buttons) `--h-l:32` (toolbar buttons) `--h-title:52` (title bar) `--h-status:26` |
| Radius | `--r-xs:3` (chips, tick boxes) `--r-s:5` (fields, rows) `--r-m:7` (buttons, segmented) `--r-l:10` (cards) `--r-xl:14` (floating panels, popovers, toasts) `--r-pill:999` |
| Hairline width | `--hw: 1px`; dividers use `0.5px` when `devicePixelRatio ≥ 2` (WebKit renders true half-pixel). Control borders always 1px |
| Elevation | `--shadow-1` (cards), `--shadow-2` (popovers, menus, floating viewport panels), `--shadow-3` (modals). Values in 1.6. No coloured glows, ever |
| Blur | `--blur-panel: saturate(140%) blur(20px)` for floating panels over the viewport (surface-2 at 78% alpha). `--blur-chip: blur(8px)` for in-viewport labels (surface-3 at 82%). Max **4** blurred surfaces on screen at once (WKWebView compositing cost) |
| Z-index | viewport 0 · viewport overlays 10 · panels 20 · popovers 40 · toasts 60 · modal 80 · tooltip 90 |
| Layout | Title bar 52 · left sidebar 248 (min 200, max 360) · right inspector 316 (min 280, max 420) · status bar 26 · content gutters 12 · section padding 12/14 |

✱ Tree rows are 26 px, the one documented exception to the 24/28 grid.

**HUD corner brackets** (`.bracket`): four L-marks, 6 px arms, 1 px `--hairline-bold`, inset 0. Use them only on (a) the hero metric card,
(b) the viewport's focused-part callout, and (c) the attitude-indicator frame. Never more than 2 bracketed objects per view.

---

## 4. Iconography: "engraved"

- Grid 16 px (toolbar uses 18 in a 32 button). **Stroke 1.25 px** at 16 and 1.5 at 20. `stroke-linecap: butt`, `stroke-linejoin: miter`
  (miter limit 4). These are crisp machined corners, not friendly rounded ones. Use round caps only for dots.
- Geometry is built from circles, 45° and 30°/60° lines (drafting-triangle angles). There are no freeform curves except arcs.
- **Tone through hatching, not fills.** When an icon needs a "filled" state (active/on), add 3–4 parallel hatch strokes at 45° from upper left
  to lower right (`\`, Leonardo's left-handed slope), 0.75 px, 2 px pitch, clipped to the shape. Do not use solid fills.
- Colour: text-2 at rest, text-1 on hover, sanguine-text when toggled on. Axis-related icons may carry a 2×2 px dot in the axis colour.
- Source: draw them in-house in this style. A base set like Lucide (ISC licence) can be restyled to 1.25 px with butt caps for speed.
  Don't use emoji or filled glyph sets.

---

## 5. Components

### 5.1 Title bar / toolbar (52 px, Tauri `titleBarStyle: Overlay`)
- Background `--surface-1`, flat, **no gradient**. Bottom border 0.5 px `--hairline`. The whole bar is `data-tauri-drag-region` except controls.
- Left: 78 px traffic-light spacer, then tool groups. Tool button 32×32, radius 7, icon 18, gap 2 within a group, and 12 px gap + 0.5 px × 16 px
  vertical hairline between groups. States: rest text-2, hover `--hover` + text-1, pressed `--press`, on = `--sanguine-wash` bg + sanguine-text icon.
- Centre: document title in Inter 13/600 text-2. An unsaved indicator is a 5 px sanguine dot after the title, not "Edited".
- Right: view toggles, then the **Assistant** button: 28 px tall pill, surface-2, 1 px hairline-strong, a 6 px verdigris "pilot light"
  dot + "Assistant" + `⌘K` hint in mono-s text-3. When open: border sanguine-text, dot breathes (see Motion). **Remove the blue→purple gradient.**
- Optional: `caps-m` wordmark "RENAISSANCE" only on the welcome screen, never in the working title bar.

### 5.2 Sidebars
- Left (Outliner) and right (Inspector): `--surface-1`, separated from the viewport by 0.5 px `--hairline` (not `#000`).
- Section header: `label-caps` text-3, padding 14/12/6, optional right-aligned 16 px icon button. Collapsible chevron 10 px rotates 90° (140 ms).
- Sections are separated by 12 px of space plus a 0.5 px hairline, not boxes.
- Scrollbars: 6 px overlay thumbs, `--hairline-bold`, shown on scroll only.
- Per Linear's refresh, sidebars sit visually *one notch dimmer* than the inspector content. Sidebar body text is text-2 by default
  and text-1 for the selected or hovered item.

### 5.3 Segmented control
- Track: height 26, radius 7, `--surface-2`, 1 px `--hairline-strong`, 2 px inner padding.
- Segment: Inter 12/500 text-2. Selected = a sliding indicator (`--surface-4`, radius 5, `--shadow-1`, 0.5 px `--hairline-bold`) with text-1.
- The indicator slides with spring `snappy` (section 8). 2–5 segments. Icons-only segments are 28 wide.

### 5.4 Numeric field with unit (the most important control)
- 28 px tall, radius 5, `--surface-2`, 1 px `--hairline-strong`. Hover border `--hairline-bold`. Focus = focus ring (1.5).
- Layout: `[prefix 18px] [value, mono-m, right-aligned] [unit, mono 11 text-3] [6px pad]`.
- **Axis fields** (X/Y/Z): the prefix is the axis letter in mono-s 600 on a 14×14 radius-3 chip of the axis colour at 18% alpha, letter in
  the axis colour (Atelier) or text-1 (Codex). A 2 px left inset bar in the axis colour appears while editing.
- **Scrub**: dragging horizontally on the prefix/label scrubs the value (cursor `ew-resize`). 1 px = 1 step. Shift ×10, Option ×0.1. Snaps to the
  step grid. The value tweens are *not* animated while scrubbing.
- Expressions are allowed (`=12*3.5`, `25.4mm`, `1 in`). Show the evaluated result as a ghost suffix `→ 87.5 mm` in text-3 while typing.
- Invalid: border `--danger`, 12 px glyph `⚠` in danger inside the right edge, and a tooltip message. Never only a red border.
- Live-computed (read-only) values: no border, `--surface-2` at 50%, text-1, and the value-changed flash (section 8.5).

### 5.5 Slider ("ruler")
- Track: 2 px tall, `--surface-4`, radius 1. The filled part is `--sanguine` (or the axis colour for axis sliders).
- **Graduations** under the track: 5 ticks (0, 25, 50, 75, 100%), 3 px long, 1 px `--hairline-bold`. Majors at ends and centre are 5 px.
  These make it read as a ruler.
- Thumb: 12×12 circle, fill `--text-1` (Atelier) or `--surface-3` (Codex), 1 px ring `--surface-0` at 60%, `--shadow-1`. Hover scales to 14. While dragging,
  a value chip (mono-s on `--surface-3`, radius 5) appears 8 px above.
- Always pair it with a numeric field (slider 2/3 width, field 1/3).

### 5.6 Toggle
- 28×16 track, radius pill. Off = `--surface-4` + 1 px `--hairline-strong`. On = `--sanguine`. Knob 12 px `--text-1` (off) or `--on-sanguine` (on).
- Knob moves with spring `toggle` (duration 0.32, bounce 0.15). Track colour crossfades over 120 ms.
- Checkbox variant: 14×14, radius 3. Checked = sanguine fill with a 1.5 px check stroke in on-sanguine.

### 5.7 Tree rows (Outliner)
- Height 26, radius 5, horizontal margin 6, indent 14 per level.
- **Construction guides**: a 0.5 px vertical `--hairline` at each ancestor indent (drafting-guide look). The guide of the hovered row's parent
  brightens to `--hairline-bold`.
- Row: disclosure 10 px · type icon 14 px text-2 · name (body, text-1, ellipsis) · flexible space · mass (mono-s text-3, right).
- Hover: `--hover`. **Selected: `--selection-fill` + 2 px `--sanguine` inset bar on the left. Text stays text-1** (no white-on-blue block).
- Clash: a 6 px `--danger` dot before the mass, plus "Overlaps 2 parts" in the tooltip. Hidden: whole row 45% opacity, eye icon struck through.
- Drag-to-attach: a drop target shows a 1 px dashed `--sanguine-text` outline (dash 3/3), and the insertion line is 1.5 px sanguine-text with a 5 px circle at its left end.

### 5.8 Cards and stats ("instrument cards")
- `--surface-2`, radius 10, 1 px `--hairline`, padding 12/14, `--shadow-1`. Gap 8 between cards.
- Anatomy: `label-caps` (top) → value `mono-l` text-1 + unit → sub-line `caption` text-2 (for example "CG at 27% MAC · stable").
- Status is shown by a 6 px dot + word in the status colour, *not* by colouring the whole number. The only exception is danger values, which
  render in `--danger`.
- Sparkline (optional): 1 px `--instrument`, 24 px tall, the last point a 3 px dot. No area fill.
- Hero card (total mass): `mono-xl`, HUD corner brackets, and a 48 px horizontal **balance beam** graphic underneath (CG tick on a
  graduated beam with a stable-range band hatched in `--ok` at 25%).

### 5.9 Toasts
- Bottom-centre, 16 px above the status bar. Max width 420. `--surface-3` at 92% + `--blur-panel`, radius 14, `--shadow-2`.
- `[16px status glyph] [body text-1] [action button in sanguine-text] [× text-3]`. Padding 10/12.
- Enter: from translateY(8px) and opacity 0 → 0/1 with spring `smooth` (0.35 s). Exit: 160 ms opacity + translateY(4px), `--ease-exit`.
- Auto-dismiss after 4 s (7 s if it has an action such as Undo). Pause on hover. Stack max 3, newest at the bottom, 6 px gap.

### 5.10 AI Assistant panel
- A right-side sheet that overlays the inspector (`⌘K` toggles). Width 380, `--surface-1` with a 0.5 px left hairline. It slides in with spring `panel`.
- Header: "Assistant" in `display-m` (Cormorant italic 22), a verdigris pilot-light dot (steady = idle, breathing = thinking), and model/status in mono-s text-3.
- Messages:
  - **User**: right-aligned block, `--surface-3`, radius 10 (bottom-right corner 3), body text-1, max 85% width.
  - **Assistant**: *no bubble*. Left-aligned body text-1 with a 1 px `--instrument` rule at the left (8 px gap), like a marginal note.
    Inline numbers use mono. Part names are chips (`--surface-3`, radius 3, mono-s) that highlight the part in the viewport on hover.
  - **Proposed operations** = a *drafting card*: `--surface-2`, radius 10, 1 px **dashed** `--sanguine-text` border (dash 4/3) titled
    "Proposal" (`label-caps`). It lists the operations as rows with `+` (ok colour) / `~` (warn) / `−` (danger) glyphs, a mono diff
    (`Wing span 1200 → 1350 mm`), and *Apply* (primary sanguine) / *Discard* (ghost) buttons.
  - While a proposal is shown, the viewport renders it as a **sanguine sketch** (section 6.8). On Apply it is "inked".
- Composer: a 3-line auto-growing field, `--surface-2`, radius 10, with attachment (sketch/photo) and send icons. `⏎` sends and `⇧⏎` adds a newline.
- Thinking state: three 3 px verdigris dots with a staggered opacity wave (900 ms loop). Under reduced motion, show the static text "Thinking…".

### 5.11 Empty states
- Centred in the viewport: `display-xl` headline in text-1 (for example *"Begin with a part."*), one `body` line in text-2, and 2 buttons
  (primary "Add a part", ghost "Describe it to the Assistant").
- Above the headline is a **line illustration in the house construction style**: original artwork (not traced from Leonardo),
  1 px ink strokes at 35% opacity, with construction circles and a proportion square drawn at 15%. For example, a three-view outline of a
  glider. 160–220 px wide. It may "draw on" once (stroke-dashoffset, 1.2 s, `--ease-out`) on first launch only.
- Panels with no data: one `caption` line in text-3 + an optional inline action. No illustrations inside panels.
- Public-domain Leonardo folios may appear **only** on the About screen (Codex theme feel, ≤ 10% opacity, `mix-blend-mode: multiply`).

### 5.12 Buttons
- Primary: `--sanguine` fill, on-sanguine text Inter 13/600, height 28, padding 0 12, radius 7. Hover lightens 6% (`filter: brightness(1.06)`), active 0.94.
- Secondary: `--surface-3` + 1 px `--hairline-strong`, text-1. Ghost: transparent, text-2 → text-1 on hover with `--hover` bg.
- Destructive: secondary style with `--danger` text. Its confirmation dialogs use a danger fill.
- One primary button per view (principle 2).

### 5.13 Tooltips and menus
- Tooltip: `--surface-3`, radius 5, padding 4/8, caption text-1, `--shadow-2`. Delay 450 ms, 0 ms when moving between tooltips. Shortcut in mono-s text-3.
- Menu: `--surface-3` + `--blur-panel`, radius 10, padding 4, item height 26, radius 5, hover = `--sanguine` fill with on-sanguine text
  (the macOS-native feel, kept for menus only).

---

## 6. 3D viewport

### 6.1 Backdrop
- **Atelier**: a radial gradient behind the scene (CSS on the canvas container, with the canvas `alpha: true` and clear alpha 0, *or* a fullscreen quad),
  centre `#1A1816` → edge `#0C0B0A`, ellipse at 50% 42%, falloff 75%.
- **Codex**: centre `#F3ECDD` → edge `#E6DCC8`, plus **static paper grain**: a 256×256 PNG noise tile, `mix-blend-mode: multiply`, opacity 0.035,
  as a CSS overlay on the viewport with `pointer-events: none`. Never animated.
- Atelier grain: the same tile, `mix-blend-mode: overlay`, opacity 0.025. It also dithers the gradient banding.
- Fog: `THREE.Fog(bgEdge, 6R, 14R)`, where R = model bounding radius. It fades the grid and distant context.

### 6.2 Grid ("construction ground")
- Lies on the ground plane XZ (Y-up world). Units: mm.
- **Adaptive 1-2-5 spacing**: minor step = the smallest of {1, 2, 5}×10ⁿ mm whose on-screen size is ≥ 14 px. Major = 10 × minor. The fade between
  levels is driven by the on-screen minor spacing (14 px → 0 alpha, 28 px → full).
- Minor: 1 px, Atelier `rgba(237,231,220,0.045)`, Codex `rgba(42,33,25,0.07)`. Major: 1 px at 0.085 / 0.13.
- **Axis lines**: X (nose) and Z (span) through the origin, 1.5 px, axis colour at 55% alpha, fading out with the grid. Y is not drawn on the ground.
- Fade: distance-based (drei `Grid` `fadeDistance = 6R`, `fadeStrength = 1.5`, `infiniteGrid`), plus fog.
- **Datum rose** (contextual construction): a circle on the ground at the origin, radius 0.6 R (≥ 80 px on screen), 1 px `--hairline-strong`.
  It has ticks every 10° (6 px) and 30° (10 px), with mono-xs labels at 0/90/180/270 in text-3. **0° = +X (nose)**, increasing toward +Z
  (right wing), which matches heading. Visible only in Top view or while yawing (fade 200 ms).

### 6.3 Lighting and materials
- Tone mapping: `THREE.NeutralToneMapping` (Khronos PBR Neutral; preserves material base colours, which matters for engineering) [verify it is in r187; it was added ~r162],
  exposure 1.0. `outputColorSpace = SRGBColorSpace`.
- Environment: the existing RoomEnvironment PMREM, `environmentIntensity` 0.55 (Atelier) / 0.75 (Codex).
- Key light: DirectionalLight `keyLight`, intensity 1.6, **parented to the camera** at camera-space direction (−0.55, 0.65, 0.50) (normalised).
  The model is always lit from the viewer's upper left, as in the notebooks, whatever the orbit. Rim: DirectionalLight `rimLight`, intensity 0.35,
  camera-space (0.6, 0.3, −0.75). No shadow maps (the contact shadow handles grounding).
- **Studio mode (default)**: MeshStandardMaterial from material presets. Desaturate base colours 12% toward luminance and use a roughness floor of 0.35
  so nothing turns into a mirror. Metals metalness 1. Composites, plastics and wood metalness 0. `envMapIntensity` 0.7.
- **Drafting mode** (toggle, the signature look): all parts use a paper-tone MeshLambert (`#CFC6B6` Atelier / `#F1EADB` Codex),
  plus **screen-space hatching** in shade (section 9, item 12) and ink edges. Material identity is not shown in the viewport in this mode.
  It shows in the inspector only, which keeps the drawing pure.
- **X-ray mode**: parts at 18% opacity, `depthWrite: false`, edges at full ink, hidden edges dashed (section 6.4).

### 6.4 Ink edges
- **Creases**: `EdgesGeometry(geometry, 25°)`, computed once per geometry and cached by geometry hash. Render with `LineSegments2` +
  `LineMaterial` (screen-space width **1.0 px** at DPR 2, 1.25 at DPR 1), colour `ink` at `inkOpacity`. Meshes use `polygonOffset` (factor 1, units 1)
  to stop z-fighting.
- **Silhouettes** (curved surfaces, which EdgesGeometry misses): one custom postprocessing `Effect` doing a **depth-Sobel** on the composer's depth
  buffer (no extra scene render). Threshold on linearised depth: an edge where |∇d| > 0.015·d. Output ink at the same opacity, 1 px. Cost: 1 fullscreen pass
  with 8 taps, merged into the same EffectPass as vignette.
- **Hidden edges** (X-ray and Drafting): the same crease lines drawn a second time with `depthFunc: GreaterDepth`, dashed 4/3 px, 30% opacity.
  This is the engineering-drawing convention (and Plasticity 2026.1 added hidden lines too).

### 6.5 Selection, hover, pre-selection
- **Hover**: emissive lift (`emissive = text1`, `emissiveIntensity` 0.06), cursor pointer. No outline (cheap, calm).
- **Selection**: `OutlineEffect` (pmndrs postprocessing via `@react-three/postprocessing`): `visibleEdgeColor = selection`
  (sanguine-text), `hiddenEdgeColor = selection` at 35% (pre-multiply), `edgeStrength 3`, `xRay true`, `blur false`,
  `kernelSize VERY_SMALL`, `resolutionScale 1` (crisp), `blendFunction ALPHA` in Codex / `SCREEN` in Atelier. Requires
  `<EffectComposer autoClear={false}>`. Fallback if the budget is exceeded: drei `<Edges threshold={25}>` in sanguine-text (1.5 px) on the
  selected mesh only.
- Multi-selection: the same outline. The inspector shows the count. The gizmo sits at the selection's bounding-box centre.
- Selected part in Drafting mode: its hatching switches from ink to **sanguine** ("red chalk marks what you're working on").

### 6.6 Collision highlight
- Clashing parts get a 2 px `--danger` outline (second Outline instance, or the drei Edges fallback).
- The **intersection region** (from `interference.ts`) is drawn with a hatch shader: diagonal cross-hatch at ±45°, 6 px pitch, 1.5 px
  lines (anti-aliased with `fwidth`), colour `--danger` at 0.7, `depthTest false`, `renderOrder 900`. Pattern plus colour makes it CVD-safe.
- Pulse: opacity 0.45 ↔ 0.8, 1.6 s, `ease-in-out`, 3 cycles after detection, then steady at 0.7. Reduced motion: steady 0.7.
- Status bar: "2 overlaps" in danger with a ⚠ glyph. Clicking it frames the first overlap.

### 6.7 Centre-of-mass marker
- Keep the checkered octant sphere (the engineering CG symbol in 3D). **Screen-constant 14 px** diameter, quadrants `text1` / `halo`, and a 1 px
  ink ring. `depthTest false`, so it is always visible, but at 50% opacity when occluded (draw twice: depthTest on at full, off at 50%).
- **Plumb line**: from the CG straight down (−Y) to the ground plane. 1 px dashed (4/4 px) text-2 at 60%, ending in a 6 px cross on the ground.
  It teaches "where the weight sits" without words.
- Label chip (`--blur-chip`, radius 5, mono-s): `CG` (label-caps) + `x 412.0  y 18.3  z 0.0 mm`. Shown on hover, or always when the Mass panel is open.
- **When CG moves** (> 0.5 mm after an edit): the old position keeps a hollow 10 px ring that fades over 1.2 s, and a 1 px gilt arc/arrow
  goes from old to new. The marker does one scale pulse (1 → 1.25 → 1, 420 ms, spring `toggle`). Reduced motion: no pulse, ghost ring for 1.2 s.
- Balance range (wings): the stable CG range along the root chord is drawn as an `--ok` 25% hatched band, 4 px tall, with 1 px end ticks.
  The CG plumb foot turns `--warn` or `--danger` outside the range.

### 6.8 Proposals, ghosts, previews ("sketch → ink")
- AI proposals, paste previews and drag-to-insert ghosts: no shading, fill `--sanguine` at 8%, edges sanguine-text 1.25 px **dashed 6/4**,
  silhouette dashed. A "Proposal" chip is anchored at the bounding-box top.
- **Apply = inking**: dash gap animates 4 → 0 px over 420 ms (`--ease-out`), edge colour crossfades sanguine → ink, and the fill crossfades to
  the material over 300 ms (starting at 120 ms). Reduced motion: instant swap.

### 6.9 Measurement callouts (dimensions)
- Drafting conventions:
  - **Extension lines**: 1 px text-2 at 70%, starting 2 px from the geometry and extending 3 px past the dimension line.
  - **Dimension line**: 1 px text-1 at 85%, with **filled slender arrowheads** 9 px long × 2.5 px half-width (about a 31° included angle. This is drafting-style, an ISO 129 *look*; conformance is not verified).
    If the dimension is shorter than 40 px on screen, the arrows flip outside and point inward.
  - **Label**: mono-s text-1, centred on and *breaking* the dimension line (6 px gap each side), with a `--blur-chip` pill only when it overlaps geometry.
    Format `1 350.0 mm` (thin-space thousands). Precision follows the unit setting.
- **Leader callouts** (annotations, part labels, warnings): a dot (3 px) on the feature, a straight leader at 30°/60° only (drafting-triangle angles),
  then a 12 px horizontal shoulder into the label. Leader 1 px text-2. Label caption/mono-s. A warning leader uses `--warn`/`--danger` with a glyph.
- **Active measurement** (the measure tool): points snap with a gilt 8 px ring. The live dimension is gilt until committed, then text-1.
- Angle dimensions: an arc at the vertex with radius 28 px, arrowheads as above, and a label outside the arc (`37.5°`).

---

## 7. Gizmos and instruments

### 7.1 Shared rules
- **Screen-constant size**: every frame, `pxToWorld = (2 · d · tan(fov/2)) / viewportHeightPx` for perspective (d = camera-to-pivot distance along the view
  direction), or `(camera.top − camera.bottom) / camera.zoom / viewportHeightPx` for orthographic. Group scale = `pxToWorld`, and all gizmo geometry below is authored in **px**.
- Render: `depthTest false`, `depthWrite false`, `renderOrder 1000`. Draw every line twice: first a **halo** (`halo` colour, width +2 px, 60% opacity),
  then the line. This keeps it legible on any background.
- Picking is screen-space: distance from the cursor to the projected segment or ring. Priority: centre handle > plane handles > arrows > rings > view ring.
  **Minimum hit target 16 px** wide, even where the drawn line is 1–2 px (generous on purpose for non-experts).
- **Hover**: the axis colour mixes 35% toward white (Atelier) or 25% toward black (Codex) (`axisHover`), line width +1 px, arrow head ×1.15. Other handles stay as they are.
- **Drag**: inactive handles fade to 0 over 120 ms (Blender-style declutter). The active handle stays, and construction feedback appears (below).
- **Fading by view angle**: an arrow whose axis makes < 26° with the view direction (|dot| > 0.9) fades linearly to 0 at 14° (|dot| = 0.97)
  and becomes unpickable. A plane handle fades as its plane goes edge-on (|dot(normal, view)| from 0.2 → 0.1).
- **Precise entry**: typing a number during any drag opens an inline mono field at the readout (`Δ 12.5|`). Enter commits, Esc cancels the
  whole drag (Plasticity 2026.1 and Blender pattern). `Tab` cycles axes.
- **Snapping** (answers the Onshape/Shapr3D complaint about coarse default snap):
  - Default: *soft magnet*. Rotation snaps to multiples of 15° when within ±1.5°. Translation snaps to the grid minor when within 4 px.
  - Hold **Shift** for hard steps (5° / grid minor). Hold **⌘** to disable all snapping.
  - Snap feedback: the graduation or tick under the pointer flashes **gilt** (120 ms in, 300 ms out), and the readout chip outline turns gilt for 400 ms.

### 7.2 Translate arrows
| Element | Spec (px) |
|---|---|
| Shaft | From 22 to 92 px from the pivot. 2 px (hover 3). Axis colour, with halo |
| Head | **Faceted 4-sided pyramid**, length 15, base 8×8, flat-shaded with two tones: lit facets = axis colour, shaded facets = axis colour mixed 30% with `halo`. Reads as machined/engraved metal. Tip at 107 px |
| Label | Axis letter, mono-xs 600 in the axis colour, 10 px beyond the tip. Visible when the gizmo is hovered, *always* in "Guided" (beginner) mode |
| Negative stub | A 1 px dotted (2/3) line from −22 to −48 px at 35%. Shows the axis line, not pickable |
| Hit target | A capsule of radius 9 px around shaft+head (18 px wide) |
| Drag feedback | An infinite **construction line** along the axis through the pivot (1 px, axis colour 40%, dashed 6/4). Ticks every grid-minor (4 px) and grid-major (8 px) near the pointer (±120 px). A 6 px hollow ghost circle at the start position. Readout chip near the pointer: `Δ +12.50 mm` (mono-s, signed) |
| Tooltip (Guided mode) | "X · forward (nose)", "Y · up", "Z · span (right wing)" |

### 7.3 Plane handles
- One per plane, placed in the quadrant between its two axes, from 28 to 44 px along each axis (16×16 px).
- Drawn as an **L-shaped corner bracket** (the outer two edges only), 1.5 px, in the **normal axis's colour** (XY plane → Z colour, Blender
  convention), plus a fill of that colour at 14% (hover 30%).
- While dragging, both in-plane axes show construction lines, and the readout shows `Δx +4.00  Δz −2.50 mm`.

### 7.4 Centre handle
- A 12 px hollow circle, 1.5 px text-1 at 70%, plus a 2 px dot. Dragging moves in the view plane. Hover fills it at 15%.

### 7.5 Rotation rings: the armillary
Three great circles (X, Y, Z) plus an outer screen-space ring. Each ring is a **graduated band**, like the engraved rings of an armillary sphere.

| Element | Spec |
|---|---|
| Ring radius | 80 px (X/Y/Z). View ring (rotation about the view axis): 98 px, text-2 at 45%, 1 px |
| Band | Two rails at r − 3 and r + 3 px (6 px band), each 1 px axis colour at 80%. With halo |
| Graduations (only on the **hovered or active** ring; others show rails only) | Every 5°: a 1 px tick across the band (6 px), axis colour 35%. Every 15°: from the inner rail to +4 px outside, 60%. Every 45°: to +7 px outside, 90%, labelled mono-xs (`45`, `90`, …) at r + 16 px, upright in screen space |
| Back half | The half of each ring facing away from the camera draws at 22% and is not pickable unless the ring is within 15° of edge-on |
| Zero mark | A 5 px filled triangle on the outer rail at the ring's 0° reference, with the axis letter beside it when hovered |
| Hit target | Screen distance to the ring ≤ 8 px (16 px band) |
| Hover | Band fill at 16% axis colour, rails +0.5 px, graduations fade in over 140 ms |
| Drag: sector | A filled **wedge** from the start angle to the current angle, axis colour 14%, inside the band radius. Start radius = 1 px dashed (3/3) text-2. Current radius = 1.5 px axis colour from the centre to r + 12 px, ending in a 4 px **bead** on the ring (the armillary pointer) |
| Drag: readout | Chip at r + 30 px along the current radius: mono-s `+37.5°` (signed, 1 dp; whole degrees when snapped), and `+372.0° · 1 rev` past 360. `--blur-chip` background, 1 px axis-colour left border |
| Snapping | Soft 15° (±1.5°), Shift = 5°, ⌘ = free. Snap = gilt flash on the graduation under the bead |
| Trackball | Dragging inside the 80 px disc (not on a ring) = free rotation, with the cursor as a small 4-way arc glyph |

The **aerospace names** of rotation about each world axis are shown in the readout when the selected node is the aircraft root or a wing:
about X = **Roll**, about Z = **Pitch**, about Y = **Yaw** (for example `Pitch +4.5°`). For a selected wing they become **Dihedral / Incidence / Sweep**
(section 7.7).

### 7.6 View-orientation widget: "the astrolabe"
Bottom-right of the viewport, 16 px margin. Replaces drei `GizmoViewport`, using `GizmoHelper` + `useGizmoContext` for custom children.

| Element | Spec |
|---|---|
| Plate | 96 px disc, `--surface-2` at 72% + `--blur-panel`, 1 px `--hairline-strong` ring, `--shadow-2` |
| Limb (outer graduation) | 72 ticks (every 5°): 2 px long, 1 px hairline-bold. Every 30°: 4 px. **Rotates with camera azimuth** (like an astrolabe rete). A fixed 6 px sanguine-text index triangle at the top reads off the camera heading |
| Triad | Radius 32 px. Positive axes: a 1.5 px line from the centre + a **16 px disc** in the axis colour with the letter (mono 9/700, `halo` colour). Negative axes: a **10 px hollow ring**, 1.5 px axis colour, no letter (letter on hover) |
| Depth cue | Elements are sorted by view-space z. Elements behind the centre get 55% opacity and 0.9 scale |
| Hover | A 2 px text-1 ring around the disc + tooltip with the aero name: `+X · Front (nose on)`, `−X · Back`, `+Y · Top (plan)`, `−Y · Bottom`, `+Z · Right side (starboard)`, `−Z · Left side (port)` |
| Click | Fly to that axis view (section 8.4). Clicking the already-aligned axis flips to the opposite. The view switches to orthographic when aligned and returns to perspective on orbit (setting) |
| Buttons | Under the plate, three 22 px ghost icon buttons, 4 px apart: Home (`H`), Fit (`F`), Persp/Ortho (`5`). Tooltips show the shortcuts |

### 7.7 Attitude indicator (pitch / roll / yaw)
Shown in the Inspector for the selected part (relative to the aircraft root by default, toggle "relative to world"), and large in the Flight panel
for the whole aircraft. SVG, crisp at any DPR. Default size is a 168 px dial + 30 px heading tape in the Inspector, and a 240 px dial in the Flight panel. All values below are
for the **168 px dial** (`viewBox="-84 -84 168 198"`; bezel radius 82, ball radius 72). For other sizes, scale everything by size/168.

**Frames and angles** (app world: +X nose, +Y up, +Z right wing; aerospace body FRD maps to x_b = +X, y_b = +Z, z_b = −Y):
- Roll φ is about +X (positive = right wing down). Pitch θ is about +Z (positive = nose up). Yaw/heading ψ is about −Y (positive = nose right, toward +Z).
- three.js: `const e = new THREE.Euler().setFromQuaternion(q, 'YZX'); roll = e.x; pitch = e.z; yaw = -e.y;` (intrinsic 3-2-1).
  Must agree with `attitudeFromMatrix` in `src/viewport/attitude.ts` (add a unit test over random rotations with |θ| < 89°).
- Heading display = ψ mod 360, as 3 digits (`012°`). Pitch/roll are signed, 1 dp.

**Dial geometry** (centre c = (0,0), SVG y down)
| Layer | Spec |
|---|---|
| Bezel | Circle r = 82, 1 px `--hairline-bold`. A second circle r = 72 (the ball clip), 1 px `--hairline`. The ring between 72 and 82 is the fixed bank-scale annulus, `--surface-2` |
| Ball (rotates) | Group transform: `rotate(−φ) translate(0, θ·k)` with **k = 2.4 px/°** (±30° visible). Sky half: linear gradient Atelier `#2C3D52` (horizon) → `#1B2533` (top); Codex `#D4DEE4` → `#E6ECEF`. Ground: Atelier `#3A2C22` → `#231B15`; Codex `#D9C6A6` → `#E7DAC2`. Desaturated: lapis sky over umber earth, not cartoon blue and brown |
| Horizon | Full-width line, 1.5 px text-1 |
| Pitch ladder | For every p in multiples of 2.5° (|p| ≤ 90, p ≠ 0) at y = −p·k: **10° bars**: two segments x ∈ [−30, −10] and [10, 30], 1.25 px, with **4 px end ticks at the outer ends pointing toward the horizon**, labels `10`, `20` … in mono-xs text-1 at x = ±40 (text-anchor middle). **5° bars**: x ∈ [−14, 14], 1 px. **2.5° bars**: x ∈ [−6, 6], 1 px at 60%, only when |p| ≤ 20. Above the horizon solid; **below the horizon dashed 3/2** (HUD climb/dive convention). Ladder colour text-1 at 85%. Clipped to r = 72 |
| Sky pointer | A filled triangle in the rotating group pointing up: apex at y = −70, base at y = −62, 10 wide, text-1. It always points to true "up" and is read against the fixed bank scale (in a right bank it sits left of the index) |
| Bank scale (fixed to the bezel) | Ticks start at r = 72 and run outward. ±10°, ±20° (minor, 5 px, 1 px), **±30° (major, 9 px, 1.5 px)**, ±45° (a 3 px dot centred at r = 76), **±60° (major, 9 px, 1.5 px)**, ±90° (minor, 5 px). Zero index: an inverted filled triangle, 10 wide, base at r = 81, apex at r = 73 (pointing at the sky pointer), text-1. Tick angles are measured from the top. (G1000 layout) |
| Aircraft symbol (fixed) | Centre dot 4 px. Wings: bars from x = ±12 to ±38 at y = 0, 3 px tall, with 6 px downward legs at the inner ends. Fill `--sanguine-text`, 1 px `halo` outline. This is the "red chalk" mark |
| Readouts | Left of the dial: `Roll φ −12.0°`. Right: `Nose θ +4.5°`. Label caption text-2 with value mono-m text-1. When |φ| > 60° or |θ| > 30°, the value turns `--warn` |

**Heading tape** (under the dial, 8 px gap): 168 × 22 px, `--surface-2`, radius 5, 1 px hairline, clipped.
Scale 3 px/° (±28° visible). Ticks every 5° (5 px, 1 px text-2) and every 10° (9 px, 1 px text-1), labels every 10° in mono-xs text-2 (`350 000 010`).
Lubber line: a 6 × 5 px downward sanguine-text triangle at the top centre. Readout box at the centre, 40 × 16, `--surface-3`, mono-s text-1 `012°`.

**Context names** (the "easy UX" layer). For a selected *wing* or *tail surface* relative to the aircraft, show:
- Pitch θ → **Incidence** (positive = leading edge up)
- Roll φ → **Dihedral** (for a right wing, tip up = *negative* φ, so the label shows `Dihedral +3.0°` with the sign converted. For a left wing the conversion is the opposite. Use the part's span direction to decide)
- Yaw ψ → **Sweep** (positive = tip aft)

**Interaction** (optional, v2): drag vertically on the ball = pitch, drag around the rim = roll, scroll or drag the tape = yaw. Snapping as in 7.1.
Ball motion uses the `instrument` damping (section 8.5) so it feels like a gyro, never jittery.

---

## 8. Motion

### 8.1 Easing tokens
| Token | cubic-bezier | Use |
|---|---|---|
| `--ease-standard` | `(0.2, 0, 0, 1)` | Most UI transitions (Material 3 "standard") |
| `--ease-out` | `(0.22, 1, 0.36, 1)` | Reveals, panel content, inking, number tweens (ease-out-quint) |
| `--ease-in-out` | `(0.65, 0, 0.35, 1)` | Camera fallbacks, symmetric loops (collision pulse, breathing) |
| `--ease-exit` | `(0.4, 0, 1, 1)` | Dismissals (fast out) |
| `--ease-decel` | `(0.05, 0.7, 0.1, 1)` | Large entering surfaces such as modals (M3 "emphasized decelerate") |

### 8.2 Durations
| Token | ms | Use |
|---|---|---|
| `--dur-instant` | 80 | Hover colour, cursor feedback |
| `--dur-fast` | 140 | Press, chevrons, graduation fade-in, handle declutter (120) |
| `--dur-base` | 220 | Popovers, menus, tooltips out |
| `--dur-slow` | 360 | Panel reveals (when not spring), modal |
| `--dur-camera` | 450–1000 | See 8.4 |

### 8.3 Springs (Apple's duration/bounce model; mass = 1, k = (2π/d)², c = (1 − b)·4π/d for b ≥ 0)
| Name | Duration d (s) | Bounce b | Stiffness k | Damping c | Use |
|---|---|---|---|---|---|
| `snappy` | 0.30 | 0 | 438.6 | 41.9 | Segmented indicator, tab underline, selection bar |
| `smooth` | 0.35 | 0 | 322.3 | 35.9 | Toasts, popovers, chips |
| `toggle` | 0.32 | 0.15 | 385.6 | 33.4 | Toggle knob, CG pulse, snap bead |
| `panel` | 0.45 | 0 | 194.9 | 27.9 | Sidebars, assistant sheet, inspector sections |
| `camera` | 0.80 | 0 | 61.7 | 15.7 | Camera follow, gizmo re-centring |

- React (Motion library): `transition={{ type: 'spring', visualDuration: 0.3, bounce: 0 }}`. Motion's `visualDuration`/`bounce` correspond to the
  same perceptual model. If using another spring lib, pass k and c above with mass 1.
- Never use bounce > 0.15 in this product. Overshoot reads as toy-like, not instrument-like.

### 8.4 Camera fly-to
- Use drei `CameraControls` (wraps `camera-controls`, already installed) instead of `OrbitControls`. Call
  `setLookAt(...pos, ...target, true)` / `fitToBox(box, true, { paddingTop/Left/Bottom/Right: 0.12·size })`.
- Set `smoothTime` from distance: `smoothTime = clamp(0.18 + 0.07·log2(1 + Δ/R), 0.18, 0.40)` s, where Δ = camera travel and R = model radius. This gives
  perceived durations of about 450–1000 ms. Interactive orbit uses `draggingSmoothTime` 0.08.
- Orientation changes go along the shortest arc (quaternion). The target moves first (60% of the time), then the camera settles, which reads as "the eye leads".
- Perspective ↔ orthographic: crossfade the FOV-equivalent dolly over 300 ms, then switch the camera at the end (no pop).

### 8.5 Numbers and live data
- Discrete updates (after an edit): tween the displayed value over 280 ms with `--ease-out`. Rendered with tabular figures, so there is no width jitter.
- Continuous streams (> 10 Hz, simulation): no restarting tweens. Use critically damped smoothing, `maath` `easing.damp(obj, 'v', target, 0.12, delta)`
  (smoothTime 120 ms).
- **Change flash**: when a value changes by more than its display precision because of an edit elsewhere, its field gets `--instrument-wash` for
  600 ms (in 80 ms, out 520 ms `--ease-out`). This is how a non-expert *sees* that changing the wing changed the CG.
- Never animate a value the user is currently typing or scrubbing.

### 8.6 What animates
- **Yes**: hover and press feedback, panel reveal (spring `panel`, translateX 16 px → 0 + opacity), popovers (scale 0.98 → 1 + opacity, origin at the anchor),
  segmented indicator, toggle knob, gizmo declutter and graduation fade, snap flash, camera, inking, CG pulse, value flash, AI pilot-light breathing
  (opacity 0.45 ↔ 1, 1.8 s `--ease-in-out`), collision pulse (3 cycles).
- **No**: layout reflows, list re-ordering (instant), grid, ink edges, text colour on data, idle loops other than the AI pilot light while thinking.
  No parallax, no animated grain.

### 8.7 Reduced motion (`prefers-reduced-motion: reduce`, WCAG 2.3.3, technique C39/SCR40)
- Springs and transforms become **opacity-only, 120 ms linear**.
- Camera fly-to becomes an instant cut with a 120 ms crossfade of the canvas (a CSS overlay snapshot, or simply instant).
- Number tweens are instant. Value flash is kept, but as a static 600 ms tint without fade (colour change is not motion).
- Collision pulse and pilot-light breathing become static. Inking is instant. CG pulse is off.
- In JS: `const reduced = matchMedia('(prefers-reduced-motion: reduce)')`. Listen for `change` and store it in the zustand view state.
- Also offer an in-app "Reduce motion" setting that overrides the OS setting.

---

## 9. Rendering pipeline and performance (WKWebView, WebGL2, Apple Silicon)

The recommended set is small and tasteful. Each item can be switched off on its own. Order of degradation: AO → silhouettes → outline (→ Edges fallback).

| # | Technique | Settings | Cost (estimate, **measure**) |
|---|---|---|---|
| 1 | `frameloop="demand"` + `invalidate()` on change | — | Saves battery when idle. Essential |
| 2 | DPR | `dpr={[1, 2]}`, drop to 1.25 while orbiting (drei `PerformanceMonitor` / `AdaptiveDpr`) | — |
| 3 | MSAA | `<EffectComposer multisampling={4} autoClear={false}>`, renderer `antialias: false` | Low on Apple GPUs (tile-based) |
| 4 | Tone mapping | NeutralToneMapping, exposure 1 | Free |
| 5 | Ink creases | EdgesGeometry(25°) + LineSegments2 1 px | Geometry only. Cache it |
| 6 | Silhouettes | Custom depth-Sobel Effect, merged with Vignette in one EffectPass | 1 fullscreen pass |
| 7 | Ambient occlusion | `<N8AO halfRes quality="low" aoRadius={0.04·R} distanceFalloff={1} intensity={2} color={ink} />`. Set it once (changes recompile). Disable while orbiting if frame time > 12 ms | Half-res gives a 2–4× saving (N8AO docs) |
| 8 | Contact shadow | drei `ContactShadows` `resolution 512`, `blur 2.4`, `far = model height`, `opacity` 0.35 / 0.22, `color = shadow`, **`frames={1}`** and re-key on model change | One extra depth render only on change |
| 9 | Selection outline | `OutlineEffect` (6.5) | Mask + edge passes. Only when something is selected |
| 10 | Vignette | `offset 0.32`, `darkness 0.42` (Atelier) / `0.22` (Codex) | Merged pass |
| 11 | Grain | **CSS overlay**, not a shader (6.1) | Free (static) |
| 12 | Drafting hatching | In-material (`onBeforeCompile`), no extra pass: shade s = NdotL·0.8 + 0.2. Layer 1 (`\` 45°, 6 px pitch) where s < 0.62, layer 2 (`/`) where s < 0.40, layer 3 (`\`, offset 3 px) where s < 0.20. Line 0.8 px with `fwidth` AA. Ink or sanguine colour | Cheap (fragment math only) |

Avoid: SSR, bloom (glow is off-brand), DoF, TAA, AccumulativeShadows (too expensive for a constantly edited model).
Target: steady 60 fps (16.7 ms) with the full set on an M1-class GPU at a 1600×1000 css-px viewport at DPR 2. **This is a target, not a measured
result.** Profile with Safari Web Inspector (Timelines → Rendering) inside the Tauri dev window and `renderer.info`.
WebGPU: Safari 26 ships WebGPU, but the app targets macOS 13+, so stay on WebGL2. Revisit WebGPU + TSL when the minimum OS is 26.

---

## 10. Accessibility checklist
- Text tokens meet AA on every surface they're allowed on (tables 1.3). Sanguine fill in Atelier is for non-text only.
- Non-text contrast ≥ 3:1 for controls, gizmo lines and axis glyphs (WCAG 1.4.11). Halos make gizmos legible on any background.
- No meaning by colour alone: axis letters, status glyphs, collision hatch, invalid-field glyph.
- Focus-visible ring on every control. Every gizmo action has a keyboard path (numeric fields plus G/R + axis key + typed value).
- Hit targets ≥ 24 px for UI controls (rows 26, buttons 28–32), and ≥ 16 px for gizmo handles.
- Reduced motion honoured (8.7). The minimum text size is 9.5 px, and only for graduation numerals (non-essential, duplicated by readouts).

---

## 11. Do / Don't (anti-kitsch)

**Do**
- Use Leonardo's *logic*: construction lines, graduations, leader-line annotations, hatching for tone, one chalk accent.
- Keep surfaces flat warm graphite or clean paper, and let the 3D model and the numbers carry the beauty.
- Use the serif sparingly and large (headlines, empty states, the assistant's name). Everything functional is sans or mono.
- Make ornament functional: the datum rose reads heading, the ring graduations read angle, the plumb line shows the CG.
- Use sanguine only for "this matters / this is yours / this is proposed". It should be rare enough to mean something.
- Give every axis and angle a plain-language name next to the symbol.

**Don't**
- No parchment *textures*, torn edges, burnt corners, coffee stains, wax seals, ribbons, scroll banners or drop caps in the UI.
- No mirror-written UI text, faux-handwriting fonts, blackletter, or quill and feather cursors.
- No tracing Leonardo drawings into UI ornaments, and no Vitruvian-man watermark. (Public-domain folios are allowed only on the About screen.)
- No neon glows, scanlines, "hacker" green-on-black, fake HUD noise, or animated grain. "Defense" means calm, not cinematic.
- No gradients on chrome (title bar, buttons, the assistant button). Gradients belong only to the viewport backdrop and the ADI sky/ground.
- Don't add a second brand accent. Verdigris is for live data, gilt is a momentary pointer, and neither is decoration.
- Don't use Cormorant below 20 px, and never in tables, fields or the viewport.
- Don't snap rotations coarsely by default, and don't hide the typed-value path.

---

## 12. Implementation order (suggested)
1. Fonts + CSS tokens (1.6, 2.1) and the theme switch (`data-theme`, follow the OS by default).
2. Restyle controls: fields, segmented, toggle, rows, cards, buttons (section 5). Remove gradients.
3. `theme3d.ts` tokens → grid, backdrop, lights, tone mapping (6.1–6.3).
4. Gizmo rework against 7.1–7.5 (the in-progress `ArmillaryGizmo.tsx` is the right home). Then the astrolabe widget (7.6) and `AttitudeIndicator.tsx` (7.7).
5. Post stack (section 9): composer + outline + depth-Sobel + vignette, then N8AO and ContactShadows. Measure at each step.
6. Motion tokens and reduced-motion plumbing (section 8). CameraControls fly-to.
7. Drafting mode (hatching) and sketch→ink proposals (6.8) with the assistant panel (5.10).

---

## 13. Sources

Leonardo, materials, instruments
- Royal Collection Trust, *Leonardo's materials* (schools resource, PDF): https://cmsadmin.rct.uk/sites/default/files/resources/Leonardo500_Schools-Res-Leonardos%20materials%2002.pdf
- Codex Atlanticus (Wikipedia): https://en.wikipedia.org/wiki/Codex_Atlanticus
- Codex on the Flight of Birds (Wikipedia): https://en.wikipedia.org/wiki/Codex_on_the_Flight_of_Birds · Library of Congress facsimile record: https://www.loc.gov/item/2021668201/
- Smithsonian NASM, *Leonardo da Vinci and Flight* (cited via search summary; the page could not be fetched): https://airandspace.si.edu/stories/editorial/leonardo-da-vinci-and-flight
- Getty, *Leonardo da Vinci, Renaissance Lefty* (hatching direction): https://www.getty.edu/news/leonardo-da-vinci-renaissance-lefty/
- Smithsonian Magazine, *Was Leonardo da Vinci … Actually Ambidextrous?*: https://www.smithsonianmag.com/smart-news/was-leonardo-da-vinci-famous-lefty-actually-ambidextrous-180971938/
- Artnet, *Art Bites: Leonardo's mirror writing*: https://news.artnet.com/art-world/art-bites-leonardo-mirror-writing-2473530
- Britannica, *Armillary sphere*: https://www.britannica.com/science/armillary-sphere · Oxford History of Science Museum: https://www.mhs.ox.ac.uk/armillary-sphere · Museo Galileo catalogue: https://catalogue.museogalileo.it/object/ArmillarySphere_n02.html · Royal Museums Greenwich: https://www.rmg.co.uk/collections/objects/rmgc-object-10785

Defense / AI / pro-tool aesthetics
- Linear, *Behind the latest design refresh*: https://linear.app/now/behind-the-latest-design-refresh · *How we redesigned the Linear UI*: https://linear.app/now/how-we-redesigned-the-linear-ui
- Palantir Blueprint colour source (`@blueprintjs/colors`): https://unpkg.com/@blueprintjs/colors@5/lib/esm/colors.js
- Anduril design (unofficial community reconstruction, **not authoritative**): https://skills.sh/adisinghstudent/anduril/anduril · Lattice C2 job post: https://job-boards.greenhouse.io/andurilindustries/jobs/5106773007
- SpaceX Dragon UI built on Chromium (InfoQ): https://www.infoq.com/news/2020/06/javascript-spacex-dragon/ · Space.com on the touchscreens: https://www.space.com/spacex-crew-dragon-touchscreen-astronaut-thoughts.html
- Plasticity 2026.1 (typed gizmo values, hidden lines), CG Channel: https://cgchannel.com/2026/04/plasticity-2026-1-is-out/ · 2025.1 UI refresh: https://www.cgchannel.com/2025/02/plastic-software-releases-plasticity-2025-1
- Teenage Engineering OP-1 (colour-coded interface): https://wallpaper.com/lifestyle/the-op-1-synthesiser-by-teenage-engineering

Gizmos and orientation
- Blender manual, Transform gizmos: https://docs.blender.org/manual/en/2.83/scene_layout/object/editing/transform/control/gizmos.html · Gizmo design task (cited via search; page returned 403): https://developer.blender.org/T54661 · Move/scale gizmo visualisation: https://developer.blender.org/T103782
- Autodesk Fusion ViewCube reference: https://help.autodesk.com/cloudhelp/ENU/Fusion-GetStarted/files/GS-VIEWCUBE.htm
- Onshape forum on rotation snapping: https://forum.onshape.com/discussion/comment/124276 · Shapr3D forum "Don't snap to 5 deg": https://discourse.shapr3d.com/t/dont-snap-to-5-deg-when-rotating/31220
- drei PivotControls: https://drei.docs.pmnd.rs/gizmos/pivot-controls · GizmoHelper: https://drei.docs.pmnd.rs/gizmos/gizmo-helper · Edges: https://drei.docs.pmnd.rs/abstractions/edges · Outlines: https://drei.docs.pmnd.rs/abstractions/outlines

Flight symbology and axes
- Garmin G1000 Attitude Direction Indicator (pitch 2.5/5/10°, roll ticks 10/20/30/45/60): https://www8.garmin.com/manuals/webhelp/GUID-1FA95EDE-BA0A-4000-B109-7E73945389F7/EN-US/GUID-3C15377B-32FE-4604-A1BB-2B59E4205102.html
- Pilot Mall, attitude indicator guide (45° dot convention): https://www.pilotmall.com/blogs/news/watch-your-attitude-a-complete-guide-to-aircraft-attitude-indicators
- US Patent 5,337,048 (HUD pitch bars; solid climb / dashed dive): https://patents.google.com/patent/US5337048 · US 6,567,014 (5° ladder, tips toward horizon): https://patents.google.com/patent/US6567014
- FAA presentation on MIL-STD-1787 primary flight reference: https://www.faa.gov/sites/faa.gov/files/about/office_org/headquarters_offices/avs/ercolineb.pdf · DTIC pitch-ladder study: https://apps.dtic.mil/sti/html/tr/ADA268666/index.html
  (MIL-STD-1787 text itself was not accessible, so exact 1787 geometry is **unverified**.)
- Aircraft flight dynamics (sign conventions): https://en.wikipedia.org/wiki/Aircraft_flight_dynamics · Axes conventions: https://en.wikipedia.org/wiki/Axes_conventions · PX4 FRD notation: https://docs.px4.io/main/en/contribute/notation.html · MathWorks aerospace coordinate systems: https://www.mathworks.com/help/aeroblks/about-aerospace-coordinate-systems.html

Typography
- Fontsource: https://fontsource.org/fonts/inter · https://fontsource.org/fonts/cormorant-garamond · https://fontsource.org/fonts/fraunces (all OFL-1.1). Package metadata (axes and family names) from jsDelivr, e.g. https://cdn.jsdelivr.net/npm/@fontsource-variable/fraunces@5.3.0/metadata.json, and the npm registry (`npm view <pkg> license`).

Rendering
- N8AO README: https://github.com/N8python/n8ao
- react-postprocessing Outline: https://react-postprocessing.docs.pmnd.rs/effects/outline
- three.js forum, *LDraw-like edges* (conditional lines): https://discourse.threejs.org/t/ldraw-like-edges/17100
- three.js LineSegments2: https://threejs.org/docs/pages/LineSegments2.html
- WebGPU in major browsers (web.dev): https://web.dev/blog/webgpu-supported-major-browsers · Apple forum on WKWebView WebGPU: https://developer.apple.com/forums/thread/770862
- Tauri window vibrancy: https://github.com/tauri-apps/window-vibrancy

Motion and accessibility
- Apple WWDC23 *Animate with springs*: https://developer.apple.com/videos/play/wwdc2023/10158/
- Motion spring options (`visualDuration`, `bounce`): https://motion.dev/docs/spring
- Material 3 easing tokens (via secondary token sets; not read on m3.material.io directly): https://m3.material.io/styles/motion/easing-and-duration/tokens-specs
- W3C *Understanding SC 2.3.3 Animation from Interactions*: https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions · Technique C39: https://www.w3.org/WAI/WCAG22/Techniques/css/C39
- WCAG 2.2 contrast (1.4.3 / 1.4.11): https://www.w3.org/TR/WCAG22/
- Machado, Oliveira & Fernandes 2009, CVD simulation model: https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html · OKLab: https://bottosson.github.io/posts/oklab/

---

## 14. Key decisions (summary)
1. **Name and metaphor**: "Ink & Instrument". Sketch → Ink for proposals vs committed geometry. Instruments are graduated scales with mono readouts.
2. **Palette**: warm graphite (Atelier) or aged rag paper (Codex). **One brand accent, sanguine**. Verdigris for live/AI. Gilt as a momentary pointer.
   Danger is a rose-alarm hue distinct from sanguine and always patterned.
3. **Axes**: cinnabar / verdigris-leaf / lapis, lightness-separated for CVD (Atelier deutan ΔE 16, protan 27). Letters are always present.
4. **Type**: Cormorant Garamond (display ≥ 20 px only), Inter Variable (UI), Geist Mono Variable (all numbers, tabular). All OFL via Fontsource.
5. **Viewport**: Neutral tone mapping, upper-left key light, adaptive 1-2-5 construction grid with a datum rose, ink creases + depth-Sobel silhouettes,
   sanguine selection outline, rose cross-hatch collisions, CG symbol with a plumb line, drafting-style dimensions.
6. **Gizmo**: screen-constant, haloed, faceted arrow heads, L-bracket plane handles, **armillary rings with graduations shown only on hover/drag**,
   wedge + bead + signed readout, soft 15° snap (Shift 5°, ⌘ free), typed values mid-drag.
7. **Attitude indicator**: G1000-style bank ticks (10/20/30/45/60/90), 2.5/5/10° ladder with HUD solid/dashed bars and horizon-pointing tips,
   sky pointer, sanguine aircraft symbol, heading tape. Context names (Incidence/Dihedral/Sweep) for wings.
8. **Motion**: Apple-model springs with bounce ≤ 0.15, CameraControls fly-to of 450–1000 ms, number tweens of 280 ms plus a verdigris change-flash.
   Full reduced-motion fallback.
9. **Performance**: demand frameloop, ≤ 3 post passes, half-res N8AO, single-frame contact shadows, CSS grain. Stay on WebGL2 until macOS 26 is the minimum.
