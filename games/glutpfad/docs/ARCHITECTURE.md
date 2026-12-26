# Glutpfad – Die letzte Flamme · Architecture contract

Original 3D fantasy action-adventure for the browser. **Everything in this world is original** (own names,
characters, creatures, places, plot, music, look). Never use names, characters, places, creatures, quotes, plot
beats or designs from existing books, films or games. Generic fantasy folk (elves, dwarves, humans, halflings) are fine.

> **Resume note for module authors:** an earlier run of the module tasks was interrupted. If files you own already
> exist with real content (not a "PLACEHOLDER"), they are your own earlier work: read them, keep what is good,
> complete what is missing, then test. Do not rewrite from scratch. Harness pages and dev scripts with your prefix
> under `dev/` and `tools/dev-*` are yours too.

- Target: **smartphones and tablets held sideways** (touch; the page itself may stay upright, see §3a), also playable with keyboard + mouse.
- Look: dark, cinematic (filmic tonemapping, fog, soft shadows, bloom, grading) — within a mobile GPU budget.
- Length: 10 chapters × ~12 minutes ≈ 2 hours.
- In-game language: **German** (all player-facing text). Code, comments, identifiers: English.
- No build step. Plain ES modules, served as static files. No external network requests at runtime. No binary assets:
  all geometry, textures, music and sound are generated in code.

## 0. Premise (canon — keep consistent)

The land of **Aldermark** suffers *das Verlöschen*: every fire dies, the sun pales, and from the cold dusk come the
**Fahlen** (pale creatures of the long dusk). **Milo Distelkamm**, a halfling lamp-warden's apprentice from the village
Distelgrund, carries the last living hearth-ember, **die Herdglut**, in a small brass lantern. Only he can carry it
(it burns everyone else). He must rekindle the old **Wachfeuer** (beacon fires) across Aldermark and finally the
**Morgenfeuer** on top of the Dämmerfeste, seat of **Vhar, der Dämmerfürst**, who wants the dusk to last forever.
The player is Milo's protector, chosen at the start:

| classId | Name | Folk | Role |
|---|---|---|---|
| `elf` | **Sylwen Nachtlaub** | Elfin, Waldläuferin | bow (ranged, charged shots), nature magic, very mobile |
| `dwarf` | **Hilka Erzhand** | Zwergin, Runenkriegerin | axe + shield (melee tank, strong block), rune magic |
| `human` | **Kael Rabenmark** | Mensch, Klingenmagier | sword (balanced melee combos), fire/lightning magic |

Milo is AI-controlled, weak, must survive. If he is downed the player has limited time to revive him.
Chapters: 1 Distelgrund (village, dusk) · 2 Flüsterwald (forest, night) · 3 Moorwacht (marsh, fog) ·
4 Räuberpass (highland) · 5 Tiefenhall (dwarven mine) · 6 Sturmgrat (mountain storm) · 7 Aldenthal (ruined city) ·
8 Glockenhain (elven grove siege) · 9 Die Fahle Öde (frost waste) · 10 Dämmerfeste (citadel, finale, sunrise).

## 1. Files and ownership

```
index.html            shell page (#stage with canvas, #ui root and loading screen), loads core/stage.js, then main.js          [core]
styles.css            all CSS                                                             [ui]
vendor/three.min.js   three.js r188 ESM (do not edit)
src/three.js          `export * from '../vendor/three.min.js'` — ALWAYS import three via this file
src/core/ctx.js       shared context object G (do not add imports to it)                  [fixed]
src/core/events.js    event bus                                                            [fixed]
src/story/schema.js   registry of ids (beats, props, enemies, sfx, music, fx …)            [fixed, extend only via integrator]
src/core/game.js      Game: boot, state machine, main loop, chapter load/unload, fail/retry/complete [core]
src/core/config.js    tunables, quality tiers                                              [core]
src/core/save.js      profile/settings persistence                                         [core]
src/core/util.js      math helpers, seeded rng, value noise/fbm                            [core]
src/core/input.js     unified input (keyboard, mouse, touch, gamepad optional)             [input]
src/core/camera.js    third-person camera controller + cinematic camera                    [input]
src/ui/touch.js       on-screen touch controls                                             [input]
src/render/renderer.js, postfx.js, sky.js, weather.js, particles.js, materials.js, sight.js [render]
src/render/adaptive.js  automatic quality (pure logic, no WebGL); warmup.js  models and shaders prepared while loading   [render]
src/render/contact.js, scatter.js, halo.js, portraits.js   contact shadows, ground litter, lantern halo, hero portraits   [render]
src/world/terrain.js, level.js, collision.js, nav.js, water.js                             [world]
src/world/props.js (+ src/world/props/*.js)   prop/structure builders, instancing          [props]
src/entities/rig.js, anim.js, characters.js, weapons.js                                    [rig]
src/entities/creatures.js (+ creatures/*.js)  enemy/boss/NPC visuals                        [creatures]
src/entities/actor.js, player.js, projectiles.js                                           [combat]
src/combat/combat.js, abilities.js, classes.js, items.js, progression.js, status.js       [combat]
src/entities/enemy.js, enemyTypes.js, halfling.js, bosses.js, npc.js                       [ai]
src/story/script.js (+ beats/*.js), converse.js, chapters/index.js, chapters/chNN.js                    [story] / chapter authors
src/ui/ui.js, hud.js, menus.js, dialogue.js, markers.js                                    [ui]
src/audio/audio.js, music.js, sfx.js                                                       [audio]
src/debug/debug.js    test hooks + autopilot bot (window.__glut)                           [core]
tools/serve.mjs       static server: `node tools/serve.mjs <port>`
tools/*.mjs           validate, screenshot, autoplay scripts
dev/*.html            per-module harness pages (free for every agent, prefix with your module name)
```

