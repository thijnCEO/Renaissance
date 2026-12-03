# Changelog

All notable changes to Renaissance. Newest first. Dates are 2026.

## [Unreleased] — 2026-12-03 (placing session)
- **New parts go where you click** (#143), not at the middle of the world. Pick Box, Cylinder, Cone, Sphere or Profile (toolbar, N menu) or a component from the list: a see-through copy follows the pointer. Over a part it sits flat on the face you point at, standing straight out of it (a cylinder on a side wall sticks out sideways); over empty space it stands on the floor. Click to put it there (one undo takes it away). ⇧-click puts one and lets you place another. Esc stops. Grid snap applies. Dragging to turn the view while placing places nothing.

## [Unreleased] — 2026-12-03 (line engine: loose lines, #136)
- **A line can now have a loose end** (engine; the buttons to place one follow). A line tied at both ends works as before. A line with a loose end is a rope with its own weight: it hangs from one point, lies on the floor, drapes over a peg, and its end can swing. It is made of short links (2 cm) with small beads that carry the line's real weight and touch parts like any part. Checked against known answers:
  - **20 kg on 1 m of 2 mm Dyneema, run as such a rope:** it carries 196.16 N (the weight is 196.15 N) and stretches 1.40 mm (worked out: 1.43 mm). It rings a little at first and that dies away to 0.0007 mm. Why this mattered: the rope is 10 000 times lighter than the load; solved link by link it would shake or stretch like rubber. All links are solved together in one go instead.
  - **Hung from one point** it opens out to its full 500 mm, straight under its tie; the pull at the top is the rope's own weight (0.054 N).
  - **Tied at both ends with slack** it hangs in the catenary (the curve of a hanging chain): 907.6 mm low point, worked out 907.7 mm.
  - **Swinging** with its end loose: period 1.29 s; a uniform rope's is 1.27 s (2 % off: the rope is 30 links, not smooth).
  - **Dropped across a 10 mm peg** its ends swing down, meet underneath (a rope can't pass through itself) and hang side by side, middle resting on the peg.
  - **Dropped on the floor** in a coil it lies still.
  - A rope's wiggles die in about a second (its fibres rub as it bends); a whole rope swinging is not slowed. That figure is an estimate.

## [Unreleased] — 2026-12-03 (mechanisms session, later)
- **Exploded view on selected groups only** (#140): select one or more groups, then B or the explode slider: only their contents spread apart; the rest stays put. With nothing selected it explodes the whole model as before.
- **Fixed: the view could get stuck** after pressing G (or R, V, Esc) in the middle of dragging a handle: the mouse no longer turned the view. Now any release of the mouse, Esc, or switching away from the window gives the view back.
- **Resizing stops where parts touch** (#141), as dragging does: pull a face or a radius handle into another part and it stops flush; the readout says what it touches. Parts it already sat in don't block it. Hold ⌘ (Ctrl) to resize through.
- Measured for the Play speed work (#139): the air's flow solves take 91–98 % of the time when parts move, mostly building the wake behind slowly turning parts; the physics step itself is the rest. A larger physics step for everything is not an option: at half the steps 8 known answers fail (a hinge pin goes through its knuckle, the tail-sitter's lock opens).

## [Unreleased] — 2026-12-03 (mechanisms session)
- **New: the simple mechanisms, one example each, to learn from** (Examples list, "Mechanisms: …"). Opening one switches to Learn and shows its card: what it is, where you meet it, what to watch in Play, and one number with its Why?. Each is built only from parts, pins (608 bearings), springs, lines and a motor or servos, and moves in Play by physics alone. Each was measured against its known answer:
  - **Lever:** 1 kg at 100 mm balances 0.5 kg at 200 mm (stays at 0.000°); 0.6 kg tips it onto its rest.
  - **Pulleys:** a moving pulley: 1 kg holds 2 kg still (moved 0.09 mm); 1.2 kg lifts it, the load rising half as far as the weight falls (98 vs 196 mm).
  - **Gears:** a 16-tooth gear drives a 32-tooth gear: ratio −0.5000. The teeth are real involute outlines that touch; nothing ties the two turns together.
  - **Two-bar arm:** two MG996R servos at 30° and 45°: the hand lands within 1.4 mm of where the angles say.
  - **Four-bar linkage:** the crank goes round, the rocker swings 49.9°…108.0° (geometry: 50.0°…108.0°).
  - **Slider-crank:** the piston travels 49.99 mm for a 25 mm crank (twice the crank).
  - **Cam and follower:** an off-centre disc; the arm tilts −9.3°…+9.9° (geometry: −9.2°…+10.1°).
  - **Ratchet and pawl:** turns 780° the free way; backwards it stops at once (0.0°); with the pawl taken out it turns backwards freely.
  - **Over-centre lock:** a crank 4° past straight on a stop holds a flap with 0.5 kg (moved 0.04°, nothing powered); released (12° the other side) the same load swings it over and the flap drops 22°.
  - **Over-centre spring (snap):** pushed 5° either side of upright the arm snaps to that side's stop (±30.2°); with no spring it stays at 5°. We guessed this is the "energy reversal" you meant; say if not.
  - Found while building: Play's floor sits under the lowest part. A hanging weight met it at once and the pulley seemed stuck; the pulley example has its own floor well below.
  - Browser check: `docs/bench/ui-mechanisms.cjs` (each one picked from the list, card shown, Play runs, no page errors).

## [Unreleased] — 2026-12-03 (session 12)
- **Roll-out lines and winches on the tail-sitter** (example "Roll-out tail-sitter — wings stowed, roll-out lines…"). Per side a Dyneema line runs over the top of the wing, from a post at the outer segment's tip, into the body, onto a drum on a small gearmotor. Winding it in straightens the wing, the way the tendon on the back of your finger straightens a curled finger.
  - At each wing joint the line runs over a **sheave**: a curved guide centred on the joint's pin. Why? Then the line always pulls at the same distance from the pin (25 mm at the root, 23.5 mm at the middle joint), whatever the joint's angle. Checked: the line is 50.7 mm longer stowed than out, which is exactly 25 + 23.5 mm × 60°. The first try used small rollers beside the joints: folded, the line then ran almost across the pin, pulled with no leverage, and the outer joint sagged open.
  - Two winches, one per side. Why? With one drum the two lines must go round it opposite ways, and one of them then came off its sheave past the sheave's end, inside the ring. No drum position worked for both.
  - A gearmotor, not a servo. Why? A servo only turns 60° from where Play starts; for 51 mm of line its drum would have to be 96 mm across.
  - **It works:** winding in at 30 % power rolls both wings fully out in 0.74 s, outer joint first, then the root, and the controller stops each winch when its wing is out. Line wound in: 50 mm, as worked out. Made possible by session 10's fix the same day: motors now carry their spinning rotor, so a light drum no longer slips.
  - Not yet: holding the wing out with the winch rattles and in the end breaks down; the joint locks should hold it (next step), and the line then goes slack.
  - Fewer parts than the first try: the line bends at least 7° over each guide. Why? Over a guide it barely touched (about 1°), the line's model flipped round it as the wing arrived and the run broke down. So the small rollers between the sheaves are gone; the sheaves alone keep the stowed line clear of the skin.

- **The tail-sitter's wings can now start stowed** (new example "Roll-out tail-sitter — wings stowed"): each joint turned 60° down, both segments lying round the ring 0.5 mm off it.
  - **New: a fold spring in every wing joint** (a small torsion spring on the pin, 0.5 mm music wire, 4 coils). Why? Stowed and level, nothing kept the outer segment against the body: its weight hangs a little inboard of its pin, so it swung 14° out like a pendulum. The spring keeps it in with twice that pull. It also means: let the roll-out line go and the springs wrap the wing round the body by themselves; the line pulls against them to roll it out (next step).
  - With no lock, the wing's own weight plus these springs now folds it exactly to the stowed position (60° at each joint). The locks still hold 2 N from above (latch ≤ 1.6°, over-centre ≤ 0.7°).
  - The spring latch got a rest under its arm, so with no catch there (stowed, or on the way out) its spring can't turn the hook lower than "locked".
  - The ring is 1 mm wider than the wing each side. Why? With flush ends the stowed segment's end faces lie in the ring's end planes, and the overlap check counted touching faces in one plane as an overlap (a false alarm in the checker, noted to fix).

## [Unreleased] — 2026-12-03 (session 11)
- **Play no longer stops while the air works things out.** The slow parts of the air — turning a part's surface into panels (up to 5 s) and working out the flow round it for a new direction (about half a second) — now run in 2 to 4 helper threads beside Play. Play keeps going; until the answer is back, that part gets the simpler per-face push (the air hitting each face). Measured on the built site with the Humboldt dropping and swinging its wings out: 4.4 × more simulated time in the same 41 s, and the 10-second freezes are gone. All tests give the same answers (they still work everything out on the spot).
  - Why? The helpers use the computer's other cores, which sat idle before. On a 4-core machine that is 2 helpers, on 6 or more cores 4.
  - New speed check: `docs/bench/play-air.mjs`.
- **The roll-out tail-sitter, built from parts** (three examples: "Roll-out tail-sitter — …"). A round body with a dome nose on a test stand, a stiff ring round it, and per side two curved wing segments bent to the body's curve. Each joint has its pin at the bottom skin and flat faces that meet on the top skin.
  - Lift pushes a wing up, which presses those top faces together: the joint holds shut by itself, no motor or lock needed (5 N up on each wing: every joint within 1°).
  - A push from above opens it — with no lock, the wings' own weight folds them down and they wrap round the body (that is the stowed position).
  - Both locks you asked to compare, each across the top of every joint: a **spring latch** (a hooked lever on a pin, pressed down by a small coil spring, hooked behind a catch) and an **over-centre lock** (a short crank and a rod: locked, the crank points back 4° past being in line with the rod, onto a stop, so a pull that tries to open the joint only presses it harder onto the stop). Both hold a 2 N push from above (latch within 1.7°, over-centre within 0.7°), and both let the wing fold once released. The latch weighs 5.6 g for 4 joints and is cheap to work out; the over-centre lock weighs 8.3 g, needs 12 pins instead of 4, and makes Play work about 4× harder (each one is a closed loop of pins).
  - Corrected the same day: the first over-centre lock was two links with a knee across the top. That can never let the wing fold (folding pulls the top apart, and two links can't get longer than straight), so it was really a fixed strut, and its test passed for the wrong reason. Now a "released" version of each lock is tested too.
  - Found: the over-centre lock needs a small keeper spring. Without it a sudden push slams the light crank onto its stop, it bounces back over the in-line point and lets go. Real over-centre locks have a keeper spring for the same reason.
  - Not yet: rolling out by a line, locks that snap in by themselves as the wing arrives, release lines, the covers and payload (next steps).

## [Unreleased] — 2026-12-03 (session 10)
- **Motors and servos now have the spinning rotor inside them.** A gearmotor's little motor spins 47 or 100 times faster than its output, so at the output its rotor feels thousands of times heavier: it is a flywheel. Before, a winch with a light drum ran at less than 60 % of its speed and a servo pulling a control line stopped 2.8° short; now the winch runs at its data-sheet speed and the servo holds within 0.5°. The rotor sizes are estimates (makers don't publish them), said in the app's notes.
- **Lines example fixed:** the two weights on the post overlapped, shoved each other apart and crossed their lines (owner's screenshot). The post is now Ø 60 and the weights hang clear. Not a bug: the post holds 1.2 kg against 1 kg by friction, and dragging the light one down by hand doesn't slide it — paracord half round a steel post slips only once one side pulls 2.6× the other (≈ 30 N here); the hand's soft pull gives ≈ 12 N.
- **A part with a size of zero or less no longer crashes Play.** It can't exist, so Play leaves it out and says which part it was (a box with negative height used to stop the physics engine).
- **Measured: pull-pull control lines hold.** A servo horn joined to a flap's horn by two lines: the flap follows the horn within 0.15°, no extra small steps needed. The servo itself stops a little short (2.8°) when its horn is very light; the fix (the motor's own spinning rotor) is noted for the drive code.
- **Winches: a line wound on a drum.** While drawing a line, ⇧-click a round part to wind its end on it. Turn that part (a motor, a servo) the way the line goes round and it winds the line in; the other way pays it out. The inspector shows how much is wound in. Checked: a Pololu 47:1 gearmotor lifts 2 kg on a 22 mm drum at the speed its torque–speed line gives (0.22 m/s, within 5 %), the line wound in equals the lift, and 15 kg (more than it can hold) doesn't go up.
  - Found, not fixed: on a very light drum (8.5 g) the same motor runs at 108 rpm instead of 188. Real gearmotors have a spinning rotor that the gearbox makes feel far heavier than such a drum; ours have none yet, and the motor's torque line is looked up once per step. Until rotor inertia is added, give winch drums some weight (the test uses 200 g).
- **Torsion springs** (the kind in a clothes peg or a sprung hinge). Components (⇧N) → Springs: Century Spring TO-5080R and TO-5031R. Click the pin its coil sits on, then the part one leg presses on, then the part the other leg turns. Set how far it is wound at the start, and whether its legs are hooked (it pulls back both ways) or only resting (it lets go once unwound). Rate from the wire and coils: k = d⁴·E / (64·D·N) (the wire bends as it winds). The inspector shows the rate next to the catalogue's, the twist at the start, and the twist above which the wire would stay bent. New example: "Pin hinge with a torsion spring" — the spring stands the leaning leaf up.
  - Checked (6 tests): TO-5080R rate within 1 % of the catalogue (TO-5031R is listed 8 % stiffer than the formula gives); a weighted arm stays where the spring's moment equals the weight's; it swings with the period 2π√(I/k); with resting legs it lets go and the arm spins on at θ√(k/I); a stiff spring on a 1 g flap stays still.
- **Coil springs.** Components (⇧N) → Springs: two real catalogue springs to start (Century Spring 71491CS and 1503CS, music wire). Click where one end sits, then the other. Change the wire, its thickness, the coil size, the number of coils or the free length and the rate follows the textbook law k = G·d⁴ / (8·D³·n) — thicker wire is much stiffer, wider coils much softer. It pushes while squashed, never pulls, and stops dead when every coil touches (solid). The inspector shows its rate (next to the catalogue's), where it goes solid, the push above which the wire would take a permanent set, and its push while playing. New example: "Springs: bouncing block, thrown puck".
  - Checked (7 tests): formula vs catalogue rate within 5 % (71491CS: 3.84 vs 3.85 N/mm); a 1 kg weight squashes it by weight ÷ rate and it pushes back exactly the weight; it bounces at 2π√(m/k); 8 kg squashes it solid and it stops there; squashed 8 mm it throws a 50 g weight up ½ k x² / m g; a 5 g part on it stays still.
  - Found on the way: the physics engine's own soft spring lost 22 % of the energy in one bounce. Real steel springs barely lose any, so springs now push directly each small step (loses < 1 %); only a spring too stiff for the step uses the engine's version, which never shakes.
  - Not yet: torsion and extension springs, the spring's own weight (about 1 g), a pocket holding it straight.
- **Lines: thread, cord and wire you can tie between parts.** Open Components (⇧N) → Lines, pick one, click where it is tied, ⌥-click any round parts it goes over (a pulley, a pin, a post) on the side it runs, then click where it is tied at the other end. It is made just tight; set its length in the inspector of either part (longer hangs slack, drawn as a real hanging chain; shorter starts it pulled). While playing the inspector shows its pull and stretch, or the pull it snapped at. New example: "Lines: pendulum, post, pulley block".
  - A line is a real thread, cord or wire tied between two parts, maybe over round parts on the way. It pulls and never pushes, stretches by exactly as much as its data sheet says, goes slack, and snaps at its breaking load. Three real lines to start: 2 mm Dyneema (LIROS D-Pro, 4.1 kN), paracord 550 (2.45 kN, stretches 30 %), 1 mm stainless wire rope 7×7 (0.56 kN). Sources and what is estimated are in the data sheet notes.
  - Over a round part it **grips or slides by friction alone**: a pulley wheel on a ball bearing turns because the line grips it; a fixed post lets the line slide once one side pulls more than e^(μθ) times the other (the capstan law sailors use to hold a boat with a turn round a post).
  - Checked against textbook answers (10 tests): 20 kg on 1 m of Dyneema stretches 1.43 mm and pulls exactly 196 N; a 1 m pendulum swings at 2π√(L/g) within 0.5 %; a slack line holds nothing; 1 mm wire holds 55 kg hung gently and snaps with 60; a weight let go on a line pulls nearly twice its weight (27 kg peaks at 1.94 × its weight, 30 kg snaps the 560 N wire — real: never drop a load onto a line); over a post: holds at 1.2 : 1, slides at 1.7 : 1 with the textbook acceleration; a pulley on a 608 bearing turns with the line (Atwood machine within 3 %); a 2:1 pulley block puts half the weight in each side; a stiff line on a 5 g arm stays still.
  - Not yet: the line's own weight in its motion (2 m of Dyneema weighs 3.6 g; a slack line is drawn as a real hanging chain of its length), knots (which roughly halve the breaking load), winding many turns on a drum.

## [Unreleased] — 2026-12-03 (session 9)
- **Play is much faster on models with air.** Measured where Play's time went: almost all of it (84–96 %) was the air working out the flow round small, slow parts — a 4 g crank creeping at a few cm/s asked for a new 0.4 s calculation every few steps, for pushes of 0.00005 N. Now, when the air can't push a part by even 1 % of its weight, only the simple per-face push is worked out (the two ways then differ by less than 0.1 m/s² — nothing you could see). The Humboldt (wings folded): 33.8 → 5.6 s of computing per simulated second; the 129-part bench 8.0 → 4.8. Nothing measured changed: all 228 tests give the same answers.
  - Also: the air no longer searches, 240 times a second, for the trailing edge nearest to every face; that answer depends only on the wind's direction, so it is kept per direction (same numbers, less work).
- **Linkages only work hard while they're loaded.** A closed loop of joints (the Humboldt's crank, rod and wing 2) used to be worked out in 8 small steps all the time, so the whole model ran 8 × slower. Now Play watches the loop's pins: while they stay together it uses the normal step; the moment one opens past 0.12 mm (a loop starting to give way) it switches to 8 small steps, and back once the pins have stayed together for 0.1 s. The Humboldt sitting with its wings out: 2.6 → 0.6 s of computing per simulated second (faster than real time). The lock still holds 20 N on each wing 2 with the servo off (worst 1.9°, settles at 0.8°).
- **Play starts in about 2 seconds on the Humboldt instead of 20+.** Before anything moved, Play simplified every body's surface into panels for the air, and the airframe alone took 24 s — only to find it had too many panels to use. Now panels are made the first time a part moves fast enough for that air to matter (or at once, if wind is already blowing), and simplifying stops after a fixed amount of work (the same on every computer); a body too detailed for that keeps the simpler per-face air, as one with too many panels already did. All 228 tests give the same answers.
  - Still slow (said plainly): when the folded Humboldt drops to the ground and swings its wings out, its small linkage parts move fast enough that their air matters (1–3 % of the forces) and each new direction they move in needs a flow calculation of about half a second. Reusing the nearest direction already worked out was tried and doesn't help (their air really swings more than 10° between calculations); next: work these out in a second background thread.
  - New speed check without a browser: `REPORT=1 npx vitest run src/bench/play.bench.test.ts --reporter=verbose` (time per simulated second, split into engine, air, drives).

## [Unreleased] — 2026-12-02 (session 8)
- **Gyro chips, the kind a drone or a stabilised plane uses to feel turning.** Two real ones in the component list (⇧N, "Gyros"): the **MPU-6050** on Adafruit's little board, and the newer, quieter **TDK ICM-42688-P** chip. Fix one to anything and, while playing, the Controls show how fast that thing is turning about the chip's own X, Y and Z, in degrees per second. They behave like the real chips because they read the part's real turning and then pass it through what their data sheets say: a range you choose (±250 to ±2000 °/s; turn faster and it just reads its maximum), steps of one count, a filter that smooths but lags behind (2.8 ms at 98 Hz), and a little jitter (0.05 °/s standing still for the MPU-6050, 0.028 for the ICM-42688-P). Falling or being pushed reads nothing: they feel only turning.
  - Checked against the data sheets: jitter, lag at each filter setting, the end of the range, and a tilted, tumbling board reading its own turning exactly. On the example's wheel at 110 rpm the chip reads 660 °/s (110 × 6).
  - Said plainly in the app: they start calibrated (a real MPU-6050 is up to 20 °/s off until it calibrates itself at power-up); the ICM-42688-P's weight is our estimate; their accelerometers aren't built yet.
  - The example is now "Servo arm, motor and gyro chips": one chip on the motor's wheel, one on the servo's arm.

## [Unreleased] — 2026-12-02 (session 7)
- **The small wind turbine now does what a real one does.** In 8 m/s of wind it starts by itself, surges when the air grips the blades, and settles at 838 rpm; blade theory says 850–880. (Before, its blades stayed stalled and it crept to about 350.) With a dry shaft in its loose bushing it starts to rattle round above 600 rpm and brakes itself, as real dry bearings do, so the example's shaft is oiled.
- **Wings lift as theory says,** and drilled wings no longer depend on where exactly a hole is: 0012 wing 0.237 (lifting-line theory 0.235, was 0.284), flat sheet 0.20 (was 0.16), 2412 with one / two / three holes 0.32 / 0.30 / 0.28, steady within 5 % when the holes shift a few mm (was 23 %).
- **Components: real things under their real names.** A list (⇧N) with the first six: ball bearing 608-2RS, servos TowerPro SG90 and MG996R, and three Pololu gearmotors. Each has its real size and weight, and inside it only what its data sheet says: a motor gives less push the faster it turns, stalls on too heavy a load and then draws its stall current; a servo goes to the angle you ask for, sags a little under load and gives way above its strength; a bearing lets a wheel run on for as long as its friction allows. They push back on what holds them. The inspector shows the numbers, the supply voltage and where the numbers come from.
  - **Controls while playing:** a slider for every servo and motor, with its speed, push and current right now.
  - Example: "Servo arm and motor (real components)".
- **Spinning things resist being tipped** (gyro effect): a wheel held at one end walks round instead of falling, at the textbook speed; a plate spun about its middle axis tumbles over and over. This was missing altogether. Fast spinners are worked out in finer steps by themselves. Things may now spin up to 40 000 rpm (was 5 000).
- The small turbine's bearing fits properly now (0.1 mm instead of 0.5): with a loose one the spinning rotor circles inside it above 750 rpm.
- **Sections on boxes too:** put a line across a box (along X, Y or Z) and give each section its own size, at both ends: a step, a foot, a tapered post, a wedge, a point. "Line up with" puts a step on one side only. It stays one part with exact mass; cut a section off to make it its own part. New shape: "Stepped block".
- **Home:** H (or the house button) brings the camera back to the whole model. When nothing of the model is in sight, a "Back to the model" button appears by itself. (Hiding the selection is now ⇧H.)
- **Fly with W A S D** (E up, Q down, ⇧ four times as fast). How fast depends on how close you are: across a machine in a second, slowly round a screw. Scrolling zooms to where you point, about twice as fast as before, and you can go right up to a 2 mm part.
  - Those keys did other things. Now: move handles G, rotate R, resize V, new part N, measurements M, attitude instrument U, hide handles , (comma), grid snap ⇧V. Press ? for all keys.
- **Work on this only:** press / (or the button on a part or group). The rest is greyed out, or hidden, and can't be clicked; the camera moves in and dragging gets finer the closer you are. New parts join what you are working on. Esc or / to leave.
- **Turn by 90°:** X ↻ Y ↻ Z ↻ under Placement, or ⌥X ⌥Y ⌥Z (with ⇧ the other way). Several parts turn together round their middle, joined parts come along. "Straighten" turns something to the nearest right angles.
- **Fixed a crash:** opening an empty project and adding a part blanked the whole page. If a panel ever breaks again, only that panel stops, says so and can be tried again. Every deploy is now checked for this kind of mistake.
- **Editing is fast again on big models.** Measured on the owner's Mac (M2) with 129 parts: renaming a part took 996 ms, now 26; each step of a drag 984, now 18; selecting 651, now 17; hiding 1056, now 18. (On the built site, which is faster than the development version these were measured on: about 13 ms each.)
  - The whole model's mass and physics were worked out again by every row of the part list and every field. Now once per change, shared.
  - The friction section measured the exact distance from the selected part to every other part at every change. Now it only asks "do they touch?", remembers the answer, and waits until you stop dragging.
  - Only what changed is redrawn (one row, one part), and the 3D view draws nothing while nothing moves (it used to redraw 60 times a second).
- **Renaming:** typing no longer touches the model until Enter (one undo step); Escape keeps the old name; the text is selected when you start.
- Folding a group is no longer an edit. ⌥-click a fold arrow folds or opens everything inside it. Selecting a part in the 3D view scrolls its row into sight.
- **A drilled wing lifts again.** A NACA 2412 wing with holes got no lift at all; now one Ø80 hole costs about 9 %, two about 18 %. Two causes: the smallest triangles on the wing's flat ends were badly shaped and thrown away, which left its surface open and the air's equations without a sensible answer; and a speed estimate divided by almost zero where a panel's neighbours lie on one line. Still rough: with three holes the answer moves between 0.22 and 0.40 when the holes shift a few millimetres, because the panels are coarse along the wing.
- **Panels fold away and resize.** L hides the part list, P the details, \ both (only the model). Drag a panel's inner edge to make it wider (long names), double-click to reset. Click a section's title in the details to fold it; it stays folded for every part. The attitude instrument can shrink to its three numbers. All remembered in this browser.
- **The part list:** ⇧-click selects everything in between, ⏎ renames the selected part, one button folds or opens all groups.
- **Move a joined part on its own:** hold ⌥ as you start dragging. Its connections stay as long as the parts touch (slide a bolted block along a plate and it is bolted at the new spot). Where they lose touch a **red dashed line** shows how far apart they are; let go there and the connection is broken (⌘Z puts it back, in one go).
- **A connection only holds where the parts touch.** Glue across a gap holds nothing: Play lets such parts fall and says which, the strength check no longer counts them, and the red line stays until you fix it. The first model you see (the glider) was cheating in three places and is now really held together: its motor sits on a mount, its wing spar on the tube, its battery on the tube's wall.
- Fixed: "touching" could be said of parts a little more than half a millimetre apart (a battery 1 mm from its tube).
- **Round parts with sections.** On any cylinder or cone: Sections → "Put a line", click the part (the line snaps to where other parts begin or end). Each side of the line is now a section with its own length and width, and it is still one part: a pipe with a wide foot, a stepped shaft, a collar. Make a section a cone by giving its ends different radii, or "cone to neighbours" in one click. Remove a line, delete a section, or **cut off** the piece at a line: it becomes a part of its own, and its connections and holes go with it.
  - Click sections in the small side view, or click the selected part again in the 3D view. With the resize handles (S) you can drag every rim and slide the lines.
  - The mass is exact (a stack of cones), hollow parts keep their wall at steps, and collisions and air use the real shape. New shape in the add menu: "Turned part".
- **Holes that stay.** Delete a cutting shape and its hole stays. Or press "Apply: keep the hole, drop this shape". The hole then belongs to the part: it moves, turns and copies with it. Select the part → Holes: change its radius, take it out as a shape again, or fill it.
- **No more pink if you don't want it:** X (or the button above the view) hides the cutting shapes; the holes always show.
- **Cut its shape out of…:** a solid part sunk into another can press a pocket of exactly its own shape and stay (a battery in foam).
- **Fit inside:** select a pole and a tube (or a part with a drilled hole) → type the gap all round, choose whether the hole or the pole changes size, and it is put in line, exactly in the middle. It also tells you how they sit now ("1.2 mm off centre: 2.8 mm free at the tightest side").
- **Dragging stops where parts touch**, flush, and still slides along. Hold ⌘ to go through (to sink a blade into a hub); K or the button above the view turns it off. Parts that overlap already, and parts joined together, don't block each other. Turning, typing and nudging are not stopped.
- **Join many parts at once:** select the blades (and the cone, or not: it finds the part they touch) → "Join all 30 to Cone", as one piece, glued or bolted. Parts that don't touch can't be joined, and are named. Also under a part's Connections: "All 30". ⌘J does it from the keyboard.
- **Size many parts at once:** with several boxes (cylinders…) selected, type a height to give it to all, or +25 to make each 25 taller; arrows and dragging the label work too. "Stays in place" decides what doesn't move: by default the end where the part is held, so a blade's root stays on its hub. Material and hollow for all as well.
- **Select all of a kind:** chips for all boxes, cylinders… when nothing is selected or the selection is mixed; "Select all 30 like this" on a part.
- Pushing a face with the resize handles no longer drags the part's connections along.
- Escape in a number field no longer applies what you typed. Messages disappear by themselves after a few seconds.
- **Play no longer freezes the page.** Physics and air now run in a background thread. On 129 parts the page stood still for 8 s when you pressed Play; now its slowest frame is about 50 ms. Preparing the air takes 3–4 s the first time for 30-blade rotors (it says what it is doing, and you can cancel), and is remembered: pressing Play again starts at once.
  - If a model is too heavy for real time, the Play bar says so ("running at 0.4× real time"). Nothing is skipped; you see the same motion, slower.
  - Identical shapes share their air: 30 loose blades are worked out once, not 30 times. The air's equations are solved 5× faster (343 → 65 ms for 1200 panels) by a small vector routine; same numbers.
- **World → Lift & drag** is worked out in the background too: you can keep building while it says "working out the air".
- **Copies keep their connections.** Copying or repeating several connected parts (a whole rotor) used to leave every copy in loose pieces. Copied holes now cut the copies. A blade fused to a cone and repeated round it: every copy that touches the cone is fused to it.
- Fixed: for a part sunk into another (a blade in a hub) the app put the connection in the wrong place (it thought the blade was up to 16 mm away). It is now the middle of the space they share.
- Deleting a part also removes its connections.
- New example: "Turbine, 30 blades round a cone" (43 parts), used for measuring speed.

## [Unreleased] — 2026-12-02 (session 5b)
- **Turbine rotor: the coupled air is fixed and switched on.** Flat blades facing the wind now stay still in Play (they used to run away to almost 5000 rpm backwards); 30° blades get the turning force blade theory predicts and it fades out near 900 rpm, as theory says. Three causes, each measured:
  - The flat end of the shaft (and any blunt back face with air leaving all round its rim) is now treated as *dead air* — air that has torn away and sits still behind it, at the pressure it had where it left. Before, the wakes leaving its rim closed it into a bag the solver couldn't pin down.
  - A blade facing the wind flat no longer passes as a "thin trailing edge": a tail counts as thin only when it is narrower than the faces leading to it (a 2 mm tail behind a 40 mm blade), not compared with the whole machine.
  - Simplifying the air's panels no longer lets a triangle cut across a 2 mm blade (half the blade's panels were tilted, up to 42°), and every panel is given to the part it actually lies on (230 blade panels had been counted as the shaft).
- A safety check: if the air solve ever produces an impossible answer, that case falls back to the simple per-face push instead of pushing the model around.
- The coupled air solves ~3× faster (0.9 s instead of 2.5 s on the turbine): the body's own panel interactions are worked out once, and distant wake pieces are treated as points (same answer to 4 digits).

## [Unreleased] — 2026-12-02 (session 6)
- **⌘D copies land in place.** Move the copy, press ⌘D again, and it repeats exactly that move (before, a hidden 20 mm nudge made rows drift sideways).
- **Copy around any part:** Repeat → Around a circle → Around: pick a part (e.g. a cone) — copies turn about that part's own axis, wherever it is and however it's tilted. Twelve blades round a hub in one click.
- **Cuts tick themselves:** an empty-space shape that isn't cutting anything yet starts cutting the part you move it into. After that, the ticks are yours.
- **Overall size:** with several parts (or a group) selected, D shows the size of everything together.
- **Warping:** Inspector → Warp → "Add a warp point", click the part (snaps to corners and edge middles), drag the handle out (a hill) or in (a dent). Shift slides it along the surface (snaps to corners, edge middles and the face centre); Shift+Alt moves it freely. Spread radius 0 moves only that corner — drag a pane's corner to its middle and you have a triangle. Slopes: smooth, round, sharp, straight, flat. The warped shape is the real part: mass, balance point, collisions, cuts and air all use it.
- **Examples → Jet engine layout from parts:** spinner, two compressor rows, combustion liner, turbine row, shaft in bearings, casing, nozzle. In wind its compressor and turbine push opposite ways and nearly cancel (89 rpm vs −17 rpm on their own, 3 rpm together) — a real jet needs burning fuel to make its turbine win; that comes with compressible air and heat (plan).
- **The Humboldt, after the owner's sketch:** manta-shaped wing; a big wing 2 under each side, hinged at its base on a ball bearing, swinging 60° forward out from under the main wing; the beer mount sits under the balance point in flight (moved to 130 mm in front of the middle: the servos made it nose-heavier).
- **The Humboldt's wing 2 locks over centre, built from parts.** A real MG996R servo under the main wing turns a crank; a rod runs to a short arm under wing 2. When wing 2 is out, crank and rod stand in a straight line and then 4° past it, where the crank's tail rests on a stop. Air pushing wing 2 back then only presses the crank harder into its stop, so it holds with the servo switched off: 20 N pushing back (about 5 × the drag at 40 m/s) moves it 1°. Built 10° short of straight, the same linkage folds under that push. To fold it, the servo pulls the crank back over straight.
  - The swing works in Play: wing 2 goes out and stops at 60°. Before, the servo overshot to 82°, past its own 60° range, and rocked for 2 s; the stop now catches it. (The old "ends 370 mm off" was the test stopping after 0.27 s, not the wing.)
  - Play works out a closed loop of pins (a linkage like this) in 8 smaller steps: at the normal step the pins gave way and the lock folded under 3 N. A model with such a loop plays slower.
  - Not modelled: how hard the PLA crank, rod and pins are (they don't bend or break yet); the pins use the 608 bearing's friction, the only bearing in the list.
- **New material: LW-PLA** (foaming PLA as printed for RC planes, 0.55 g/cm³ — sources in its notes). **The Humboldt is now PLA only:** a hollow printed wing (0.5 mm skins, edge wall, ribs cut to the real chord, a spar), 0.96 kg empty, 2.25 kg with two beers. Drag ≈ 16 N at 20 m/s by the app; its square front edge is the biggest part of it.
- **Examples → The Humboldt** (wings out / wings folded): the owner's diamond-wing drone from parts — carbon fuselage, foam diamond wing, ducted fan, tail fins, trailing flaps; outer wings on two real servos (MG996R) that swing them out from under the main wing; a cargo rail under the balance point with two bolted, swappable bottle brackets carrying two 330 ml beers. 1.11 kg empty, 2.41 kg loaded. Honest result: the air model gives it almost no lift yet — it treats a swept trailing edge as stalled (found here; the fix waits for the air work). By plain wing theory it would fly at about 11 m/s loaded.
- Found a regression for the air work: a NACA 2412 wing with three Ø80 mm holes now gets almost no lift (it should keep most of it). Marked as a known failing check.

## [Unreleased] — 2026-12-02 (session 5)
- Air panels can be simplified without changing the shape by more than 0.25 mm (`core/decimate.ts`): the turbine rotor goes from 2030 to 666 panels, enough for the coupled flow. Built and tested; switched on together with helical wakes (with straight wakes, flat blades got fake lift).
- Helical wakes: air leaving a spinning part's edge follows the air that edge meets (wind + its own motion) and winds into a spiral. Verified: a plate on a spinning arm lifts exactly like in straight air (the old straight wake got the sign wrong). Watertight panel splitting (no T-junctions), edge-graded panel sizes. Not yet used by the turbine (its mesh still gives the wrong torque; being fixed).
- Fixed the wrong-sign turbine torque: surface speed now fitted over two rings of neighbours, and a blunt trailing edge's back face takes the trailing-edge pressure. Clean and irregular blade meshes now agree, and the force stops where blade theory says.
- Play no longer caps spinning at 450 rpm (a physics-engine default had been silently clipping every fast spin).
- Web: your projects are kept in this browser and reopen; a `deploy` branch + `scripts/deploy.sh` for the Hostinger site.

## [Unreleased] — 2026-12-02 (session 4)

### Changed — nothing decides by a rule what lifts
- The thickness rule that picked "lifting surfaces" (`thinSection`) is gone, with everything built on it: the thin-surface lift estimate, per-part drag guesses, the chord-balance meter, and the wing names on the attitude instrument.

### Added — air pushes on every face (layer 2, first model)
- In **Play**, moving air pushes on every face of every part, every step, from the relative wind at that face — including the part's own motion and spin. Faces come from the real geometry, so a drilled hole removes face area. Faces hidden inside a neighbouring part get no air.
- The **Lift & drag** readouts (World tab) are now sums of those face forces: lift, drag, side force, drag area, lift-to-drag, nose-down moment, power, and whether the nose returns into the wind. Each has a Why?.
- **World → Wind in Play** (speed and direction): anchor a model and turn it up for a wind tunnel.
- Examples: **Sheet and ball let go from 5 m** (and tilted 30°). The sheet lands about 0.2 s after the ball; with the air law off, both land together.
- **Faces see each other (coupled flow).** Where air stays attached, every face changes the air at every other face: air speeds up over curved and tilted tops, and air leaving a thin trailing edge must leave smoothly. Lift comes out of that. A cambered profile lifts at 0°, lift grows with angle, wings stall past about 12–18°, and drilled holes lower lift. A ball, a cube or a sheet falling face-down has no thin trailing edge, so air tears away from it and each face is pushed on its own. Measured numbers and limits are in HANDOFF §0.
- **A turbine from parts spins in the wind** (Examples → "Turbine from parts"): pitched blades turn it, reversed blades turn it the other way, flat or edge-on blades don't move, more wind spins it faster, and it slows down when the wind stops. No turbine feature: air on the blade faces plus the shaft turning in its tube.
- Parts fused together meet the air as one skin (their united outer surface), so faces buried where parts join get no air.
- Honest limits: the turbine tops out at about a third of the ideal speed (spinning blades don't get lift from attached air yet); thin flat sheets get about 25 % too little lift on coarse faces; tilted sheets drift but don't flutter yet; the switch to stalled flow uses measured stall angles until a boundary-layer model replaces it.

## [Unreleased] — 2026-12-02 (session 3)

### Changed — no Wing preset: a general Profile shape
- The **Wing** shape is gone. A **Profile** is any closed outline stretched along a length: type the outline as points (an I-beam, a fin, a rail, an airfoil you drew) or generate it with a formula (NACA 4-digit is one formula). Old files convert automatically (same airfoil, same length). Concave outlines collide correctly in Play (cut into convex pieces); hollow profiles are a thin skin.
- Cuts show the mass they **remove** in the Outliner (e.g. "−0.76 g").
- Known stopgap, to be removed next (owner #56): the quick lift/balance estimates still pick "lifting surfaces" with a thickness rule. Real physics has no such rule — air pushes on every surface; that comes with the air layer.

### Added — friction belongs to pairs of surfaces
- `src/core/friction.ts`: a table of **pairs** (steel–steel 0.74 / 0.57, steel–aluminium 0.61 / 0.47, aluminium–aluminium 1.05 / 1.0, steel–brass, steel–copper, steel–titanium, steel–nylon, steel–POM, steel–PEEK, PLA/PETG prints, wood, CFRP–aluminium, glass, rubber/metal/wood on the floor), each with **static** (to start sliding) and **kinetic** (while sliding) μ, dry and lubricated, and a source. No exact pair → typical values for the two kinds of material → the materials' own μ averaged, always marked "est." with a plain Why?.
- Each part has a **Surface**: dry, oiled/greased, or PTFE-coated (Inspector → "Surface & friction", which lists the friction with every part it touches and explains each number). New Learn card: Friction.
- **Play uses it per contact** (Jolt contact callback): each touching pair gets its own μ — static while the surfaces grip, kinetic once they slip faster than 10 mm/s. Tests: a steel block holds on a 33° steel ramp (tan 33° = 0.65 < 0.74), slides at 40° and accelerates at g(sin θ − 0.57 cos θ) within 15 %; oiled, it slides at 15°; a greased hinge pin slides out at 20° where the dry one sticks.
- Design: the material card's coloured side bar (an "eyebrow") is now a small round swatch beside the material's name.

### Fixed — layout, cut checklist, hollow wings with holes
- **Layout**: the window was always laid out 1502 px wide, so at normal window sizes the right panel was partly off-screen (World/Learn tabs hidden) and the toolbar's last buttons (theme, Assistant ⌘K) fell off. The page grid now fits the window; below 1360 px the add-shape buttons show icons only (names stay in the tooltips). Checked at 1280 and 1440 px.
- **Cut checklist**: a hole's Inspector now lists what it *cuts* separately from parts that only *pass through* it (like the pin in its hole), with a line explaining the difference.
- **Hollow wings with cuts**: a hole through a hollow wing removes only the skin it crosses (the wing's solid is now built as a real skin: airfoil minus its inset outline, open tips, matching its exact mass). Before, it also "removed" the empty inside.

### Changed — Play runs on Jolt Physics (thin walls now hold under hard levering)
- The physics engine is now **Jolt** (`jolt-physics` 1.1.1, WebAssembly, MIT), behind the same `Simulation` API; Rapier is removed (its runtime is kept in `docs/spikes/rapier-runtime.ts.txt`). Runs in centimetres, 1/1920 s steps, 20 + 4 solver passes, sharp-edged hulls, continuous collision, exact mass and inertia from the physics core.
- Why (measured on the pin hinge, a steel or aluminium leaf dragged hard in 8 directions): Rapier held 30/32 pulls up to 300 mm but flipped to "leaf torn off the pin" when a setting was nudged, and even at 1/3840 s tore off in 12/32 pulls up to 1 m. Jolt holds **32/32 up to 1 m** with ≤ 0.3 mm dip, at less CPU. Everything else matched or improved: a pin rests in a bore within 0.05 mm of geometry, slides out at 60° and holds at 20°, the hinge rests at 36.4° (geometry 36.6°), a pin drops through a 6 mm hole. Jolt can also set friction per contact, which friction pairs need.
- New test: hard levering in 8 directions (steel leaf, 600 mm drag) keeps the knuckle wall out of the pin (< 0.5 mm).

### Added — holes, grooves and cut-outs (removing material)
- Any part can become **empty space**: Inspector → "Material or empty space" → *Empty space (cut)*. It removes material from the parts it overlaps (tick which ones, each with how much it removes and a Why?). A cylinder through a part is a drilled hole; a box across a bar is a groove. There is no "hole feature" — just a shape of empty space.
- Everything follows from the resulting geometry: **mass, centre of mass and inertia** (the exact shape minus the removed piece, within 0.02 %), **what you see** (the real boolean result, via manifold-3d), the **collision check** (a 5 mm pin in a 6 mm hole is not an overlap; a 7 mm one is), contacts, STL export, and **Play** (collider pieces split around each cut, so a hole stays open: the chord of each piece intrudes ≈ 0.014 mm into a 6 mm hole).
- A hole moves with the part it is drilled into; select the hole alone to move it (re-drill). Holes show as a faint sanguine volume; the Outliner lists them as "cut"; the status bar counts "12 parts · 3 cuts". Cuts have no mass, belong to no body and never collide.
- **Pin hinge example rebuilt the real way**: solid knuckles, each drilled Ø6, a Ø5 pin through the holes. It swings and rests on the post at the geometric angle, the pin slides out at 60° and holds at 20° without stoppers, and the stoppers hold it — all from shapes and contact.
- Measured and rejected: Rapier's built-in convex decomposition (VHACD) makes 8 pieces that bulge into the hole — a 5 mm pin no longer passes a 6 mm hole.

### Fixed — contact accuracy ≈ 1 mm → 0.06 mm
- Rapier now runs in **centimetres** (`UNITS_PER_M = 100` in `src/sim/runtime.ts`; everything outside stays metres/mm). In metres its shape queries carried a fixed error of ~0.27 mm on convex pieces and ~0.16 mm on boxes — enough to jam a 5 mm pin dropped into a 6 mm hole. Now a pin resting in a bore lands within 0.06 mm of the geometric answer for every tested size (was up to 0.85 mm). Stated accuracy `CONTACT_ACCURACY_MM` 1.0 → 0.1.
- Consequence (correct physics): with exact contacts, the hand's gentle 80 mm drag (≈ 0.3 N) no longer beats the friction of a leaf resting on a pin; a 250 mm drag (≈ 1 N) pulls it out.

## [Unreleased] — 2026-12-02 (session 2)

### Added — the hand: grab and pull parts while playing (or paused)
- Press on a part in Play and drag: a spring "hand" pulls it toward the cursor and physics decides how it moves. A hinge leaf swings about its pin; a pin without stoppers can be pulled out; with stoppers it can't. While paused, holding a part runs the world so you can pose things. The Play bar shows "Pulling with X N" with a Why?. Parts fixed in place can't be grabbed. Replaces "click to push".
- Physics: 1/960 s step and 240 Hz contact stiffness, so levered parts don't push thin walls through each other (Rapier's default 30 Hz let a hinge knuckle slide 7 mm through its pin). Known limitation: very hard levering can still do it; see HANDOFF §0.

### Added — editing respects real connections
- Moving a part (gizmo drag, typed move, arrow nudge, turn) moves everything **fused, glued, bolted or press-fit** to it: one solid thing. Parts held only by contact, like a loose pin, stay where they are.
- **⌥ held as a drag starts detaches** the part from what it's joined to, with the toast "Detached from X — ⌘Z to reattach". One undo brings back both the position and the connection. ⌥ pressed during a drag still means fine steps. The cheatsheet (`?`) lists both.
- Edit mode and Play share one definition of rigid clusters (`src/core/structure.ts`).
- A dev-only browser hook (`window.__renaissance`) is used by Playwright checks.

### Changed — design and collision report
- **Eyebrows removed**: no more curved inset accent bars on toasts, callouts, assistant messages, concept items, gizmo readouts, the quick prompt or snap tags. Status is shown as a small dot plus words, and the active concept card gets a quiet fill. No focus rings after mouse clicks; keyboard focus keeps a visible outline.
- **Collision report** separates real overlaps from intended ones: parts joined by fused / glued / bolted / press-fit connections appear as "N joined contacts (intended)". Only overlaps that couldn't exist in real life are listed.

### Fixed — sliding in a bore
- Solid round rods (pins, shafts) now collide as an exact capsule + flat end discs. A loose pin in a 60°-sloped bore slides out, and at 20° friction holds it (tan 20° = 0.36 < μ 0.575). Both are tested. Stated contact accuracy is now 1.0 mm (measured worst 0.85 mm). The `it.fails` marker is gone; 77 tests pass. Browser screenshots `verification/23–24`.

### Changed — Play: mechanisms come from parts + contact, not labels
- **Contact accuracy**: Rapier length unit 0.05 m (default 1 m tolerances allowed 1 mm overlaps), fixed step 1/480 s, round parts as 32-sided convex pieces (the engine's round cylinder fell through thin tube walls), collider shrink 0.3 → 0.05 mm, sleeping off. Stated accuracy ≈ 0.75 mm (`CONTACT_ACCURACY_MM`), measured by `src/sim/contact-accuracy.test.ts`.
- **No preset mechanisms**: old "hinge"/"slider" connections are ignored by Play with a warning; the connection menu offers only fused / glued / bolted / press-fit (old kinds shown disabled with a hint); the hinge axis/limit/servo panel is gone.
- **Examples** now only contain scenes built from ordinary parts: *Pin hinge, built from parts* (leaves, hollow knuckles, loose pin with 0.5 mm clearance, stopper caps), *no stoppers, axis tilted 60°*, *loose pin in knuckles, tilted 60°*.
- Tests: `src/sim/mechanisms.test.ts` — the 10°-tilted leaf swings and rests on the stop at 36.6° (the geometric answer), stays on the pin; no unjoined overlaps; the "pin through solid leaves" version is reported by the collision check; stoppers hold the pin. 75 tests + 1 expected fail.
- **Known limitation**: a loose pin in a sloped bore doesn't slide out when physics says it should (Rapier friction at the pin/bore contact; reproduced in bare Rapier). Recorded as `it.fails`; see HANDOFF §0.
- Session ledger `docs/SESSIONS.md`; branch merged into `main`.

### Planning

### Docs / planning (no product code changed)
- `docs/plan.md`: detailed build plan for HANDOFF §0 steps 1–7 (files + line numbers, acceptance tests, risks, knock-on effects, open owner decisions).
- `docs/spikes/`: physics spike code (kept out of `npm test`). Finding: the owner's hinge built only from parts + contact already behaves like a real hinge in Play (swings, rests on the stop, stays on the pin; without stoppers and with the axis sloped 45° the pin slides out 138 mm). Weak spot: sub-millimetre contact accuracy (pin in a 0.5 mm-clearance bore sinks ≈2.3 mm; Rapier tolerances default to metre scale) → step 1a.
- HANDOFF §0 / HANDOFF_PROMPT updated; stale "47 tests" and "screenshots 1–7" fixed; prompt #41 logged.

## [Unreleased] — 2026-12-01 (session 1)

### Added — Play mode core (layer 1 of docs/simulation-principle.md)
- `src/sim/`: `simScene.ts` (rigid clusters via union-find over rigid joints — fused/bonded/bolted/press; exact cluster mass/CoM/principal inertia via `symmetricEigen`; exact primitive colliders + small hulls; hollow parts as convex wall segments), `runtime.ts` (Rapier 0.21 world, fixed 1/240 s, ground, friction/restitution from materials, safe collider fallback + warnings), `controller.ts` (play/pause/step/reset/speed, push).
- Play bar (Space play/pause, ⇧Space reset, slow-mo 0.1–2×, floor toggle); viewport reads live poses; editing tools hidden while playing; "Fixed in place when playing" toggle.
- New connection kind **fused** (one piece / printed together). Hinge/slider kinds exist in the engine but are being **removed from the UI** (owner: no preset mechanisms).
- Fixed: Play crash "expected instance of p" (Rapier WASM hull failure on 1000-point rounded-box clouds).
- Docs: `docs/simulation-principle.md`, `docs/PROMPT_LOG.md` (all prompts verbatim + interpretation).

### Added — lift & drag (instant estimates, any object in air)
- Kernel laws: `part-drag` (wetted area × skin friction by Reynolds — laminar → Schlichting transitional formula, no jump — × form factor for wings/bodies), `wing-lift` (finite-wing lift slope 2π/(1+2/AR), NACA camber zero-lift angle, C_L,max 1.3 stall cap), `total-drag` (parasite + induced, e ≈ 0.8), `lift-vs-weight` (L/W, stall speed, speed needed). All labelled *estimate*, all explainable.
- World tab → **Lift & drag**: wing angle to air, lift, lift ÷ weight ("Enough lift to fly"), stall speed, speed needed, aspect ratio, total drag, L/D, power. Stall warning. Not shown above the Kármán line or in vacuum.
- `surfaceArea()` and `nacaParams()` in the shape core; concept cards for lift and drag.
- Demo glider at 20 m/s, 4°: lift 38.4 N (L/W 2.3), stall 8.2 m/s, L/D 17.7, 43 W — matches hand calculation. 61 tests.

### Added — smart guides
- While moving with the arrows/plane handles, the moving item soft-snaps (≈8 px) into line with other parts' centres on the axes being moved, with a dashed gilt guide and "Y centred on Body tube" label. Modifiers while dragging: ⌘ free (no snapping), ⌥ fine 0.1 mm, ⇧ coarse; rotation: ⇧ 15°, ⌘ free. Verified: dragging the battery's Y arrow snaps it from −10 to 0 (tube centre).

### Added — copy, paste, smart duplicate, patterns
- `⌘C` / `⌘V` (paste in place) with subtree cloning that also copies the joints inside the copied parts.
- **Smart duplicate**: `⌘D`, move/turn the copy, `⌘D` again repeats the same offset (serrated edges, rows of ribs).
- **Repeat** inspector section (single, group or multi-selection): *in a row* (step X/Y/Z) or *around a circle* (axis, spread angle — drone arms, bolt circles).
- Tests for all of the above (56 total).

### Added — connections & structure check (general engineering, not just aircraft)
- **Joints** (`Project.joints`): bonded / bolted (with M2–M6 fastener count) / hinge / press-fit, stored in part `a`'s local frame so they move with the part. **Support** flag per part (default: heaviest part of each body).
- **Load path** (`src/core/structure.ts`): tree from each body's support through the joints; parts not linked to their support are **floating** ("grouping ≠ attaching").
- **Contacts** (`src/viewport/contacts.ts`): BVH closest points between real surfaces → joint placement, "touching, not connected" suggestions, strut sizing.
- **Kernel laws** (all explainable): `attachment`, `joint-load` (F = Σ m·g·n, M = Σ r × F over everything hanging beyond the joint), `beam-section` (rod/tube/N-gon/bar/box-tube/solid or skinned wing/cone), `bending-stress` (axial + biaxial bending), `safety-factor` (temperature-derated strength; bands fails / marginal / OK / heavy; max g = n·SF), `beam-deflection` (hidden when failed or > 10 % of length), `weakest-link` (whole-model max g).
- **World tab → Structure test**: load factor with presets (resting 1 g, gentle 2.5, sport 4, aerobatic 8, bumpy landing 20, drop on floor ~100 g), weakest part, whole-model max g.
- **Inspector**: Connections section (joints with type/fastener editing, remove, support toggle, floating warning, glue/bolt suggestions) and Strength section (force, moment, stress, strength now, SF, max g, sag, verdict).
- **Multi-selection tools**: Align centres to the last-selected item (all axes or X/Y/Z — "centre the battery in the tube"), Glue/Bolt together, **Bridge with strut** (rod between the closest points, both ends connected).
- **Views**: `J` connections (joint markers by type, floating parts glow rose), `T` structure (parts coloured by safety factor, joint chips "fails at 0.06 g", legend). `⌘J` connects two selected parts. Outliner shows a rose ring on floating parts.
- Concept cards: connections & load paths, bending & stress (incl. "a cantilever is weakest at its root; large thin panels buckle"), safety factor & max g.
- Demo glider now has real joints (spar = support; wing roots bonded, fuselage bolted to spar…).
- Tests: 10 kg on a 1 m Ø6 mm 6061 rod → σ ≈ 4.6 GPa, SF ≈ 0.06, "fails — bends permanently" (matches the structures research); floating detection; tube alternative holds; load factor scaling; joints follow their parts. 52 tests.
- Research: `research_notes/Structures and joints/notes.md` (beam theory, load factors, fasteners/inserts/adhesives, 3D-print anisotropy, result presentation, v1→v3 path).

### Fixed (latest round, from user screenshots)
- **Keybinds silently dead** after using a slider, toggle or dropdown: shortcuts were ignored whenever any `<input>` had focus. Now only text-entry fields swallow keys; sliders/toggles/selects are blurred so shortcuts work again (`src/app/keymap.ts` `isTextEntry`). Verified: `S X 4 0 ⏎` with a slider focused extends a box 150 → 190 mm.
- **Assistant panel could not be closed / header scrolled away**: panel is now `overflow:hidden`, message list `min-height:0`, focus uses `preventScroll`, `Esc` closes it.
- **Assistant "Placeholder · 2 skipped"** gave no reasons: skipped operations are now listed in the chat (expandable), and the app runs one automatic repair round, sending the model the exact skip reasons.
- **Assistant prompt** now includes shape-origin conventions, a multi-part build recipe (X-frame quad arms at 45°…, stacking primitives into curved bodies, dome tips), a full JSON example and the scene bounds so new objects are placed beside existing ones.
- **Multi-selection could not be moved**: gizmo now moves/rotates any number of selected nodes (grouped or not) around their shared centre; children of a selected group ride along.
- **Exploded view** was centre-of-mass based (a rod inside a wing never moved) and absolute: now hierarchical and relative to each group's size, with parts sharing a centre fanned out in evenly spread directions (Fibonacci sphere) (`src/viewport/explode.ts`).
- **Jagged selection outline** (drei `Outlines` hull) replaced by a crisp post-processing outline (`@react-three/postprocessing` `Outline`), backdrop moved into the scene (`Backdrop` canvas texture) so post-processing is exact.
- Vite: dedupe React/three/fiber (`vite.config.ts`) — fixes "Invalid hook call" after installing postprocessing.
- **Design tells removed**: "BODY" pills, dashed help box, bracket-shaped selection bars, uppercase tracked labels → sentence-case labels, quiet selection fill, dot+word status markers.

### Added
- **Physics kernel** (`src/kernel/`): quantities + laws with automatic dependency tracking (provenance recorded by watching reads), memoised lazy evaluation, fallback laws when a law is switched off, explanation trees.
  - Laws: gravity (inverse-square / uniform), ISA atmosphere (+ US Std 1976 upper atmosphere 86–1000 km), Mars (NASA Glenn), lab chamber, vacuum, ideal gas, speed of sound, Sutherland viscosity, dynamic pressure, Mach, Reynolds (continuum only, below the Kármán line), circular orbit speed/period, gravity fraction, exact geometry volume, ambient temperature equilibrium, thermal expansion, mass (density / datasheet), density at temperature, weight, material phase state (soft/melt/decompose/freeze/boil/runaway), stiffness & strength vs temperature, mass distribution, total mass, centre of mass, parallel-axis inertia, wing balance.
  - World presets: Earth, Mars, Moon, Orbit, Lab; per-law on/off switches (controlled environment).
- **Learn mode**: every computed value is clickable → "Why?" panel (law, formula, plain-language explanation, inputs chain, confidence badge, turn law off). Learn tab with 17 concept cards (incl. orbits & weightlessness).
- **Materials**: specific heat, emissivity, restitution, friction, softening/melting/decomposition/freezing/boiling/runaway temperatures for all 44 presets.
- **Shapes**: N-sided columns/pyramids (`sides` on cylinder/cone, exact polygon section factors), torus, capsule. Inspector, icons, AI schema updated.
- **Manipulation**: armillary gizmo (engraved arrows, plane handles, degree-ticked roll/yaw/pitch rings with sweep wedge + readout), push/pull resize handles (`S`), scrubbable number-field labels (one undo step per scrub, merge tokens), grid on/off (`⇧G`), grid snap off/1/5/10 mm (`⇧S`), drafting dimension lines with extension lines, orientation "astrolabe" widget, attitude instrument (pitch ladder, G1000 bank scale, heading tape; wings show incidence/dihedral/sweep; others show their body's attitude), camera rig (F frame, 1/3/7/0 views, double-click to frame).
- **Keymap + cheatsheet** (`?`): one table drives both. Typed transforms `G X 20 ⏎`, `R Z 90 ⏎`, `S X 40 ⏎`; nudges; `⇧A` add menu; hide/unhide; ungroup `⇧⌘G`; etc.
- **Bodies**: top-level items are independent bodies; hover highlights a whole body; demo restructured into one "Glider" body.
- **QoL**: reset buttons (shape, material, placement), ungroup, body line in inspector.
- **AI providers**: Anthropic (SDK, `claude-opus-5-5`, structured outputs, server-side fallbacks) + OpenRouter / OpenAI / any OpenAI-compatible endpoint (strict JSON schema → JSON mode → validated repair). Provider settings UI with live model lists. Keys in localStorage (this Mac only).
- **Design system "Ink & Instrument"** (`docs/design-system.md`): Atelier (dark) / Codex (light) themes, Cormorant Garamond + Inter + Geist Mono (bundled, OFL), sanguine accent, verdigris instrument colour, colour-blind-checked axis colours, ink crease edges, camera-following key light, Drafting mode, neutral tone mapping, grain/vignette.
- **Research**: `reports/Simulation stack for Renaissance.md` (Isaac Sim, Gazebo, libraries, aerodynamics tiers, thermal) + notes; design-system research; structures/joints research (in `research_notes/Structures and joints/` once the agent finishes).

### Earlier in session 1
- v0.1 foundation: Tauri 2 shell (thin Rust: window + dialog/fs plugins), React + three.js viewport, exact mass/CoM/inertia for box (rounded), cylinder/tube, cone, sphere, NACA wing (solid + thin skin), 44-material library + custom materials, ISA atmosphere, BVH interference check (hollow cavities respected), exploded + section views, CoM marker, wing balance, STL export, save/open `.renaissance`, undo/redo, AI assistant (Claude) with sketch/photo input.
