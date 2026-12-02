// Concept cards: short, plain-language explanations for people without a
// physics background. Each has a picture-in-words, why it matters for things
// that fly, and something to try in the app right now.

export interface Concept {
  id: string;
  title: string;
  idea: string;
  analogy: string;
  matters: string;
  tryIt: string;
}

export const CONCEPTS: Record<string, Concept> = {
  volume: {
    id: 'volume', title: 'Volume',
    idea: 'How much space the material itself takes up. A hollow tube has far less volume than a solid rod of the same size — the air inside doesn’t count.',
    analogy: 'Fill the part with water, ignoring any empty cavity: the water you used is its volume.',
    matters: 'Volume times density gives mass, and mass is the enemy of everything that flies.',
    tryIt: 'Select the body tube and switch “Hollow” off: watch the volume — and mass — jump.',
  },
  density: {
    id: 'density', title: 'Density',
    idea: 'How tightly mass is packed into a material: kilograms per cubic metre. Aluminium is about 2,700; balsa wood about 160; steel about 7,850.',
    analogy: 'A suitcase of feathers and a suitcase of books are the same size; the books are denser.',
    matters: 'Light-but-strong materials (carbon fibre, aluminium, balsa) let you build big without getting heavy.',
    tryIt: 'Change a part’s material and compare the mass in the outliner.',
  },
  mass: {
    id: 'mass', title: 'Mass',
    idea: 'The amount of “stuff” in an object. It never changes, wherever you take it — Earth, Moon or orbit.',
    analogy: 'A bowling ball is just as hard to push sideways on the Moon, even though it’s easier to lift.',
    matters: 'More mass needs more lift, more thrust and more energy to climb.',
    tryIt: 'Open the Mass & Balance tab: the bar chart shows which parts cost you the most.',
  },
  'mass-vs-weight': {
    id: 'mass-vs-weight', title: 'Mass vs weight',
    idea: 'Weight is the force gravity puts on a mass: mass × gravity, measured in newtons. Same mass, different weight on different planets.',
    analogy: 'A 1 kg bag “weighs” about 9.8 N on Earth, 3.7 N on Mars and 1.6 N on the Moon.',
    matters: 'A wing has to push up with a force equal to the weight to keep flying level.',
    tryIt: 'In the World tab, switch from Earth to Mars and watch the weight drop while the mass stays put.',
  },
  gravity: {
    id: 'gravity', title: 'Gravity',
    idea: 'The pull of a planet. It gets weaker the further you are from the planet’s centre — but slowly: 10 km up you lose only 0.3 %.',
    analogy: 'Like light from a lamp spreading out: twice as far, a quarter as strong.',
    matters: 'Gravity sets weight, how fast things fall, and how much energy climbing takes.',
    tryIt: 'Switch off “Gravity weakens with height” in the World tab and compare g at 20 km.',
  },
  orbit: {
    id: 'orbit', title: 'Orbits & weightlessness',
    idea: 'Gravity doesn’t switch off in space: at the space station (~400 km) it is still about 90 % as strong as on the ground. Astronauts float because they are in free fall — moving sideways so fast (~7.7 km/s) that they keep falling around the Earth and missing it.',
    analogy: 'Throw a ball harder and harder: it lands further away. Throw it fast enough and the ground curves away beneath it as fast as it falls — it never lands.',
    matters: 'Above the Kármán line (100 km) there is too little air for wings to work; staying up requires orbital speed instead of lift.',
    tryIt: 'In the World tab, set the altitude to 400 km and look at gravity and orbital speed.',
  },
  lift: {
    id: 'lift', title: 'Lift',
    idea: 'A wing tilted slightly into the airflow (the angle of attack) turns air downward, and the air pushes the wing up. Lift grows with air density, wing area, angle and — most of all — speed squared.',
    analogy: 'Hold a flat hand out of a car window and tilt it up a little: it rises. Tilt it too far and it just gets shoved back — that’s a stall.',
    matters: 'To fly level, lift must equal weight. Heavier models need more wing area or more speed; thinner air (altitude, Mars) needs much more.',
    tryIt: 'In the World tab, lower the airspeed until “Lift ÷ weight” drops below 1 — that’s too slow to fly.',
  },
  drag: {
    id: 'drag', title: 'Drag',
    idea: 'The air resisting your motion. Part comes from air rubbing along surfaces (skin friction), part from how blunt the shape is, and part — for wings — is the cost of making lift (induced drag).',
    analogy: 'Walking through a swimming pool: a sideways-on body is much harder to push than one moving head-first.',
    matters: 'Drag decides how much power and battery you need. Slender, smooth shapes and long wings keep it down.',
    tryIt: 'Make the nose cone blunter (larger top radius) and watch the total drag and power go up.',
  },
  'load-path': {
    id: 'load-path', title: 'Connections & load paths',
    idea: 'Parts only hold each other up through real connections — glue, bolts, hinges, press-fits. Weight flows from part to part through those connections down to whatever supports the whole thing. Putting parts in the same group doesn’t attach them.',
    analogy: 'A chandelier: the bulbs hang on arms, the arms on the centre post, the post on the chain, the chain on the ceiling hook. Every link carries everything below it.',
    matters: 'The connection nearest the support carries the most. A part that isn’t connected to anything will simply fall off.',
    tryIt: 'Press J to see every connection. Select two touching parts and press ⌘J to connect them.',
  },
  bending: {
    id: 'bending', title: 'Bending & stress',
    idea: 'Hang weight on the end of a rod and it bends: the top stretches, the bottom squashes. The “moment” is weight × distance — the same weight twice as far out is twice as hard on the connection. Stress is that load spread over the material; the outer surface feels it most.',
    analogy: 'Holding a full bucket close to your body is easy; holding it at arm’s length is not — same weight, bigger moment.',
    matters: 'Long, thin parts carrying weight at the end are where things break first — usually right at the connection. A tube resists bending almost as well as a solid rod, for far less weight. For a wing or any cantilever, the root carries the most; large thin unsupported panels are what dent or buckle.',
    tryIt: 'Press T for the structure view, then make a strut longer or thinner and watch its safety factor drop.',
  },
  'safety-factor': {
    id: 'safety-factor', title: 'Safety factor & max g',
    idea: 'The safety factor is how much stronger a part is than what it is carrying right now. 1 means it is exactly at its limit; below 1 it fails. Engineers usually aim for 1.5 or more. Max g is how many times gravity it could take — handy for drops, turns and hard landings.',
    analogy: 'A shelf rated for 30 kg holding 10 kg has a safety factor of 3.',
    matters: 'Real loads are bigger than resting weight: a sharp turn may be 3 g, a hard landing 6–10 g. 3D-printed parts are weaker between layers, so give them extra margin.',
    tryIt: 'In the World tab set the load factor to 6 g (hard landing) and see which parts turn rose.',
  },
  'centre-of-mass': {
    id: 'centre-of-mass', title: 'Centre of mass',
    idea: 'The single point where an object balances perfectly. Gravity acts as if all the mass were there.',
    analogy: 'Balance a ruler on one finger: your finger is under the centre of mass.',
    matters: 'Where it sits relative to the wing decides if an aircraft is stable, nose-heavy or uncontrollable.',
    tryIt: 'Move the battery forward and backward and watch the black-and-white marker slide.',
  },
  balance: {
    id: 'balance', title: 'Balance (CG position)',
    idea: 'For a conventional aircraft, the centre of gravity should sit about a quarter to a third of the way back from the wing’s leading edge.',
    analogy: 'A paper dart with a paperclip on the nose flies straight; move it to the tail and it tumbles.',
    matters: 'Too far back: unstable. Too far forward: sluggish and hard to flare when landing.',
    tryIt: 'Open Mass & Balance and get the marker into the green band by moving the battery.',
  },
  inertia: {
    id: 'inertia', title: 'Rotational inertia',
    idea: 'How hard something is to start (or stop) spinning. Mass far from the centre counts a lot more — with the square of its distance.',
    analogy: 'A figure skater spins faster when she pulls her arms in.',
    matters: 'Heavy things at the wingtips make an aircraft slow to roll; heavy things at the nose and tail make it slow to pitch.',
    tryIt: 'Move a heavy part far out along the wing and watch the inertia numbers grow.',
  },
  atmosphere: {
    id: 'atmosphere', title: 'The atmosphere',
    idea: 'The air gets thinner, colder and lower in pressure as you climb, because there is less air above pressing down.',
    analogy: 'Like being at the bottom of a pile of blankets: the lower you are, the more weight presses on you.',
    matters: 'Thinner air means less lift, less drag, weaker cooling and less oxygen for engines.',
    tryIt: 'Drag the altitude slider in the World tab and watch density and temperature fall.',
  },
  'air-density': {
    id: 'air-density', title: 'Air density',
    idea: 'How much air is packed into each cubic metre — about 1.2 kg at sea level, a third of that at 10 km.',
    analogy: 'Swimming through thick syrup versus thin water.',
    matters: 'Lift and drag are proportional to it. Half the air density, you must fly about 41 % faster for the same lift.',
    tryIt: 'Use “What if it climbs?” to see how much faster you need to fly higher up.',
  },
  'dynamic-pressure': {
    id: 'dynamic-pressure', title: 'Dynamic pressure',
    idea: 'The pressure you feel from air hitting you because you are moving: ½ × air density × speed².',
    analogy: 'Hold your hand out of a car window: double the speed, four times the push.',
    matters: 'Every aerodynamic force — lift, drag, the load on a wing — scales with it.',
    tryIt: 'Double the airspeed in the World tab and watch dynamic pressure quadruple.',
  },
  reynolds: {
    id: 'reynolds', title: 'Reynolds number',
    idea: 'A single number comparing the air’s momentum with its stickiness. It tells you what “kind” of flow you have.',
    analogy: 'A bee flying through air feels it like we would feel swimming through honey: low Reynolds number.',
    matters: 'Small slow models (Re below ~200,000) behave very differently from airliners (millions) — airfoils must be chosen to match.',
    tryIt: 'Change the wing chord or airspeed and watch the Reynolds number change.',
  },
  mach: {
    id: 'mach', title: 'Mach number',
    idea: 'Your speed divided by the speed of sound. Mach 1 is the “sound barrier”.',
    analogy: 'Like a boat versus its own waves: faster than its waves, it builds a bow wave — a shock.',
    matters: 'Below about Mach 0.3 air behaves as if it can’t be squeezed, which keeps the maths simple.',
    tryIt: 'Pick Mars: sound is slower there, so the same speed is a higher Mach number.',
  },
  temperature: {
    id: 'temperature', title: 'Temperature & heat',
    idea: 'Temperature is how energetically molecules jiggle. Heat flows from hot to cold until things even out.',
    analogy: 'A cold drink on a warm day slowly warms to room temperature.',
    matters: 'Batteries, motors and electronics have temperature limits; air and sun move heat in and out.',
    tryIt: 'Set the Lab to 70 °C and see which materials start to soften.',
  },
  'thermal-expansion': {
    id: 'thermal-expansion', title: 'Thermal expansion',
    idea: 'Most materials grow a little when they warm up and shrink when they cool. Carbon fibre barely moves; plastics move a lot.',
    analogy: 'A stuck jar lid loosens under hot water because the metal lid expands more than the glass.',
    matters: 'Joining materials that expand differently can loosen bolts or crack parts when temperatures swing.',
    tryIt: 'Go to the Lab at −40 °C and check the “size change factor” of an aluminium part.',
  },
  phase: {
    id: 'phase', title: 'Softening, melting & other changes',
    idea: 'Materials change behaviour at certain temperatures: plastics go soft near their glass-transition temperature, metals melt, fluids freeze or boil, batteries can overheat uncontrollably.',
    analogy: 'Chocolate is snappy from the fridge, bendy in your hand, liquid in the sun.',
    matters: 'A PLA part left in a hot car (60 °C+) can sag; LiPo packs must stay well below ~60 °C.',
    tryIt: 'Raise the Lab temperature step by step and watch part states change in the Inspector.',
  },
  friction: {
    id: 'friction', title: 'Friction',
    idea: 'Friction is the grip between two surfaces that touch. It belongs to the pair, not to one material: steel on steel grips about 0.74, steel on aluminium 0.61, steel on PTFE (Teflon) only 0.05. The number μ says how hard you must push sideways, as a share of the force pressing them together. There are two: static μ to get it moving, and a lower kinetic μ while it slides.',
    analogy: 'A heavy box on the floor: the first shove takes the most effort, then it keeps sliding more easily. That difference is static vs kinetic friction — and why a stuck drawer jerks loose.',
    matters: 'Friction decides whether a pin slides out of its hole, whether a hinge swings freely, how a bearing heats up and how much power a spinning shaft loses. Oil or grease keeps the surfaces apart and can cut friction to a fifth.',
    tryIt: 'Load "Loose pin in knuckles, tilted" with the slope at 20°: the dry pin stays. Select the pin, set Surface to "Oiled or greased" and play again — now it slides out.',
  },
};