Rules: edit only files you own. Never commit to git. If you need something from another module that this contract
does not give you, code against the contract as written, add a small local fallback, and report the gap in your
final answer. Every module must be importable without side effects (no work at import time besides definitions).
Guard optional systems: `G.audio?.playSfx(...)`, `G.fx?.burst(...)`, `G.ui?.toast(...)`.

## 2. Conventions

- World: Y up, ground in the XZ plane, units = metres, angles = radians. `yaw` 0 faces +Z, positive yaw turns toward +X
  (`dir = (sin yaw, 0, cos yaw)`). Level coordinates are positive: `0..size[0]` in X, `0..size[1]` in Z.
- Time in seconds. `update(dt)` everywhere, dt already clamped (≤ 0.05) and multiplied by `G.timeScale`.
- Factions: `'hero'` (player, Milo, allied NPCs), `'enemy'`, `'neutral'`.
- No per-frame allocations in hot paths (reuse vectors). Pool particles/projectiles.
- Mobile budget: ≤ 150 draw calls, ≤ 350k triangles on screen, ≤ 4 dynamic point lights + 1 shadow-casting sun
  (+ 1 shadowless fill light owned by the sky, see §7), `update()` ≤ 4 ms. Check with `node tools/perf.mjs`.
  Point lights per tier: Milo's lantern 1 · fire pool (props) low 1 / medium 2 / high 2 · effect pool (`G.fx.light`)
  low 1 / medium 1 / high 2 · the travelling projectile light exists on `high` only → 3 / 4 / 6.
  Use `InstancedMesh` for vegetation/rocks, merge static geometry, share materials.
- Texts shown to the player are German with real umlauts (ä ö ü ß).

## 3. Shared context `G` (src/core/ctx.js)

```js
import { G } from '../core/ctx.js';
G.events            // bus: on(name, fn) -> off fn, once, emit(name, payload)
G.renderer G.scene G.camera(THREE.PerspectiveCamera) G.cam G.input G.audio G.ui G.fx G.sky G.weather
G.save G.script G.combat G.projectiles G.debug G.game
G.level G.chapter              // current Level and chapter definition
G.player G.halfling            // Actors
G.actors[] G.enemies[] G.npcs[]   // live actor lists (maintained by game.js: addActor/removeActor)
G.state  // 'boot'|'title'|'playing'|'dialogue'|'cutscene'|'paused'|'menu'|'dead'|'chapterEnd'
G.time G.dt G.timeScale G.profile G.settings G.flags
```
Simulation (actors, AI, projectiles, script timers) advances only in `playing` and `cutscene`; in `dialogue` the world
is frozen but rendering, particles and camera continue.

### Events (payloads are plain objects)
`chapter:loaded {chapter}` · `chapter:start` · `chapter:complete {stats}` · `chapter:failed {reason}` ·
`state:changed {from,to}` · `actor:spawned {actor}` · `actor:damaged {target,source,amount,kind,crit,blocked}` ·
`actor:died {actor,killer}` · `actor:healed {target,amount}` · `player:levelup {level}` · `player:xp {amount}` ·
`halfling:downed` · `halfling:revived` · `halfling:channel {task,progress}` · `objective:changed {text,detail,progress}` ·
`combat:start` · `combat:end` · `boss:start {actor,name}` · `boss:phase {actor,phase}` · `boss:end {actor}` ·
`item:picked {item}` · `checkpoint {id}` · `settings:changed {settings}` · `quality:changed {tier}` · `ember:changed {value}` ·
`graphics:lost` · `graphics:restored` (WebGL context).

## 3a. Stage (core/stage.js): the picture may lie turned on the page

The game is always drawn in landscape, inside `#stage` (canvas, `#ui`, loading screen). When the page of a touch device is
higher than wide (rotation lock, an app that only shows portrait, tablets too) the whole stage is turned clockwise by 90°
(picture left = page top) and the player holds the device sideways. There is no blocking screen; a small upright note
(ui/turnnote.js, `settings.seenTurnNote`) explains it once on the title. When the page itself turns, the stage lies straight
again without a pause or reload; held fingers are let go. Frames too small for the UI get the smallest supported size, scaled down.
```js
stage.turned  stage.w  stage.h  stage.scale  stage.insets {t,r,b,l}  stage.narrow      // read-only, in stage pixels
toStage(clientX, clientY, out?) -> {x,y}   stageRect(node) -> {left,top,right,bottom,width,height}   onStageChange(fn) -> off
isTouchFirst()                             // finger as main pointer; ?touch=1|0 overrides it
```
Rules: pointer coordinates and `getBoundingClientRect()` are page pixels, pass them through `toStage`/`stageRect`; layout sizes
(`clientWidth`, `offsetTop`, …) are stage pixels already. Never use `window.innerWidth/innerHeight` for layout. In CSS
no `vw`/`vh`/`env()` and no width, height or orientation media queries inside the stage: use `cqw`/`cqh`/`cqmin`,
`@container stage (…)` and `--sl --sr --st --sb` (insets of the picture). Scrollers need `touch-action: pan-x pan-y`, because
browsers disagree on whether the axes turn with the element. On a turned stage `--sl` is at least 44 px: a host app's buttons
in the page's top right corner lie at that end of the picture.

## 4. Game flow (core/game.js → `G.game`)

