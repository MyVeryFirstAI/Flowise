// What belongs to one chapter and not to the page: who is needed when, where the tools find places, how the light of the story is
// called, what is said on the title and after the end. The story itself stays in src/story/chapters. Index = index of the story.
//   CHAPTERS[i] · chapterInfo(id | index | nothing: the one that is played) · setCurrent(i)
// parts: { id, from, to }   steps of the script between which this body can be seen, in the order of loading
// voices: people of the story who are only heard   story(env): name of the light (world.js, MOODS) the script asks for, values laid over that of the place, or null: that of the place
// scenes: cutscenes that a place on the way sets off, for the tools: { step, at }
// rest: { who: step }   a fallen one who lies there with quiet eyes until this step of the script is over, instead of crumbling at once
// modules: { land, things, fx, village }   files of its own (see modulesOf): its country, its things, its effects (one file or a list); village: false = no village.glb
// firstViews: views of the land that open the first film, { from, look } like in shots.js, drawn once behind the curtain
const ALL = [
  {
    id: 'ch01', name: 'Kapitel 1', title: 'Asche über Distelgrund', place: 'Distelgrund', loading: 'Das Dorf und seine Leute werden geladen …', weather: ['ash', 0.6],
    parts: [
      { id: 'wicht', from: 12, to: 78 }, { id: 'wicht_speer', from: 16, to: 78 }, { id: 'villager_eldress', from: 24, to: 999 },
      { id: 'villager_m', from: 25, to: 999 },          // the voice behind the door by the square
      { id: 'villager_elder', from: 28, to: 42 }, { id: 'villager_f', from: 34, to: 999 },
      { id: 'haeuptling', from: 68, to: 80 },
    ],
    voices: ['tuer'], hat: true, films: [5, 7],
    places: { start: 0, heuacker: 12, muehle: 12, weggabel: 16, bachbruecke: 16, suedtor: 20, dorfplatz: 27, lampenhaus: 34, kuemmelhof: 51, obstgarten: 59, hangweg: 68, feuerhuegel: 68, hillWest: 68, hillOst: 68, hillNord: 68, nordtor: 104, exit: 117 },
    story: (env) => (env.exposure > 1.35 ? 'final' : null),
    view: { at: [174.6, 40], yaw: 3.0, eye: [2.2, 1.1, -2.65], look: [-2.45, 0.95, 0.75], sway: 0.28, speed: 0.10, fov: 38 },
    end: { title: 'Das Dorffeuer brennt', text: (hero) => `${hero} und Milo ziehen nach Norden. Hinter ihnen leuchtet der Hügel von Distelgrund.` },
  },
  {
    id: 'ch02', name: 'Kapitel 2', title: 'Der Flüsterwald', place: 'Der Flüsterwald', loading: 'Der Wald und seine Bewohner werden geladen …', weather: ['fireflies', 0.8],
    parts: [
      { id: 'fahlwolf', from: 8, to: 78 }, { id: 'wicht', from: 15, to: 68 }, { id: 'wicht_speer', from: 15, to: 18 }, { id: 'irrlicht', from: 19, to: 24 },
      { id: 'wicht_schamane', from: 51, to: 55 }, { id: 'grauzahn', from: 72, to: 78 },
    ],
    modules: { land: './worldForest.js', things: './worldThings2.js', fx: './effectsForest.js', village: false },
    voices: ['wald', 'stimme'], films: [2], rest: { grauzahn: 77 }, scenes: { rudel: { step: 66, at: [174, 372] } },
    places: { start: 0, gespaltene: 5, krumme: 15, senke: 20, teich: 24, koehlerplatz: 40, wegstein: 55, wurzeltor: 64, schlucht: 66, schluchtmitte: 66, schluchtende: 69, mondlichtung: 75, exit: 84 },
    story: (env) => (env.preset === 'moonlit' ? 'moon' : env.preset === 'dawn' ? 'dawn' : env.saturation === 0.45 ? 'voice' : env.ambientIntensity === 1.6 ? 'camp' : null),
    view: { at: [178, 40], yaw: 3.0, eye: [2.2, 1.1, -2.65], look: [-2.45, 0.95, 0.75], sway: 0.28, speed: 0.10, fov: 38 },
    end: { title: 'Der Wald schweigt', text: (hero) => `${hero} und Milo treten zwischen den letzten Bäumen hinaus. Vor ihnen liegt im Morgennebel das Moor.` },
  },
  {
    id: 'ch03', name: 'Kapitel 3', title: 'Die Sümpfe von Moorwacht', place: 'Das Moor', loading: 'Das Moor und seine Bewohner werden geladen …', weather: ['mist', 0.8],
    parts: [
      { id: 'ranger', from: 0, to: 88 }, { id: 'moorkriecher', from: 4, to: 70 }, { id: 'irrlicht', from: 4, to: 70 }, { id: 'wicht_schamane', from: 16, to: 17, ahead: 9 }, { id: 'wicht', from: 16, to: 17, ahead: 9 },
      { id: 'schrat', from: 39, to: 42 }, { id: 'moormutter', from: 66, to: 73 },
    ],
    modules: { land: './worldMarsh.js', things: './worldThings3.js', fx: ['./effectsForest.js', './effectsMarsh.js'] },
    voices: [], films: [10, 24], rest: { moormutter: 73 },
    places: { start: 0, torfstich: 3, faehrhaus: 13, dachspitze: 28, damm: 41, weidenhuegel: 52, schleuse: 59, turmufer: 67, zuendschale: 74, exit: 82, kahlinsel: 5, notfeuerinsel: 13 },
    story: (env) => { const d = env.fogDensity; if (d === undefined) return null; const thick = Math.min(1, Math.max(0, (d - 0.004) / 0.018)); return { fogDensity: Math.max(0.0042, d * 0.92), mist: 0.45 + 0.75 * thick, skyHaze: 0.75 + 0.95 * thick }; },          // the script opens and closes the fog; everything else is the light of the place
    view: { at: [199, 28], yaw: 3.0, eye: [2.2, 1.1, -2.65], look: [-2.45, 0.95, 0.75], sway: 0.28, speed: 0.10, fov: 38 },
    end: { title: 'Der Turm von Moorwacht brennt', text: (hero) => `${hero} und Milo steigen aus dem Moor hinauf. Vor ihnen liegt die Heide, und die alte Zollstraße.` },
  },
  {
    id: 'ch04', name: 'Kapitel 4', title: 'Der Räuberpass', place: 'Der Räuberpass', loading: 'Die Heide und ihre Leute werden geladen …', weather: ['none', 0],
    parts: [
      { id: 'raeuber', from: 0, to: 85 }, { id: 'raeuber_schuetze', from: 0, to: 85 }, { id: 'villager_f', from: 0, to: 77 }, { id: 'ranger_m', from: 0, to: 36 }, { id: 'raeuber_schlaeger', from: 10, to: 70 },
      { id: 'fahlwolf', from: 38, to: 92 }, { id: 'villager_elder', from: 48, to: 77 }, { id: 'prisoner', from: 48, to: 77 }, { id: 'villager_m', from: 48, to: 77 }, { id: 'varga', from: 65, to: 92 },
    ],
    modules: { land: './worldHeath.js', things: './worldThings4.js', fx: ['./effectsForest.js', './effectsHeath.js'] },
    voices: [], films: [0, 121], scenes: { fahle: { step: 41, at: [231.4, 335] } },
    places: { start: 0, karren: 5, zollhaus: 12, terrasse: 27, steinkreis: 41, aussicht: 46, lager: 55, hof: 69, zolltor: 86, schrein: 101, exit: 122, schmuggler: 9, zollstein: 45, kinderhuette: 65 },
    story: (env) => ({ dusk: 'dusk4', overcast: 'court', storm: 'storm', night: 'night', dawn: 'dawn' })[env.exposure === undefined && env.preset === 'overcast' ? '' : env.preset] ?? null,
    view: { at: [188, 46], yaw: 3.0, eye: [2.2, 1.1, -2.65], look: [-2.45, 0.95, 0.75], sway: 0.28, speed: 0.10, fov: 38 },
    end: { title: 'Der Pass liegt hinter euch', text: (hero) => `${hero} und Milo steigen vom Pass hinab. Im Berg vor ihnen wartet Tiefenhall, und kein Licht brennt darin.` },
  },
  {
    id: 'ch05', name: 'Kapitel 5', title: 'Tiefenhall', place: 'Tiefenhall', loading: 'Der Berg und seine Bewohner werden geladen …', weather: ['none', 0],
    parts: [
      { id: 'russling', from: 6, to: 96 }, { id: 'wicht', from: 17, to: 79 }, { id: 'steinling', from: 22, to: 28 }, { id: 'dwarf_smith', from: 55, to: 999 },
      { id: 'aschenschuetze', from: 76, to: 96 }, { id: 'schlackenwaechter', from: 86, to: 95 },
    ],
    modules: { land: './worldMine.js', things: './worldThings5.js', fx: './effectsMine.js', village: false },
    voices: [], films: [0, 48], rest: { schlackenwaechter: 95 },
    places: { start: 0, weiche: 8, wagen: 11, gleisende: 21, schmelze: 23, tor: 26, kaue: 48, kaueSued: 53, kammer: 64, schacht: 79, sperre: 85, halle: 90, esse: 96, exit: 118, grotte: 9, nische: 81 },
    story: (env) => (env.ambientIntensity === 0.34 ? 'flucht' : null),          // only the flight through the dark; everything else is the light of the place (WAY2, WAYLIT in worldMine.js)
    view: { at: [150, 50], yaw: 3.0, eye: [2.2, 1.1, -2.65], look: [-2.45, 0.95, 0.75], sway: 0.28, speed: 0.10, fov: 38 },
    end: { title: 'Die Große Esse brennt', text: (hero) => `${hero} und Milo treten aus dem Nordstollen. Oben heult der Wind um den Sturmgrat.` },
  },
];
const OPEN = 5;                                              // how many of them players get; publish.mjs --chapters n sets it in the copy
export const CHAPTERS = ALL.slice(0, OPEN);
/** Files a chapter brings along: { land, things, fx } (or undefined) and whether the village's models are needed. */
export const modulesOf = (id) => ({ village: true, ...CHAPTERS.find((c) => c.id === id)?.modules });
let current = 0;
export const setCurrent = (i) => { current = CHAPTERS[i] ? i : 0; return CHAPTERS[current]; };
export const chapterInfo = (which = current) => (typeof which === 'number' ? CHAPTERS[which] : CHAPTERS.find((c) => c.id === which)) ?? CHAPTERS[0];
export const currentIndex = () => current;
