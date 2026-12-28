// What belongs to one chapter and not to the page: who is needed when, where the tools find places, how the light of the story is
// called, what is said on the title and after the end. The story itself stays in src/story/chapters. Index = index of the story.
//   CHAPTERS[i] · chapterInfo(id | index | nothing: the one that is played) · setCurrent(i)
// parts: { id, from, to }   steps of the script between which this body can be seen, in the order of loading
// voices: people of the story who are only heard   story(env): name of the light (world.js, MOODS) the script asks for, or null: that of the place
// scenes: cutscenes that a place on the way sets off, for the tools: { step, at }
// rest: { who: step }   a fallen one who lies there with quiet eyes until this step of the script is over, instead of crumbling at once
// firstViews: views of the land that open the first film, { from, look } like in shots.js, drawn once behind the curtain
export const CHAPTERS = [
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
    voices: ['wald', 'stimme'], films: [2], rest: { grauzahn: 77 }, scenes: { rudel: { step: 66, at: [174, 372] } },
    places: { start: 0, gespaltene: 5, krumme: 15, senke: 20, teich: 24, koehlerplatz: 40, wegstein: 55, wurzeltor: 64, schlucht: 66, schluchtmitte: 66, schluchtende: 69, mondlichtung: 75, exit: 84 },
    story: (env) => (env.preset === 'moonlit' ? 'moon' : env.preset === 'dawn' ? 'dawn' : env.saturation === 0.45 ? 'voice' : env.ambientIntensity === 1.6 ? 'camp' : null),
    view: { at: [178, 40], yaw: 3.0, eye: [2.2, 1.1, -2.65], look: [-2.45, 0.95, 0.75], sway: 0.28, speed: 0.10, fov: 38 },
    end: { title: 'Der Wald schweigt', text: (hero) => `${hero} und Milo treten zwischen den letzten Bäumen hinaus. Vor ihnen liegt im Morgennebel das Moor.` },
  },
];
let current = 0;
export const setCurrent = (i) => { current = CHAPTERS[i] ? i : 0; return CHAPTERS[current]; };
export const chapterInfo = (which = current) => (typeof which === 'number' ? CHAPTERS[which] : CHAPTERS.find((c) => c.id === which)) ?? CHAPTERS[0];
export const currentIndex = () => current;