```js
await G.game.boot()                    // create systems, show title
G.game.newGame(classId, difficulty)    // fresh profile, then loadChapter(0)
G.game.continueGame()                  // last checkpoint of the chapter the story has reached
G.game.playChapter(index)              // chapter selection: repeats a finished chapter, the story position is parked meanwhile
await G.game.loadChapter(index, {fromCheckpoint:boolean})   // fade, dispose old level, build level, spawn party, start script
G.game.setState(state)                 // emits state:changed
G.game.pause() / resume()              // from playing, cutscene and dialogue; resume returns to the state it came from
G.game.claimReward(path) -> boolean    // true once per checkpoint and place in the script: a retry pays nothing twice
G.game.failChapter(reason)             // state 'dead' → ui.showGameOver → retry from checkpoint
G.game.retry()                         // reload chapter from last checkpoint
G.game.completeChapter()               // stats → ui.showChapterComplete → ui.showCamp → next chapter | credits
G.game.addActor(actor) / removeActor(actor)   // maintains G.actors/G.enemies/G.npcs and scene graph (actor.group)
G.game.spawnEnemy(typeId, x, z, opts) -> Actor     // delegates to ai module createEnemy
```
Frame order: input → script → player → halfling → enemies/npcs → projectiles → combat → level → fx/weather → camera →
ui → audio → render.

Profile (persisted) and settings:
```js
profile = { version:2, saveId, classId, difficulty:'story'|'normal'|'hard', level:1, xp:0, skillPoints:0, skills:{[id]:rank},
  equipment:{weapon:id|null, armor:id|null, trinket:id|null}, inventory:[itemId], potions:2, gold:0,
  chapterIndex:0, checkpoint:null|{id, beat:int, flags:{}, potions, found:[], granted:[path]},
  completed:[storyIndex], parked:null|{chapterIndex, checkpoint, flags /* at the time of parking */},
  atCamp:bool /* the camp before chapterIndex is still ahead: continueGame opens it first */, flags:{} /* finished:true after the last chapter */, stats:{kills:0, deaths:0, playTime:0, secrets:0} }
settings = { quality:'auto'|'low'|'medium'|'high', music:0.7, sfx:0.9, camSens:1, invertY:false, lefty:false,
  damageNumbers:true, vibration:true, seenControls:false, seenTurnNote:false,
  autoTier:null /* tier 'auto' settled on, per device, never sent to the cloud */ }
```
Repeating a chapter: story flags decided differently there are carried into the parked checkpoint when the chapter is finished; when it
is left half way, the flags from the time of parking return.
Cloud: profiles of the same journey (`saveId`) are compared by `stats.playTime`, different journeys by `savedAt`; nothing is written while a
newer stored journey waits for the title.
Loop: a slow picture (up to `MAX_FRAME`) is simulated in two steps when a step is cheap; touch devices skip pictures that follow within
`MIN_FRAME_MS`; behind a menu that covers the game only every `MENU_FRAME_MS` is drawn. When the graphics context is lost the game pauses, says so
through `__glutNote` (index.html) and offers a reload after `GRAPHICS_WAIT` seconds.
Stored data always passes `sanitizeProfile`/`sanitizeSettings` (config.js) and `game.tidyProfile`: older versions are
migrated, bad values fall back to defaults, unknown items and skills are dropped, a hero without gear gets the starter set.
Turning the device never pauses the game (§3a).
`G.save.loadProfile()`, `saveProfile()`, `loadSettings()`, `saveSettings()`, `hasSave()`, `clear()`.
Storage: `localStorage` in try/catch (may be missing) **plus** the artifact `db` capability when available
(see docs in the save module task). The game must run with no storage at all.

## 5. Input (core/input.js → `G.input`)

```js
G.input.move        // {x,y}  x: strafe right +, y: forward +, length ≤ 1 (camera-relative is the player's job)
G.input.look        // {dx,dy} camera deltas this frame (radians, sensitivity applied)
G.input.pressed(a)  G.input.held(a)  G.input.released(a)   // edge/level per frame
G.input.update(dt)  G.input.endFrame()  G.input.setEnabled(bool)  G.input.isTouch
G.input.simulate(action, down)  G.input.simulateMove(x,y)    // used by tests/autopilot
```
Actions (see `ACTIONS` in schema.js): `attack` (hold ≥ 0.35 s = heavy/charged), `dodge`, `block` (hold; elf: aim),
`ability1` `ability2` `ability3`, `ember` (Milo's Glutstoß when meter full), `potion`, `interact`,
`command` (toggle Milo follow/hide), `target` (cycle lock-on), `pause`, `skip`.
Keyboard: WASD move, mouse look (pointer lock on click, drag fallback), LMB attack, RMB block, Space dodge,
Q/E/R abilities, X ember, H potion, F interact, G command, Tab target, Esc/P pause, Enter skip.
Touch (ui/touch.js): left half = floating virtual stick; right half drag = camera; buttons bottom-right in an arc:
large attack, dodge, block, three abilities with cooldown sweep, ember (glows when full), potion (count), contextual
interact button (only visible when `G.ui.interactPrompt` is set), small command + target + pause buttons on top.
`settings.lefty` mirrors the layout. All touch targets ≥ 48 stage px, multi-touch safe.

## 6. Camera (core/camera.js → `G.cam`)

```js
G.cam.update(dt)  G.cam.yaw  G.cam.pitch  G.cam.setTarget(actor)  G.cam.snapBehind()
G.cam.shake(strength, dur)  G.cam.fovKick(deg, dur)  G.cam.lockOn(actor|null)  G.cam.lockTarget
G.cam.cinematic({from:[x,y,z], lookAt:[x,y,z], to?:[x,y,z], lookAtTo?:[x,y,z], dur, ease?}) -> Promise   // moves camera, bypasses follow
G.cam.endCinematic()  G.cam.forward(out) // flat forward dir of camera
```
Follow distance ~4.6 m, shoulder offset, collision via `G.level.raycast`, terrain clearance, gentle auto-centre while
moving on touch, soft framing of the lock-on target (only the point looked at shifts toward the target; the boom stays
anchored to the hero so the hero never leaves the frame). Gently rising ground behind the hero lifts the camera
instead of shortening the boom; without room behind the hero (< 3.2 m) the camera climbs and looks down over obstacles,
and slips sideways around slim ones. Tall opponents and bosses pull it back so that head and hero stay in frame. When a
wall still squeezes the boom below 0.8 m the followed actor's `group` is hidden until the camera is free again (`cam.distance` tells the current boom length). `snapBehind()` (spawn, checkpoint,
teleport) turns to the nearest view direction with a free boom when the place straight behind the hero is blocked.

