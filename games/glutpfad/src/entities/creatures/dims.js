// Collision footprint of every creature model in metres at scale 1: radius of the body on the ground plane and
// height of the top of the head (hovering creatures: while they hover). The AI can read these before a visual
// exists; buildCharacter(id) reports the same numbers as character.radius / character.height.
const d = (height, radius) => ({ height, radius });

export const CREATURE_DIMENSIONS = {
  // enemies
  wicht: d(1.15, 0.3), wicht_speer: d(1.3, 0.3), wicht_schamane: d(1.32, 0.3),
  fahlwolf: d(1.3, 0.55), moorkriecher: d(0.75, 0.62), schrat: d(2.6, 0.7), irrlicht: d(1.5, 0.3),
  raeuber: d(1.8, 0.33), raeuber_schuetze: d(1.74, 0.3), raeuber_schlaeger: d(2.04, 0.48),
  russling: d(0.85, 0.26), steinling: d(1.3, 0.55), harpyie: d(2.1, 0.5),
  frostgaenger: d(2.0, 0.32), eisbrut: d(0.64, 0.45),
  aschenritter: d(1.95, 0.36), aschenschuetze: d(1.85, 0.3), aschenmagier: d(2.3, 0.32),
  schattenalb: d(1.94, 0.3), daemmergarde: d(2.2, 0.4),
  // bosses
  haeuptling: d(2.0, 0.55), grauzahn: d(2.25, 0.95), moormutter: d(3.4, 1.0), varga: d(1.96, 0.34),
  schlackenwaechter: d(3.4, 1.0), kreischwind: d(3.45, 0.8), aschenvogt: d(2.9, 0.55), nachtweberin: d(3.25, 0.5),
  frostkoloss: d(4.3, 1.0), vhar: d(2.55, 0.42),
  // NPCs
  villager_m: d(1.77, 0.3), villager_f: d(1.66, 0.27), villager_elder: d(1.68, 0.28), villager_eldress: d(1.6, 0.27), merchant: d(1.75, 0.36),
  ranger: d(1.83, 0.3), elf_guard: d(1.95, 0.3), elf_sage: d(1.86, 0.28), dwarf_smith: d(1.32, 0.38),
  dwarf_guard: d(1.36, 0.4), prisoner: d(1.74, 0.27), ghost: d(1.95, 0.3),
};
