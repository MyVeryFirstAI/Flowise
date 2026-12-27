# Builds everything in pilot/assets/world/ from the CC0 scans of the local mirror (paths and list of sources: world_common.py,
# ../credits/world.md). Runs in the Blender Python module; no network.
#   python -I build_world.py [scans] [rocks] [textures] [models]        without words: everything (the renders of the scans take most of the time)
#   scans     birch, willow, apple and pine are grown (world_grow.py), reeds, lilies, heather, stubble, hay and meadow flowers built (world_extra.py);
#             sprays, tufts and tree pictures are rendered from the scans into the working folder (slow, needed once)
#   rocks     cliffs and boulders cut from scans, their pictures (the large ones go to ../assets/ultra/)
#   textures  layers of ground and buildings, plant atlas, tree pictures, sky
#   models    world.glb and ../assets/ultra/world.glb (near details of the highest tier): houses, yard things, decimated scans, trees, plants (needs the working folder of the other two)
import os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
STEPS = {
    'scans': [('world_grow.py',), ('world_trees.py', 'sprays'), ('world_trees.py', 'impostors'), ('world_plants.py',), ('world_extra.py',)],
    'rocks': [('world_rocks.py', 'textures'), ('world_rocks.py', 'models')],
    'textures': [('world_tex.py',)],
    'models': [('world_models.py',)],
}

if __name__ == '__main__':
    want = sys.argv[1:] or list(STEPS)
    for step in want:
        for script, *args in STEPS[step]:
            t = time.time()
            print('==', script, *args, flush=True)
            subprocess.run([sys.executable, '-I', os.path.join(HERE, script), *args], check=True)      # one process each: Blender keeps no leftovers
            print(f'   {time.time() - t:.0f} s', flush=True)
    out = os.path.join(HERE, '..', 'assets', 'world')
    sizes = {f: os.path.getsize(os.path.join(out, f)) for f in sorted(os.listdir(out))}
    print(sum(sizes.values()), 'bytes in', len(sizes), 'files')