## 7. Rendering (render/* → `G.renderer`, `G.sky`, `G.weather`, `G.fx`)

```js
G.renderer.init(canvas)  .three (THREE.WebGLRenderer)  .setQuality('low'|'medium'|'high')  .quality
G.renderer.applyEnv(env, dur=0)    // fog, exposure, grading (lerps over dur)
G.renderer.render(dt)  .resize()   // owns post-processing; adaptive resolution when quality 'auto'
G.sky.applyEnv(env, dur)  G.sky.update(dt, focusPos)   // sky dome, sun/moon light + shadow frustum following focus, hemisphere light
G.weather.set(kind, intensity=1)  G.weather.update(dt, focusPos)   // WEATHER in schema.js
G.fx.burst(type, pos, opts?)       // FX_TYPES in schema.js; opts {count, scale, color, dir}
G.fx.telegraph({x,z,r, dur, shape:'circle'|'cone'|'line', yaw?, arc?, width?, length?, color?}) -> handle {cancel()}
G.fx.ring(pos, {r0,r1,dur,color})  G.fx.beam(from,to,{dur,color,width})  G.fx.light(pos,{color,intensity,dist,dur})
G.fx.trail(object3d, {color,width,life}) -> handle {stop()}   G.fx.flash(color, dur)   G.fx.update(dt)
G.fx.floatText is NOT here (damage numbers are UI).
// Telegraphs and rings wider than 9 m use a finer ground patch (4 at once); trails are smoothed between their samples.
```
`env` (chapter.env, all optional except preset):
```js
{ preset: one of ENV_PRESETS, sunDir:[x,y,z], sunColor, sunIntensity, ambientSky, ambientGround, ambientIntensity,
  fogColor, fogDensity, skyTop, skyHorizon, stars:0..1, moon:bool, exposure, grade:{tint:[r,g,b], contrast, saturation, vignette},
  weather: WEATHER id, weatherIntensity, wind:0..1,
  eclipse:0..1 /* black disc in a burning ring instead of the sun */, ridges:0..1.2 /* height of the distant mountain silhouettes, 0 = none */,
  ridgeColor }
```
Readability floor: the sky owns a shadowless directional **fill light** (`G.sky.fill`) that shines from above the
camera's shoulder. Its strength is what the environment lacks to a fixed ground illuminance (≈ 0.1 in `dusk`,
≈ 0.26 in `twilight`/`night`, 0.42 in `cave`), so the ground, the heroes and the enemies stay readable in every preset.
Chapter authors do not need to brighten dark presets by hand.

Clear view: `render/sight.js`. Props and enemies between the follow camera and the hero are dithered away in a cone (`uSight`, set per frame
in `level.prepareView`; off in cutscenes). New prop or character materials take part through `SIGHT_PARS` / `sightBody()`.
Automatic quality (`adaptive.js`): windows of 45 frames (24 when far too slow) are judged by their mean without one-off hitches (more than
2.5 × the median). It lowers the resolution first, then the tier; when less resolution does not help it tries the next tier once and returns
if that is no use either (`capped`). A setting that failed right after a raise is blocked for minutes. Touch devices never climb above
'medium', and the drawing buffer is limited in every tier (2.5 MP touch, 4.2 MP desktop).

**No shader may be built during play.** `warmup.js` runs at the end of loading: it builds every model the chapter mentions (including summons),
all projectile kinds, weather layers and boss hazards, links all shaders with `compileAsync` and draws each kind of mesh once. New effects with
own materials have to be in the scene by then (`visible = false` is enough). Never toggle `material.transparent`, `defines` or the number of
lights at runtime; characters fade with `rig.setOpacity` (dithered, same shader). Check: `tools/dev-warmup.mjs`.
Small character parts (eyes, fingers, buttons) are left out of the shadow pass, the final pass smooths edges when the tier has no multisampling.
`heroPortrait(id, opts)` (portraits.js) returns a canvas for menus; call it only while a menu is open.

Materials: `materials.js` exports shared procedural textures/materials: `getMaterial(name)` for
`'bark' 'leaf' 'pine' 'rock' 'stone_wall' 'wood' 'thatch' 'metal' 'dark_metal' 'cloth' 'leather' 'skin' 'snow' 'ice'
'moss' 'crystal' 'ember' 'water'` and `groundTextures(biome)` for terrain. Quality tiers decide shadow map size,
pixel ratio cap, bloom on/off, grass density, the point-light pools (§2) and the anisotropy of the baked textures
(low 1 / medium 2 / high 4 — the ground fills most of the screen, so this is the biggest single fill-rate lever).

Triangles: right before every frame the renderer calls `G.level.prepareView(camera)`. Scattered props are drawn only within
their range and inside the view sector (plus the cells right around the camera); trees have three levels of detail. When a frame
exceeds the goal of the tier (low 230k, medium 262k, high 600k) the ranges shrink step by step (to 45 % at most) and grow back
later, so a dense chapter costs draw distance instead of frame rate. Only the nearest characters cast shadows
(`tier.actorShadows`: low 5, medium 8, high 24; party and bosses always do).

## 8. World (world/* → `G.level`)

