// What the comparison page (main.js) and the realistic chapter (game.js) have in common: the engine systems of the game in
// the order of src/main.js, small helpers for text and waiting, and the reflections of an evening sky.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { isTouchFirst } from '../../src/core/stage.js';
import { createSave } from '../../src/core/save.js';
import { createGame } from '../../src/core/game.js';
import { createInput } from '../../src/core/input.js';
import { createCameraController } from '../../src/core/camera.js';
import { createRenderer } from '../../src/render/renderer.js';
import { createSky } from '../../src/render/sky.js';
import { createWeather } from '../../src/render/weather.js';
import { createFx } from '../../src/render/particles.js';
import { createAudio } from '../../src/audio/audio.js';
import { createUI } from '../../src/ui/ui.js';
import { createTouchControls } from '../../src/ui/touch.js';
import { createCombat } from '../../src/combat/combat.js';
import { createProgression } from '../../src/combat/progression.js';
import { CLASSES } from '../../src/combat/classes.js';
import { ABILITIES } from '../../src/combat/abilities.js';
import { ITEMS, MOD_LABELS } from '../../src/combat/items.js';
import { createProjectiles } from '../../src/entities/projectiles.js';
import { registerCreatures } from '../../src/entities/creatures.js';
import { ENEMY_TYPES } from '../../src/entities/enemyTypes.js';
import { BOSSES } from '../../src/entities/bosses.js';
import { createScript } from '../../src/story/script.js';
import { loadedBytes, onLoadProgress, setTextureLimit } from './glb.js';
import { canSqueeze } from './squeeze.js';
import { BODIES } from './realCharacter.js';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Bytes as German megabytes: "12,3". */
export const mb = (bytes) => (bytes / 1e6).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Before anything is loaded: smaller pictures for phones, characters from a test folder (`assets`). */
export function prepareFiles({ quality = null, assets = null } = {}) {
  if (assets) for (const def of Object.values(BODIES)) def.file = `${assets}/${def.file.split('/').pop()}`;
  // Phones and tablets: 1024 pixels are enough for everything but the heroes' skin; the weakest get 1024 there, too.
  const memory = navigator.deviceMemory ?? 8;
  if (isTouchFirst() || quality === 'low' || memory <= 4) setTextureLimit(1024, memory <= 3 || quality === 'low' ? 1024 : 2048, isTouchFirst() && !canSqueeze() ? 512 : 1024);        // relief in 512 where pictures cannot be packed (squeeze.js)
}

/**
 * Make every system of the game and put it into G; nothing runs yet.
 * @param {{namespace:string, onSave?:() => void, tune?:() => void}} o `onSave` runs once the save exists and before it reads,
 *   `tune` once the settings are known and before the renderer starts
 */
export function createEngine({ namespace, onSave, tune }) {
  const uiRoot = document.getElementById('ui'), canvas = document.getElementById('game');
  G.save = createSave({ namespace });
  onSave?.();
  G.save.init({ toast: (text) => G.ui?.toast?.(text, { icon: 'checkpoint', dur: 7 }) });
  tune?.();
  G.renderer = createRenderer();
  G.renderer.init(canvas);
  G.sky = createSky(); G.weather = createWeather(); G.fx = createFx();
  G.input = createInput(canvas);
  G.cam = createCameraController();
  G.audio = createAudio(); G.audio.init();
  G.classes = CLASSES; G.abilities = ABILITIES; G.items = ITEMS; G.modLabels = MOD_LABELS; G.enemyTypes = ENEMY_TYPES; G.bosses = BOSSES;
  G.combat = createCombat(); G.projectiles = createProjectiles(); G.progression = createProgression();
  registerCreatures();
  G.script = createScript();
  G.ui = createUI(uiRoot); G.ui.init();
  G.touch = createTouchControls(uiRoot, { abilities: ABILITIES });
  G.game = createGame();
}

/** Tell `show(share, detail)` how much of the running downloads has arrived until `job` is over. @returns {() => void} stop */
export function watchDownload(job, show) {
  let done = false, shown = 0;
  Promise.resolve(job).catch(() => {}).finally(() => { done = true; });
  return onLoadProgress(() => {
    if (done || performance.now() - shown < 80) return;
    shown = performance.now();
    const { loaded, total } = loadedBytes();
    show(total ? loaded / total : 0, total ? `${mb(loaded)} von ${mb(total)} MB` : `${mb(loaded)} MB`);
  });
}

let reflections = null;
/** Reflections of the evening sky for metal, eyes and leather, when the world brings no environment of its own. */
export function skyEnvironment() {
  if (reflections) return reflections.texture;
  const s = G.sky.state, scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
    uniforms: { uTop: { value: s.skyTop }, uHor: { value: s.skyHorizon }, uGround: { value: s.ambientGround }, uSun: { value: s.sunColor }, uDir: { value: s.sunDir } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uTop, uHor, uGround, uSun, uDir;
      void main() { vec3 d = normalize(vD); float sun = max(dot(d, normalize(uDir)), 0.0);
        vec3 c = mix(uHor * (0.35 + 0.65 * pow(sun, 2.0)), uTop, smoothstep(0.0, 0.5, d.y));
        c = mix(c, uGround * 0.25, smoothstep(0.02, -0.12, d.y));
        gl_FragColor = vec4(c + uSun * (pow(sun, 60.0) * 5.0 + pow(sun, 8.0) * 0.5), 1.0); }` });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), mat));
  const pmrem = new THREE.PMREMGenerator(G.renderer.three);
  reflections = pmrem.fromScene(scene, 0.02);
  pmrem.dispose(); mat.dispose();
  return reflections.texture;
}
