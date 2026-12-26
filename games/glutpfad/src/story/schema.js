// Registry of every id that crosses module boundaries. Pure data, no imports.
// Chapters, the validator and all engine modules agree on these names.

export const CLASS_IDS = ['elf', 'dwarf', 'human'];
export const HERO_NAMES = { elf: 'Sylwen', dwarf: 'Hilka', human: 'Kael' };
export const DIFFICULTIES = ['story', 'normal', 'hard'];

export const ACTIONS = ['attack', 'dodge', 'block', 'ability1', 'ability2', 'ability3', 'ember', 'potion',
  'interact', 'command', 'target', 'pause', 'skip'];

export const DAMAGE_KINDS = ['phys', 'fire', 'frost', 'nature', 'shadow', 'light'];
export const STATUSES = ['burn', 'slow', 'root', 'stun', 'bleed', 'weaken', 'haste', 'shield', 'regen', 'frozen', 'marked'];

export const BIOMES = ['meadow', 'forest', 'marsh', 'highland', 'mine', 'mountain', 'ruins', 'grove', 'waste', 'citadel'];
export const ENV_PRESETS = ['dusk', 'night', 'moonlit', 'fogday', 'overcast', 'cave', 'storm', 'twilight', 'blizzard', 'gloom', 'dawn', 'sunrise'];
export const WEATHER = ['none', 'ash', 'rain', 'snow', 'blizzard', 'fireflies', 'mist', 'embers', 'leaves', 'spores'];
export const SURFACES = ['grass', 'stone', 'snow', 'water', 'mud', 'wood'];

export const BEAT_TYPES = ['title', 'say', 'cutscene', 'goto', 'fight', 'defend', 'survive', 'collect', 'interact', 'puzzle',
  'escort', 'flee', 'boss', 'choice', 'give', 'npc', 'thing', 'npcMove', 'object', 'env', 'weather', 'music', 'sfx', 'milo',
  'teleport', 'fade', 'wait', 'flag', 'if', 'checkpoint', 'end', 'hint', 'ember'];
/** What a control hint can point at: every input action plus walking and turning the camera. */
export const HINT_ACTIONS = [...ACTIONS, 'move', 'look'];
export const MILO_TASKS = ['ignite', 'unlock', 'read', 'pray', 'repair'];
export const MILO_MODES = ['follow', 'stay', 'hide'];
export const FLEE_HAZARDS = ['avalanche', 'collapse', 'flood', 'darkness'];
export const PICKUP_KINDS = ['harz', 'glutmoos', 'runenstein', 'mondblüte', 'schlüssel', 'vorrat', 'erzbrocken', 'schriftrolle', 'frostkern', 'sternsplitter'];

// Interactive object types (have an id + state) and plain prop types.
export const OBJECT_TYPES = ['beacon', 'gate', 'bridge', 'chest', 'lever', 'brazier', 'shrine', 'lorestone', 'barricade',
  'campfire', 'pickup', 'cart', 'door'];
export const SCATTER_TYPES = ['forest', 'bushes', 'reeds', 'grassfield', 'flowers', 'mushrooms', 'rocks', 'boulders', 'crystals',
  'stalagmites', 'deadwood', 'snowdrifts', 'icespikes', 'rubble', 'graves', 'stumps'];          // {type, at, r, density, species?}
export const TREE_SPECIES = ['oak', 'pine', 'birch', 'dead', 'willow', 'silverleaf', 'frostpine'];
export const SINGLE_PROPS = ['tree', 'rock', 'house', 'hut', 'barn', 'well', 'windmill', 'haystack', 'market_stall', 'signpost',
  'lantern_post', 'torch', 'banner', 'tent', 'crate', 'barrel', 'boat', 'dock', 'watchtower', 'tower', 'statue', 'obelisk',
  'altar', 'throne', 'ruin_wall', 'ruin_arch', 'ruin_pillar', 'ruin_tower', 'pillar', 'forge', 'anvil', 'mine_support',
  'mine_cart', 'elven_tree', 'elven_platform', 'moonwell', 'stairs', 'ice_pillar', 'bonepile', 'cage'];   // {type, at, rot?, scale?, variant?}
export const LINE_PROPS = ['fence', 'wall', 'palisade', 'citadel_wall', 'ice_wall', 'rail', 'rope_bridge', 'cliff'];  // {type, from, to, height?}
export const PROP_TYPES = [...OBJECT_TYPES, ...SCATTER_TYPES, ...SINGLE_PROPS, ...LINE_PROPS];