```js
import { buildLevel } from '../world/level.js';
const level = await buildLevel(chapterDef, {onProgress});   // adds its root to G.scene
level.size [w,d]   level.root (THREE.Group)   level.pois {name:{x,z,y}}   level.pos('poiName'|[x,z]) -> {x,y,z}
level.heightAt(x,z)   level.normalAt(x,z,out)   level.surfaceAt(x,z) -> 'grass'|'stone'|'snow'|'water'|'mud'|'wood'
level.isWalkable(x,z, radius=0.4)
level.coverAt(x,z) -> height of ground plus snowdrift (ground marks lie on it)   level.snowy   // true in snow biomes
level.resolveMove(pos /*Vector3, mutated*/, radius, dx, dz) -> void   // slides along colliders, bounds, steep slopes, deep water; sets pos.y
level.raycast(origin, dir, maxDist) -> {dist, point, normal}|null   // terrain + static colliders (coarse is fine)
level.hasLineOfSight(a, b) -> bool
level.findPath(from, to) -> [{x,z}, …] | null                        // grid A*, smoothed
level.addCollider({id?, x,z, r} | {id?, x1,z1,x2,z2, thick}) / removeCollider(id)
level.objects {id: InteractiveObject}   level.getObject(id)
level.update(dt)   level.prepareView(camera)   level.dispose()
```
`InteractiveObject` (props module): `{ id, type, group, x, z, state:{}, setState(patch), interactRadius, prompt|null, onInteract|null }`.
Types with state: `beacon {lit}`, `gate {open}`, `bridge {down}`, `chest {open}`, `lever {on}`, `brazier {lit}`,
`shrine {active}`, `lorestone {read}`, `barricade {broken}`, `campfire {lit}`, `pickup {taken}`, `cart`, `door {open}`.
`setState` animates the visual and updates colliders (open gate removes its collider).

Terrain is generated from data: a main **path** polyline through a corridor; height rises into impassable hills/cliffs
beyond the corridor so the player cannot leave the playable area; **clearings** are flattened arenas; biome decides
ground textures, vegetation scatter and palette. See §12 for the data format.

## 9. Actors (entities/actor.js, combat/*)

```js
class Actor {
  id, typeId, name, faction, isPlayer, isHalfling, isBoss
  pos:Vector3  vel:Vector3  yaw  radius  height
  hp hpMax  stamina staminaMax  alive  invulnerable
  stats { atk, def, speed, critChance, critMult, poise }     // final values after buffs
  group:THREE.Object3D   rig|null   anim|null     // visuals
  state:string           // 'idle'|'move'|'attack'|'heavy'|'block'|'dodge'|'cast'|'stagger'|'down'|'dead'|… 
  statuses               // status.js container: add(id,{dur,power,source}), has(id), update(dt)
  update(dt)   takeDamage(info) -> dealt   heal(n)   die(killer)   faceTowards(x,z,dt?)   distanceTo(actorOrPos)
  moveBy(dx,dz)          // goes through G.level.resolveMove
  dispose()
}
```
Combat API (`G.combat`, combat/combat.js):
```js
G.combat.damage(source, target, {amount, kind, knockback=0, stagger=0, crit?, canBlock=true, status?}) -> dealt
G.combat.meleeArc(source, {range, arc /*rad*/, damage, kind, knockback, stagger, maxTargets?, status?}) -> [targets]
G.combat.aoe({x,z,r, damage, kind, faction /*of the attacker*/, source, delay=0, telegraph=true, knockback, status?, shape?, yaw?, arc?})
G.combat.targetsInRange(pos, r, faction /*attacker's*/) -> [Actor]   G.combat.nearestHostile(actor, maxDist, {cone?,yaw?})
G.combat.isHostile(a, b)   G.combat.inCombat (bool)   G.combat.update(dt)
G.projectiles.spawn({kind:'arrow'|'axe'|'bolt'|'fireball'|'rock'|'spit'|'frost'|'shadow'|'light'|'thorn', from:Vector3, dir:Vector3|null,
   target?:Actor /*homing/lead*/, speed, damage, dmgKind, faction, source, gravity?, pierce?, aoe?, status?, life?})
```
Damage kinds: `phys fire frost nature shadow light`. Statuses (status.js): `burn slow root stun bleed weaken
haste shield regen frozen marked`.
Player (entities/player.js): reads `G.input`, camera-relative movement, light combo / heavy / dodge with i-frames /
block (stamina) / abilities with cooldowns / potion / interact / revive Milo (hold interact 2.5 s) / lock-on &
aim-assist for touch (soft auto-target in a cone). Exposes `player.cooldowns {ability1..3: {left,total}}`,
`player.potions`, `player.classDef`, `player.interactTarget`.
Classes (combat/classes.js): `CLASSES[classId] = {id,name,folk,title,desc,color,base:{hp,stamina,atk,def,speed},
perLevel:{…}, weapon, basic, abilities:[id,id,id], passives:[…], skillTree:[{id,name,desc,maxRank,requires?,effect}]}`.
`ABILITIES[id] = {id,name,desc,icon,cooldown,unlockLevel,…}`. Progression: `G.progression.addXp(n)`, level cap 20,
skill point per level, `spendSkill(id)`. Items (items.js): `ITEMS[id] = {id,name,desc,slot,rarity,classes?,mods:{…}}`;
`grantItem(id)`, `giveItem(id) -> {item, duplicateGold}`, `equip(id)`; `G.game.grant(reward)` returns what was really given and
`rewardLines(reward, given)` words it. `dmgPct` raises every kind of damage; class items only carry kinds their class deals.

Ember meter: `G.halfling.ember` 0..100 (fills from kills/damage near Milo). Action `ember` at 100 triggers
**Glutstoß**: large light burst around Milo (damage + stagger to Fahle, heals party, brief slow-motion).

## 10. AI (entities/enemy.js, enemyTypes.js, halfling.js, bosses.js, npc.js)

