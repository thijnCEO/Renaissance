# Screenshots

## Owner's bug reports / feedback (most important) — described in docs/PROMPT_LOG.md and HANDOFF §7
| File | What it shows |
|---|---|
| 1.webp | Battery inside the body tube, crowded view (dimensions + gizmo + guides). Owner wants easy centring, smart guides, declutter; asks about mounts, hinges, screws. |
| 2.webp | Jagged selection outline on a wing section (since fixed with a post-processing outline). |
| 3.webp | Assistant: "Placeholder · 0 changes applied · 2 skipped", header gone, couldn't return (panel fixed; skipped reasons + repair round added; live test still pending). |
| 4.webp | Wireframe wing + cylinder; rotation confusion. |
| 5.webp | Rod through a wing → "1 overlap or contact"; owner wants the overlap shown, struts, stronger relative explode. |
| 6.webp | Same overlap in wireframe. |
| 7.webp | Sphere in a group but floating 300 mm away — "there's no connection" → connections/structure system. |
| 8.webp, 9.webp | Codex (light) theme: top "hinge" leaf dragged straight up off its abstract hinge — proves the preset hinge is wrong; owner wants dragging to respect real connections. |

## Claude's verification screenshots (chronological, session 1) — `verification/01–20.jpg`
Taken in the in-app browser while testing. Roughly in order: the first v0.1 render (demo fuselage pod), battery selected + section view, collision check toast, Mass & Balance tab, Flight tab, the assistant panel, the first "Ink & Instrument" restyle (armillary gizmo, attitude instrument, dimension lines), wing selection with the new outline, hierarchical exploded view, structure view (safety-factor colours, joint chips), the "drop on floor" load case (foam wing panels failing), battery framed for the smart-guide drag test, and the hinge example before Play worked. Use them to compare visuals, not as specs.

## Session 2 — `verification/21–22.jpg`
| File | What it shows |
|---|---|
| 21-pin-hinge-edit.jpg | Examples → "Pin hinge, built from parts": leaves, knuckles, loose pin with stopper caps, stop post — no hinge label anywhere. |
| 22-pin-hinge-played.jpg | After Space: the top leaf has swung down by gravity and rests on the stop post, still on its pin (contact physics only). |
| 23a/23b | "Loose pin in knuckles, no stoppers, tilted 60°": before / after Play. The pin slides out onto the floor (friction 0.575 < tan 60°). |
| 24a/24b | "Pin hinge, no stoppers, tilted 60°": the leaf swings down; the pin is part-way out after 2 s, slowed by the friction from the leaf's weight. |
| 25 / 26 | Collision report on the pin hinge in Codex (light) / Atelier (dark): "No unintended overlaps · 9 joined contacts (intended)". The status is a dot plus words, with no curved accent bar. |
| 27 | ⌥-drag on the pin hinge's top leaf: "Detached from Top knuckle — ⌘Z to reattach." |
| 28 | The hand while paused: grabbing the leaf that rests on the post and pulling it right. It swings about the pin (thin ink line to the cursor); the clock runs only while holding. |

## Session 3 — `verification/29–31.jpg`
| File | What it shows |
|---|---|
| 29-drilled-hole-selected.jpg | The pin hinge rebuilt the real way: solid knuckles, each drilled. The selected "Hole Ø6 in top knuckle" is empty space, drawn as a faint sanguine volume; the Inspector shows "Empty space (cut)" and which parts it cuts. Outliner lists holes as "cut" with no mass. |
| 30-drilled-hinge-played.jpg | Play on the drilled hinge: the top leaf swings down and rests on the post, held by the pin in the drilled holes. Status bar: "12 parts · 3 cuts". |
| 31-hole-and-pin-clearance.jpg | Looking along the pin axis: the drilled hole in the top knuckle with the pin inside and a visible ring of clearance. |
| 32-jolt-hand-pull.jpg | Physics now runs on Jolt: paused, the hand grabs the drilled hinge's top leaf off the post and drags it right; it swings about the pin and stays on ("Pulling with 0.43 N"). Same in the production build. |
| 33-layout-1280.jpg | Layout fix at a 1280 px window: the right panel (all four tabs) and the whole toolbar, including the Assistant button, fit on screen; the shape buttons show icons only below 1360 px. The cut's Inspector separates "cuts into" from "also passes through (not cut)". |
| 34-friction-pairs.jpg | Pin selected → "Surface & friction": Surface dry / oiled / PTFE; friction with each part it touches (stainless on aluminium: starts sliding at μ 0.61, slides at 0.47) with a plain Why? and its source. Fused parts aren't listed (they can't slide). |