// Enemy type ids → see entities/enemyTypes.js for stats. (name in German, archetype)
export const ENEMY_IDS = [
  'wicht',            // Fahlwicht – swarm
  'wicht_speer',      // Speerwicht – archer (thrown spears)
  'wicht_schamane',   // Wichtschamane – caster
  'fahlwolf',         // Fahlwolf – lunger
  'moorkriecher',     // Moorkriecher – lunger (marsh)
  'schrat',           // Moorschrat – brute
  'irrlicht',         // Irrlicht – exploder
  'raeuber',          // Wegelagerer – soldier
  'raeuber_schuetze', // Armbrustschütze – archer
  'raeuber_schlaeger',// Schläger – brute
  'russling',         // Rußling – swarm (fire)
  'steinling',        // Steinling – brute (small golem)
  'harpyie',          // Sturmharpyie – flyer
  'frostgaenger',     // Frostgänger – soldier (frost, slows)
  'eisbrut',          // Eisbrut – swarm (frost)
  'aschenritter',     // Aschenritter – knight
  'aschenschuetze',   // Aschenschütze – archer
  'aschenmagier',     // Aschenmagier – caster
  'schattenalb',      // Schattenalb – stalker
  'daemmergarde',     // Dämmergarde – knight (elite)
];
export const BOSS_IDS = [
  'haeuptling',     // ch1  Knochenknacker, Häuptling der Fahlwichte (mini boss)
  'grauzahn',       // ch2  Grauzahn, der Rudelvater (alpha wolf)
  'moormutter',     // ch3  Die Moormutter
  'varga',          // ch4  Hauptfrau Varga Rotdorn
  'schlackenwaechter', // ch5 Der Schlackenwächter (forge golem)
  'kreischwind',    // ch6  Kreischwind, Königin der Sturmharpyien
  'aschenvogt',     // ch7  Der Aschenvogt von Aldenthal
  'nachtweberin',   // ch8  Die Nachtweberin
  'frostkoloss',    // ch9  Der Frostkoloss
  'vhar',           // ch10 Vhar, der Dämmerfürst (multi-phase finale)
];
// Visual model ids (buildCharacter). Heroes + halfling + every enemy/boss id + NPC models.
export const NPC_MODELS = ['villager_m', 'villager_f', 'villager_elder', 'villager_eldress', 'merchant', 'ranger', 'elf_guard', 'elf_sage',
  'dwarf_smith', 'dwarf_guard', 'prisoner', 'ghost'];
/** Models a chapter may give to its npcs: the NPC models plus foes who appear as people in the story. */
export const STORY_MODELS = [...NPC_MODELS, 'varga', 'raeuber', 'raeuber_schuetze', 'raeuber_schlaeger', 'vhar'];
/** Bosses can speak in any chapter line (`who: 'vhar'`), present or not; an npc with the same id takes precedence. */
export const BOSS_SPEAKERS = { haeuptling: 'Knochenknacker', grauzahn: 'Grauzahn', moormutter: 'Die Moormutter', varga: 'Varga',
  schlackenwaechter: 'Der Schlackenwächter', kreischwind: 'Kreischwind', aschenvogt: 'Der Aschenvogt', nachtweberin: 'Die Nachtweberin',
  frostkoloss: 'Der Frostkoloss', vhar: 'Vhar' };
export const MODELS = ['elf', 'dwarf', 'human', 'halfling', ...ENEMY_IDS, ...BOSS_IDS, ...NPC_MODELS];

export const HUMANOID_CLIPS = ['idle', 'walk', 'run', 'attack1', 'attack2', 'attack3', 'heavy', 'block', 'blockhit', 'dodge', 'hit',
  'stagger', 'death', 'cast', 'bow_draw', 'bow_hold', 'bow_release', 'throw', 'interact', 'cheer', 'crouch', 'crouch_walk',
  'carry', 'down', 'revive', 'taunt'];

/** Clips an npc may rest in (`pose`) and small things of the `thing` beat (src/world/things.js). */
export const NPC_POSES = ['sit', 'kneel', 'crouch', 'talk'];
export const THINGS = ['hat', 'spoon', 'pot', 'bowl', 'embers'];
export const THING_SOCKETS = ['head', 'handR'];

export const FX_TYPES = ['sparks', 'dust', 'hit', 'fire', 'ember', 'smoke', 'magic_nature', 'magic_rune', 'magic_arcane', 'lightning',
  'frost', 'shadow', 'light', 'heal', 'leaves', 'splash', 'snow_puff', 'rock_debris', 'feathers', 'ash_puff', 'pickup', 'levelup'];

export const SFX = ['swing', 'swing_heavy', 'hit_flesh', 'hit_metal', 'hit_stone', 'block', 'parry', 'bow_draw', 'bow_release', 'arrow_hit',
  'throw', 'spell_cast', 'spell_fire', 'spell_nature', 'spell_rune', 'spell_lightning', 'spell_frost', 'spell_shadow', 'explosion',
  'step_grass', 'step_stone', 'step_snow', 'step_water', 'step_wood', 'dodge', 'hurt', 'hurt_milo', 'death_small', 'death_big',
  'wolf_growl', 'howl', 'wicht_screech', 'harpy_cry', 'golem_stomp', 'brute_roar', 'boss_roar', 'ghost_wail',
  'ui_click', 'ui_confirm', 'ui_back', 'ui_open', 'pickup', 'gold', 'potion', 'levelup', 'beacon_ignite', 'ember_burst', 'heal',
  'chest_open', 'gate', 'lever', 'bridge', 'thunder', 'avalanche', 'checkpoint', 'objective', 'fail', 'victory', 'revive', 'milo_down',
  'puzzle_ok', 'puzzle_wrong', 'wind_gust'];
export const MUSIC = ['title', 'village', 'forest', 'marsh', 'highland', 'mine', 'mountain', 'ruins', 'grove', 'waste', 'citadel',
  'boss', 'finale', 'camp', 'credits', 'sorrow', 'hope', 'none'];
export const AMBIENCE = ['none', 'wind', 'forest_night', 'marsh', 'cave', 'storm', 'ruins', 'grove', 'blizzard', 'fire'];