```js
import { createEnemy } from '../entities/enemy.js';
createEnemy(typeId, x, z, {level?, elite?, yaw?, aggro?:'idle'|'alert'|'hunt', group?, leash?}) -> Actor   // NOT yet added: caller uses G.game.addActor
ENEMY_TYPES[typeId] = {id,name,model /*creature builder id*/,ai /*archetype*/,scale,hp,atk,def,speed,radius,height,poise,xp,gold,
                       attacks:[{id,kind,range,windup,recover,damage,…}], loot?, boss?:bool}
createHalfling(x,z) -> Actor with: mode 'follow'|'stay'|'hide'|'task', setMode(m, pos?), startTask(task,pos,duration) -> Promise<bool>,
     cancelTask(), walkPath(points, speed) -> Promise, downed (bool), downedTimer, revive(), ember, say(text)   // barks
createBoss(bossId, x, z) -> Actor   BOSSES[bossId] = {id,name,title,typeId,phases:[{hpBelow, patterns:[…]}], intro, music}
createNpc(npcId, x, z, {name, model, yaw, wander?}) -> Actor (faction 'neutral' or 'hero', can be given simple orders)
```
Archetypes (`ai`): `swarm` (small melee packs), `lunger` (fast pounce, circle), `soldier` (melee with guard),
`archer` (keeps range, strafes), `brute` (slow, telegraphed slam / charge), `caster` (projectiles, buffs, summons),
`flyer` (hover + dive), `exploder` (floats in, bursts), `knight` (blocks, combos), `stalker` (teleport/backstab).
Enemies choose between player and Milo as targets (Milo more attractive when not hidden, never more than ~40 % of a
group on Milo). All attacks are telegraphed (animation wind-up, and ground telegraph for area attacks).
Brains get the distance between the bodies' edges, never below 0: overlapping bodies count as touching, so nobody is safe inside an enemy.
Use `G.level.findPath` when the straight line is blocked. Difficulty scales hp/damage (`story` 0.7/0.6, `normal` 1/1, `hard` 1.3/1.4).

## 11. Visuals for actors (entities/rig.js, anim.js, characters.js, creatures.js)

```js
buildCharacter(id, opts) -> { group, rig, anim, sockets:{handR,handL,back,head,lantern}, height, radius, setGlow(v), setElite(on, color?), dispose() }
   // ids: 'elf' 'dwarf' 'human' 'halfling' and every model id listed in MODELS (schema.js)
anim.play(clip, {fade=0.15, loop?, speed=1, onEnd?, restart?})   anim.current   anim.update(dt)   anim.setMoveBlend(speed01)
anim.time01  // progress of the current one-shot clip (0..1), used to time hits
```
Clips every humanoid supports: `idle walk run attack1 attack2 attack3 heavy block blockhit dodge hit stagger death
cast bow_draw bow_hold bow_release throw interact cheer crouch crouch_walk carry down revive taunt`.
Creatures support at least: `idle walk run attack1 attack2 hit death` plus what their attacks name (`special1…`).
Unknown clip names must fall back to the closest existing clip and never throw.

## 12. Chapters (story/chapters/chNN.js) — pure data, no imports

```js
export default {
  id:'ch01', index:0, title:'Asche über Distelgrund', subtitle:'Kapitel 1', recap:'…German text shown in camp…',
  enemyLevel:1, music:'village',
  env:{ preset:'dusk', weather:'ash' },
  terrain:{ size:[320,420], cell:2, seed:11, biome:'meadow',             // BIOMES in schema.js
            path:[[160,20],[150,90],[190,170],…],                        // main route polyline (x,z)
            corridor:{ width:26, wall:22, roughness:0.6 },               // half-width of walkable band, wall height
            clearings:[{at:'square', r:22},{at:[190,170], r:16}],        // flattened arenas (at: poi name or [x,z])
            branches:[ [[150,90],[110,110],[95,140]] ],                  // optional side paths (secrets)
            water:{ level:-2, pools:[{at:[x,z], r:14}] },                // optional
            relief:6 },                                                  // amplitude of rolling terrain inside corridor
  pois:{ start:[160,24], square:[150,92], … },
  props:[ {type:'house', at:[142,84], rot:0.4, variant:1}, {type:'forest', at:[100,60], r:40, density:0.7, species:'oak'},
          {type:'beacon', id:'beacon', at:'beaconHill'}, {type:'chest', id:'chest1', at:[95,140], loot:{gold:30, item:'ring_glimmer'}}, … ],
  npcs:[ {id:'elder', model:'villager_elder', name:'Älteste Henna', at:'square', yaw:1.2} ],   // same fields as the `npc` beat
  triggers:[ {id:'ambush1', at:'bridge', r:10, once:true, run:[ …beats… ]} ],     // run in parallel to the main script
  script:[ …beats… ],
}
```
Speakers in dialogue: `'milo'`, `'hero'` (the chosen protector — resolved to their name), `'narrator'`, or an npc id, or a boss id
(`'vhar'` speaks in any chapter without being present). Npc models: `STORY_MODELS` in schema.js (`varga`, `raeuber…` and `vhar` can appear as people).
Text may contain `{hero}` (protector's first name) and class-specific variants:
`{who:'hero', text:{elf:'…', dwarf:'…', human:'…', any:'…'}}`.

### Beats (`do:` …) — executed in order; each resolves when done
| do | fields | behaviour |
|---|---|---|
| `title` | – | chapter title card |
| `say` | `lines:[{who,text,dur?}]`, `mode:'box'|'bark'` (default box), `lookAt?` (default: a shot of whoever speaks, see `src/story/converse.js`; the camera only turns toward a voice it cannot show) | box: freezes world (`dialogue` state), tap to advance; bark: subtitles during play, non-blocking for the world but the beat waits unless `async:true` |
| `cutscene` | `shots:[{from,lookAt,to?,lookAtTo?,dur,say?:[lines]}]` | cinematic bars, camera shots (positions `[x,y,z]` with y relative to ground, or poi name); skipping also passes the cutscenes that follow directly |
| `goto` | `to, r=6, text, withMilo=true` | objective marker; done when player (and Milo if withMilo) are within r |
| `fight` | `text, groups:[{type,count,at,spread=5,elite?,level?}]`, `waves?:[[groups],…]`, `music?` | spawn; done when all are dead (waves: next when ≤1 left) |
| `defend` | `text, at, duration, task:'ignite'|'unlock'|'read'|'pray'|'repair', object?, label?, waves:[{t,groups}]` | Milo walks to `at` and channels; progress bar; pauses while Milo is hit/downed; done at 100 % and remaining enemies flee or die |
| `survive` | `text, duration, waves:[{t,groups}]` | timer objective |
| `collect` | `text, kind, items:[{at}], count?` | glowing pickups; done at count |
| `interact` | `text, object, prompt, set?:{…state}` | player uses object; then state patch applied |
| `puzzle` | `text, kind:'sequence', objects:[ids], order:[idx…], hint?:[lines], penalty?:[groups]` | interact in order; wrong order resets (+ optional enemy penalty) |
| `escort` | `text, path:[poi…], speed=1.7, waves?:[{atPoint,groups}]` | Milo walks the path on his own (waits when enemies are close); done at the end |
| `flee` | `text, to, r=8, time, hazard?:'avalanche'|'collapse'|'flood'|'darkness'` | timed run; fail on timeout |
| `boss` | `id, at, intro?:[lines], text` | boss bar, music, phases; done at death |
| `choice` | `prompt, options:[{text, set?:{flag:val}, run?:[beats]}]` | dialogue choice |
| `give` | `xp?, gold?, item?, potions?` | reward toast |
| `npc` | `id, model, name, at, yaw?, wander?, ally?, order?, look?, pose?, spirit?, aura?, glow?` / `remove:true, fade?` | spawn/re-place/despawn NPC. `wander`: true or metres; `ally`: true, `'soldier'` or `'archer'` fights along (default for `elf_guard`, `dwarf_guard`; never dies); `order`: `'hold'` (default), `'follow'` the hero, `'guard'` Milo; `look`: options of `buildCharacter`; `pose`: resting clip; `spirit` 0..1 see-through |
| `thing` | `id, kind, at:[x,h,z], rot?, scale?` / `id, kind?, on, socket?` / `id, remove:true` | small thing put down or carried by hero, Milo or an npc (`src/world/things.js`) |
| `npcMove` | `id, to, speed?` | NPC walks |
| `object` | `id, set:{…}` | set object state |
| `env` | `set:{…env}, dur=4` | lerp environment |
| `weather` | `kind, intensity?` | – |
| `music` | `track` | – |
| `sfx` | `name` | – |
| `milo` | `mode?:'follow'|'stay'|'hide', at?, light?:0..1.5` | set Milo mode and/or the brightness of his lantern (1 = normal) |
| `teleport` | `to, yaw? or face?` | move party (with fade); `face` = poi or position to look at on arrival, default along the way |
| `fade` | `out:boolean, dur=0.8` | – |
| `wait` | `t` | – |
| `flag` | `set:{k:v}` | profile flags |
| `if` | `flag, equals?, then:[beats], else?:[beats]` | branch |
| `checkpoint` | `id` | save point (heals party to ≥ 60 %, refills 1 potion if 0) |
| `hint` | `text:'…'` or `{touch:'…', keys:'…'}`, `action?`, `dur=8`, `wait?` | control hint card with the picture of the touch button (or its key cap) and a pulse ring on the button. `action`: any input action, `'move'` or `'look'`. Without `wait` the script goes on at once; with `wait:true` (needs `action`) it stays until the player does it, at most 20 s |
| `ember` | `value:0..100` | sets Milo's ember meter, e.g. to 100 before a hint for `ember` |
| `end` | – | chapter complete (implicit at script end) |

`G.script` API: `start(chapter, {fromCheckpoint})`, `update(dt)`, `skip()` (dialogue/cutscene), `objective {text,detail,progress}`,
`beatIndex`, `debugCompleteBeat()` (tests), `running`. Checkpoint resume = rebuild level, fast-forward all beats before
the checkpoint in *replay mode* (only `object env weather music milo ember flag npc thing teleport` take effect instantly), place the
party at the checkpoint beat's position, continue. Rewards already paid since that checkpoint are not paid again.

Notes for authors:
- `say` lines may carry `portrait` or `emotion`; both are ignored. A hint text has at most 90 characters (two lines on a phone).
- Objects make their own sound when their state changes (chest, gate, lever, bridge, beacon, brazier, shrine …): no `sfx` beat next
  to `interact`, `defend` or `object`. Changes within the first 0.5 s of a chapter are scene dressing and silent.
- A beacon that starts to burn switches the base music to `hope` until the next `music` beat; `boss` and `fight` music returns to the
  base track by itself. Ambience follows the chapter's `ambience` field, else weather, env preset and biome.
- Progress bars of `defend survive escort flee puzzle collect` appear and disappear with their beat.

## 13. UI (ui/* → `G.ui`) — HTML/CSS overlay in `#ui`

```js
G.ui.init()  G.ui.update(dt)
G.ui.showTitle() -> Promise<{action:'new'|'continue'|…}>   G.ui.showClassSelect() -> Promise<{classId,difficulty}>
G.ui.showLoading(text, progress01)  G.ui.hideLoading()
G.ui.banner(title, subtitle)  G.ui.toast(text, {icon?,dur?})  G.ui.setObjective(text, detail?, progress01?)
G.ui.dialogue(lines) -> Promise   G.ui.bark(line)   G.ui.choice(prompt, options[]) -> Promise<index>
G.ui.cinematic(on)   G.ui.fade(out:boolean, dur) -> Promise
G.ui.bossBar(actor|null, name?, title?)   G.ui.progressBar(label|null, value01?, {percent=true}?)
G.ui.hint({touch, keys, action?, dur?}|null)   G.ui.hintDone(followed)   // control hint card + ring on the touch button
G.ui.interactPrompt = string|null  (setter shows/hides the contextual button/prompt)
G.ui.damageNumber(worldPos, amount, {kind,crit,heal})   G.ui.setMarker(worldPos|null, label?)   // objective marker + off-screen arrow
G.ui.showPause()  G.ui.showGameOver(reason) -> Promise<'retry'|'title'>
G.ui.showChapterComplete(stats) -> Promise   G.ui.showCamp() -> Promise   // camp: recap, skills, equipment, merchant, continue
G.ui.showCredits() -> Promise   G.ui.showSettings()
```
HUD: hero HP + stamina (top-left), Milo HP + ember meter with portrait, objective (top-centre, small), potion count,
ability cooldowns (on the touch buttons; separate row on desktop), lock-on reticle, hit vignette, low-HP pulse,
level-up flourish, compass strip with objective direction. Style: dark parchment/brass, serif display font via system
fonts, thin gold lines, restrained. Landscape-first, safe-area aware, readable on a 6" phone (min font 12px).
The top-right 44 px of the page stay free of controls (host buttons may float there). `G.touch.highlight(action|null)` puts the ring on a
button, `G.touch.icon(action)` returns its picture. The first class selection leads to a one-screen controls overview
(`settings.seenControls`), later under Pause → Steuerung. The title offers 'Kapitelauswahl' once a chapter is finished.

## 14. Audio (audio/* → `G.audio`) — WebAudio synthesis only

```js
G.audio.init()  G.audio.unlock()   // call from first user gesture
G.audio.playSfx(name, {pos?, vol?, pitch?})      // SFX in schema.js
G.audio.setMusic(trackId, {fade=2})  G.audio.setIntensity(0..1)   // combat layer crossfade
G.audio.setAmbience(id)  G.audio.stinger(name)  G.audio.setVolumes({music, sfx})  G.audio.update(dt)  G.audio.suspend()/resume()
```
While a chapter loads, three seconds of music are scheduled ahead. After a return to the page the audio clock is checked; a dead context is
restarted, then replaced at the next tap.
Original procedural score: per track a mode/scale, tempo, instrumentation (drone/pad, plucked/bowed lead, low drums),
generative melody with motifs, combat layer. No existing melodies. Mix targets, checked by `tools/dev-core-audio.mjs`: tracks
within ±3 dB of each other, combat layer ≤ +4 dB, ambience at least 3 dB below the music, effects peak above the music and
never clip, ≤ 1 ms scheduling per 100 ms. One track and one ambience at a time; changes crossfade.

## 15. Debug/test hooks (debug/debug.js → `window.__glut`)

```js
__glut.G  __glut.ready (Promise)  __glut.start(classId, chapterIndex, {quality, difficulty, seed, god, flags, checkpoint})  __glut.step(dt, n)   // headless sim steps
__glut.god(bool)  __glut.killAll()  __glut.teleport(x,z|poi)  __glut.completeBeat()  __glut.autopilot(bool)  __glut.state()
```
`autopilot`: bot that walks to the objective marker, fights nearest enemies, interacts, revives Milo — used to
prove every chapter can be finished. URL params: `?debug=1&class=elf&chapter=3&quality=low&autopilot=1&mute=1`.
`flags` are profile flags from earlier chapters, `checkpoint` resumes there. `__glut.finishEnv()` ends running light and weather changes at once,
`__glut.report()` returns metrics, deaths and the chapter statistics. `__glut.settle()` steps (without rendering) through title card, cutscenes and dialogue boxes until the hero can act.

Test tools (each starts its own server): `tools/smoke.mjs` (boot + 20 s per class), `tools/autoplay.mjs` (bot plays a
chapter; `--choice N` option taken in choices, `--secrets` also visits optional triggers and chests, `--seed N` repeatable,
`--fps N`, `--json` one line with time, damage and potions per beat, `--flags a,b=false`, `--checkpoint id`), `tools/matrix.mjs --set normal,hard,story,choices,flags,checkpoints|full` (many autoplay runs in parallel with a
summary), `tools/playthrough.mjs --class elf` (one journey through all chapters, camps and menus by touch, with a reload in between), `tools/dev-walk.mjs`
(random routes, reports where walking gets caught), `tools/dev-gauntlet.mjs` (every boss and enemy type against
every class: balance table and rule checks), `tools/dev-core-flow.mjs [--mobile]` (whole flow through the real UI and input devices), `tools/dev-core-saves.mjs`
(old and damaged saves), `tools/dev-core-camera.mjs` (camera in every chapter), `tools/dev-core-audio.mjs` (loudness, clicks),
`tools/dev-ui.mjs [scenes|all] [sizes|upright|all] [--notch] [--lefty]` (every screen at phone sizes with a layout audit),
`tools/dev-turned.mjs [sizes]` (upright page, turned stage: the whole UI, controls and a fight by real touches, turning in mid-game),
`tools/dev-ui-test.mjs`, `tools/dev-story.mjs` (beats against mocks), `tools/shot.mjs`
(screenshots; `--enemies wicht:3,schrat:1` or `--boss varga` stages a fight), `tools/perf.mjs` (update/render time, draw calls, triangles, lights, DOM writes against the §2 budget),
`tools/validate.mjs` (chapter data).

Headless Chromium in this environment renders WebGL through SwiftShader (slow): use small viewports (≤ 960×540) and
`quality=low` for logic tests. Playwright is pre-installed: `import { chromium } from 'playwright'` works from anywhere,
`chromium.launch()` needs no options — do NOT install playwright or browsers.
