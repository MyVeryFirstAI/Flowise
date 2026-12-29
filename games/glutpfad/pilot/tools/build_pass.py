#!/usr/bin/env python3
"""The people of the fen, the pass and the deep -> pilot/assets/{irla,arnt,raeuber,schuetze,schlaeger,prisoner,varga,borgrim}.glb, ultra versions into pilot/assets/ultra/.
    <venv>/bin/python -I build_pass.py <who> [fast|body|geo|face] [ultra] [tex] [out.glb]
  body = clay pictures of the bare body, geo = of body, clothes and hair, face = head only (1024), fast = 1024 pictures into the scratch folder

The recipe of build_dorf.py, grown to eight people: every table has an entry per person, T says who wears what. Hair, boots and belts take their pictures from
gear3.glb (made by `build_pass.py gear` out of Henna's file), so WORK must hold the boot cut of `build_dorf.py henna`. Weapons, hats, plates and boards share
one picture of their own per person (`leather_own`). Joints named v_* carry things that not everybody of a kind wears: shrunk to nothing they are gone (pilot/src/variety.js)."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from charlib import *

ALL = ('irla', 'arnt', 'raeuber', 'schuetze', 'schlaeger', 'prisoner', 'varga', 'borgrim')
WHO = next((a for a in sys.argv[1:] if a in ALL + ('gear',)), None) or sys.exit(__doc__)
MODE = next((a for a in sys.argv[1:] if a in ('fast', 'body', 'geo', 'face')), 'full')
ULTRA = 'ultra' in sys.argv
OUT = next((a for a in sys.argv[1:] if a.endswith('.glb')), os.path.join(GAME, f'pilot/assets/{"ultra/" if ULTRA else ""}{WHO}.glb'))
TMP = os.path.join(SCRATCH, WHO) + '/'
os.makedirs(TMP, exist_ok=True)
os.makedirs(WORK, exist_ok=True)
SIDES = (('L', 1), ('R', -1))
EX = 'expression/units/caucasian/'
DONOR = 'pilot/assets/gear3.glb'
SOLE = .026                                      # thickness of the soles
sg = lambda a, b: a if ULTRA else b
LEAN = WHO not in ('irla', 'varga', 'borgrim')    # several of them stand on the field at once: fewer locks, plainer hands


def make_donor():
    """Hair and gear pictures of Henna alone in a small file: whoever borrows them need not unpack her skin and dress."""
    import struct
    raw = open(os.path.join(GAME, 'pilot/assets/henna.glb'), 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    d, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
    views, out, mats, tex, img = [], bytearray(), [], [], []

    def keep(data, **kw):
        while len(out) % 4:
            out.append(0)
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data), **kw})
        out.extend(data)
        return len(views) - 1
    for m in d['materials']:
        if m['name'] not in ('hair', 'leather_metal'):
            continue
        m = json.loads(json.dumps(m))
        slots = [m['pbrMetallicRoughness'].get('baseColorTexture'), m['pbrMetallicRoughness'].get('metallicRoughnessTexture'), m.get('normalTexture'), m.get('occlusionTexture')]
        seen = {}
        for s in slots:
            if s is None:
                continue
            if s['index'] not in seen:
                t = d['textures'][s['index']]
                im = d['images'][t['extensions']['EXT_texture_webp']['source']]
                v = d['bufferViews'][im['bufferView']]
                img.append({'bufferView': keep(blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]), 'mimeType': im['mimeType']})
                tex.append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(img) - 1}}})
                seen[s['index']] = len(tex) - 1
            s['index'] = seen[s['index']]
        mats.append(m)
    pos = np.array([[0, 0, 0], [1e-4, 0, 0], [0, 1e-4, 0]], np.float32)
    acc = [{'bufferView': keep(pos.tobytes(), target=34962), 'componentType': 5126, 'count': 3, 'type': 'VEC3', 'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()},
           {'bufferView': keep(np.zeros((3, 2), np.float32).tobytes(), target=34962), 'componentType': 5126, 'count': 3, 'type': 'VEC2'}]
    doc = {'asset': {'version': '2.0', 'generator': 'glutpfad build_pass'}, 'scene': 0, 'scenes': [{'name': 'gear', 'nodes': list(range(len(mats)))}],
           'nodes': [{'name': m['name'], 'mesh': i} for i, m in enumerate(mats)], 'meshes': [{'name': m['name'], 'primitives': [{'attributes': {'POSITION': 0, 'TEXCOORD_0': 1}, 'material': i}]} for i, m in enumerate(mats)],
           'materials': mats, 'textures': tex, 'images': img, 'samplers': d['samplers'], 'accessors': acc, 'bufferViews': views, 'extensionsUsed': ['EXT_texture_webp'], 'extensionsRequired': ['EXT_texture_webp']}
    while len(out) % 4:
        out.append(0)
    doc['buffers'] = [{'byteLength': len(out)}]
    j = json.dumps(doc, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    with open(OUT + '.part', 'wb') as fh:
        fh.write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(out)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
    os.replace(OUT + '.part', OUT)
    print(OUT, os.path.getsize(OUT))


if WHO == 'gear':
    OUT = next((a for a in sys.argv[1:] if a.endswith('.glb')), os.path.join(GAME, DONOR))
    make_donor()
    sys.exit()

pair = lambda n, a, b=None: both(n, a, b)
# Who wears what. belt = height of the belt over the hips (of a man of 1.80), hem = where a skirt ends, cuff = where the sleeve ends (0 shoulder, 1 elbow, 2 wrist).
T = {
    'irla': dict(woman=True, rig='ranger', h=1.76, belt=.150, hem='knee', hemup=.075, sleeve='cuff', cuff=1.88, wide=.085, vest='laced', cape=dict(open=.62, top=.012, len=lambda a: .30 + .10 * np.exp(-((math.pi - np.abs(a)) / .9) ** 2) + .015 * np.sin(a * 5), pleats=9, deep=.017, slope=.24, off=.002),
                 scarf=True, hat=True, bracers=True, quiver='arrows', bow=True, belly=False, hair='braid', left='grip', right='half'),
    'arnt': dict(woman=False, rig='ranger', h=1.80, belt=.120, hem=None, sleeve='cuff', cuff=1.88, wide=.095, vest='open', cape=dict(open=.40, top=.022, len=lambda a: .40 + .05 * np.sin(a * 3 + .5) + .03 * np.cos(a), pleats=9, deep=.020, slope=.12, off=.012),
                 hood='down', bracers=True, quiver='arrows', bow=True, hair='back', beard='short', left='grip', right='half'),
    'raeuber': dict(woman=False, rig='raeuber', h=1.77, belt=.110, hem=None, sleeve='cuff', cuff=1.86, wide=.105, vest='open', cape=dict(open=.52, top=.012, len=lambda a: .34 + .035 * np.sin(a * 4 + 1) + .025 * np.cos(a * 9), pleats=9, deep=.019, slope=.12, off=.012),
                    scarf=True, hood='up', pauldron='L', hair='short', beard='full', left='half', right='grip', sword=True),
    'schuetze': dict(woman=True, rig='raeuber_schuetze', h=1.70, belt=.155, hem='knee', hemup=.13, sleeve='cuff', cuff=1.86, wide=.080, vest='laced', scarf=True, bracers=True, quiver='bolts', hair='tail', band=True, left='half', right='grip', crossbow=True),
    'schlaeger': dict(woman=False, rig='raeuber_schlaeger', h=1.99, belt=.100, hem=None, sleeve='bare', cuff=.30, wide=.02, vest='open', scarf=True, pauldron='L', door=True, club=True, hair='crest', beard='short', left='grip', right='grip'),
    'prisoner': dict(woman=False, rig='prisoner', h=1.72, belt=.100, hem=None, sleeve='rolled', cuff=1.30, wide=.10, wraps=True, hair='wild', beard='full', rope=True, left='half', right='half'),
    'varga': dict(woman=True, rig='varga', h=1.85, belt=.150, hem='shin', hemup=-.10, split=True, sleeve='cuff', cuff=1.86, wide=.075, vest='plate', cape=dict(open=.80, behind=1.05, top=.012, len=lambda a: .98 + .05 * np.sin(a * 3 + 1) - .25 * np.exp(-((np.abs(a) - .8) / .35) ** 2), pleats=11, deep=.024, slope=.10, off=.010, rows=15, to=1.25),
                  scarf=True, bracers=True, pauldron='LR', hair='mane', left='grip', right='grip', sabres=True),
    'borgrim': dict(woman=False, rig='dwarf_smith', h=1.36, dwarf=True, belt=.120, hem='knee', hemup=.03, sleeve='rolled', cuff=.80, wide=.035, apron=True, bracers=True, hair='ring', beard='braided', left='half', right='grip', hammer=True)}[WHO]
WEAR = T.get
WOMAN, RIG, HEIGHT = T['woman'], T['rig'], T['h']
FACE = {
    'irla': {       # wind and water: narrow and firm, high cheekbones, a nose with a small bump, eyes used to squinting across water
        'head/head-oval': .30, 'head/head-square': .08, 'head/head-age-incr': .28, 'head/head-fat-decr': .22, 'head/head-scale-vert-incr': .06,
        'chin/chin-prominent-incr': .28, 'chin/chin-bones-incr': .30, 'chin/chin-width-incr': .08, 'chin/chin-height-decr': .06, 'chin/chin-cleft-incr': .15,
        'nose/nose-hump-incr': .32, 'nose/nose-scale-vert-incr': .10, 'nose/nose-scale-depth-incr': .20, 'nose/nose-point-width-incr': .10, 'nose/nose-width2-incr': .05, 'nose/nose-flaring-incr': .08,
        **pair('cheek/@-cheek-bones-incr', .80, .74), **pair('cheek/@-cheek-volume-decr', .30, .34), **pair('cheek/@-cheek-trans-up', .20),
        **pair('eyes/@-eye-bag-incr', .32, .36), **pair('eyes/@-eye-eyefold-down', .35, .30), **pair('eyes/@-eye-height2-incr', .18), **pair('eyes/@-eye-scale-incr', .24), **pair('eyes/@-eye-corner2-down', .16, .12), **pair('eyes/@-eye-trans-out', .08),
        'eyebrows/eyebrows-trans-down': .06, 'eyebrows/eyebrows-trans-forward': .18, 'forehead/forehead-scale-vert-decr': .05,
        'mouth/mouth-scale-horiz-incr': .22, 'mouth/mouth-laugh-lines-in': .34, 'mouth/mouth-lowerlip-volume-incr': .22, 'mouth/mouth-upperlip-volume-decr': .10, 'mouth/mouth-angles-up': .30,
        **pair('ears/@-ear-scale-decr', .08), 'neck/neck-scale-horiz-incr': .06, EX + 'eyebrows-right-up': .20,
        'asym/asym-nose-1-l': .40, 'asym/asym-nose-3-r': .20, 'asym/asym-brown-1-r': .35, 'asym/asym-eye-2-r': .22, 'asym/asym-cheek-1-l': .25, 'asym/asym-jaw-2-r': .28, 'asym/asym-mouth-1-l': .38, 'asym/asym-temple-1-r': .20},
    'arnt': {       # a man who reads the ground: long, dry, deep-set eyes, thin hooked nose
        'head/head-rectangular': .22, 'head/head-oval': .20, 'head/head-age-incr': .50, 'head/head-fat-decr': .40, 'head/head-scale-horiz-decr': .06,
        'chin/chin-width-decr': .10, 'chin/chin-prominent-incr': .22, 'chin/chin-bones-incr': .30, 'chin/chin-height-incr': .06,
        'nose/nose-hump-incr': .60, 'nose/nose-scale-vert-incr': .22, 'nose/nose-scale-depth-incr': .32, 'nose/nose-point-down': .14, 'nose/nose-point-width-incr': .10, 'nose/nose-width2-incr': .10,
        **pair('cheek/@-cheek-bones-incr', .60, .66), **pair('cheek/@-cheek-volume-decr', .60, .55), **pair('cheek/@-cheek-inner-decr', .22),
        **pair('eyes/@-eye-bag-incr', .50, .45), **pair('eyes/@-eye-eyefold-down', .55, .60), **pair('eyes/@-eye-push1-in', .30), **pair('eyes/@-eye-height2-incr', .02), **pair('eyes/@-eye-scale-incr', .18), **pair('eyes/@-eye-corner2-down', .20),
        'eyebrows/eyebrows-trans-forward': .42, 'eyebrows/eyebrows-trans-down': .18, 'forehead/forehead-temple-decr': .30, 'forehead/forehead-scale-vert-incr': .12,
        'mouth/mouth-laugh-lines-in': .60, 'mouth/mouth-upperlip-volume-decr': .35, 'mouth/mouth-scale-horiz-incr': .06, 'mouth/mouth-angles-down': .10,
        **pair('ears/@-ear-scale-incr', .20), 'neck/neck-scale-horiz-decr': .10, EX + 'neck-platysma': .25,
        'asym/asym-nose-1-r': .45, 'asym/asym-nose-3-l': .30, 'asym/asym-brown-1-l': .35, 'asym/asym-eye-2-l': .25, 'asym/asym-cheek-1-r': .30, 'asym/asym-jaw-2-l': .30, 'asym/asym-mouth-1-r': .35, 'asym/asym-temple-1-l': .25},
    'raeuber': {    # hunger has sharpened him; under it an ordinary, not unfriendly face
        'head/head-oval': .20, 'head/head-triangular': .12, 'head/head-age-incr': .22, 'head/head-fat-decr': .45,
        'chin/chin-width-decr': .10, 'chin/chin-prominent-incr': .10, 'chin/chin-bones-incr': .12,
        'nose/nose-scale-vert-incr': .12, 'nose/nose-point-width-incr': .35, 'nose/nose-volume-incr': .20, 'nose/nose-hump-incr': .15, 'nose/nose-point-up': .10,
        **pair('cheek/@-cheek-bones-incr', .55, .50), **pair('cheek/@-cheek-volume-decr', .70, .75), **pair('cheek/@-cheek-inner-decr', .20),
        **pair('eyes/@-eye-bag-incr', .60, .55), **pair('eyes/@-eye-eyefold-down', .30, .38), **pair('eyes/@-eye-push1-in', .28), **pair('eyes/@-eye-height2-incr', .18), **pair('eyes/@-eye-scale-incr', .26),
        'eyebrows/eyebrows-trans-forward': .25, 'eyebrows/eyebrows-angle-up': .25, 'forehead/forehead-temple-decr': .20,
        'mouth/mouth-scale-horiz-incr': .15, 'mouth/mouth-laugh-lines-in': .35, 'mouth/mouth-lowerlip-volume-incr': .10, **pair('ears/@-ear-wing-incr', .45, .55), **pair('ears/@-ear-scale-incr', .12), 'neck/neck-scale-horiz-decr': .15,
        'asym/asym-nose-1-l': .50, 'asym/asym-brown-1-l': .30, 'asym/asym-eye-2-r': .25, 'asym/asym-cheek-1-l': .25, 'asym/asym-jaw-2-r': .30, 'asym/asym-mouth-1-l': .30, 'asym/asym-temple-1-r': .25},
    'schuetze': {   # Hanne: square little chin, watchful eyes far apart
        'head/head-square': .16, 'head/head-round': .14, 'head/head-age-incr': .14, 'head/head-fat-decr': .35,
        'chin/chin-width-incr': .20, 'chin/chin-prominent-incr': .18, 'chin/chin-height-decr': .12, 'chin/chin-bones-incr': .15,
        'nose/nose-scale-vert-decr': .10, 'nose/nose-point-up': .22, 'nose/nose-point-width-incr': .28, 'nose/nose-curve-concave': .18, 'nose/nose-scale-horiz-incr': .12,
        **pair('cheek/@-cheek-bones-incr', .62, .66), **pair('cheek/@-cheek-volume-decr', .52, .48),
        **pair('eyes/@-eye-bag-incr', .34, .30), **pair('eyes/@-eye-eyefold-down', .15, .20), **pair('eyes/@-eye-trans-out', .16), **pair('eyes/@-eye-height2-incr', .18), **pair('eyes/@-eye-scale-incr', .28), **pair('eyes/@-eye-corner2-up', .15),
        'eyebrows/eyebrows-trans-down': .15, 'eyebrows/eyebrows-angle-down': .10, 'mouth/mouth-scale-horiz-decr': .05, 'mouth/mouth-lowerlip-volume-incr': .15, 'mouth/mouth-angles-down': .12, 'mouth/mouth-laugh-lines-in': .22,
        **pair('ears/@-ear-wing-incr', .20), 'asym/asym-nose-1-r': .35, 'asym/asym-brown-1-r': .30, 'asym/asym-eye-2-l': .22, 'asym/asym-cheek-1-r': .20, 'asym/asym-jaw-2-l': .28, 'asym/asym-mouth-1-r': .32},
    'schlaeger': {  # big bones, small worried eyes, a nose broken more than once
        'head/head-square': .32, 'head/head-rectangular': .15, 'head/head-age-incr': .28, 'head/head-scale-horiz-incr': .20, 'head/head-fat-incr': .10,
        'chin/chin-width-incr': .55, 'chin/chin-bones-incr': .60, 'chin/chin-prominent-incr': .30, 'chin/chin-height-incr': .20, 'chin/chin-jaw-drop-incr': .12,
        'nose/nose-volume-incr': .40, 'nose/nose-width2-incr': .55, 'nose/nose-scale-horiz-incr': .50, 'nose/nose-hump-incr': .30, 'nose/nose-flaring-incr': .30, 'nose/nose-point-width-incr': .55, 'nose/nose-scale-depth-decr': .10,
        **pair('cheek/@-cheek-bones-incr', .55, .60), **pair('cheek/@-cheek-volume-decr', .20, .15),
        **pair('eyes/@-eye-bag-incr', .45, .50), **pair('eyes/@-eye-eyefold-down', .45, .50), **pair('eyes/@-eye-push1-in', .34), **pair('eyes/@-eye-scale-incr', .10), **pair('eyes/@-eye-height2-incr', .22), **pair('eyes/@-eye-trans-in', .06),
        'eyebrows/eyebrows-trans-forward': .75, 'eyebrows/eyebrows-trans-down': .20, 'forehead/forehead-nubian-incr': .20, EX + 'eyebrows-left-inner-up': .25, EX + 'eyebrows-right-inner-up': .20,
        'mouth/mouth-scale-horiz-incr': .32, 'mouth/mouth-lowerlip-volume-incr': .25, 'mouth/mouth-laugh-lines-in': .35, **pair('ears/@-ear-scale-incr', .10), **pair('ears/@-ear-shape-square', .30, .5), 'neck/neck-scale-horiz-incr': .55, 'neck/neck-scale-depth-incr': .50,
        'asym/asym-nose-1-r': .70, 'asym/asym-nose-2-l': .40, 'asym/asym-nose-3-l': .40, 'asym/asym-brown-1-l': .40, 'asym/asym-eye-2-l': .30, 'asym/asym-cheek-1-r': .30, 'asym/asym-jaw-2-r': .30, 'asym/asym-mouth-1-l': .40, 'asym/asym-ear-1-r': .5},
    'prisoner': {   # thin and tired, a long mild face
        'head/head-oval': .35, 'head/head-rectangular': .12, 'head/head-age-incr': .55, 'head/head-fat-decr': .70,
        'chin/chin-width-decr': .20, 'chin/chin-height-decr': .06, 'nose/nose-scale-vert-incr': .20, 'nose/nose-hump-incr': .20, 'nose/nose-point-width-incr': .25, 'nose/nose-nostrils-width-incr': .20,
        **pair('cheek/@-cheek-bones-incr', .50, .55), **pair('cheek/@-cheek-volume-decr', .95, .90), **pair('cheek/@-cheek-inner-decr', .30),
        **pair('eyes/@-eye-bag-incr', .75, .70), **pair('eyes/@-eye-eyefold-down', .45, .50), **pair('eyes/@-eye-push1-in', .35), **pair('eyes/@-eye-corner2-down', .35), **pair('eyes/@-eye-height2-incr', .32), **pair('eyes/@-eye-scale-incr', .28),
        'eyebrows/eyebrows-angle-up': .40, 'eyebrows/eyebrows-trans-forward': .25, 'forehead/forehead-temple-decr': .40, EX + 'eyebrows-left-inner-up': .30, EX + 'eyebrows-right-inner-up': .25,
        'mouth/mouth-laugh-lines-in': .55, 'mouth/mouth-upperlip-volume-decr': .20, **pair('ears/@-ear-scale-incr', .25), 'neck/neck-scale-horiz-decr': .35, 'neck/neck-scale-depth-decr': .25, EX + 'neck-platysma': .30,
        'asym/asym-nose-1-l': .35, 'asym/asym-brown-1-r': .35, 'asym/asym-eye-2-r': .25, 'asym/asym-cheek-1-l': .30, 'asym/asym-jaw-2-l': .30, 'asym/asym-mouth-1-r': .35},
    'varga': {      # twenty years at the toll bar: heavy brow, broad jaw, a mouth that is used to being obeyed
        'head/head-square': .30, 'head/head-rectangular': .10, 'head/head-age-incr': .42, 'head/head-fat-decr': .12, 'head/head-scale-vert-incr': .08, 'head/head-scale-horiz-incr': .06,
        'chin/chin-width-incr': .30, 'chin/chin-bones-incr': .50, 'chin/chin-prominent-incr': .32, 'chin/chin-height-incr': .10, 'chin/chin-cleft-incr': .20,
        'nose/nose-greek-incr': .25, 'nose/nose-scale-vert-incr': .16, 'nose/nose-scale-depth-incr': .18, 'nose/nose-width2-incr': .22, 'nose/nose-point-width-incr': .26, 'nose/nose-flaring-incr': .25, 'nose/nose-hump-incr': .15,
        **pair('cheek/@-cheek-bones-incr', .90, .84), **pair('cheek/@-cheek-volume-decr', .30, .34), **pair('cheek/@-cheek-trans-up', .15),
        **pair('eyes/@-eye-bag-incr', .40, .36), **pair('eyes/@-eye-eyefold-down', .40, .46), **pair('eyes/@-eye-height2-incr', .08), **pair('eyes/@-eye-scale-incr', .26), **pair('eyes/@-eye-push1-in', .16), **pair('eyes/@-eye-corner2-up', .06),
        'eyebrows/eyebrows-trans-forward': .34, 'eyebrows/eyebrows-trans-down': .22, 'eyebrows/eyebrows-angle-down': .22,
        'mouth/mouth-scale-horiz-incr': .30, 'mouth/mouth-lowerlip-volume-incr': .25, 'mouth/mouth-laugh-lines-in': .48, 'mouth/mouth-angles-down': .18,
        'neck/neck-scale-horiz-incr': .18, 'neck/neck-scale-depth-incr': .12, EX + 'eyebrows-left-up': .14,
        'asym/asym-nose-1-r': .45, 'asym/asym-nose-3-l': .25, 'asym/asym-brown-1-l': .30, 'asym/asym-eye-2-l': .22, 'asym/asym-cheek-1-r': .25, 'asym/asym-jaw-2-l': .30, 'asym/asym-mouth-1-l': .40, 'asym/asym-temple-1-r': .2},
    'borgrim': {    # a face like an anvil: broad, deep folds, a great nose, eyes screwed up against the fire
        'head/head-square': .28, 'head/head-round': .22, 'head/head-age-incr': .78, 'head/head-scale-horiz-incr': .22, 'head/head-fat-incr': .08,
        'chin/chin-width-incr': .20, 'chin/chin-bones-incr': .25, 'chin/chin-prominent-incr': .20, 'chin/chin-height-decr': .10,
        'nose/nose-volume-incr': .75, 'nose/nose-point-width-incr': .85, 'nose/nose-scale-horiz-incr': .60, 'nose/nose-scale-vert-incr': .28, 'nose/nose-hump-incr': .40, 'nose/nose-scale-depth-incr': .45, 'nose/nose-flaring-incr': .40, 'nose/nose-width2-incr': .30, 'nose/nose-nostrils-width-incr': .25,
        **pair('cheek/@-cheek-bones-incr', .70, .76), **pair('cheek/@-cheek-volume-incr', .10), **pair('cheek/@-cheek-inner-decr', .20),
        **pair('eyes/@-eye-bag-incr', .90, .85), **pair('eyes/@-eye-eyefold-down', .60, .52), **pair('eyes/@-eye-eyefold-angle-down', .30), **pair('eyes/@-eye-push1-in', .70), **pair('eyes/@-eye-height2-incr', .20), **pair('eyes/@-eye-scale-incr', .14), **pair('eyes/@-eye-corner2-down', .25),
        'eyebrows/eyebrows-trans-forward': 1.0, 'eyebrows/eyebrows-trans-down': .24, 'eyebrows/eyebrows-angle-up': .10, 'forehead/forehead-scale-vert-incr': .15, 'forehead/forehead-nubian-incr': .20, EX + 'eyebrows-right-up': .20,
        'mouth/mouth-scale-horiz-incr': .20, 'mouth/mouth-laugh-lines-in': .80, 'mouth/mouth-lowerlip-volume-incr': .35, **pair('ears/@-ear-scale-incr', .45, .40), **pair('ears/@-ear-lobe-incr', .55), 'neck/neck-scale-horiz-incr': .25, 'neck/neck-scale-depth-incr': .25,
        'asym/asym-nose-1-l': .50, 'asym/asym-nose-3-r': .35, 'asym/asym-brown-1-r': .35, 'asym/asym-brown-2-l': .30, 'asym/asym-eye-2-r': .28, 'asym/asym-cheek-1-l': .30, 'asym/asym-jaw-2-r': .25, 'asym/asym-mouth-1-l': .35, 'asym/asym-ear-1-l': .3}}[WHO]
SHAPE = {
    'irla': {**macro(sex='female', old=.42, muscle=.60, weight=.50, proportions=.55), 'stomach/stomach-tone-incr': .1, 'torso/torso-scale-horiz-incr': .10, **pair('armslegs/@-lowerarm-muscle-incr', .5), **pair('armslegs/@-upperarm-shoulder-muscle-incr', .35), **pair('armslegs/@-hand-fingers-diameter-incr', .25)},
    'arnt': {**macro(sex='male', old=.60, muscle=.55, weight=.38, proportions=.55), **pair('armslegs/@-lowerarm-muscle-incr', .4), **pair('armslegs/@-hand-fingers-diameter-incr', .25)},
    'raeuber': {**macro(sex='male', old=.32, muscle=.52, weight=.30, proportions=.45), **pair('armslegs/@-lowerarm-muscle-incr', .3), **pair('armslegs/@-hand-fingers-diameter-incr', .25)},
    'schuetze': {**macro(sex='female', old=.28, muscle=.60, weight=.36, proportions=.50), **pair('armslegs/@-lowerarm-muscle-incr', .4), **pair('armslegs/@-upperarm-shoulder-muscle-incr', .25), **pair('armslegs/@-hand-fingers-diameter-incr', .20)},
    'schlaeger': {**macro(sex='male', old=.35, muscle=.96, weight=.66, proportions=.45), 'torso/torso-scale-horiz-incr': .45, 'torso/torso-scale-depth-incr': .25, 'stomach/stomach-tone-decr': .35, **pair('armslegs/@-lowerarm-muscle-incr', .7), **pair('armslegs/@-upperarm-muscle-incr', .4), **pair('armslegs/@-upperarm-shoulder-muscle-incr', .5),
                  **pair('armslegs/@-hand-fingers-diameter-incr', .55), **pair('armslegs/@-hand-scale-incr', .20)},
    'prisoner': {**macro(sex='male', old=.60, muscle=.34, weight=.14, proportions=.40), **pair('armslegs/@-hand-fingers-diameter-incr', .20)},
    'varga': {**macro(sex='female', old=.50, muscle=.78, weight=.56, proportions=.60), 'torso/torso-scale-horiz-incr': .22, **pair('armslegs/@-upperarm-shoulder-muscle-incr', .5), **pair('armslegs/@-lowerarm-muscle-incr', .6), **pair('armslegs/@-hand-fingers-diameter-incr', .35), **pair('armslegs/@-hand-scale-incr', .10)},
    'borgrim': {**macro(sex='male', old=.70, muscle=.88, weight=.66, proportions=.45), 'torso/torso-scale-horiz-incr': .25, 'torso/torso-scale-depth-incr': .25, 'stomach/stomach-pregnant-incr': .12, 'stomach/stomach-tone-decr': .3, **pair('armslegs/@-lowerarm-muscle-incr', .9), **pair('armslegs/@-upperarm-muscle-incr', .5), **pair('armslegs/@-upperarm-shoulder-muscle-incr', .5),
                **pair('armslegs/@-hand-fingers-diameter-incr', .60), **pair('armslegs/@-hand-fingers-length-decr', .20)}}[WHO]
# A second face for the same head (morph `other`): Rupp has the first one, Tamme the second. The eyes stay where they are.
OTHER = {'raeuber': {'head/head-round': .45, 'head/head-triangular': -.12, 'chin/chin-width-incr': .50, 'chin/chin-height-incr': .20, 'chin/chin-cleft-incr': .40, 'nose/nose-hump-incr': .45, 'nose/nose-point-down': .30, 'nose/nose-scale-vert-incr': .25, 'nose/nose-width2-incr': .30, 'nose/nose-volume-incr': -.20,
                     **pair('cheek/@-cheek-volume-decr', -.55), **pair('cheek/@-cheek-bones-incr', .30), 'eyebrows/eyebrows-trans-forward': .40, 'eyebrows/eyebrows-angle-up': -.40, 'mouth/mouth-scale-horiz-incr': .35, 'mouth/mouth-lowerlip-volume-incr': .35, **pair('ears/@-ear-wing-incr', -.45)},
         'schuetze': {'head/head-oval': .50, 'head/head-square': -.16, 'chin/chin-width-incr': -.40, 'chin/chin-height-incr': .15, 'nose/nose-hump-incr': .45, 'nose/nose-point-up': -.30, 'nose/nose-scale-vert-incr': .30, 'nose/nose-curve-concave': -.18, 'mouth/mouth-scale-horiz-incr': .30, **pair('cheek/@-cheek-volume-decr', .25), 'eyebrows/eyebrows-angle-up': .30}}.get(WHO)


# ---- body and skeleton ------------------------------------------------------------------------------------------------
class Dwarf(Body):
    """Human body whose segments are scaled per bone; joints and helper geometry follow through their weights."""
    HEAD, HAND, FOOT, THIGH, SHIN, ARM = 1.13, 1.10, 1.12, .66, .68, .88
    WIDE = 1.19                                      # broader shoulders: collarbones and shoulder blades move outwards

    def __init__(self, targets):
        super().__init__(targets, 1.8)
        v, b = self.v, self.b
        j = lambda n: self.bone(n)
        T = {}                                           # bone -> (matrix, offset)
        about = lambda c, m, moved: (m, moved - m @ c)   # x -> moved + m (x - c)

        def along(d, k, side=1.0):
            d = norm(d)
            return np.eye(3) * side + np.outer(d, d) * (k - side)
        E = np.eye(3)
        for n in b.bone_names:
            T[n] = (E, V(0, 0, 0))
        for s in 'LR':
            hip, knee, ankle = j('upperleg01.' + s)[0], j('lowerleg01.' + s)[0], j('foot.' + s)[0]
            hip2 = hip * [1.06, 1, 1]
            m = along(knee - hip, self.THIGH, 1.08)
            knee2 = hip2 + m @ (knee - hip)
            m2 = along(ankle - knee, self.SHIN, 1.14)
            ankle2 = knee2 + m2 @ (ankle - knee)
            sh, el, wr = j('upperarm01.' + s)[0], j('lowerarm01.' + s)[0], j('wrist.' + s)[0]
            a = along(el - sh, self.ARM, 1.16)
            sh2 = sh * [self.WIDE, 1, 1]
            el2 = sh2 + a @ (el - sh)
            a2 = along(wr - el, self.ARM, 1.20)
            wr2 = el2 + a2 @ (wr - el)
            for n in b.bone_names:
                if not n.endswith('.' + s):
                    continue
                if n.startswith('upperleg'):
                    T[n] = about(hip, m, hip2)
                elif n.startswith('lowerleg'):
                    T[n] = about(knee, m2, knee2)
                elif n.startswith(('foot', 'toe')):
                    T[n] = about(ankle, E * self.FOOT, ankle2)
                elif n.startswith('upperarm'):
                    T[n] = about(sh, a, sh2)
                elif n.startswith('lowerarm'):
                    T[n] = about(el, a2, el2)
                elif n.startswith(('wrist', 'finger', 'metacarpal')):
                    T[n] = about(wr, E * self.HAND, wr2)
                elif n.startswith(('clavicle', 'shoulder01', 'breast')):
                    T[n] = (np.diag([self.WIDE if n[0] != 'b' else 1.10, 1, 1.04]), V(0, 0, 0))
                elif n.startswith('pelvis'):
                    T[n] = (np.diag([1.06, 1, 1]), V(0, 0, 0))
        for n in ('spine01', 'spine02', 'spine03'):      # broad back
            T[n] = (np.diag([self.WIDE * .97, 1, 1.05]), V(0, 0, 0))
        for n in ('spine04', 'spine05'):
            if n in T:
                T[n] = (np.diag([1.08, 1, 1.03]), V(0, 0, 0))
        nk, hd = j('neck01')[0], j('head')[0]
        short, wide = .95, 1.14                          # a short strong neck
        for n in ('neck01', 'neck02', 'neck03'):
            T[n] = about(nk, np.diag([wide, short, wide]), nk)
        hd2 = nk + np.diag([wide, short, wide]) @ (hd - nk)
        special = [n for n in b.bone_names if n.startswith(('head', 'jaw', 'levator', 'oculi', 'orbicularis', 'oris', 'risorius', 'special', 'temporalis', 'tongue', 'eye'))]
        for n in special:
            T[n] = about(hd, E * self.HEAD, hd2)
        M, O = np.stack([T[n][0] for n in b.bone_names]), np.stack([T[n][1] for n in b.bone_names])
        w = b.w
        self.v = np.einsum('vb,bij,vj->vi', w, M, v, optimize=True) + w @ O
        body_ = b.verts_of('body')
        lo, hi = self.v[body_, 1].min(), self.v[body_, 1].max()
        k = (HEIGHT - SOLE) / (hi - lo)
        self.v = (self.v - V(0, lo, 0)) * k + V(0, SOLE, 0)
        self.scale *= k
        self.v[:, 2] -= (self.joint('l-upper-leg') + self.joint('r-upper-leg'))[2] / 2
        self.after = np.einsum('vb,b->v', w, np.array([T[n][0][0, 0] if n in special else 1 for n in b.bone_names]))       # local scale, for morph targets
        self.k = k

    def morph_delta(self, targets):
        return super().morph_delta(targets) * self.after[:, None]


if WEAR('wraps'):
    SOLE = .006
bl_reset()
body = Dwarf({**SHAPE, **FACE}) if WEAR('dwarf') else Body({**SHAPE, **FACE}, HEIGHT - SOLE * .8, lift=SOLE * .8)
B = body.b


def sheet(items, views, out, size=(520, 760), samples=6):
    """Clay pictures side by side."""
    im = Image.new('RGB', (size[0] * len(views), size[1]))
    for i, vw in enumerate(views):
        render(items, TMP + f'b{i}.png', vw, size, samples)
        im.paste(Image.open(TMP + f'b{i}.png').convert('RGB'), (i * size[0], 0))
    im.save(TMP + out)


ey_ = body.joint('l-eye')[1]
HEADVIEWS = [([.0, ey_ + .02, 1.5], [0, ey_ - .03, 0], 14), ([.95, ey_ + .02, 1.1], [0, ey_ - .03, 0], 14), ([1.5, ey_ + .02, .1], [0, ey_ - .03, 0], 14)]
if MODE == 'body':
    sheet([dict(v=body.v, f=body.f[body.faces()], color=(.72, .55, .46), rough=.55)], [([0, .95, 5.2], [0, .88, 0], 22), ([5.2, .95, 0], [0, .88, 0], 22)] + HEADVIEWS, 'body.jpg', (420, 620), 8)
    sys.exit()

GRIPS = {'grip': dict(curl=[[1.02, 1.36, .72], [1.05, 1.42, .78], [1.06, 1.44, .80], [1.08, 1.44, .80]], thumb=(.15, .50, .50), thumb_in=.55),
         'half': dict(curl=[[.24, .44, .26], [.32, .52, .30], [.40, .56, .32], [.48, .56, .34]], spread=.03, thumb=(.08, .24, .26), thumb_in=.18)}
for s_, k_ in (('l', T['left']), ('r', T['right'])):
    body.v = body.pose_fingers(s_, **GRIPS[k_])
rig = GameRig(f'rig-{RIG}.json', body)
J, P = rig.J, rig.P
HK = HEIGHT / 1.8                                # measures below that are given for a man of 1.80 m
Y_NECK, KNEE, HIP = J['neck'][1], J['shinL'][1], J['thighL'][1]
Y_BELT = HIP + T['belt'] * HK
Y_BOOT = KNEE - .110 * HK                        # top of the boots
SKIRT = T.get('hem') is not None
Y_HEM = KNEE + T.get('hemup', 0) * HK if SKIRT else None
CAPE, APRON, SCARF, WRAPS = bool(WEAR('cape')), WEAR('apron'), WEAR('scarf'), WEAR('wraps')
ROLLED, BARE = T['sleeve'] in ('rolled', 'bare'), T['sleeve'] == 'bare'
OPENV, ROUNDV, PLATE, LACED = WEAR('vest') == 'open', WEAR('vest') in ('laced', 'plate'), WEAR('vest') == 'plate', WEAR('vest') == 'laced'
bf = body.faces()
bc = body.v[body.f[bf]].mean(1)
tights = B.faces_of('helper-tights')
tc = body.v[body.f[tights]].mean(1)
tv, tf, _ = compact(body.v, body.f[tights])      # smooth full-body hull: collider and ray target
tn = vertex_normals(tv, tf)
hull = Surface(tv, tf)
log(WHO, {k: J[k].round(3).tolist() for k in ('hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'foreArmL', 'handL', 'thighL', 'shinL', 'footL')}, 'belt', round(Y_BELT, 3))
if SKIRT:                                        # two joints per panel for weaker tiers; pilot/src/cloth.js takes over where it runs
    for s, sd in SIDES:
        for tag, face, follow, lim in (('F', 'front', .85, (-1.6, .35)), ('S', 'side', .45, (-1.4, .8)), ('B', 'back', .95, (-.25, 1.4))):
            rig.add_chain(f'skirt{tag}{s}', 'hips', [J['thigh' + s], lerp(J['thigh' + s], V(sd * .13, Y_HEM, 0), .52)], stiff=110, damp=13, drag=.04, sway=.012,
                          upright=True, minX=lim[0], maxX=lim[1], maxZ=.7, leg=s, face=face, follow=follow, roll={'F': .8, 'S': .9, 'B': .9}[tag], open={'F': .10, 'S': .06, 'B': 0}[tag])
if CAPE:
    back_ = lambda y: hull.out(V(0, y, 0), V(0, 0, -1))[2]
    for n_, y_ in (('cape1', Y_NECK - .20 * HK), ('cape2', Y_NECK - .36 * HK if 'cape3' not in rig.names else Y_NECK - .48 * HK), ('cape3', Y_NECK - .78 * HK)):
        if n_ in rig.names:
            rig.J[n_] = V(0, y_, back_(Y_NECK - .20 * HK) - .03)
    rig._place()
    rig.chains += [dict(c) for c in rig.src['chains'] if c['bones'][0].startswith('cape')]
for n_, p_ in (('v_hood', WEAR('hood') == 'up'), ('v_beard', WHO == 'raeuber')):         # see pilot/src/variety.js
    if p_:
        rig.add_bone(n_, 'head', J['head'])
w_body = rig.body_weights(body)
pad_w = lambda w: np.pad(w, ((0, 0), (0, len(rig.names) - w.shape[1])))


def arm_at(s, t):
    """Point on the arm at arm_param t and its direction."""
    a, b, c = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    return (lerp(b, c, t - 1), norm(c - b)) if t >= 1 else (lerp(a, b, t), norm(b - a))


def arm_param(p, s):
    """Position along the whole arm: 0 shoulder, 1 elbow, 2 wrist; plus the axis point."""
    a, b, c = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    t1 = ((p - a) @ (b - a)) / np.dot(b - a, b - a)
    t2 = ((p - b) @ (c - b)) / np.dot(c - b, c - b)
    k = (t2 > 0) & (t1 > .8)
    t = np.where(k, 1 + np.maximum(t2, 0), np.minimum(t1, 1))
    ax = np.where(k[:, None], b + np.maximum(t2, 0)[:, None] * (c - b), a + np.minimum(t1, 1)[:, None] * (b - a))
    away = np.linalg.norm(p - ax, axis=1) > lerp(.088, .118, smoothstep(.7, 1.1, t))        # sides, hips and legs lie "beside" the arm, too, but do not belong to it
    return np.where(away & (t < 1.95), -1.0, t), ax


def arm_folds(fv, spec_of, r0=.066):
    """Height of sculpted folds on both sleeves. spec_of(random, L1, L2, r0, side) -> list for charlib.folds."""
    disp = np.zeros(len(fv))
    for s, sd in SIDES:
        r_ = np.random.default_rng(11 + (sd < 0) * 7)
        t, ax = arm_param(fv, s)
        L1, L2 = np.linalg.norm(J['foreArm' + s] - J['upperArm' + s]), np.linalg.norm(J['hand' + s] - J['foreArm' + s])
        along = np.where(t > 1, L1 + (t - 1) * L2, t * L1)
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        inner = norm(np.cross(hinge, norm(J['hand' + s] - J['upperArm' + s])))
        q = fv - ax
        ang = np.arctan2(q @ hinge, q @ inner)
        disp += folds(ang * r0, along, spec_of(r_, L1, L2, r0, sd), wrap=2 * math.pi * r0) * smoothstep(-.02, .22, t) * (np.sign(fv[:, 0]) == sd)
    return disp


# ---- shirt, or the upper half of the dress --------------------------------------------------------------------------------
T_CUFF, WIDE = T['cuff'], T['wide']               # where the sleeve ends (2 = wrist), fullness of the sleeves
Y_LOW = Y_BELT - .035 if SKIRT else HIP - .03


def build_upper():
    hand = np.zeros(len(tc), bool)
    for s, sd in SIDES:
        hand |= (arm_param(tc, s)[0] > T_CUFF + .06) & (np.sign(tc[:, 0]) == sd)
    sel = tights[(tc[:, 1] > Y_LOW) & (tc[:, 1] < Y_NECK + .004) & ~hand]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    side = np.where(v[:, 0] > 0, 1, -1)
    sleeve = np.zeros(len(v))
    for s, sd in SIDES:
        sleeve = np.maximum(sleeve, smoothstep(.05, .35, arm_param(v, s)[0]) * (side == sd))
    y = v[:, 1]
    v0 = smooth_mesh(v + n * lerp(.007, .010 + .10 * WIDE, sleeve)[:, None], f, 4, .45)
    bd = boundary(f, len(v))
    for s, sd in SIDES:                          # a clean ring at the cuff
        t, ax = arm_param(v0, s)
        i = np.nonzero(bd & (t > T_CUFF - .35) & (t < T_CUFF + .5) & (side == sd) & (np.linalg.norm(v0 - ax, axis=1) < .13))[0]
        c, d = arm_at(s, T_CUFF)
        q = v0[i] - c
        q = q - (q @ d)[:, None] * d
        v0[i] = c + norm(q) * np.linalg.norm(q, axis=1).mean() * (.92 if ROLLED else .84)
    hv, hf = subdivide(v0, f, 2)
    grow = lerp(.02, WIDE, sleeve)
    grow = np.concatenate([grow, grow[nearest(hv[len(v):], v0)[0][:, 0]]])
    pins = boundary(hf, len(hv)).astype(float)
    sim = cached(WHO + '_upper', [hv, grow, pins, 'b'], lambda: cloth_sim(hv, hf, [(tv + tn * .004, tf)], pins=pins, frames=24, stiff=13, bend=.5, mass=.35, grow=grow * .8, collide_dist=.003, thickness=.003))['v']
    sim = smooth_mesh(sim, hf, 2, .5)
    if CAPE:                                     # flat under the edge of the cloak, or raised arms push the sleeve through it
        for s, sd in SIDES:
            t, ax = arm_param(sim, s)
            k = smoothstep(.12, .30, t) * (1 - smoothstep(.50, .72, t)) * (np.sign(sim[:, 0]) == sd)
            sim = ax * (.14 * k)[:, None] + sim * (1 - .14 * k)[:, None]
        k = (np.max([arm_param(sim, s)[0] for s in 'LR'], 0) < .05) * smoothstep(.42, .70, np.abs(np.arctan2(sim[:, 0], sim[:, 2]))) * smoothstep(Y_NECK - .42 * HK, Y_NECK - .34 * HK, sim[:, 1]) * (1 - smoothstep(Y_NECK - .14 * HK, Y_NECK - .08 * HK, sim[:, 1]))
        sim[:, [0, 2]] *= (1 - .07 * k)[:, None]
    if WHO == 'borgrim':                         # heavy old linen: it lies on the shoulders and hangs, nothing stands up
        for s, sd in SIDES:
            t, ax = arm_param(sim, s)
            k = smoothstep(-.10, .16, t) * (1 - .25 * smoothstep(.45, .75, t)) * (np.sign(sim[:, 0]) == sd) * (t > -.5)
            sim = ax * (.25 * k)[:, None] + sim * (1 - .25 * k)[:, None]
    fv, ff = subdivide(sim, hf, 1)
    fn = vertex_normals(fv, ff)
    lo_ = lambda r_, a, b: r_.uniform(a, b)

    def spec(r_, L1, L2, R0, sd):
        out, k = [], 2.5 if WHO == 'borgrim' else 1.0
        for i in range(9):                       # crook of the elbow
            out.append((r_.normal(0, .025), L1 + r_.normal(0, .04), r_.normal(0, .35), lo_(r_, .09, .16), lo_(r_, .008, .013), k * lo_(r_, .005, .008), r_.normal(0, .5)))
        for i in range(12):                      # fullness gathered at the shoulder seam and above the cuff
            out.append((lo_(r_, -math.pi, math.pi) * R0, lo_(r_, .03, .08), math.pi / 2 + r_.normal(0, .2), lo_(r_, .09, .15), lo_(r_, .008, .012), k * lo_(r_, .003, .006), r_.normal(0, .3)))
            out.append((lo_(r_, -math.pi, math.pi) * R0, L1 + L2 * (T_CUFF - 1.12), math.pi / 2 + r_.normal(0, .3), lo_(r_, .08, .15), lo_(r_, .007, .011), k * lo_(r_, .003, .007), r_.normal(0, .3)))
        for i in range(12):
            out.append((lo_(r_, -math.pi, math.pi) * R0, lo_(r_, .04, max(.06, L1 + L2 * (T_CUFF - 1.1))), (1 if (i % 3) else -1) * sd * lo_(r_, .25, .75), lo_(r_, .12, .20), lo_(r_, .010, .016), k * lo_(r_, .003, .006), r_.normal(0, .4)))
        return out
    d_ = arm_folds(fv, spec) + (fbm(fv * 20, 3, 5) - .5) * .004
    return fv + fn * d_[:, None], ff, sim[:len(v)], f, w_body[used]


up_hi, up_hf, up_v, up_f, up_w = build_upper()
_t = np.max([arm_param(up_v[up_f].mean(1), s_)[0] * (np.sign(up_v[up_f].mean(1)[:, 0]) == g_) for s_, g_ in SIDES], 0)
_arm = up_w[:, [i for i, n_ in enumerate(rig.names[:up_w.shape[1]]) if n_.startswith(('upperArm', 'foreArm', 'hand'))]].sum(1)[up_f].mean(1)
UP_BODY = ((_t < .42) & (up_v[up_f].mean(1)[:, 1] > J['chest'][1])) | (_arm < .5)
UP_BODY &= (up_v[up_f].mean(1)[:, 1] > J['foreArmL'][1]) | (np.abs(up_v[up_f].mean(1)[:, 0]) < .80 * J['foreArmL'][0])                              # faces of the trunk
SC = Surface(up_v, up_f)
ST = Surface(up_v, up_f[UP_BODY])
TRUNK = (up_v, up_f[UP_BODY], up_w)

# ---- bodice of Grete, leather waistcoat of Jost -----------------------------------------------------------------------------
VEST = {'laced': dict(low=Y_NECK - .165 * HK, wide=.080, hem=Y_BELT - .008, back=.022, arm=.215), 'plate': dict(low=Y_NECK - .070 * HK, wide=.082, hem=Y_BELT - .030, back=.034, arm=.215),
        'open': dict(low=Y_NECK - .330 * HK, wide=.090, hem=HIP + (.015 if WHO != 'arnt' else -.03), back=.030, arm=.235)}.get(WEAR('vest'))


def arm_cut(p, s, k=.026):
    """Signed distance to the armhole with a round bottom, positive inside the opening."""
    sd = 1 if s == 'L' else -1
    a = (p - J['upperArm' + s]) @ norm(norm(J['foreArm' + s] - J['upperArm' + s]) * .40 + V(sd * .80, .10, 0)) + VEST['back']
    b = p[..., 1] - (Y_NECK - VEST['arm'] * HK)
    return -k * np.logaddexp(-a / k, -b / k)


def on_arm(p, s, r=.095, t0=.32):
    t, ax = arm_param(p, s)
    return (np.sign(p[:, 0]) == (1 if s == 'L' else -1)) & (t > t0) & (np.linalg.norm(p - ax, axis=1) < r)


def neckline(p):
    """Signed distance to the neckline, positive inside the opening: a V for Jost, a deep round one for Grete."""
    y, lo = p[..., 1], VEST['low']
    if ROUNDV:
        half = VEST['wide'] * np.sqrt(np.clip((y - lo) / (.075 * HK), 0, 1)) + .004 * np.clip((y - lo) / .1, 0, 1)
    else:
        half = np.interp(y, [lo, lo + .20 * HK, Y_NECK - .05, Y_NECK + .05], [.012, .058, .092, .100])
        half = np.where(y < lo, .012 - (y - lo) * .16, half)                                          # hangs open below, too: nothing closes over this belly
    d = (half - np.abs(p[..., 0] - .004)) * .82
    return np.where(p[..., 2] > 0, np.where((y > lo) | OPENV, d, (y - lo)), y - (Y_NECK - .016))


def build_vest():
    keep = np.linalg.norm(tc * [1, 0, .8], axis=1) < np.interp(tc[:, 1], [Y_NECK - .36 * HK, Y_NECK - .20 * HK], [.30, .40])
    for s, sd in SIDES:
        keep &= ~((np.sign(tc[:, 0]) == sd) & (arm_cut(tc, s) > .050)) & ~on_arm(tc, s)
    sel = tights[(tc[:, 1] > VEST['hem'] - .05) & (tc[:, 1] < Y_NECK + .015) & keep]
    v, f, used = compact(body.v, body.f[sel])
    n, y = vertex_normals(v, f), v[:, 1]
    v0 = smooth_mesh(v + n * (.013 + .008 * PLATE + .012 * (1 - smoothstep(Y_BELT - .09, Y_BELT, y)) * OPENV)[:, None], f, 30 if PLATE else 6, .5, fixed=boundary(f, len(v)))
    v0 = SC.push_out(v0, .008, 2)
    v0 = SC.push_out(smooth_mesh(v0, f, 1, .4), .007, 2)
    if LACED:
        v0 = v0 - n * (.006 * np.exp(-((y - Y_BELT) / .04) ** 2))[:, None]
    hv, hf = subdivide(v0, f, 3)
    hn = vertex_normals(hv, hf)
    r_, RT, sp = np.random.default_rng(15), .19, []
    th, y_ = np.arctan2(hv[:, 0], hv[:, 2]), hv[:, 1]
    for i in range(20):                          # gathered at the waist
        L_ = r_.uniform(.07, .16)
        sp.append((r_.uniform(-math.pi, math.pi) * RT, Y_BELT + L_ * .42, math.pi / 2 + r_.normal(0, .2), L_, r_.uniform(.008, .014), r_.uniform(.002, .005), r_.normal(0, .25)))
    for i in range(6 if LACED else 3):  # pulled towards the lacing
        for sd in (1, -1):
            sp.append((sd * .060 + r_.normal(0, .01), Y_BELT + .03 + i * .034 + r_.normal(0, .008), sd * r_.normal(-.12, .14), r_.uniform(.08, .13), r_.uniform(.007, .010), r_.uniform(.002, .004), r_.normal(0, .3)))
    for sd in (1, -1):
        for i in range(4):
            sp.append((sd * (1.15 + r_.normal(0, .1)) * RT, Y_NECK - .24 * HK - i * .035, sd * r_.uniform(.5, .9), r_.uniform(.10, .16), r_.uniform(.009, .013), r_.uniform(.003, .005), r_.normal(0, .3)))
    d_ = folds(th * RT, y_, sp, wrap=2 * math.pi * RT) + (fbm(hv * 20, 3, 6) - .5) * .003
    if PLATE:                                    # hammered steel: a keel down the middle, shallow dents
        d_ = (fbm(hv * 14, 3, 6) - .5) * .005 + .005 * np.exp(-(np.abs(hv[:, 0]) / .030) ** 1.5) * (hv[:, 2] > 0) - .003 * smoothstep(.62, .75, fbm(hv * 26, 2, 9))
    return hv + hn * d_[:, None], hf, v0, f, w_body[used]


if VEST:
    ve_hi, ve_hf, ve_v, ve_f, ve_w = build_vest()
    _c = ve_v[ve_f].mean(1)
    gone = (np.max([arm_cut(_c, s) for s in 'LR'], 0) > .022) | on_arm(_c, 'L') | on_arm(_c, 'R') | (neckline(_c) > .026) | (_c[:, 1] < VEST['hem'] - .045)
    VE_F = ve_f[~gone]
    TRUNK = (np.concatenate([ve_v, up_v]), np.concatenate([VE_F, up_f[UP_BODY] + len(ve_v)]), np.concatenate([ve_w, up_w]))
    ST = Surface(TRUNK[0], TRUNK[1])

# ---- skirt: one closed bell from the belt down -------------------------------------------------------------------------------
LONG = SKIRT and Y_HEM < KNEE
NC, NR = sg(40, 32), sg(12, 9) if LONG else 7                # points around, points down
GC, GR = 14, 6 if LONG else 5                    # joints of the simulated cloth
SK_TOP = Y_BELT + .012
AX = lambda y: V(0, y, .004)
FLARE = .085 if LONG else .035 if APRON else .055

def build_skirt():
    pts, meta = [], []
    _a = np.max([arm_param(tv[tf].mean(1), s_)[0] * (np.sign(tv[tf].mean(1)[:, 0]) == g_) for s_, g_ in SIDES], 0)
    bare = Surface(tv, tf[_a < .35])             # without the arms
    reach = lambda y_, d: np.linalg.norm(bare.out(AX(y_), d) - AX(y_))
    for r in range(NR):
        t = r / (NR - 1)
        y = lerp(SK_TOP, Y_HEM, t)
        drop = (SK_TOP - y) / HK
        for c in range(NC):
            a = 2 * math.pi * c / NC
            d = V(math.sin(a), 0, math.cos(a))
            hip = max(reach(HIP + q, d) for q in (.06, .02, -.03))
            pts.append(AX(y) + d * (lerp(reach(SK_TOP, d) + .012, hip + .020, min(1, drop / .20)) + FLARE * smoothstep(.10, 1, t)))
            meta.append((a, t))
    v0, f = np.array(pts), grid_faces(NC, NR, True)
    if (vertex_normals(v0, f) * (v0 * [1, 0, 1])).sum() < 0:
        f = f[:, ::-1]
    hv, hf = subdivide(v0, f, 2)
    pins = smoothstep(Y_BELT - .055, Y_BELT - .02, hv[:, 1])
    cv, cf, _ = compact(body.v, body.f[tights[tc[:, 1] < Y_BELT + .06]])
    cv = cv + vertex_normals(cv, cf) * .012
    sim = cached(WHO + '_skirt', [hv, pins, cv, 'a'], lambda: cloth_sim(hv, hf, [(cv, cf)], pins=pins, frames=45, stiff=18, bend=2.5, mass=.5, damp=8, collide_dist=.004, thickness=.004))['v']
    sim = smooth_mesh(sim, hf, 3, .5)
    calm = smooth_mesh(sim, hf, 60, .5, fixed=boundary(hf, len(sim)))
    sim = lerp(calm, sim, .45)
    n_ = vertex_normals(sim, hf)
    n_ = -n_ if (n_ * (sim * [1, 0, 1])).sum() < 0 else n_
    r_, sp, R0, LN = np.random.default_rng(29 + ALL.index(WHO)), [], .22, SK_TOP - Y_HEM
    for a_ in np.linspace(-math.pi, math.pi, 15 if LONG else 12, endpoint=False):      # deep uneven pleats of heavy wool; calmer in front under an apron
        a_ += r_.normal(0, .09)
        k = lerp(.10, 1, smoothstep(.85, 1.25, abs(a_))) if APRON else 1
        sp.append((a_ * R0, lerp(SK_TOP, Y_HEM, r_.uniform(.48, .70)), math.pi / 2 + r_.normal(0, .05), r_.uniform(.85, 1.15) * LN, r_.uniform(.014, .024), k * r_.uniform(.010, .018), r_.normal(0, .05)))
    sim = sim + n_ * (folds(np.arctan2(sim[:, 0], sim[:, 2]) * R0, sim[:, 1], sp, wrap=2 * math.pi * R0) * (1 - smoothstep(Y_BELT - .12, Y_BELT - .05, sim[:, 1])))[:, None]
    return sim, hf, sim[:len(v0)], f, np.array(meta), calm[:len(v0)]


def skirt_at(grid, ang, t):
    """Point on a grid of the skirt by angle (0 = front) and depth t; bilinear."""
    c, r = np.mod(ang / (2 * math.pi), 1) * NC, min(max(t, 0), 1) * (NR - 1)
    c0, r0 = int(c) % NC, min(int(r), NR - 2)
    fc, fr = c - int(c), r - r0
    return lerp(lerp(grid[r0, c0], grid[r0, (c0 + 1) % NC], fc), lerp(grid[r0 + 1, c0], grid[r0 + 1, (c0 + 1) % NC], fc), fr)


GRID = []
if SKIRT:
    sk_hi, sk_hf, sk_v, sk_f, sk_meta, sk_calm = build_skirt()
    SK = sk_v.reshape(NR, NC, 3)
    SKC = smooth_grid(sk_calm.reshape(NR, NC, 3), 3, .5, wrap=True)      # without the pleats: here lies the apron, and here sit the joints
    for r in range(GR):
        for c in range(GC):
            a = 2 * math.pi * (c + .5) / GC
            turn = min(a, 2 * math.pi - a) / math.pi
            par = 'hips' if r == 0 else f"skirt{'F' if turn < .36 else 'S' if turn < .68 else 'B'}{'L' if a < math.pi else 'R'}{1 if r <= GR // 2 else 2}"
            GRID.append(rig.add_bone(f'skirt_{r}_{c}', par, skirt_at(SKC, a, r / (GR - 1))))


def skirt_weights(ang, t):
    """Four joints around every point; eased, so that the cloth is smooth across the lines of the grid."""
    ang, t = np.atleast_1d(np.asarray(ang, float)), np.atleast_1d(np.asarray(t, float))
    gc, gr = np.mod(ang / (2 * math.pi) * GC - .5, GC), np.clip(t, 0, 1) * (GR - 1)
    w = np.zeros((len(ang), len(rig.names)), np.float32)
    c0, r0 = np.floor(gc).astype(int), np.clip(np.floor(gr), 0, GR - 2).astype(int)
    fc, fr = smoothstep(0, 1, gc - c0), smoothstep(0, 1, gr - r0)
    first = rig.names.index(GRID[0])
    for dc, dr, k in ((0, 0, (1 - fc) * (1 - fr)), (1, 0, fc * (1 - fr)), (0, 1, (1 - fc) * fr), (1, 1, fc * fr)):
        np.add.at(w, (np.arange(len(ang)), first + (r0 + dr) * GC + (c0 + dc) % GC), k)
    return w


# ---- trousers; under the skirts only woollen stockings ------------------------------------------------------------------------
def build_trousers():
    y1 = HIP - .04 if SKIRT else HIP + .06
    sel = tights[(tc[:, 1] < y1) & (tc[:, 1] > Y_BOOT - .05)]
    v, f, used = compact(body.v, body.f[sel])
    n = vertex_normals(v, f)
    leg = 1 - smoothstep(HIP - .10, HIP + .04, v[:, 1])
    v0 = smooth_mesh(v + n * (.005 + .015 * leg)[:, None], f, 2, .4)
    hv, hf = subdivide(v0, f, 2)
    r_ = np.random.default_rng(6)
    d_ = np.zeros(len(hv))
    for s, sd in SIDES:
        an = np.arctan2(hv[:, 0] - J['shin' + s][0], hv[:, 2] - J['shin' + s][2])
        sp = []
        for i in range(14):
            sp.append((r_.uniform(-math.pi, math.pi) * .085, KNEE + r_.normal(.02, .06), r_.normal(0, .4), r_.uniform(.08, .16), r_.uniform(.008, .014), r_.uniform(.003, .007), r_.normal(0, .4)))
            sp.append((r_.uniform(-math.pi, math.pi) * .085, Y_BOOT + r_.uniform(.02, .07), r_.normal(0, .3), r_.uniform(.10, .16), r_.uniform(.009, .014), r_.uniform(.004, .008), r_.normal(0, .3)))
        for i in range(8):
            sp.append((r_.uniform(-1.4, 1.4) * .085, r_.uniform(KNEE + .1, HIP - .02), -sd * r_.uniform(.2, .8), r_.uniform(.12, .20), r_.uniform(.010, .016), r_.uniform(.003, .006), r_.normal(0, .4)))
        d_ += folds(an * .085, hv[:, 1], sp, wrap=2 * math.pi * .085) * (np.sign(hv[:, 0]) == sd)
    return hv + vertex_normals(hv, hf) * d_[:, None], hf, hv[:len(v)], f, w_body[used]


tr_hi, tr_hf, tr_v, tr_f, tr_w = build_trousers()

# ---- things laid on the garments -----------------------------------------------------------------------------------------------
parts = {}


def add(name, material, grid, w, wrap=False, **attr):
    """Register a grid patch; w = weights per grid point (or a bone name). Turned outwards by its volume or, given `out`, by that direction."""
    out = attr.pop('out', None)
    nr, nc = grid.shape[:2]
    w = rig.one(nr * nc, w) if isinstance(w, str) else w
    p = grid_part(name, material, grid, wrap, False, w)
    if out is not None:
        bad = np.einsum('ij,j->', p.nrm, np.asarray(out, float)) < 0
    else:
        q_ = p.pos[p.tris] - p.pos.mean(0)
        bad = np.einsum('ij,ij', np.cross(q_[:, 0], q_[:, 1]), q_[:, 2]) < 0
    if bad:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    uv = grid_uv(grid, wrap).reshape(-1, 2)
    p.size = np.array([1e3 if wrap else uv[:, 0].max(), uv[:, 1].max()])
    p.param = p.uv / uv.max(0)
    p.edge = np.zeros(len(p.pos))
    for k, x in attr.items():
        setattr(p, k, x)
    parts[name] = p
    return p


on_trunk = lambda G: transfer_weights(np.asarray(G).reshape(-1, 3), *TRUNK)
soft_ring = lambda r: np.convolve(np.r_[r[-2:], r, r[:2]], [.1, .2, .4, .2, .1], 'valid')


def ring_dirs(n, a0=0.0, a1=2 * math.pi, end=False):
    a = np.linspace(a0, a1, n, endpoint=end)
    return a, np.stack([np.sin(a), np.zeros(n), np.cos(a)], 1)      # 0 = front, positive towards the left side (+X)


def outward(G, c):
    N = grid_normals(G)
    return N if np.einsum('ijk,ijk->', N, G - c) > 0 else -N


# collar of the dress or band of the shirt
neck_c = lambda y: V(0, y, lerp(J['neck'][2], J['head'][2], (y - Y_NECK) / (J['head'][1] - Y_NECK)) - .004)
NK = Surface(tv, tf[(np.abs(tv[tf][:, :, 0]).max(1) < .15) & (tv[tf][:, :, 1].min(1) > Y_NECK - .13)])
a_n, d_n = ring_dirs(22)
fr_ = (np.cos(a_n) + 1) / 2
base_y = Y_NECK - .004 - T.get('throat', .050) * HK * fr_ ** 1.6
_nk = bf[(np.abs(bc[:, 0]) < .10 * HK) & (bc[:, 1] > Y_NECK - .02) & (bc[:, 1] < Y_NECK + .055 * HK) & (np.hypot(bc[:, 0], bc[:, 2] - J['neck'][2]) < .085)]
NKS = Surface(body.v, body.f[_nk])               # the bare neck itself, above the shoulders
br = np.array([[np.linalg.norm((NKS.out(neck_c(y), q, .3) - neck_c(y)) * [1, 0, 1]) for q in d_n] for y in Y_NECK + np.array([.012, .024, .036]) * HK])
br = soft_ring(np.clip(np.where(br > .03, br, np.nan_to_num(np.nanmedian(np.where(br > .03, br, np.nan)), nan=.058)).max(0), .042, .072))
br = br + .010 * (1 - fr_)
rc_ = soft_ring(np.array([np.linalg.norm((SC.out(neck_c(y), q) - neck_c(y)) * [1, 0, 1]) for q, y in zip(d_n, base_y)]))
HIGH = T.get('collar', .022)
rows = [[SC.out(neck_c(y) - V(0, .032, 0), q) - q * .003 for q, y in zip(d_n, base_y)]]
for h, k, o in ((-.006, .1, .000), (.004, .35, .006), (.45 * HIGH, .9, .008), (HIGH, 1, .008), (HIGH + .002, 1, .003), (.4 * HIGH, 1, .000)):
    rows.append([neck_c(y) * [1, 0, 1] + q * (lerp(r_, r, k) + o) + V(0, y + h, 0) for q, r_, r, y in zip(d_n, rc_, br, base_y)])
G = smooth_grid(np.array(rows), 1, .3, wrap=True)
add('collar', 'cloth_pass', G, transfer_weights(G.reshape(-1, 3), body.v, body.f[bf], w_body), wrap=True, kind='collar')


def arm_ring(s, t, n, surf, gap):
    """Closed ring around the arm at arm_param t."""
    a0, b0, c0 = J['upperArm' + s], J['foreArm' + s], J['hand' + s]
    p, ax = (lerp(b0, c0, t - 1), norm(c0 - b0)) if t >= 1 else (lerp(a0, b0, t), norm(b0 - a0))
    fr = frame(ax, -body.palm_normal(s.lower()))
    q = np.array([fr[:, 1] * math.cos(x) + fr[:, 2] * math.sin(x) for x in np.linspace(0, 2 * math.pi, n, endpoint=False)])
    r = np.array([np.linalg.norm(surf.out(p, d, .16, default=p + d * .045) - p) for d in q])
    r = np.minimum(soft_ring(r), np.median(r) * 1.2)
    return p + q * (r + gap)[:, None]


def arm_weights(G, s):
    w = rig.one(G.shape[0] * G.shape[1], 'foreArm' + s)
    rig.split_twist(w, G.reshape(-1, 3))
    return w


for s, sd in SIDES:
    if BARE:                                     # torn off and hemmed
        prof = [(T_CUFF - .07, .000), (T_CUFF - .05, .0045), (T_CUFF + .03, .0040), (T_CUFF + .04, .0010), (T_CUFF + .01, -.0050)]
    elif ROLLED:                                 # rolled-up sleeve: two soft turns
        prof = [(T_CUFF + .005, -.003), (T_CUFF + .03, .003), (T_CUFF, .0115), (T_CUFF - .06, .0140), (T_CUFF - .105, .0115), (T_CUFF - .115, .0145), (T_CUFF - .18, .0155), (T_CUFF - .23, .002)]
    else:                                        # a narrow cuff
        prof = [(T_CUFF - .10, .000), (T_CUFF - .10, .0055), (T_CUFF + .035, .0040), (T_CUFF + .045, .0015), (T_CUFF + .025, -.0060)]
    G = np.array([arm_ring(s, t, 12, hull, g + .002) for t, g in prof])
    if ROLLED and not BARE:
        i_, j_ = np.mgrid[0:len(prof), 0:12]
        c = G.mean(1, keepdims=True)
        G = c + (G - c) * (1 + .045 * np.sin(j_ * 2.4 + i_ * .9 + sd) * (i_ > 1) + .03 * np.sin(j_ * 1.1 - i_))[..., None]
    add('cuff' + s, 'cloth_pass', G, transfer_weights(G.reshape(-1, 3), up_v, up_f, up_w) if BARE or T_CUFF < 1 else arm_weights(G, s), wrap=True, kind='roll' if ROLLED and not BARE else 'cuff')

# ---- aprons: Veit's of leather with a bib, Grete's of linen from the waist; the lower part rides on the skirt ---------------------


def trunk_grid(ys, angs, gap, smooth=6, on=None):
    """Rows of heights, columns of angles: a calm shell that stays clear of what is below it."""
    r0 = np.array([[np.linalg.norm((on or ST).out(AX(y), V(math.sin(x), 0, math.cos(x))) - AX(y)) for x in angs] for y in ys])
    r1 = smooth_grid(r0[..., None], smooth, .5)[..., 0]
    r1 = r1 + max((r0 - r1).max(), 0) * .9
    D_ = np.stack([np.sin(angs), 0 * angs, np.cos(angs)], 1)
    return np.array([[AX(y) + q * (r + gap) for q, r in zip(D_, rw)] for y, rw in zip(ys, r1)])


def skirt_patch(a0, a1, t0, t1, nr, nc, gap, taper=0.0):
    """Calm shell over the skirt; returns grid and the (angle, t) of its points."""
    A_, T_ = np.meshgrid(np.linspace(-1, 1, nc), np.linspace(0, 1, nr))
    ang, tt = (a0 + a1) / 2 + A_ * (a1 - a0) / 2 * (1 - taper * T_), lerp(t0, t1, T_)
    base = np.array([[skirt_at(SKC, x, t) for x, t in zip(*q)] for q in zip(ang, tt)])
    out_ = norm(base * [1, 0, 1])
    over = np.array([[np.dot(skirt_at(SK, x, t) - b, o) for x, t, b, o in zip(*q)] for q in zip(ang, tt, base, out_)])
    N = outward(base, V(0, base[..., 1].mean(), 0))
    lift = smooth_grid(np.maximum(over, 0)[..., None], 2, .5)
    return smooth_grid(base + N * (gap + np.maximum(over[..., None], lift)), 1, .4), ang, tt


pad = lambda q: np.pad(q, 1, mode='edge').ravel()
if APRON:
    wide_, t1_, th_ = .95, 1.0, .0050
    G, ang, tt = skirt_patch(-wide_, wide_, .0, t1_, 8, 11, .005, -.10)

    def clear(G, gap):
        """The corners of a patch move out until the skirt lies below it everywhere, not only at the corners."""
        sk_ = Surface(sk_v, sk_f)
        for _ in range(8):
            fine = np.array([[lerp(lerp(G[r, c], G[r, c + 1], u), lerp(G[r + 1, c], G[r + 1, c + 1], u), v) for c in range(G.shape[1] - 1) for u in (0, .33, .67, 1)] for r in range(G.shape[0] - 1) for v in (0, .5, 1)])
            o = norm(fine * [1, 0, 1])
            hit = np.array([[sk_.out(AX(p[1]), q, .5) for p, q in zip(*rw)] for rw in zip(fine, o)])
            lack = gap - ((fine - hit) * o).sum(-1)
            if lack.max() < .001:
                break
            for r in range(G.shape[0]):
                for c in range(G.shape[1]):
                    k = max(lack[max(3 * (r - 1), 0):3 * r + 3, max(4 * (c - 1), 0):4 * c + 4].max(), 0)
                    G[r, c] += norm(G[r, c] * [1, 0, 1]) * k * .7
        return G
    G = clear(G, .0055)
    S = shell(G, outward(G, V(0, G[..., 1].mean(), 0)), th_, sink=.001, sides='blr')
    pa, pt = np.pad(ang, ((0, 1), (1, 1)), mode='edge').ravel(), np.pad(tt, ((0, 1), (1, 1)), mode='edge').ravel()
    add('apron', 'cloth_pass', S, skirt_weights(pa, pt), kind='apron', out=V(0, 0, 1))
if APRON:
    ys = np.linspace(Y_NECK - .165 * HK, Y_BELT - .004, 6)
    G = trunk_grid(ys, np.linspace(-.80, .80, 9), .005, 2)
    G = V(0, 0, 0) + G * np.stack([np.interp(np.linspace(0, 1, 6), [0, .55, 1], [.62, .86, 1])[:, None].repeat(9, 1), np.ones((6, 9)), np.ones((6, 9))], -1)      # narrower towards the top
    G = ST.push_out(G.reshape(-1, 3), .006, 2).reshape(G.shape)
    S = shell(G, outward(G, V(0, Y_BELT + .2, 0)), .0040, sink=.002, sides='tlr')
    add('bib', 'cloth_pass', S, on_trunk(S), kind='apron', out=V(0, 0, 1))
    BIB = G

# ---- belt or band at the waist --------------------------------------------------------------------------------------------------
ON = Surface(np.concatenate([TRUNK[0], *([sk_v] if SKIRT else []), *([parts[k].pos for k in ('apron', 'bib') if k in parts])]),
             np.concatenate([tri_faces(TRUNK[1]), *([tri_faces(sk_f) + len(TRUNK[0])] if SKIRT else [])] + [parts[k].tris + len(TRUNK[0]) + len(sk_v) + (len(parts['apron'].pos) if k == 'bib' else 0) for k in ('apron', 'bib') if k in parts]))
hipsw = lambda G: rig.mix(G.shape[0] * G.shape[1], hips=np.full(G.shape[0] * G.shape[1], .8), spine=np.full(G.shape[0] * G.shape[1], .2))
BW = {'schlaeger': .036, 'varga': .027, 'borgrim': .030, 'prisoner': .009, 'raeuber': .020}.get(WHO, .023)           # half the width of the belt
a_b, d_b = ring_dirs(26)
rr = np.array([max(np.linalg.norm(ON.out(AX(Y_BELT + h), q) - AX(Y_BELT + h)) for h in (BW, .6 * BW, 0, -.6 * BW, -BW)) for q in d_b])
rr = np.maximum(soft_ring(rr), rr - .002) + (.0045 if OPENV else .0015)
dip = .012 if not SKIRT else .004
G = np.array([[AX(Y_BELT + h - dip * math.cos(x)) + q * (r + o) for q, r, x in zip(d_b, rr, a_b)] for h, o in ((BW, -.008), (BW * .92, .0030), (-BW * .92, .0030), (-BW, -.008))])
add('belt', 'leather_metal', G, hipsw(G), wrap=True, kind='strap' if WHO == 'prisoner' else 'belt')


def on_belt(ang, h=0.0, out=0.0):
    k = np.interp(ang % (2 * math.pi), np.r_[a_b, 2 * math.pi], np.r_[rr, rr[0]])
    return V(math.sin(ang), 0, math.cos(ang)) * (k + .003 + out) + AX(Y_BELT + h - dip * math.cos(ang))


def buckle(c, right, up, out, w, h, bar=.0040, th=.004, n=12):
    """Rounded rectangular frame."""
    path = []
    for i in range(n):
        cx, cy = math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)
        k = (abs(cx) ** 4 + abs(cy) ** 4) ** -.25
        path.append((c + right * cx * k * w / 2 + up * cy * k * h / 2, norm(right * cx * k * h + up * cy * k * w)))
    G = np.array([[p + s * x + out * y for x, y in ((-bar, 0), (-bar * .6, th), (bar * .6, th), (bar, 0))] for p, s in path])
    return np.concatenate([G, G[:1]], 0)


def cord(pts, nrm, r, seg=4, closed=False, flat=1.0):
    """Round string along points; nrm = outward directions."""
    pts, nrm = np.asarray(pts, float), np.asarray(nrm, float)
    t = norm(np.roll(pts, -1, 0) - np.roll(pts, 1, 0)) if closed else norm(np.gradient(pts, axis=0))
    s = norm(np.cross(t, nrm))
    o = np.cross(s, t)
    r = np.broadcast_to(np.asarray(r, float), (len(pts),))
    an = np.linspace(0, 2 * math.pi, seg, endpoint=False) + math.pi / seg
    G = np.array([pts + (s * math.cos(x) + o * math.sin(x) * flat) * r[:, None] for x in an]).transpose(1, 0, 2)
    return np.concatenate([G, G[:1]], 0) if closed else G


if WHO != 'prisoner':
    c_, o_ = on_belt(0), norm(V(0, -.05, 1))
    r_x = norm(np.cross(V(0, 1, 0), o_))
    add('buckle', 'leather_metal', buckle(c_, r_x, V(0, 1, 0), o_, BW * 2.5, BW * 2.7), 'hips', kind='brass' if WHO in ('varga', 'borgrim', 'irla') else 'iron', out=o_)
if APRON:                                        # straps of the bib around the neck, tie of the apron
    for s, sd in SIDES:
        top = BIB[0, 7 if sd > 0 else 1]
        way = [top - V(0, .012, 0)]
        for y, x in ((Y_NECK - .09 * HK, .074), (Y_NECK - .035 * HK, .070), (Y_NECK + .004, .062)):
            way.append(ST.out(V(sd * x, y, -.01), V(0, .25, 1)) + V(0, 0, .003))
        way.append(neck_c(Y_NECK + .010) + V(sd * .066, .012, -.030))
        q = catmull(way, 9)
        G = cord(q, norm(q - V(0, Y_NECK - .15, -.03)), .0085, 4, flat=.25)
        add('strap' + s, 'leather_metal', G, on_trunk(G), kind='strap')
        p_ = parts['strap' + s]                  # under the cloak nobody sees them, and at the neck they would only poke through
        m_ = p_.pos[p_.tris].mean(1)
        p_.tris = p_.tris[(m_[:, 2] > J['neck'][2] + .030) & (m_[:, 1] < Y_NECK - .035 * HK)]
# fmt: buttons and lacing
if LACED:                                        # laced bodice: a cord that crosses between two rows of eyelets
    ys = np.linspace(Y_BELT + .040, VEST['low'] - .012, 6)
    eye = [[ST.out(V(sd * lerp(.012, .024, i / 5), y, 0), V(0, 0, 1)) + V(0, 0, .0035) for sd in (1, -1)] for i, y in enumerate(ys)]
    for k in (0, 1):
        q = [eye[i][(i + k) % 2] for i in range(6)]
        G = cord(q, np.repeat(V(0, 0, 1)[None], 6, 0), .0024, 4)
        add(f'lace{k}', 'leather_metal', G, on_trunk(G), kind='cord')
if OPENV:
    for i in range(4):                           # wooden buttons of the waistcoat, none of them closed
        y = lerp(Y_BELT + .05, VEST['low'] - .005, i / 3)
        c = ST.out(V(-.040 - (y < VEST['low']) * (VEST['low'] - y) * .16, y, 0), V(0, 0, 1))
        G = np.array([[c + V(math.cos(x) * r_, math.sin(x) * r_, z) for x in np.linspace(0, 2 * math.pi, 7, endpoint=False)] for r_, z in ((.0105, .000), (.0100, .0045), (.0055, .0060), (.0001, .0050))])
        add(f'button{i}', 'leather_metal', G, np.repeat(on_trunk(c[None]), 28, 0), wrap=True, kind='horn', out=V(0, 0, 1))


# ---- shawl and short cloak: in the pose of rest, hung over shoulders and arms as a cloth hangs, then taken back into the bind pose ------
def unskin(v, w, pose=None):
    M = rig.world(pose)
    S = np.stack([M[n] @ rig.ibm(n) for n in rig.names])
    A = np.einsum('vb,bij->vij', pad_w(w), S)
    return np.linalg.solve(A, np.concatenate([v, np.ones((len(v), 1))], 1)[..., None])[:, :3, 0]


def cape_weights(v, t):
    """Yoke on chest and shoulders; over the arms partly on them; the back on the cape chain."""
    x, yr = np.abs(v[:, 0]), v[:, 1]
    side = smoothstep(.095, .175, x)
    low = smoothstep(P['upperArmL'][1] - .02, P['upperArmL'][1] - .20, yr)
    arm = side * lerp(.60, .97, low)
    if CS_.get('behind'):                        # long: only the shoulders move it
        down = smoothstep(P['upperArmL'][1] + .02, P['upperArmL'][1] - .16, yr)
        arm = side * .45 * (1 - down)
        hang = smoothstep(P['cape1'][1] + .10, P['cape1'][1] - .04, yr)
        k2, k3 = smoothstep(P['cape1'][1], P['cape2'][1] - .02, yr), smoothstep(P['cape2'][1], P['cape3'][1] - .02, yr)
        bk = (1 - arm) * hang
        g_ = v[:, 0] > 0
        return rig.mix(len(v), chest=1 - arm - bk, shoulderL=arm * g_, shoulderR=arm * ~g_, cape1=bk * (1 - k2), cape2=bk * k2 * (1 - k3), cape3=bk * k2 * k3)
    bk = (1 - side) * smoothstep(.02, -.03, v[:, 2]) * smoothstep(P['cape1'][1] + .10, P['cape1'][1] - .04, yr)
    k2 = smoothstep(P['cape1'][1], P['cape2'][1] - .02, yr)
    sg = v[:, 0] > 0
    sh = arm * (1 - low) * .5
    return rig.mix(len(v), chest=(1 - arm - bk) * lerp(1, .6, low * (v[:, 2] > 0)), spine=(1 - arm - bk) * .4 * low * (v[:, 2] > 0), shoulderL=sh * sg, shoulderR=sh * ~sg, upTwistL=(arm - sh) * sg * .5, upTwistR=(arm - sh) * ~sg * .5,
                   upperArmL=(arm - sh) * sg * .5, upperArmR=(arm - sh) * ~sg * .5, cape1=bk * (1 - k2), cape2=bk * k2)


CS_ = WEAR('cape')
CNC, CNR = 31, CS_.get('rows', 11) if CAPE else 11


def build_cape():
    src_ = [(up_v, up_f, up_w)] + ([(ve_v, VE_F, ve_w)] if VEST else []) + [(parts[k].pos, parts[k].tris, parts[k].w) for k in ('strapL', 'strapR', 'bib') + (('belt',) if CS_.get('behind') else ()) if k in parts]
    vs, fs, n0 = [], [], 0
    if CS_.get('behind'):                        # a long cloak hangs behind the arms, not over them
        fc_ = up_v[tri_faces(up_f)].mean(1)
        src_[0] = (up_v, tri_faces(up_f)[np.max([np.where(np.sign(fc_[:, 0]) == sd, arm_param(fc_, s)[0], -1) for s, sd in SIDES], 0) < .22], up_w)
    for v, f, w in src_:
        vs.append(rig.skin(v, pad_w(w)))
        fs.append(tri_faces(f) + n0)
        n0 += len(v)
    hs = Surface(np.concatenate(vs), np.concatenate(fs))
    dy = P['neck'][1] - J['neck'][1]
    y_top = Y_NECK + dy + CS_['top'] * HK
    al = np.linspace(CS_['open'], 2 * math.pi - CS_['open'], CNC)
    al = np.where(al > math.pi, al - 2 * math.pi, al)              # 0 = front, left positive
    ys = np.linspace(y_top, y_top - CS_.get('to', .66) * HK, 45)
    c0 = lambda y: V(0, y, lerp(J['neck'][2] - .006, J['chest'][2] + .010, smoothstep(y_top - .02, y_top - .14, y)))
    back_ = lambda a, y: math.copysign(lerp(abs(a), math.pi - (math.pi - abs(a)) * (math.pi - CS_['open'] - CS_.get('behind', 0)) / (math.pi - CS_['open']), smoothstep(y_top - .05, y_top - .26, y)), a)      # its front edges run back under the arms
    dir_ = lambda a, y: V(math.sin(back_(a, y)), 0, math.cos(back_(a, y)))
    R_ = np.array([[np.linalg.norm(hs.out(c0(y), dir_(a, y), .5, default=c0(y) + dir_(a, y) * .055) - c0(y)) for a in al] for y in ys])
    for i in range(1, len(R_)):                                    # it hangs from the widest place above and sinks back towards the body below it: heavy wool, no bell
        R_[i] = np.maximum(R_[i] + .004, R_[i - 1] - CS_['slope'] * abs(ys[i] - ys[i - 1]))
    for _ in range(3):
        R_[:, 1:-1] = np.maximum(R_[:, 1:-1], (R_[:, :-2] + 2 * R_[:, 1:-1] + R_[:, 2:]) / 4) * .5 + ((R_[:, :-2] + 2 * R_[:, 1:-1] + R_[:, 2:]) / 4) * .5
    R_ = R_ + .006 + CS_['off'] * smoothstep(.05, .5, np.linspace(0, 1, 45))[:, None]
    pts, meta = np.zeros((CNR, CNC, 3)), np.zeros((CNR, CNC, 2))
    for c, a in enumerate(al):
        line = np.array([c0(y) + dir_(a, y) * r for y, r in zip(ys, R_[:, c])])
        s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
        t_ = np.linspace(0, 1, CNR) ** .9
        s0_ = .046 * HK * np.exp(-((abs(a) - CS_['open']) / .75) ** 2)                                                        # the collar falls away towards the front edges
        L_ = min(CS_['len'](a) * HK, s_[-1])
        for j in range(3):
            pts[:, c, j] = np.interp(s0_ + t_ * (L_ - s0_), s_, line[:, j])
        meta[:, c] = np.stack([np.full(CNR, c / (CNC - 1)), t_], 1)
    pts = smooth_grid(pts, 2, .45)
    v0, f = pts.reshape(-1, 3), grid_faces(CNC, CNR)
    if (vertex_normals(v0, f) * (v0 - c0(y_top - .1))).sum() < 0:
        f = f[:, ::-1]
    hv, hf = subdivide(v0, f, 2)
    m0 = subdivide(np.c_[meta.reshape(-1, 2), np.zeros(len(v0))], f, 2, simple=True)[0]
    n_ = vertex_normals(hv, hf)
    u_, t_ = m0[:, 0], m0[:, 1]
    r_, h = np.random.default_rng(5), np.zeros(len(hv))
    for i, c_ in enumerate(np.linspace(.03, .97, CS_['pleats']) + r_.normal(0, .015, CS_['pleats'])):      # folds that fall from the shoulders and open towards the hem
        t0, w_, H_ = r_.uniform(.12, .38), r_.uniform(.018, .030), CS_['deep'] * r_.uniform(.7, 1.3)
        x_ = u_ - c_ - .010 * np.sin(t_ * 5 + i)
        ww = w_ * (.75 + .7 * t_)
        h += H_ * smoothstep(t0, t0 + .4, t_) * (np.exp(-(x_ / ww) ** 2) - .5 * np.exp(-((np.abs(x_) - 1.8 * ww) / ww) ** 2))
    hv = hv + n_ * (h + (fbm(hv * 18, 3, 5) - .5) * .004)[:, None]
    k = len(v0)
    w, wh = cape_weights(hv[:k], t_[:k]), cape_weights(hv, t_)
    lo_ = hs.push_out(hv[:k], .020, 2)
    return unskin(hv, wh), hf, unskin(lo_, w), f, np.c_[u_, t_][:k], w, lo_


if CAPE:
    ck_hi, ck_hf, ck_v, ck_f, ck_m, ck_w, ck_rest = build_cape()
    CK = ck_rest.reshape(CNR, CNC, 3)
    if WHO == 'varga':                           # two brass discs hold the cloak on the shoulders
        for nm, c0_ in (('discA', CK[2, 1]), ('discB', CK[2, -2])):
            o_ = norm(V(c0_[0] * 1.2, .25, 1))
            c = c0_ + o_ * .004
            r1_ = norm(np.cross(V(0, 1, 0), o_))
            u1_ = np.cross(o_, r1_)
            G = np.array([[c + (r1_ * math.cos(x) + u1_ * math.sin(x)) * .027 * q_ + o_ * z for x in np.linspace(0, 2 * math.pi, 12, endpoint=False)] for q_, z in ((1.0, -.002), (.97, .0030), (.80, .0046), (.70, .0030), (.45, .0040), (.001, .0056))])
            w_ = rig.one(G.shape[0] * 12, 'chest')
            add(nm, 'leather_metal', unskin(G.reshape(-1, 3), w_).reshape(G.shape), w_, wrap=True, kind='brass', out=o_)

# ---- neckerchief: Jost's of ochre wool ----------------------------------------------------------------------------------------------
nf_ = bf[(np.abs(bc[:, 0]) < .15) & (bc[:, 1] > Y_NECK - .08)]
if SCARF:
    a, d = ring_dirs(20)
    SN_ = Surface(body.v, body.f[nf_])
    C0 = V(0, 0, J['neck'][2] + .004)
    RN = np.minimum(soft_ring(np.array([np.linalg.norm(SN_.out(C0 + V(0, Y_NECK - .012, 0), dd, .22, default=C0 + V(0, Y_NECK - .012, 0) + dd * .085) - C0 - V(0, Y_NECK - .012, 0)) for dd in d])), .110) - .004
    fr2, rows = (np.cos(a) + 1) / 2, []
    for k, (h, o) in enumerate(((.034, -.012), (.042, -.002), (.036, .010), (.018, .019), (-.004, .025), (-.026, .030), (-.042, .022), (-.050, .008))):
        wob = .004 * np.sin(a * 3 + k * .8) + .003 * np.sin(a * 5 + 1.3 * k)
        y = Y_NECK + h * (1 - .20 * fr2) - .046 * fr2 ** 2 - .006 + .005 * np.sin(a * 2 + .6)
        rows.append(C0 + d * (RN + o + wob + .010 * fr2 * (h < 0))[:, None] + np.stack([0 * a, y, 0 * a], 1))
    G = np.array(rows)
    over_ = [(up_v, tri_faces(up_f))] + ([(ve_v, tri_faces(VE_F))] if VEST else [])      # over shirt and vest; a cloak lies over it
    n0_ = np.cumsum([0] + [len(v_) for v_, _ in over_])
    OV_ = Surface(np.concatenate([v_ for v_, _ in over_]), np.concatenate([f_ + k_ for (_, f_), k_ in zip(over_, n0_)]))
    for r, g_ in ((2, -.004), (3, .006), (4, .012), (5, .012), (6, .006), (7, -.006)):
        for c, dd in enumerate(d):
            o_ = V(0, G[r, c, 1], C0[2])
            rr_ = np.linalg.norm((OV_.out(o_, dd, .22, default=o_) - o_)[[0, 2]])
            r1_ = np.linalg.norm((G[r, c] - o_)[[0, 2]])
            G[r, c, [0, 2]] = (o_ + dd * max(r1_, min(rr_ + g_, r1_ + .010 + .035 * fr2[c])))[[0, 2]]
    if not T.get('cape'):                         # over the shoulders it lies on the shirt and does not sink into it
        for r, g_ in ((3, .020), (4, .017), (5, .014), (6, .010), (7, .002)):
            for c in range(len(d)):
                hit = OV_.out(G[r, c] - V(0, .12, 0), V(0, 1, 0), .20, default=G[r, c] - V(0, 1, 0))
                G[r, c, 1] += np.clip(hit[1] + g_ - G[r, c, 1], 0, .06) * math.sin(a[c]) ** 2
    G = smooth_grid(G, 1, .25, wrap=True)
    add('scarf', 'cloth_pass', G, transfer_weights(G.reshape(-1, 3), body.v, body.f[bf], w_body), wrap=True, kind='scarf')
    kc = G[4, 0] + V(.012, -.012, .004)
    G = np.array([[kc + V(math.cos(x) * r_ * .95, y_ + .006 * math.sin(x * 2), math.sin(x) * r_ * .72) for x in np.linspace(0, 2 * math.pi, 8, endpoint=False)] for y_, r_ in ((.022, .005), (.016, .017), (.000, .0225), (-.014, .017), (-.020, .006))])
    add('knot', 'cloth_pass', G, np.repeat(on_trunk((kc - V(0, .05, .02))[None]), 40, 0), wrap=True, kind='scarf')
    for i, (dx, L_, w_) in enumerate(((-.026, .085, .040), (.024, .105, .044))):
        rows = []
        for r in range(5):
            t = r / 4
            cx, yy = kc[0] + dx * (.25 + .95 * t), kc[1] - .010 - L_ * t
            rows.append([ST.out(V(cx + (c_ / 3 - .5) * w_ * (.40 + .75 * t), yy - abs(c_ / 3 - .5) * -.02 * t, 0), V(0, 0, 1)) + V(0, 0, .012 * (1 - t) + .006 + (.004 if c_ in (1, 2) else 0) + .004 * math.sin(c_ * 2 + i)) for c_ in range(4)])
        G = np.array(rows)
        G[0, :, 2] = np.minimum(G[0, :, 2], kc[2])
        add(f'end{i}', 'cloth_pass', G, on_trunk(G), kind='scarf_end', out=V(0, 0, 1))


# ==== what they carry: one picture of its own (leather_own) ============================================================================================
OWN = 'leather_own'
from_bind = lambda G, w: unskin(np.asarray(G).reshape(-1, 3), w).reshape(np.shape(G))      # laid out in the pose of rest


def lathe(name, base, axis, sx, sy, prof, seg, kind, w, flat=1.0, mat=None, **kw):
    """Turned body: prof = [(along the axis, radius)]."""
    G = np.array([[base + axis * h + (sx * math.cos(x) + sy * flat * math.sin(x)) * r for x in np.linspace(0, 2 * math.pi, seg, endpoint=False)] for h, r in prof])
    return add(name, mat or OWN, G, w if isinstance(w, str) else w(G), wrap=True, kind=kind, **kw)


def arrow(name, nock, d, length, w, right, roll=0.0, head=True, r=.0040, feather=.095):
    """Shaft from the nock along d, three feathers behind it, a small leaf-shaped point."""
    s1 = norm(np.cross(d, right))
    s2 = np.cross(d, s1)
    lathe(name + '_s', nock, d, s1, s2, [(-.004, .001), (-.003, r), (length, r * .8)], 4, 'shaft', w)
    for i in range(3):
        x = roll + 2 * math.pi * i / 3
        o = s1 * math.cos(x) + s2 * math.sin(x)
        G = np.array([[nock + d * (.016 + feather * t) + o * (r * .6 + (0 if e == 0 else h)) - d * (.010 * e) for e in (0, 1)] for t, h in ((0, .0135), (.3, .0165), (1, .001))])
        add(f'{name}_f{i}', OWN, G, w, kind='fletch')
    if head:
        G = np.array([[nock + d * h + (s1 * math.cos(x) * a_ + s2 * math.sin(x) * b_) for x in np.linspace(0, 2 * math.pi, 4, endpoint=False)] for h, a_, b_ in ((length - .006, .004, .004), (length + .010, .0085, .0032), (length + .042, .0004, .0004))])
        add(name + '_p', OWN, G, w, wrap=True, kind='blade')


if WEAR('bracers'):
    for s, sd in SIDES:
        up_to = 1.42 if T['sleeve'] == 'cuff' else 1.50
        prof = ((up_to, .000), (up_to - .005, .0085), (up_to + .02, .0095), (1.60, .0080), (1.75, .0066), (1.93, .0066), (1.94, -.0060)) if WHO != 'varga' else ((up_to, .004), (up_to - .01, .0150), (up_to + .03, .0165), (1.60, .0135), (1.75, .0110), (1.92, .0110), (1.93, -.0040))
        both_ = Surface(np.concatenate([tv, up_v]), np.concatenate([tri_faces(tf), tri_faces(up_f) + len(tv)])) if T['sleeve'] == 'cuff' else hull
        G = np.array([arm_ring(s, t, sg(16, 12), hull if t > 1.7 else both_, g) for t, g in prof])
        G = smooth_grid(G, 1, .3, wrap=True)
        add('bracer' + s, OWN, G, arm_weights(G, s), wrap=True, kind='steelplate' if WHO == 'varga' else 'bracer')
        for k, t in enumerate((1.50, 1.84)):
            G = np.array([arm_ring(s, t + h, 12, hull if t > 1.7 else both_, g + (.004 if WHO == 'varga' else 0)) for h, g in ((-.030, .0075), (-.022, .0118), (.022, .0114), (.030, .0072))])
            add(f'brstrap{k}{s}', 'leather_metal', G, arm_weights(G, s), wrap=True, kind='strap')

        for k in ('cuffL', 'cuffR'):             # the sleeve ends inside
            parts.pop(k, None)

# ---- armour of the shoulders ----------------------------------------------------------------------------------------------------------------------------
if WEAR('pauldron'):
    _vs, _fs = [up_v] + ([ve_v] if VEST else []) + ([ck_v] if CAPE else []), [tri_faces(up_f)] + ([tri_faces(VE_F)] if VEST else []) + ([tri_faces(ck_f)] if CAPE else [])
    _o = np.cumsum([0] + [len(q) for q in _vs])
    SP = Surface(np.concatenate(_vs), np.concatenate([f + o for f, o in zip(_fs, _o)]))

    def lame(name, s, s0, s1, gap0, gap1, span, nr, bulge=.0):
        """One bent plate, laid over the shoulder from s0 to s1 along the upper arm."""
        nc = sg(13, 9)
        a_, b_ = J['upperArm' + s], J['foreArm' + s]
        axis = norm(b_ - a_)
        crown = norm(V(0, 1, 0) - axis * axis[1])
        front = norm(np.cross(axis, crown))
        front = front if front[2] > 0 else -front
        G = []
        for i in range(nr):
            k = i / (nr - 1)
            c = a_ + axis * lerp(s0, s1, k) - crown * .012
            D_ = np.array([norm(crown * math.cos(x) + front * math.sin(x)) for x in np.linspace(-span, span, nc)])
            r = np.array([np.linalg.norm(SP.out(c, q, .35) - c) for q in D_])
            for _ in range(3):
                r = np.convolve(np.r_[2 * r[0] - r[1], r, 2 * r[-1] - r[-2]], [.25, .5, .25], 'valid')
            G.append(c + D_ * (r + lerp(gap0, gap1, k) + bulge * math.sin(math.pi * k))[:, None])
        G = smooth_grid(np.array(G), 4, .5)
        N = outward(G, a_ + axis * (s0 + s1) / 2)
        S = shell(G, N, .0050, sink=.0)
        wv = transfer_weights(S.reshape(-1, 3), up_v, up_f, up_w)       # follows the sleeve below it, but as one piece
        add(name, OWN, S, .30 * wv + .70 * wv.mean(0), kind='steelplate')
        return G, N
    for s in T['pauldron']:
        k = HK * (1.12 if WHO == 'schlaeger' else 1.0)
        lame('lame2' + s, s, .105 * k, .185 * k, .020, .0230, 1.25, 3)
        lame('lame1' + s, s, .050 * k, .130 * k, .025, .0270, 1.36, 3)
        lame('cap' + s, s, -.070 * k, .072 * k, .013, .0320, 1.44, sg(8, 6), bulge=.007)

# ---- hats and hoods ------------------------------------------------------------------------------------------------------------------------------------------
# (their shape needs the skull, see build_hat below the hair)

# ---- quiver behind the right hip ---------------------------------------------------------------------------------------------------------------------
if WEAR('quiver'):
    bolts = T['quiver'] == 'bolts'
    qa = math.radians(-112 if not bolts else 104)
    QO = V(math.sin(qa), 0, math.cos(qa))
    QT = on_belt(qa, .015 if not bolts else -.02, .058) + V(0, .015, 0)                           # mouth
    QD = norm(V(.02 if not bolts else 0, -1.0, .30 if not bolts else .08) + QO * .10)             # down and forwards
    QS = norm(np.cross(QD, QO))
    QN = np.cross(QS, QD)
    QL = .44 if not bolts else .27
    rig.add_chain('koecher', 'hips', [QT + QO * -.03], stiff=170, damp=14, drag=.03, sway=.006, minX=-.12, maxX=.12, maxZ=.12)
    Kw = 'koecher1'
    e_ = QL / .44
    lathe('quiver', QT, QD, QS, QN, [(.09 * e_, .028), (.012, .043), (.0, .0462), (-.004, .0495), (.012, .0505), (.05, .0490), (.36 * e_, .0425), (QL - .02, .0385), (QL, .034), (QL + .002, .001)], sg(16, 12), 'leather', Kw, .80)
    for k, h in enumerate((.075 * e_, .33 * e_)):
        r_q = np.interp(h / e_, [.05, .20, .36], [.0490, .0465, .0425])
        lathe(f'qband{k}', QT, QD, QS, QN, [(h - .012, r_q - .001), (h - .010, r_q + .0035), (h + .010, r_q + .0032), (h + .012, r_q - .001)], 12, 'strap', Kw, .80, mat='leather_metal')
    rq = np.random.default_rng(8)
    for k in range(sg(7, 5)):
        x = 2 * math.pi * k / sg(7, 5) + .4
        off = (QS * math.cos(x) + QN * .7 * math.sin(x)) * .022
        arrow(f'qa{k}', QT + off * 1.45 - QD * rq.uniform(.165, .205) * (1 if not bolts else .55), norm(QD - off * .9), .20 if not bolts else .12, Kw, V(1, 0, 0), rq.uniform(0, 2), head=False, feather=.095 if not bolts else .055)


# ---- hands that hold --------------------------------------------------------------------------------------------------------------------------------------
def fist(s):
    """Points inside the closed fingers, index to little finger."""
    def seg(i, k):
        n_ = f'finger{i}-{k}.{s}'
        h, t = body.bone(n_)
        M = body.finger_mats[n_]
        return (M @ np.r_[h, 1])[:3], (M @ np.r_[t, 1])[:3]
    return np.array([(seg(i, 1)[0] + seg(i, 1)[1] + seg(i, 2)[1] + seg(i, 3)[1]) / 4 for i in (2, 3, 4, 5)])


def quat_axes(q):
    R_ = quat_mat(np.array(q, float))
    return R_[:, 0], R_[:, 1], R_[:, 2]


def hold(s, bone, key, ease=.45):
    """The bone of a weapon where the fist closes, its axes (right, along, front) and a function from weapon space to the pose of rest."""
    tun = fist(s)
    ax = quat_axes(rig.src['weapons'][key]['quat'])
    along = V(0, 0, 1) if key in ('bow', 'crossbow') else ax[1]
    ga = norm(rig.R['hand' + s] @ (tun[0] - tun[3]))
    along = along if ga @ along > 0 else -along
    an = math.acos(np.clip(ga @ along, -1, 1))
    log(key, 'grip turned by', round(math.degrees(an), 1))
    rig.R['hand' + s] = rot_axis(norm(np.cross(ga, along)), ease * an) @ rig.R['hand' + s]         # the grip lies diagonally in a real fist
    rig._place()
    rig.add_bone_rest(bone, 'hand' + s, rig.to_rest('hand' + s, tun.mean(0)))
    rig.R[bone] = rig.R['hand' + s]
    rig._place()
    X_, Y_, Z_ = ax
    return lambda y, z=0.0, x=0.0: P[bone] + X_ * x + Y_ * y + Z_ * z


def weapon(name, G, bone, kind, wrap=True, mat=None, **kw):
    out = kw.pop('out', None)
    add(name, mat or OWN, rig.to_bind(bone, np.array(G)), bone, wrap=wrap, kind=kind, **({} if out is None else dict(out=np.asarray(out) @ rig.R[bone])), **kw)


circle = lambda n, a0=0.0: np.linspace(a0, a0 + 2 * math.pi, n, endpoint=False)
WA = {}
if WEAR('bow'):                                  # measures of src/entities/weapons.js: a plain long bow of yew
    bw_ = hold('L', 'w_bow', 'bow')
    bw = lambda y, x=0.0, z=0.0: bw_(y, z, x)
    LEN = .70 / .70                              # half the bow in the hand of the old figure measures .70
    limb = lambda t: (-.19 * t * t + .06 * t ** 6) * LEN
    HALF, NOCK = .72, -.13
    for n_, pos in (('w_bow_tipU', bw(.30, 0, -.02)), ('w_bow_tipL', bw(-.30, 0, -.02)), ('w_bow_string', bw(0, 0, NOCK))):
        rig.add_bone_rest(n_, 'w_bow', pos)
        rig.R[n_] = rig.R['w_bow']
    rig.add_bone_rest('w_bow_arrow', 'w_bow_string', bw(0, 0, NOCK))
    rig.R['w_bow_arrow'] = rig.R['w_bow']
    rig._place()

    def bow_weights(y):
        k = np.clip((np.abs(y) / HALF - .25) / .45, 0, 1)
        return rig.mix(len(y), **{'w_bow': 1 - k, 'w_bow_tipU': k * (y > 0), 'w_bow_tipL': k * (y <= 0)})
    rows, ys_ = [], []
    for y in np.r_[np.linspace(-HALF, -.07, sg(12, 9)), np.linspace(.07, HALF, sg(12, 9))]:
        t = abs(y) / HALF
        z, dz = limb(t), (-.38 * t + .36 * t ** 5) * np.sign(y) / HALF
        tn_ = norm(V(1, dz))
        wx, wz = np.interp(t, [.09, .2, .6, .92, 1], [.0145, .0170, .0145, .0095, .0060]), np.interp(t, [.09, .2, .6, .92, 1], [.0150, .0135, .0115, .0080, .0055])
        rows.append([bw(y - tn_[1] * b_ * wz, a_ * wx, z + tn_[0] * b_ * wz) for a_, b_ in ((1, -.55), (.6, -1), (-.6, -1), (-1, -.55), (-.82, .35), (0, .95), (.82, .35))])
        ys_.append(y)
    rows, ys_ = np.array(rows), np.array(ys_)
    for nm, m in (('L', ys_ < 0), ('U', ys_ > 0)):
        add('limb' + nm, OWN, rig.to_bind('w_bow', rows[m]), bow_weights(np.repeat(ys_[m], 7)), wrap=True, kind='bowwood')
        e = -1 if nm == 'L' else 1
        G = np.array([[bw(e * y, r * math.cos(x), limb(abs(y) / HALF) + r * .9 * math.sin(x) + o_z) for x in circle(6)] for y, r, o_z in ((HALF - .042, .0085, 0), (HALF - .010, .0092, .001), (HALF + .012, .0062, .006), (HALF + .028, .0022, .013))])
        add('horn' + nm, OWN, rig.to_bind('w_bow', G), 'w_bow_tip' + nm, wrap=True, kind='horn')
    G = np.array([[bw(y, r * math.cos(x), r * 1.12 * math.sin(x) - .002) for x in circle(9)] for y, r in ((-.080, .0135), (-.076, .0168), (0, .0162), (.076, .0168), (.080, .0135))])
    add('bowgrip', OWN, rig.to_bind('w_bow', G), 'w_bow', wrap=True, kind='grip')
    for nm, e in (('U', 1), ('L', -1)):
        A_, B_ = bw(e * (HALF - .012), 0, limb(.981) - .010), bw(0, 0, NOCK)
        ts = np.array([0, .5, 1])
        G = np.array([[lerp(A_, B_, t) + V(1, 0, 0) * math.cos(x) * .0024 + V(0, 1, 0) * math.sin(x) * .0024 for x in (.5, 2.6, 4.7)] for t in ts])
        add('string' + nm, OWN, rig.to_bind('w_bow', G), rig.mix(9, **{'w_bow_tip' + nm: 1 - np.repeat(ts, 3), 'w_bow_string': np.repeat(ts, 3)}), wrap=True, kind='string')
    _n = len(parts)
    arrow('arrow', bw(0, .021, NOCK), norm(bw(0, 0, 1) - bw(0)), .74, 'w_bow_arrow', V(1, 0, 0), math.pi / 2, r=.0045)
    for k in list(parts)[_n:]:
        q = parts[k]
        q.pos, q.nrm = rig.to_bind('w_bow_arrow', q.pos), q.nrm @ rig.R['w_bow_arrow']
    rig.socket('weaponTip', 'w_bow', bw(HALF))
    rig.socket('tip_bow', 'w_bow', bw(HALF))
    rig.socket('nock', 'w_bow_string', bw(0, 0, NOCK))


def blade_of(at, bone, tag, L, wide, curve, thick=.0034, back=.55):
    """A forged blade: section with two edges (or one, back > .5), a shallow fuller painted on. at(y, z, x) = weapon space; the edge looks along +z."""
    rows = []
    for t in (0, .02, .18, .36, .54, .72, .86, .95, 1):
        w_ = wide * (1 if curve == 0 else 1 + .28 * math.sin(t * math.pi)) * (1 - .16 * t) * (1 if t < .86 else np.interp(t, [.86, .95, 1], [1, .62, .02]))
        th, zc = thick * (1 - .45 * t), curve * t * t
        if curve:                                # one edge, thick back
            rows.append([at(.1 + L * t, zc + q * w_, x_ * th) for q, x_ in ((1, 0), (.35, .8), (-.75, 1), (-.95, 0), (-.75, -1), (.35, -.8))])
        else:
            rows.append([at(.1 + L * t, q * w_, x_ * th) for q, x_ in ((1, 0), (.42, .85), (-.42, .85), (-1, 0), (-.42, -.85), (.42, -.85))])
    weapon('blade' + tag, rows, bone, 'blade')


def hilt(at, bone, tag, L=.088, pommel=True):
    n = sg(10, 8)
    weapon('grip' + tag, [[at(y, r * 1.15 * math.cos(x), r * .85 * math.sin(x)) for x in circle(n)] for y, r in ((-L - .006, .0120), (-L, .0140), (-.02, .0155), (.06, .0138), (.086, .0145))], bone, 'grip')
    if pommel:
        weapon('pommel' + tag, [[at(y, r * 1.1 * math.cos(x), r * .8 * math.sin(x)) for x in circle(n)] for y, r in ((-L + .002, .010), (-L - .004, .0195), (-L - .020, .0230), (-L - .034, .0170), (-L - .040, .0004))], bone, 'darksteel')


if WEAR('sword'):                                # the arm of a toll guard: broad, short, notched
    at = hold('R', 'w_sword', 'sword')
    blade_of(at, 'w_sword', '', .68, .0235, 0)
    hilt(at, 'w_sword', '')
    weapon('guard', [[at(.093 + .012 * b_ + .010 * (abs(z) / .095) ** 2, z, a_ * .0095) for a_, b_ in ((1, 0), (.6, 1), (-.6, 1), (-1, 0), (-.6, -1), (.6, -1))] for z in (-.096, -.090, -.045, 0, .045, .090, .096)], 'w_sword', 'darksteel')
    rig.socket('weaponTip', 'w_sword', at(.78))
if WEAR('sabres'):
    for s, bone, key, tag in (('R', 'w_sabre', 'sabre', 'A'), ('L', 'w_sabre2', 'sabre2', 'B')):
        at = hold(s, bone, key)
        blade_of(at, bone, tag, .84, .0240, .105)
        hilt(at, bone, tag)
        weapon('shellguard' + tag, [[at(.092 + h, z0 + r * 1.35 * math.cos(x), r * math.sin(x)) for x in circle(sg(14, 10))] for h, r, z0 in ((.004, .012, 0), (.004, .038, .006), (.0, .044, .006), (-.004, .038, .006), (-.004, .012, 0))], bone, 'brasswork')
        weapon('knuckle' + tag, cord([at(*q) for q in ((.088, .052), (.050, .072), (-.02, .074), (-.075, .052), (-.100, .020))], np.repeat((at(0, 0, 1) - at(0))[None], 5, 0), .0052, 5, flat=.55), bone, 'brasswork')
        rig.socket('weaponTip' if s == 'R' else 'tip_sabre2', bone, at(.94, .105))
if WEAR('crossbow'):                             # lies over the fist: forearm level = bolt level. Weapon space: y forwards, -z up
    at = hold('R', 'w_crossbow', 'crossbow', .25)
    U_ = -.052
    weapon('tiller', [[at(y, U_ + b_ * h, a_ * w_) for a_, b_ in ((1, -.7), (.7, -1), (-.7, -1), (-1, -.7), (-1, .7), (-.7, 1), (.7, 1), (1, .7))] for y, w_, h in ((-.260, .002, .003), (-.258, .015, .030), (-.16, .015, .026), (-.05, .016, .019), (.10, .018, .021), (.30, .017, .021), (.392, .015, .018), (.394, .002, .002))], 'w_crossbow', 'bowwood')
    weapon('xgrip', [[at(-.006 - .10 * (z - U_) * .6 + r * 1.15 * math.cos(x), z, r * .85 * math.sin(x)) for x in circle(8)] for z, r in ((U_ + .012, .0165), (-.01, .0150), (.030, .0158), (.052, .0165), (.056, .0060))], 'w_crossbow', 'grip')
    rows = []
    for t in np.linspace(-1, 1, 11):
        r = .0125 * (1 - .50 * abs(t))
        rows.append([at(.372 - .115 * t * t + r * .62 * math.cos(x), U_ - .004 + r * 1.35 * math.sin(x), t * .285) for x in circle(6)])
    weapon('prod', rows, 'w_crossbow', 'darksteel')
    weapon('binding', [[at(y, U_ + r * 1.25 * math.sin(x), r * math.cos(x)) for x in circle(8)] for y, r in ((.335, .016), (.338, .0235), (.392, .0235), (.395, .016))], 'w_crossbow', 'grip')
    for i, e in enumerate((1, -1)):
        A_, B_ = at(.262, U_ - .004, e * .272), at(.150, U_ - .026, 0)
        weapon(f'xstring{i}', [[lerp(A_, B_, t) + V(0, 1, 0) * math.cos(x) * .003 + V(0, 0, 1) * math.sin(x) * .003 for x in (.5, 2.6, 4.7)] for t in (0, 1)], 'w_crossbow', 'string')
    weapon('nut', [[at(.143 + r * math.cos(x), U_ - .022 + r * math.sin(x), z) for x in circle(8)] for z, r in ((-.010, .0004), (-.010, .013), (.010, .013), (.010, .0004))], 'w_crossbow', 'horn')
    weapon('trigger', cord([at(.09, U_ + .018), at(.03, U_ + .044), at(-.10, U_ + .046)], np.repeat((at(0, 0, 1) - at(0))[None], 3, 0), .0048, 5), 'w_crossbow', 'darksteel')
    _n = len(parts)
    arrow('bolt', at(.152, U_ - .028), norm(at(1) - at(0)), .235, 'w_crossbow', V(1, 0, 0), .5, r=.0058, feather=.060)
    for k in list(parts)[_n:]:
        q = parts[k]
        q.pos, q.nrm = rig.to_bind('w_crossbow', q.pos), q.nrm @ rig.R['w_crossbow']
    rig.socket('weaponTip', 'w_crossbow', at(.44, U_ - .028))
if WEAR('club'):                                 # the toll bar itself: broken off, red and white, with iron bands and nails
    at = hold('R', 'w_club', 'club')
    n = sg(12, 9)
    RB = lambda y: np.interp(y, [-.34, -.10, .10, .40, .98], [.026, .0235, .0245, .042, .050])
    kn = np.random.default_rng(4)
    ys = [-.340, -.335, -.10, .10, .28, .46, .64, .80, .93]
    rows = [[at(y, RB(y) * (.3 if i == 0 else 1) * math.cos(x), RB(y) * (.3 if i == 0 else 1) * math.sin(x)) for x in circle(n)] for i, y in enumerate(ys)]
    br = np.array([.99 + .075 * math.sin(k * 2.4) + kn.uniform(-.03, .03) for k in range(n)])                       # the broken end: long splinters
    rows.append([at(b_, RB(.95) * .86 * math.cos(x), RB(.95) * .86 * math.sin(x)) for x, b_ in zip(circle(n), br)])
    rows.append([at(.93 + (b_ - .95) * .3, RB(.95) * .40 * math.cos(x), RB(.95) * .40 * math.sin(x)) for x, b_ in zip(circle(n), br)])
    rows.append([at(.95, 0, 0) for x in circle(n)])
    weapon('beam', rows, 'w_club', 'barrier')
    for k, y in enumerate((.36, .60, .86)):
        r = RB(y)
        weapon(f'band{k}', [[at(y + h, (r + g_) * math.cos(x), (r + g_) * math.sin(x)) for x in circle(n)] for h, g_ in ((-.021, -.001), (-.020, .0045), (.020, .0045), (.021, -.001))], 'w_club', 'darksteel')
    for k in range(sg(12, 8)):                   # nails driven through it
        y, x = .66 + .24 * (k % 4) / 4 + kn.uniform(-.02, .02), k * 2.39996
        d_ = norm(at(0, math.cos(x), math.sin(x)) - at(0) + (at(1) - at(0)) * .15)
        b0 = at(y, RB(y) * math.cos(x), RB(y) * math.sin(x))
        s1 = norm(np.cross(d_, V(.3, .9, .2)))
        weapon(f'nail{k}', [[b0 + d_ * h + (s1 * math.cos(z) + np.cross(d_, s1) * math.sin(z)) * r for z in circle(4)] for h, r in ((-.004, .0042), (.030, .0034), (.044, .0002))], 'w_club', 'darksteel')
    rig.socket('weaponTip', 'w_club', at(1.0))
if WEAR('hammer'):
    at = hold('R', 'w_hammer', 'hammer')
    n = sg(12, 8)
    weapon('haft', [[at(y, r * 1.2 * math.cos(x), r * .88 * math.sin(x)) for x in circle(n)] for y, r in ((-.226, .0150), (-.215, .0190), (-.10, .0165), (.10, .0160), (.40, .0168))], 'w_hammer', 'bowwood')
    weapon('haftgrip', [[at(y, r * 1.2 * math.cos(x), r * .9 * math.sin(x)) for x in circle(n)] for y, r in ((-.150, .0170), (-.148, .0195), (.080, .0195), (.082, .0165))], 'w_hammer', 'grip')
    weapon('haftcap', [[at(y, r * 1.15 * math.cos(x), r * .95 * math.sin(x)) for x in circle(n)] for y, r in ((-.206, .0190), (-.208, .0235), (-.232, .0225), (-.242, .0120), (-.243, .0004))], 'w_hammer', 'brasswork')
    HB, HH = .400, .044                          # a square smith's hammer: face towards +z, blunt peen behind
    sec = [(1, .78), (.78, 1), (-.78, 1), (-1, .78), (-1, -.78), (-.78, -1), (.78, -1), (1, -.78)]
    weapon('hammerhead', [[at(HB + b_ * h, z, a_ * w_) for a_, b_ in sec] for z, w_, h in ((-.108, .002, .002), (-.108, .030, .020), (-.100, .034, .025), (-.052, .034, .038), (-.040, .031, .036), (.030, .031, .036), (.044, .040, .043), (.104, .041, .044), (.114, .036, .039), (.114, .002, .002))], 'w_hammer', 'hammersteel')
    for k, z in enumerate((-.028, .018)):
        weapon(f'hband{k}', [[at(HB + b_ * .0385, z + o_, a_ * .0335) for a_, b_ in sec] for o_ in (-.006, .006)], 'w_hammer', 'brasswork')
    weapon('wedge', [[at(HB + y, r * 1.1 * math.cos(x), r * .8 * math.sin(x)) for x in circle(n)] for y, r in ((.034, .0165), (.050, .0160), (.053, .0004))], 'w_hammer', 'bowwood')
    rig.socket('weaponTip', 'w_hammer', at(HB, .114))

if WEAR('door'):                                 # half the door of the toll house, strapped to the left arm: five boards, two ledges, the hinge still on it
    DX, DY, DZ = quat_axes((0, 0.70711, 0, 0.70711))                       # right, up, outwards (as Hilka's shield lies on the same arm)
    rig.add_bone_rest('tuer', 'foreArmL', lerp(P['foreArmL'], P['handL'], .60) + DZ * .085)
    rig.R['tuer'] = rig.R['foreArmL']
    rig._place()
    dp = lambda x, y, z: P['tuer'] + DX * x + DY * y + DZ * z
    kn, DW, x0 = np.random.default_rng(12), [.118, .132, .110, .126, .114], -.300
    for k, w_ in enumerate(DW):
        top, low = .50 + .012 * math.sin(k * 2) - (.20 if k == 4 else .07 if k == 3 else 0), -.56 + kn.uniform(-.008, .008)
        xa, xb, zz = x0 + .002, x0 + w_ - .002, .003 * math.sin(k * 1.7)
        ys = np.linspace(low, top, 5)
        jag = [0, 0, 0, 0, 1]
        rows = [[dp(x, y + j_ * (k > 2) * (.045 if i in (1, 2) else -.02), z + zz) for i, (x, z) in enumerate(((xa, .010), (xa + .003, .0135), (xb - .003, .0135), (xb, .010), (xb, -.012), (xa, -.012)))] for y, j_ in zip(ys, jag)]
        weapon(f'board{k}', rows, 'tuer', 'board', plank=k)
        for nm, r_e, o_ in (('t', -1, DY), ('b', 0, -DY)):
            e = np.array(rows[r_e])
            weapon(f'end{nm}{k}', np.array([[e[1], e[2]], [e[0], e[3]], [e[5], e[4]]]), 'tuer', 'endgrain', wrap=False, out=o_)
        x0 += w_
    x1 = x0 - .002
    for k, (y, tilt) in enumerate(((.255, .0), (-.36, 0))):                 # ledges across the back
        G = [[dp(x, y + tilt * x + yy, z) for yy, z in ((-.050, -.010), (-.047, -.034), (.047, -.034), (.050, -.010))] for x in (-.290, x1 - .10 if k == 0 else x1 - .01)]
        weapon(f'ledge{k}', G, 'tuer', 'board', wrap=False, plank=6 + k, out=-DZ)
    G = [[dp(lerp(-.27, x1 - .05, t) , lerp(-.31, .205, t) + yy, z) for yy, z in ((-.050, -.010), (-.046, -.030), (.046, -.030), (.050, -.010))] for t in (0, 1)]
    weapon('brace', G, 'tuer', 'board', wrap=False, plank=8, out=-DZ)
    for k, y in enumerate((.255, -.36)):                                    # strap hinges and their nails
        L_ = .40
        G = [[dp(-.312 + L_ * t, y + yy * lerp(.022, .010, t), .0150 + z) for yy, z in ((-1, -.003), (-.9, .003), (.9, .003), (1, -.003))] for t in (0, .5, .9, 1)]
        weapon(f'hinge{k}', G, 'tuer', 'darksteel', wrap=False, out=DZ)
        weapon(f'eye{k}', [[dp(-.318 + .011 * math.cos(x), y + yy, .010 + .011 * math.sin(x)) for x in circle(6)] for yy in (-.026, .026)], 'tuer', 'darksteel')
    PLATE_AT = (-.012, .06)                      # the plate of the toll house: wheel and copper
    G = [[dp(PLATE_AT[0] + a_ * r, PLATE_AT[1] + b_ * r, z) for a_, b_ in [(math.cos(x), math.sin(x)) for x in circle(sg(24, 16))]] for r, z in ((.092, .013), (.090, .0185), (.082, .0200), (.0002, .0195))]
    weapon('tollplate', G, 'tuer', 'badge', centre=dp(*PLATE_AT, .02), out=DZ, faces=DZ)
    lt = lambda a_: rig.to_rest('foreArmL', arm_ring('L', a_, 9, hull, .008))
    for k, a_ in enumerate((1.28, 1.72)):                                   # two straps for the arm
        c = lt(a_).mean(0)
        r_a = np.linalg.norm(lt(a_) - c, axis=1).mean()
        w_t = dp(0, 0, 0) @ DZ - c @ DZ
        path = [c + DX * (r_a + .016) + DZ * (w_t - .010)] + [c + DX * (r_a + .004) * math.cos(x) - DZ * (r_a + .004) * math.sin(x) for x in np.linspace(0, math.pi, 7)] + [c - DX * (r_a + .016) + DZ * (w_t - .010)]
        G = np.array([[p_ + DY * h for h in (-.018, .018)] for p_ in path])
        weapon(f'armstrap{k}', G, 'tuer', 'strap', wrap=False, mat='leather_metal')
if WEAR('left') == 'grip' and WEAR('door'):      # his left hand holds a rung of rope on the door
    pass

if WHO == 'borgrim':                             # a steel plate with a rune on the bib
    G = trunk_grid(np.linspace(Y_NECK - .235 * HK, Y_NECK - .36 * HK, 5), np.linspace(-.30, .30, 6), .0105, 4, ST)
    S = shell(G, outward(G, V(0, G[..., 1].mean(), 0)), .0055, sink=.004)
    w_ = on_trunk(S)
    add('chestplate', OWN, S, np.repeat(w_.mean(0)[None], len(w_), 0), kind='runeplate', out=V(0, 0, 1), centre=G.reshape(-1, 3).mean(0))
if WHO == 'varga':                               # crossed strap of the sabres and thorn work on the steel is painted; a purse of the toll at the belt
    pa = math.radians(-58)
    o_ = V(math.sin(pa), 0, math.cos(pa))
    c = on_belt(pa, -.075, .030)
    r1_ = norm(np.cross(V(0, 1, 0), o_))
    rig.add_chain('beutel', 'hips', [c + V(0, .06, 0) - o_ * .02], stiff=120, damp=11, drag=.03, sway=.006, minX=-.16, maxX=.16, maxZ=.16)
    lathe('purse', c, V(0, -1, 0), r1_, o_, [(-.060, .012), (-.052, .026), (-.040, .017), (-.020, .036), (.010, .050), (.040, .048), (.062, .030), (.068, .001)], 12, 'leather', 'beutel1', .62)


# ---- boots: the last and the cut of Distelgrund, so that all share one picture; rags in their place for who has none ------------------------------
def build_boot():
    f_ = os.path.join(WORK, 'dorf_bootsel.npz')
    sel = np.load(f_)['sel'] if os.path.exists(f_) else sys.exit('build_dorf.py henna first (same PILOT_WORK): the boots are cut after hers')
    v, f, used = compact(body.v, body.f[sel])
    bd, n, y = boundary(f, len(v)), vertex_normals(v, f), v[:, 1]
    foot = 1 - smoothstep(SOLE + .09, SOLE + .16, y)
    v0 = v + n * (.009 + .005 * foot)[:, None]
    v0 = lerp(v0, smooth_mesh(v0, f, 14, .5, fixed=bd), (foot * .9)[:, None])
    toe = v[:, 2].max()
    v0[:, 1] = np.where(v0[:, 1] < SOLE + .012, SOLE + .001, v0[:, 1] + .008 * smoothstep(J['footL'][2] + .02, toe, v0[:, 2]) * foot)
    v0[bd, 1] = v0[bd, 1].mean()
    hv, hf = subdivide(v0, f, 3)
    hn = vertex_normals(hv, hf)
    ang = np.arctan2(hv[:, 0] - np.interp(hv[:, 1], [J['footL'][1], KNEE], [J['footL'][0], J['shinL'][0]]), hv[:, 2] - .02)
    r_, sp = np.random.default_rng(4), []
    for i in range(16):
        sp.append((r_.uniform(-math.pi, math.pi) * .055, SOLE + .105 + r_.uniform(0, .10), r_.normal(0, .28), r_.uniform(.09, .15), r_.uniform(.006, .010), r_.uniform(.003, .006), r_.normal(0, .5)))
    h = folds(ang * .055, hv[:, 1], sp, wrap=2 * math.pi * .055) * smoothstep(SOLE + .07, SOLE + .10, hv[:, 1])
    bend = np.exp(-((hv[:, 2] - (toe - .085)) / .012) ** 2) + .7 * np.exp(-((hv[:, 2] - (toe - .110)) / .009) ** 2)
    h += -.0024 * bend * smoothstep(SOLE + .02, SOLE + .04, hv[:, 1]) * (hv[:, 1] < SOLE + .11) + (fbm(hv * 40, 3, 2) - .5) * .0014
    return hv + hn * h[:, None], hf, v0, f, w_body[used], sel


bo_hi, bo_hf, bo_v, bo_f, bo_w, bo_sel = build_boot()
SB = Surface(bo_v, bo_f)
leg_c = lambda y: V(np.interp(y, [J['footL'][1], KNEE], [J['footL'][0], J['shinL'][0]]), y, np.interp(y, [J['footL'][1], KNEE], [J['footL'][2] - .005, J['shinL'][2]]))
top_b = bo_v[boundary(bo_f, len(bo_v)), 1].mean()


def leg_ring(y, n, gap):
    c = leg_c(y)
    _, d_ = ring_dirs(n)
    return c + d_ * (soft_ring(np.array([np.linalg.norm(SB.out(c, q, .25) - c) for q in d_])) + gap)[:, None]


def SWAP():
    """Left and right joints exchanged (columns of a weight table)."""
    o = {'L': 'R', 'R': 'L'}
    return [rig.names.index(m) if (m := n[:-1] + o.get(n[-1], n[-1])) in rig.names else i for i, n in enumerate(rig.names)]


def mirror(p, name):
    q = Part(name, p.material, p.pos * [-1, 1, 1], p.nrm * [-1, 1, 1], p.uv.copy(), p.tris[:, ::-1], pad_w(p.w)[:, SWAP()])
    for k in ('kind', 'param', 'edge', 'size', 'piece', 'metric', 'texels'):
        if hasattr(p, k):
            setattr(q, k, getattr(p, k))
    q.twin = p.name
    parts[name] = q
    return q


ws = lambda G: transfer_weights(G.reshape(-1, 3), bo_v, bo_f, bo_w)
yt = top_b - .012
G = np.array([leg_ring(min(y, yt), 14, g) + V(0, y - min(y, yt), 0) for y, g in ((yt - .02, -.004), (yt + .012, .000), (yt + .017, .008), (yt + .010, .0135), (yt - .030, .0115), (yt - .034, .001))])
add('bootcuffL', 'leather_metal', G, ws(G), wrap=True, kind='strap')
_s = bo_v[bo_v[:, 1] < SOLE + .03]               # sole with a heel: outline of the foot
an_, dd_ = ring_dirs(22)
cs = V((_s[:, 0].min() + _s[:, 0].max()) / 2, 0, (_s[:, 2].min() + _s[:, 2].max()) / 2)
q2 = (_s - cs) * [1, 0, 1]
rad = soft_ring(np.array([max((q2 @ x).max() if (m := (q2 @ x) > .85 * np.linalg.norm(q2, axis=1)).sum() == 0 else (q2[m] @ x).max(), .02) for x in dd_]))
rows = []
for h, k, o in ((SOLE + .006, 1, -.004), (SOLE + .004, 1, .004), (.004, 1, .003), (.0, 1, -.003), (.0, .02, 0)):
    rows.append([cs + q * (r * k + o) + V(0, h, 0) for q, r in zip(dd_, rad)])
G = np.array(rows)
add('soleL', 'leather_metal', G, ws(G * [1, 0, 1] + V(0, SOLE + .02, 0)), wrap=True, kind='sole')
for n_ in ('bootcuffL', 'soleL'):
    mirror(parts[n_], n_[:-1] + 'R')
if LONG:                                         # her skirt hides the tops of the boots
    del parts['bootcuffL'], parts['bootcuffR']
if WRAPS:                                        # no soles and no leather: rags, wound and tied
    for k in ('bootcuffL', 'bootcuffR', 'soleL', 'soleR'):
        del parts[k]
    for s, sd in SIDES:
        for k, y in enumerate((SOLE + .155 * HK, SOLE + .235 * HK, top_b - .030)):
            G = np.array([leg_ring(y + h, 10, g) + V(0, .012 * math.sin(k * 2), 0) * np.sin(ring_dirs(10)[0] + k)[:, None] for h, g in ((-.007, .000), (-.004, .0055), (.004, .0055), (.007, .000))]) * V(sd, 1, 1)
            add(f'tie{k}{s}', 'leather_metal', G, pad_w(transfer_weights(G.reshape(-1, 3) * V(sd, 1, 1), bo_v, bo_f, bo_w))[:, SWAP() if sd < 0 else slice(None)], wrap=True, kind='cord')
# ---- head, mouth, neck, hands, eyes ----------------------------------------------------------------------------------------------------------
EYE = (body.joint('l-eye') + body.joint('r-eye')) / 2
EY = EYE[1]
HS = abs(body.joint('l-eye')[0]) / .0335         # size of this head against a normal one; face measures below are given for a normal head
_top = body.v[B.verts_of('body')]
HC = V(0, EY + .035 * HS, _top[_top[:, 1] > EY][:, 2].mean())      # centre of the skull


def uv_islands(fuv, n):
    par = np.arange(n)

    def find(x):
        while par[x] != x:
            par[x] = par[par[x]]
            x = par[x]
        return x
    for q in fuv:
        for z in q[1:]:
            par[find(z)] = find(q[0])
    return np.array([find(q[0]) for q in fuv])


_isl = uv_islands(B.fuv[bf], len(B.uv))           # islands of the MakeHuman layout, told apart by their number of faces
_n = np.array([(_isl == i).sum() for i in _isl])
is_face, is_mouth, is_hand, is_trunk = (_n == k for k in (3116, 398, 1598, 3938))
head_f, mouth_f = bf[is_face], bf[is_mouth]
hand_f = {s: bf[is_hand & (np.sign(bc[:, 0]) == sd)] for s, sd in SIDES}
OPEN = T.get('open', -.075)     # how far down the throat shows in front
NECK_F = bf[is_trunk & (np.abs(bc[:, 0]) < .13) & (bc[:, 1] > Y_NECK + lerp(.022, OPEN, smoothstep(-.02, .05, bc[:, 2])))]
arm_f = {}
if ROLLED:                                       # bare forearms below the rolled sleeves; they lie on the island of the trunk
    for s, sd in SIDES:
        t_ = arm_param(bc, s)[0]
        arm_f[s] = bf[is_trunk & (np.sign(bc[:, 0]) == sd) & (t_ > T_CUFF - .20) & (np.abs(bc[:, 0]) > J['upperArmL'][0] * (1.05 if BARE else 1.5)) & (bc[:, 1] > KNEE)]     # (feet lie in line with the arms, too)
hv_all = vertex_normals(body.v, body.f[bf])
MORPH = {'blink': {EX + 'eye-left-closure': 1, EX + 'eye-right-closure': 1}, 'browUp': {EX + 'eyebrows-left-up': .45, EX + 'eyebrows-right-up': .55, EX + 'eyebrows-left-inner-up': .85, EX + 'eyebrows-right-inner-up': .80},
         'browDown': {EX + 'eyebrows-left-down': 1, EX + 'eyebrows-right-down': .9}, 'smile': {EX + 'mouth-corner-puller': .60, EX + 'mouth-elevation': .15},
         'mouthOpen': {EX + 'mouth-open': .66, EX + 'mouth-part-later': .15}, 'mouthWide': {EX + 'mouth-retraction': .75, EX + 'mouth-part-later': .55, EX + 'mouth-open': .10},
         'mouthRound': {EX + 'mouth-pursing': .75, EX + 'mouth-protusion': .45, EX + 'mouth-open': .34},
         'fear': {EX + 'eyebrows-left-inner-up': .8, EX + 'eyebrows-right-inner-up': .95, EX + 'eyebrows-left-up': .3, EX + 'eyebrows-right-up': .25,
                  EX + 'eye-left-opened-up': .75, EX + 'eye-right-opened-up': .8, EX + 'mouth-depression-retraction': .5, EX + 'mouth-open': .14, EX + 'neck-platysma': .4}}
if OTHER:
    MORPH['other'] = OTHER
DELTA = {k: body.morph_delta(t) for k, t in MORPH.items()}
if OTHER:                                        # not the eyes, not the seam at the neck, not the skull under the hair
    e_ = np.min([np.linalg.norm((body.v - body.joint(f'{s}-eye')) * [1, 1.3, 1], axis=1) for s in 'lr'], 0) / HS
    y_ = (body.v[:, 1] - EY) / HS
    d0 = np.concatenate([DELTA['other'][B.verts_of('joint-l-eye')], DELTA['other'][B.verts_of('joint-r-eye')]]).mean(0) * [0, 1, 1]
    DELTA['other'] = (DELTA['other'] - d0) * (smoothstep(.016, .034, e_) * smoothstep(-.150, -.112, y_) * (1 - smoothstep(.040, .075, y_)) * smoothstep(-.03, .02, (body.v[:, 2] - HC[2]) / HS))[:, None]
DELTA['blink'] += V(0, 0, .0016 * HS) * smoothstep(.001, .006, np.linalg.norm(DELTA['blink'], axis=1))[:, None]     # closed lids clear the cornea


def warp_table(focus, share, lo, hi, soft=.03):
    """Monotone 0..1 map of [lo, hi] that spends `share` of the length on the focus interval."""
    x = np.linspace(lo, hi, 600)
    a_, b_ = focus
    k = smoothstep(a_ - soft, a_ + soft, x) * (1 - smoothstep(b_ - soft, b_ + soft, x))
    c = np.cumsum(lerp((1 - share) / max(hi - lo - (b_ - a_), 1e-6), share / (b_ - a_), k))
    c = (c - c[0]) / (c[-1] - c[0])
    return lambda q: np.interp(q, x, c)


uv_h = B.uv[B.fuv[head_f]].reshape(-1, 2)
hl, hh = uv_h.min(0), uv_h.max(0)
WX, WY = warp_table((.405, .63), .58, hl[1], hh[1]), warp_table((.735, .975), .72, hl[0], hh[0])
CELLS = {'head': (.004, .004, .992, .738), 'hand': (.004, .752, .300, .244), 'neck': (.312, .752, .200, .244), 'arm': (.520, .752, .275, .110), 'mouth': (.520, .938, .130, .056), 'eye': (.802, .752, .194, .194)}
TCELL, GCELL = (.520, .870, .130, .062), (.660, .870, .130, .062)
box_of = lambda f: (B.uv[B.fuv[f]].reshape(-1, 2).min(0), B.uv[B.fuv[f]].reshape(-1, 2).max(0))
BOX = {'hand': box_of(hand_f['L']), 'mouth': box_of(mouth_f), 'neck': box_of(NECK_F), **({'arm': box_of(arm_f['L'])} if ROLLED else {})}
ARM_SUM = box_of(arm_f['L'])[0][0] + box_of(arm_f['R'])[1][0] if ROLLED else 0


def skin_uv(uv, zone, right=False):
    if zone == 'head':
        q = np.stack([WX(uv[:, 1]), WY(uv[:, 0])], 1)
    else:
        uv = np.stack([(ARM_SUM if zone == 'arm' else 1.124) - uv[:, 0], uv[:, 1]], 1) if right else uv
        q = np.clip((uv - BOX[zone][0]) / (BOX[zone][1] - BOX[zone][0]), 0, 1)
    x, y, w, h = CELLS[zone]
    return q * [w, h] + [x, y]


log('eye', EYE.round(3), 'head scale', HS.round(3), 'faces', len(head_f), len(mouth_f), len(NECK_F), {k: len(v) for k, v in hand_f.items()})
HAIRLINE = (np.radians([0, 14, 28, 42, 56, 68, 78, 88, 100, 112, 128, 150, 180]), np.array({
    'woman': [.060, .062, .064, .058, .042, .026, .014, .002, -.014, -.032, -.064, -.078, -.082], 'man': [.062, .064, .074, .074, .054, .030, .002, .012, .020, -.030, -.060, -.068, -.070],
    'high': [.078, .082, .092, .090, .068, .042, .010, .012, .020, -.028, -.058, -.066, -.068], 'peak': [.056, .064, .070, .066, .048, .028, .014, .002, -.012, -.032, -.066, -.080, -.084]}[{'arnt': 'high', 'borgrim': 'high', 'varga': 'peak', 'prisoner': 'high'}.get(WHO, 'woman' if WOMAN else 'man')]))


def hair_height(p):
    """Height above the hairline (normal head size, negative = bare skin)."""
    az = np.arctan2(np.abs(p[..., 0]), p[..., 2] - HC[2])
    return (p[..., 1] - EY) / HS - np.interp(az, *HAIRLINE)


HEAD_TRIS = sg(5200, 2100 if LEAN else 2650)
skin_parts, skin_src = [], []
for name, fs, zone, right in (('head', head_f, 'head', False), ('mouth', mouth_f, 'mouth', False), ('neck', NECK_F, 'neck', False), ('handL', hand_f['L'], 'hand', False), ('handR', hand_f['R'], 'hand', True), *((('armL', arm_f['L'], 'arm', False), ('armR', arm_f['R'], 'arm', True)) if ROLLED else ())):
    rim_ = boundary(body.f[fs], len(body.v))
    p = Part.from_faces(name, 'skin', body.v, body.f[fs], B.fuv[fs], B.uv, w_body, normals=hv_all, morphs=DELTA if zone in ('head', 'mouth') else None)
    mh_uv, p.uv = p.uv.copy(), skin_uv(p.uv, zone, right)
    if not right:
        skin_src.append((zone, p.uv, p.tris, np.c_[p.pos, p.nrm, mh_uv]))        # full mesh, for painting
    fx, fy, fz = p.pos[:, 0] / HS, (p.pos[:, 1] - EY) / HS, (p.pos[:, 2] - HC[2]) / HS
    if zone == 'head':
        front = smoothstep(-.01, .03, fz) * smoothstep(-.135, -.10, fy) * (1 - smoothstep(.05, .075, fy))
        front = np.maximum(front, .7 * (np.abs(fx) > .070) * (np.abs(fy) < .06))
        front = np.maximum(front, np.clip(1 - smoothstep(-.105, -.09, fy), 0, 1) * (fz > 0) * .6)
        if T['hair'] in ('ring', 'crest'):       # a bare skull is seen
            front = np.maximum(front, .8 * smoothstep(.02, .05, fy))
        front = np.maximum(front, rim_[p.src])
        p = thin_open(p, 1 - .90 * (1 - front[p.tris].mean()), front, 1.0)
        if len(p.tris) > HEAD_TRIS:
            p = thin_open(p, HEAD_TRIS / len(p.tris), rim_[p.src].astype(float))
    elif zone == 'mouth':
        p = mouth_lining(p, body, mouth_f, head_f, HS)
    elif zone == 'hand':
        p = decimate_part(p, .14 if LEAN or WHO == 'borgrim' and not ULTRA else sg(.40, .20), np.maximum(rim_[p.src], .5 * smoothstep(2.25, 2.7, arm_param(p.pos, name[-1])[0])))
    else:
        p = decimate_part(p, .45, rim_[p.src].astype(float))
    p.zone = name
    skin_parts.append(p)
skin_parts += mouth_parts(body, rig, mouth_f, head_f, DELTA, TCELL, GCELL, scale=HS, fine=ULTRA, drops=(.0058, .0058) if WHO not in ('arnt', 'prisoner', 'borgrim') else (.0036, .0016), lift=.0055 if WHO not in ('arnt', 'prisoner', 'borgrim') else .0035)
EYES = {}
for s in 'LR':
    G, c, r, th = eyeball(body, s.lower(), sg(10, 8), sg(20, 14))
    p = grid_part('eye' + s, 'skin', G, wrap=True, w=rig.one(G.shape[0] * G.shape[1], 'eye' + s), uv=eye_uv(th, G.shape[1]))
    if np.dot(p.nrm.mean(0), V(0, 0, 1)) < 0:
        p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
    p.nrm = norm(p.pos - c)
    x, y, w, h = CELLS['eye']
    p.uv = p.uv * [w, h] + [x, y]
    rig.J['eye' + s] = c
    EYES[s] = (c, r)
    p.zone = 'eye' + s
    skin_parts.append(p)
rig._place()

# ---- hair: one set of strands for all, almost white; the material of each person tints it -----------------------------------------------------
_hc = body.v[body.f[head_f]].mean(1)
smooth_head = compact(smooth_mesh(body.v, body.f[bf], 3, .5), body.f[head_f[(_hc[:, 1] > EY - .155 * HS) & ((np.abs(_hc[:, 0]) < .074 * HS) | (_hc[:, 1] > EY + .030 * HS) | (_hc[:, 2] < HC[2] - .036 * HS))]])
SCALP = Surface(smooth_head[0], smooth_head[1])
SKINS = Surface(body.v, body.f[head_f])
ev_ = body.v[np.unique(body.f[head_f])]
ev_ = ev_[(ev_[:, 0] > ev_[:, 0].max() - .012 * HS) & (np.abs(ev_[:, 1] - EY) < .06 * HS)]
EAR = (ev_.min(0) + ev_.max(0)) / 2                    # middle of the outer ear
CROWN = HC + V(.010, .10, -.035) * HS
r_ = np.random.default_rng(40 + ALL.index(WHO))
HAIR = {'irla': (.430, .350, .275), 'arnt': (.330, .310, .290), 'raeuber': (.250, .185, .130), 'schuetze': (.300, .225, .150), 'schlaeger': (.185, .140, .105), 'prisoner': (.300, .260, .215), 'varga': (.400, .165, .095), 'borgrim': (.440, .300, .215)}[WHO]      # tint (sRGB)
KNOT = SCALP.out(V(0, EY - {'irla': .052, 'schuetze': .004, 'schlaeger': -.085}.get(WHO, .02) * HS, HC[2]), V(0, 0 if WHO != 'schlaeger' else .7, -1)) + V(0, 0, -.004) * HS      # where the hair is gathered


scalp_f = head_f[hair_height(_hc) > -.004]
hf_c = body.v[body.f[scalp_f]].mean(1)
hf_n = np.einsum('ij,ij->i', norm(np.cross(body.v[body.f[scalp_f, 1]] - body.v[body.f[scalp_f, 0]], body.v[body.f[scalp_f, 2]] - body.v[body.f[scalp_f, 0]])), norm(hf_c - HC))
near_ear = (np.abs(hf_c[:, 1] - EAR[1]) < .042 * HS) & (np.abs(hf_c[:, 2] - EAR[2]) < .034 * HS) & (np.abs(hf_c[:, 0]) > .064 * HS)
scalp_f = scalp_f[(hf_n > .35) & ~(near_ear & (hf_n < .8))]
scv, scf, scu = compact(body.v, body.f[scalp_f])
tri = tri_faces(scf)
ar = np.linalg.norm(np.cross(scv[tri[:, 1]] - scv[tri[:, 0]], scv[tri[:, 2]] - scv[tri[:, 0]]), axis=1)
cand = np.einsum('ij,ijk->ik', r_.dirichlet((1, 1, 1), 16000), scv[tri[r_.choice(len(tri), 16000, p=ar / ar.sum())]])
hh_ = hair_height(cand)


def poisson(points, radius, limit=9999):
    """Indices of points that keep their distance (radius: number or function of the index)."""
    out, P_ = [], np.empty((0, 3))
    for i, p_ in enumerate(points):
        rr_ = radius(i) if callable(radius) else radius
        if not len(P_) or ((P_ - p_) ** 2).sum(1).min() > rr_ * rr_:
            out.append(i)
            P_ = np.vstack([P_, p_])
            if len(out) >= limit:
                break
    return np.array(out, int)


at_ear = lambda P_, ry=.030, rz=.018: (np.abs(P_[..., 0]) > .055 * HS) & ((((P_[..., 1] - EAR[1] + .004 * HS) / (ry * HS)) ** 2 + ((P_[..., 2] - EAR[2]) / (rz * HS)) ** 2) < 1)
clear_of_ear = lambda q: not any(at_ear(q['p'][:-1] + q['s'][:-1] * k, .028, .015).any() for k in (-.25, .25))
HA = 1024
LH = .56
LASH, BROW, WOVEN = (.0, .70, .30, .30), (.32, .60, .14, .15), (.50, .60, .50, .40)
_l = dict(width=(.75, 1.25), length=(.85, 1.0))
LANES = {       # one lane of the hair picture per kind of lock, see charlib.hair_strands
    'dense0': dict(width=(.75, 1.25), cell=(0, 0, .125, LH), length=(.7, 1.0), clumps=7, hairs=52, stray=14, tight=.40, spread=.9, wave=.03, drift=.25, depth=.3, root=.24),
    'dense1': dict(width=(.75, 1.25), cell=(.125, 0, .125, LH), length=(.7, 1.0), clumps=6, hairs=56, stray=14, tight=.50, spread=.9, wave=.04, drift=.35, depth=.3, root=.26),
    'lock0': dict(_l, cell=(.25, 0, .125, LH), clumps=5, hairs=42, stray=12, tight=.60, spread=.80, wave=.05, drift=.4, root=.26),
    'lock1': dict(_l, cell=(.375, 0, .125, LH), clumps=4, hairs=46, stray=12, tight=.66, spread=.78, wave=.06, drift=.5, root=.30),
    'thin0': dict(cell=(.50, 0, .125, LH), clumps=5, hairs=8, stray=12, length=(.7, 1.0), tight=.6, spread=.8, wave=.08, drift=.8, width=(.6, 1.0), frizz=.03, root=.3),
    'thin1': dict(cell=(.625, 0, .125, LH), clumps=2, hairs=6, stray=10, length=(.55, 1.0), tight=.5, spread=.9, wave=.12, drift=1.0, width=(.55, .9), frizz=.05, root=.3),
    'bd0': dict(cell=(.75, 0, .125, .28), clumps=7, hairs=26, stray=20, length=(.7, 1.0), tight=.40, spread=1.0, wave=.05, drift=.5, width=(.8, 1.3), root=.16),
    'bd1': dict(cell=(.75, .28, .125, .28), clumps=5, hairs=30, stray=18, length=(.7, 1.0), tight=.52, spread=.95, curl=.02, wave=.06, drift=.6, width=(.8, 1.3), root=.18),
    'baby': dict(cell=(.875, 0, .125, .28), clumps=0, hairs=0, stray=22, length=(.4, 1.0), wave=.10, drift=.35, width=(.55, .9), frizz=.02, root=.25),
    'stub': dict(cell=(.875, .28, .125, .28), clumps=0, hairs=0, stray=30, length=(.35, 1.0), wave=.12, drift=.9, width=(.9, 1.5), frizz=.02, root=.10),
    'brow': dict(cell=BROW, clumps=3, hairs=4, stray=8, length=(.6, 1.0), tight=.3, spread=.9, wave=.06, drift=.4, width=(.6, 1.0), frizz=.01, root=.3, depth=.2),
    'woven': dict(cell=WOVEN, clumps=50, hairs=20, stray=220, length=(1.0, 1.0), tight=.05, spread=1.8, wave=.010, drift=.8, width=(.17, .30), frizz=.02, root=.0, depth=.05, edge=.0)}
w_head = rig.one(1, 'head')
HV = np.unique(body.f[head_f])


def on_face(p):
    """Morphs of the face for things that grow on it."""
    i, d_ = nearest(p.pos, body.v[HV], 3)
    k = 1 / (d_ + 1e-4)
    k = k / k.sum(1, keepdims=True)
    p.morphs = {n_: np.einsum('ij,ijk->ik', k, d[HV][i]) for n_, d in DELTA.items()}
    return p


def comb(p, n, t):
    q = (p - HC) / HS
    style = T['hair']
    if style in ('braid', 'tail', 'back', 'crest'):                       # drawn back to the knot; over the temples a little lower first
        d = norm(KNOT - p + V(0, .02 * (style != 'back'), 0) * HS)
        return norm(d + V(0, -.35 * smoothstep(.02, .06, abs(q[0])) * (q[2] > .02) * (style != 'crest'), 0) + (V(math.copysign(.25, q[0]), 0, 0) if style == 'back' and q[2] > .05 else 0))
    if style == 'mane':                          # from the brow back, then it falls
        sd = 1 if p[0] > .012 * HS else -1
        up = smoothstep(.0, .07, q[1])
        return norm(V(sd * min(1, abs(q[0]) / .030) * (.35 + .5 * up * (q[2] > 0)), -.15 - 1.3 * (1 - up) - .5 * smoothstep(-.02, -.08, q[2]), -1.0 * smoothstep(-.10, .02, q[2]) - .10))
    if style == 'ring':
        return norm(V(q[0] * .5, -1.0, -.9 * smoothstep(-.05, .03, q[2])))
    c = (p - CROWN) / HS
    d = V(c[0] * 1.6, -.25 - 1.5 * max(0, .06 - c[1]), c[2] * 1.4 + .015)
    sw = V(-c[2], 0, c[0]) * (1.5 if style == 'short' else -1.1)
    e_ = (p - EAR) / HS                              # above and before the ear it is combed back around it
    near_ = math.exp(-(e_[2] / .034) ** 2 - ((e_[1] - .035) / .032) ** 2) if abs(p[0]) > .04 * HS else 0
    return lerp(d + sw, V(0, .1 if e_[1] < .045 else -.25, -1.0) * .3, min(1, 1.3 * near_))


def rim_hat(a):
    """Where the hat sits: height over the eyes (head units) at the azimuth a."""
    return np.interp(np.abs(a), np.radians([0, 25, 50, 75, 100, 130, 160, 180]), [.060, .058, .050, .038, .026, .010, .000, -.002])


def keep_for(q):
    """Where cards grow at all: under a hat nobody looks; the big man shaves the sides of his head."""
    a = np.arctan2(q[:, 0], q[:, 2] - EAR[2])
    if WEAR('hat'):
        return (q[:, 1] - EY) / HS < rim_hat(a) + .010
    if T['hair'] == 'crest':
        return (np.abs(q[:, 0]) / HS < .046 + .010 * np.sin(q[:, 2] / HS * 60)) & (q[:, 1] > EY + .045 * HS)
    if T['hair'] == 'ring':
        rag = .016 * np.sin(q[:, 0] / HS * 210 + q[:, 2] / HS * 90) * np.sin(q[:, 2] / HS * 170 + 1)          # no straight edge
        return ((q[:, 1] - EY) / HS < .048 - .5 * np.clip((q[:, 2] - HC[2]) / HS + .005, 0, .06) + rag) & (q[:, 2] < HC[2] + .030 * HS)
    return np.ones(len(q), bool)


def round_off(locks, centre, lean, share=.75):
    """Light as from a full head of hair, not from single leaves."""
    for q in locks:
        o_ = norm(norm(q['p'] - centre) + lean * norm(q['n']))
        q['n'] = norm(share * o_ + (1 - share) * norm(q['n']))
    return locks


in_face = lambda P_: ((np.abs(P_[..., 0]) < .062 * HS) & (P_[..., 1] < EY + .044 * HS) & (P_[..., 2] > HC[2] + .03 * HS)).any()


def layer(radius, length, lift, width, lanes, depth, start=.003, share=None, flow=None, **kw):
    """One layer of locks. length = (from, to) or a function of the roots."""
    i = np.nonzero(keep_for(cand) & (hh_ > start) & (r_.random(len(cand)) < (1 if share is None else share(cand))))[0]
    i = i[poisson(cand[i], radius * HS * (1.42 if WHO == 'arnt' else 1.27 if LEAN else 1.18 if WHO == 'borgrim' and not ULTRA else 1))]
    n = len(i)
    width *= 1.16 if LEAN else 1
    L = (length(cand[i]) if callable(length) else r_.uniform(*length, n) * HS)
    side = smoothstep(.055, .010, (cand[i][:, 1] - EY) / HS) if T['hair'] in ('short', 'wild') else 0
    c = grow_locks(SCALP, cand[i], flow or comb, L * (1 - .35 * side), r_.uniform(*lift, n) * HS * (1 - .5 * side), width * HS * r_.uniform(.8, 1.2, n), layer=np.clip(depth + r_.normal(0, .06, n), 0, 1), rng_=r_, gap=.0012 * HS, **kw)
    for q in c:
        q['from'] = .15
    rc = [lane_rect(LANES[lanes[int(r_.integers(len(lanes)))]]['cell'], r_) for _ in c]
    far_ = lambda q: ((np.linalg.norm(q['p'] - HC, axis=1) > .172 * HS) & (q['p'][:, 1] > EY + .02 * HS)).any()        # a lock that stands off alone
    ok = [clear_of_ear(q) and not in_face(q['p']) and not far_(q) for q in c]
    return round_off([q for q, o in zip(c, ok) if o], HC, .35, .45), [q for q, o in zip(rc, ok) if o]


plus = lambda a_, b_: (a_[0] + b_[0], a_[1] + b_[1])


def edge_hairs(radius, lo, hi):
    """Thin short hairs along the hairline."""
    i_ = np.nonzero((hh_ > -.003) & (hh_ < .008) & keep_for(cand))[0]
    i_ = i_[poisson(cand[i_], radius * HS * (1.2 if LEAN else 1))]
    c = [q for q in grow_locks(SCALP, cand[i_], comb, r_.uniform(lo, hi, len(i_)) * HS, r_.uniform(.001, .0035, len(i_)) * HS, .012 * HS, layer=.8, segs=2, rng_=r_, roll=.2, stand=.25, noise=.30) if clear_of_ear(q)]
    for q in c:
        q['from'] = .35
    return c, [lane_rect(LANES['baby']['cell'], r_) for _ in c]


_u = sg(.80, 1.0)                                # denser in the ultra version
if T['hair'] in ('braid', 'tail', 'back'):       # close to the head, long thin locks towards the knot
    LAYERS = [plus(layer(.0150 * _u, (.060, .085), (.0014, .0028), .030, ('dense0', 'dense1'), .32, .006, segs=4, roll=.05, stand=.10, taper=.40), edge_hairs(.0085, .016, .034)),
              layer(.0165 * _u, (.062, .092), (.0032, .0060), .024, ('lock0', 'lock1', 'dense1'), .72, .004, segs=4, roll=.10, noise=.06, stand=.22, taper=.50, free=.92),
              layer(.0260 * _u, (.045, .080), (.0055, .0100), .017, ('thin0', 'thin1'), 1.0, .001, segs=4, roll=.35, noise=.30, stand=.40, taper=.4, free=.75, sag=.3)]
elif T['hair'] == 'crest':
    LAYERS = [layer(.0110, (.060, .090), (.0030, .0060), .026, ('dense0', 'dense1'), .30, .003, segs=4, roll=.08, stand=.15, taper=.35),
              layer(.0130, (.060, .090), (.0070, .0120), .022, ('lock0', 'lock1'), .75, .003, segs=4, roll=.16, noise=.10, stand=.30, taper=.45, free=.92),
              layer(.0200, (.045, .070), (.0110, .0170), .016, ('thin0', 'thin1'), 1.0, .001, segs=4, roll=.4, noise=.35, stand=.45, taper=.4, free=.75)]
elif T['hair'] == 'mane':                        # thick, long, half grey, never quite tamed
    sweep = lambda p, n, t: norm(V((1.0 if p[0] > -.012 * HS else -1.0) * (.9 - .5 * t), .35 - 1.1 * t, -.45 - .2 * t))      # over the brow the hair is parted at the side and laid across
    at_brow = lambda q: ((np.abs(q[:, 0]) < .042 * HS) & (q[:, 2] > HC[2] + .035 * HS) & (hair_height(q) < .030)).astype(float)
    LAYERS = [plus(plus(layer(.0085 * _u, (.075, .120), (.0030, .0065), .030, ('dense0', 'dense1', 'lock0'), .45, -.001, share=at_brow, flow=sweep, segs=5, roll=.10, noise=.10, stand=.22, taper=.40, free=.6, sag=.4), layer(.0150 * _u, (.130, .175), (.0020, .0050), .036, ('dense0', 'dense1'), .25, .0005, segs=5, roll=.08, noise=.06, stand=.20, taper=.35, free=.55, sag=.5)), edge_hairs(.0085, .018, .036)),
              layer(.0175 * _u, (.160, .235), (.0080, .0150), .034, ('lock0', 'lock1', 'dense1'), .62, .004, segs=6, roll=.20, noise=.16, stand=.42, taper=.45, free=.45, sag=.7),
              layer(.0270 * _u, (.150, .250), (.0140, .0220), .026, ('lock1', 'thin0', 'thin1'), .95, .002, segs=6, roll=.40, noise=.35, stand=.55, taper=.45, free=.40, sag=.7)]
elif T['hair'] == 'ring':
    LAYERS = [plus(layer(.0120 * _u, (.050, .070), (.0020, .0045), .030, ('dense0', 'dense1'), .30, .002, segs=3, roll=.10, noise=.08, stand=.16, taper=.40), edge_hairs(.0085, .014, .030)),
              layer(.0135 * _u, (.055, .085), (.0055, .0110), .024, ('lock0', 'lock1'), .70, .002, segs=4, roll=.22, noise=.22, stand=.35, taper=.45, free=.75, sag=.3),
              layer(.0210 * _u, (.045, .080), (.0080, .0140), .018, ('thin0', 'thin1'), 1.0, .000, segs=4, roll=.45, noise=.45, stand=.45, taper=.5, free=.65, sag=.4)]
elif T['hair'] == 'wild':
    LAYERS = [plus(layer(.0170, (.055, .080), (.0020, .0045), .036, ('dense0', 'dense1'), .25, .003, segs=4, roll=.10, noise=.14, stand=.16, taper=.35, sag=.2), edge_hairs(.0105, .014, .032)),
              layer(.0185, (.070, .110), (.0060, .0125), .026, ('lock0', 'lock1', 'thin0'), .65, .003, segs=4, roll=.30, noise=.40, stand=.45, taper=.45, free=.65, sag=.5),
              layer(.0300, (.060, .110), (.0100, .0180), .020, ('thin0', 'thin1'), .95, .000, segs=4, roll=.5, noise=.60, stand=.55, taper=.45, free=.55, sag=.5)]
else:
    LAYERS = [plus(layer(.0175, (.036, .050), (.0016, .0034), .040, ('dense0', 'dense1'), .25, .003, segs=3, roll=.10, noise=.10, stand=.14, taper=.35), edge_hairs(.0110, .014, .028)),
              layer(.0180, (.040, .058), (.0040, .0075), .030, ('lock0', 'lock1', 'dense1'), .65, .003, segs=3, roll=.28, noise=.30, stand=.40, taper=.4, free=.85),
              layer(.0330, (.034, .058), (.0060, .0100), .022, ('lock1', 'thin0', 'thin1'), .95, .000, segs=4, roll=.5, noise=.50, stand=.50, taper=.4, free=.75, sag=.2)]

# ---- beard: stubble is painted (paint_skin), moustache and beard grow ----------------------------------------------------------------------
CHEEK = ([0, .010, .020, .034, .048, .060, .070, .080], [-.0480, -.0482, -.050, -.064, -.062, -.046, -.010, .030])


def beard_field(fx, fy, fz, n1=.5):
    """0..1: where the beard grows."""
    ax = np.abs(fx)
    b = smoothstep(.010, -.010, fy - np.interp(ax, *CHEEK) - (n1 - .5) * .020)
    b *= 1 - np.exp(-((fx / .0275) ** 4 + ((fy + .0735) / .0092) ** 4))              # lips
    b *= 1 - .55 * np.exp(-(((ax - .017) / .006) ** 2 + ((fy + .088) / .006) ** 2))
    ez_ = (EAR[2] - HC[2]) / HS
    return b * smoothstep(-.165, -.130, fy) * smoothstep(ez_ + .008, ez_ + .020, fz)


def beard_flow(p, n, t):
    x, y = p[0] / HS, (p[1] - EY) / HS
    lip = smoothstep(-.070, -.063, y) * (1 - smoothstep(.026, .036, abs(x)))
    d = V(-x * 2.0, -1.0, .30 * smoothstep(-.09, -.12, y))
    return lerp(d, V(math.copysign(1.0, x + .0005) * (.5 + 18 * abs(x)), -1.0, .1), lip)


BEARD = ([], [])
if WEAR('beard'):                                # a full moustache in rows that run outwards from the groove under the nose and hang over the lip
    for row, (y0_, n_, ly_) in enumerate(((-.0600, 9, .35), (-.0560, 9, .6), (-.0525, 9, .85))):
        for sgn in (1, -1):
            for x_ in np.linspace(.0018, .0310, n_):
                x_ = x_ + r_.normal(0, .0008)
                q = SKINS.out(V(sgn * x_, y0_ - 9.0 * max(x_ - .012, 0) ** 1.6 + r_.normal(0, .0006), .02) * HS + V(0, EY, HC[2]), V(0, 0, 1))
                t_ = r_.normal(0, .14)
                c = grow_locks(SKINS, [q], lambda p, n, t: V(math.copysign(1.0, p[0]) * (.40 + t_ + 20 * abs(p[0]) / HS), -1.0 - .7 * t, .1), [r_.uniform(.0150, .0200) * HS * (1 + 15 * x_)], [r_.uniform(.0025, .0055) * HS], [r_.uniform(.0110, .0140) * HS],
                               layer=ly_, segs=3, rng_=r_, roll=.12, stand=.45, taper=.35)
                c[0]['from'] = .12
                BEARD[0].extend(c)
                BEARD[1].append(lane_rect(LANES[('bd0', 'bd1')[int(r_.integers(2))]]['cell'], r_, .003))
    # the beard itself: rows of tufts from inside out, the outer ones longer
    _bt = tri_faces(body.f[head_f])
    _ba = np.linalg.norm(np.cross(body.v[_bt[:, 1]] - body.v[_bt[:, 0]], body.v[_bt[:, 2]] - body.v[_bt[:, 0]]), axis=1)
    bcand = np.einsum('ij,ijk->ik', r_.dirichlet((1, 1, 1), 26000), body.v[_bt[r_.choice(len(_bt), 26000, p=_ba / _ba.sum())]])
    bfx = beard_field((bcand[:, 0]) / HS, (bcand[:, 1] - EY) / HS, (bcand[:, 2] - HC[2]) / HS)
    bcand, bfx = bcand[bfx > .30], bfx[bfx > .30]
    chin = lambda q: np.exp(-(q[:, 0] / HS / .030) ** 2) * smoothstep(-.085, -.105, (q[:, 1] - EY) / HS)
    for rad, L0, L1, lift, wd, ly_, nz, lanes in {'short': ((.0100, .012, .018, .0030, .017, .35, .15, ('bd0', 'bd1')), (.0125, .015, .024, .0055, .015, .85, .30, ('bd0', 'bd1'))),
                                                   'full': ((.0100, .018, .030, .0040, .020, .30, .15, ('bd0', 'bd1')), (.0115, .024, .044, .0080, .018, .65, .30, ('bd0', 'bd1')), (.0190, .024, .050, .0120, .014, 1.0, .5, ('thin0', 'thin1'))),
                                                   'braided': ((.0100, .034, .060, .0060, .024, .25, .10, ('bd0', 'bd1')), (.0112, .046, .090, .0130, .023, .60, .22, ('bd0', 'lock0', 'lock1')), (.0165, .040, .095, .0190, .018, 1.0, .40, ('thin0', 'lock1', 'thin1')))}[T['beard']]:
        if LEAN and ly_ == 1.0:
            continue
        first = ly_ < .4
        i_ = poisson(bcand, rad * HS * ((1.24 if first else 1.42) * (1.1 if WHO == 'arnt' else 1) if LEAN else sg(.93 if WHO == 'borgrim' else .85, 1.52 if WHO == 'borgrim' else 1)))
        wd *= (1.35 if first else 1.25) if LEAN else sg(1, 1.2)
        if LEAN:                                 # fewer but longer tufts that cover each other
            L0, L1 = L0 * (1.55 if first else 1.3), L1 * (1.45 if first else 1.25)
        q_ = bcand[i_]
        c = grow_locks(SKINS, q_, beard_flow, r_.uniform(L0, L1, len(i_)) * HS * (1 + (.35 if T['beard'] != 'braided' else .55) * chin(q_)) * lerp(.55, 1, smoothstep(-.03, -.09, (q_[:, 1] - EY) / HS)), lift * r_.uniform(.7, 1.2, len(i_)) * HS * lerp(.5, 1, smoothstep(-.03, -.09, (q_[:, 1] - EY) / HS)), wd * HS * r_.uniform(.8, 1.2, len(i_)),
                       layer=np.clip(ly_ + r_.normal(0, .06, len(i_)), 0, 1), segs=3 if T['beard'] != 'braided' else 4, rng_=r_, roll=.22, noise=nz, stand=.40, taper=.40, free=.55, sag=.5, gap=.0012 * HS)
        for q in c:
            q['from'] = .12
        BEARD[0].extend(c)
        BEARD[1].extend([lane_rect(LANES[lanes[int(r_.integers(len(lanes)))]]['cell'], r_, .003) for _ in c])
    round_off(BEARD[0], HC + V(0, -.06, 0) * HS, .8, .6)
near_v = HV


def move_along(p, roots, counts):
    """Every tuft moves with the skin it grows from."""
    root_ = near_v[nearest(np.array(roots), body.v[near_v])[0][:, 0]]
    p.morphs = {k: np.repeat(q[root_], counts, 0) for k, q in DELTA.items()}
    return p


hair_layers = [hair_cards(f'cards{k}', 'hair', c, rc, w_head, cols=2, bow=.12, round_=.55) for k, (c, rc) in enumerate(LAYERS)]
beard_part = [move_along(hair_cards('beard', 'hair', *BEARD, rig.one(1, 'v_beard' if 'v_beard' in rig.names else 'head'), cols=2, bow=.12, round_=.5), [q['p'][0] for q in BEARD[0]], [2 * len(q['p']) for q in BEARD[0]])] if BEARD[0] else []


BUSHY = {'irla': 1.10, 'arnt': 1.35, 'raeuber': 1.25, 'schuetze': 1.0, 'schlaeger': 1.45, 'prisoner': 1.35, 'varga': 1.20, 'borgrim': 1.9}[WHO]
brow_m, lash_m = body.fit('eyebrows_eyebrow008' if WOMAN else 'eyebrows_eyebrow010'), body.fit('eyelashes_eyelashes02')
keep = lash_m.uv[lash_m.fuv].mean(1)[:, 1] < .5            # upper lashes only
lash_m.f, lash_m.fuv = lash_m.f[keep], lash_m.fuv[keep]
_mo = {k: body.fit('eyelashes_eyelashes02', body.v + d).v - lash_m.v for k, d in DELTA.items()}
_lo, _hi = lash_m.uv[lash_m.fuv].reshape(-1, 2).min(0), lash_m.uv[lash_m.fuv].reshape(-1, 2).max(0)
_lp = lash_m.v.copy()                            # modest lashes: the tips drawn back towards the lid
_a = np.array([SKINS.near(q)[0] for q in _lp])
lash_m.v = _a + (_lp - _a) * .68
lashes = Part.from_faces('lashes', 'hair', lash_m.v, lash_m.f, lash_m.fuv, (lash_m.uv - _lo) / (_hi - _lo) * [LASH[2], LASH[3]] + [LASH[0], LASH[1]], rig.one(len(lash_m.v), 'head'), morphs=_mo)
lashes.hair = np.tile([.9, .6, .5, 0.0], (len(lashes.pos), 1))


def brow_line(sd):
    """Inner and outer end and the middle height of a brow."""
    b_v = brow_m.v[np.sign(brow_m.v[:, 0]) == sd]
    xs_ = np.linspace(np.abs(b_v[:, 0]).min(), np.abs(b_v[:, 0]).max(), 9)
    return xs_, np.array([np.mean(b_v[np.argsort(np.abs(np.abs(b_v[:, 0]) - x_))[:6], 1]) for x_ in xs_])


def brow_cards():
    """Short tufts along the arch of the brow, upwards at the root of the nose and flatter towards the temple."""
    locks, rc = [], []
    for sd in (1, -1):
        xs_, mid_y = brow_line(sd)
        n = 11
        for row in range(2):
            for k in range(n):
                u = (k + r_.uniform(-.3, .3) + .5) / n
                if u > .88:                              # the thin end is only painted, single tufts there look like dots
                    continue
                x = lerp(xs_[0], xs_[-1], u)
                hgt = np.interp(u, [0, .3, .7, 1], [.0021, .0026, .0018, .0007]) * HS * BUSHY
                y = np.interp(x, xs_, mid_y) + hgt * lerp(-1.5, .9, (row + .5) / 2) - .0008
                p0 = SKINS.out(V(sd * x, y, HC[2]), V(sd * x * 1.5, 0, 1))
                a = lerp(1.25, .14, smoothstep(0, .5, u)) + r_.normal(0, .12) - .30 * row / 2
                L_ = BUSHY * np.interp(u, [0, .25, .8, 1], [.0085, .0105, .0095, .006]) * r_.uniform(.85, 1.15) * HS
                pts, nn_ = [], []
                for t in np.linspace(0, 1, 4):
                    q, n0 = SKINS.near(p0 + V(sd * math.cos(a), math.sin(a), 0) * L_ * t)
                    pts.append(q + n0 * (.0002 + .0016 * BUSHY ** 2 * math.sin(t * 2.2)) * HS)
                    nn_.append(n0)
                pts, nn_ = np.array(pts), np.array(nn_)
                locks.append(dict(p=pts, s=norm(np.cross(nn_, norm(np.gradient(pts, axis=0)))) * .0075 * HS * np.interp(u, [0, .85, 1], [1, 1, .6]), n=nn_, **{'from': .4}, layer=.75, id=float(r_.random()), grey=0.0))
                rc.append(lane_rect(BROW, r_, pad=.002))
    return on_face(hair_cards('brows', 'hair', locks, rc, w_head, cols=2))


def plait(tag, pts, outs, wfun, pitch=.075, r=1.0, thin=.55, tuft=.05, nt=9):
    """A braid of three ropes along points with outward directions; wfun(share of the length) -> weights. Size r = 1: about 3.6 cm wide."""
    n = int(sg(1.4, 1) * 46)
    P0 = catmull(pts, n)
    s_ = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P0, axis=0), axis=1))]
    L_, u = s_[-1], s_ / s_[-1]
    t = norm(np.gradient(P0, axis=0))
    o = norm(np.array([[np.interp(x, np.linspace(0, 1, len(outs)), np.asarray(outs)[:, j]) for j in range(3)] for x in u]))
    o = norm(o - t * (o * t).sum(1, keepdims=True))
    si = np.cross(t, o)
    size = np.interp(u, [0, .05, .5, 1], [.95, 1.08, .95, thin]) * r
    BA, BB, BR, nr = .0098, .0048, .0084, sg(7, 5)
    ps, lines = [], []
    for k in range(3):
        ph = 2 * math.pi * (s_ / pitch + k / 3)
        lines.append(P0 + si * (BA * size * np.sin(ph))[:, None] + o * (BB * size * np.sin(2 * ph))[:, None])
    W = wfun(u)
    for k, c in enumerate(lines):
        tg = norm(np.gradient(c, axis=0))
        o2 = norm(o - tg * (o * tg).sum(1, keepdims=True))
        s2 = np.cross(tg, o2)
        G = np.array([[c[i] + (s2[i] * math.cos(x) * 1.12 + o2[i] * math.sin(x) * .92) * BR * size[i] for x in np.linspace(0, 2 * math.pi, nr, endpoint=False)] for i in range(n)])
        x0, y0, w, h = WOVEN
        zig = np.abs(np.mod(s_ / .20 + k * .37, 2) - 1)
        uu, vv = np.meshgrid(1 - np.abs(1 - 2 * np.linspace(0, 1, nr + 1)), zig)
        q = grid_part(f'{tag}rope{k}', 'hair', G, wrap=True, w=np.repeat(W, nr, 0), uv=np.stack([x0 + .01 + (w - .02) * uu, y0 + .02 + (h - .04) * vv], -1))
        i_ = nearest(q.pos, c)[0][:, 0]
        if np.einsum('ij,ij->', q.nrm, q.pos - c[i_]) < 0:
            q.tris, q.nrm = q.tris[:, ::-1], -q.nrm
        rel = q.pos - P0[i_]
        up_ = np.maximum((rel * o[i_]).sum(1) / ((BB + BR) * size[i_]), .85 * np.abs((rel * si[i_]).sum(1)) / ((BA + BR) * size[i_]))
        q.hair = np.stack([np.full(len(q.pos), .62), np.clip(.15 + .95 * smoothstep(.15, .95, up_), 0, 1), np.full(len(q.pos), .25 + .25 * k), np.zeros(len(q.pos))], 1)
        ps.append(q)
    for k, q in enumerate(ps):                   # what lies inside the other ropes is never seen
        m_ = q.pos[q.tris].mean(1)
        inside = np.zeros(len(m_), bool)
        for j, c in enumerate(lines):
            if j != k:
                fi = catmull(c, 300)
                i_, d_ = nearest(m_, fi, 1)
                inside |= d_[:, 0] < .80 * BR * np.interp(i_[:, 0], np.linspace(0, 299, n), size)
        q.tris = q.tris[~inside]
    locks, rc = [], []
    for i in range(nt):                          # tuft at the end
        x = 2 * math.pi * i / nt
        d_ = o[-1] * math.sin(x) + si[-1] * math.cos(x)
        l_ = tuft * r_.uniform(.8, 1.2)
        q = np.array([P0[-1] - t[-1] * .006 + d_ * lerp(.005, .013 * (1 - .7 * v), v ** .5) * r + t[-1] * l_ * v for v in np.linspace(0, 1, 4)])
        locks.append(dict(p=q, s=np.repeat(norm(np.cross(t[-1], d_))[None], 4, 0) * .016 * r, n=np.repeat(d_[None], 4, 0), layer=.7, id=float(r_.random()), grey=0.0, **{'from': .4}))
        rc.append(lane_rect(LANES['lock1' if i % 2 else 'lock0']['cell'], r_, part=(.45, 1)))
    at_ = [1.0] * (len(locks) * 8)
    for i in range(sg(16, 8)):                   # single hairs that have worked loose
        k = int(r_.uniform(.05, .9) * n)
        x = r_.uniform(-.3, math.pi + .3)
        d_ = o[k] * math.sin(x) + si[k] * math.cos(x)
        q = np.array([P0[k] + d_ * (.018 + .009 * math.sin(v * 2.6)) * r + t[k] * .045 * v for v in np.linspace(0, 1, 4)])
        locks.append(dict(p=q, s=np.repeat(norm(np.cross(t[k], d_))[None], 4, 0) * .010, n=np.repeat(d_[None], 4, 0), layer=1.0, id=float(r_.random()), grey=0.0))
        rc.append(lane_rect(LANES['baby']['cell'], r_))
        at_ += [k / n] * 8
    q = hair_cards(tag + 'tuft', 'hair', locks, rc, w_head, cols=2)
    q.w = wfun(np.array(at_))
    ps.append(q)
    return Part.join(tag, 'hair', ps), (P0, t, o, si, size, W)


def ring_on(name, info, u, kind='brass', mat='leather_metal', h=.016):
    """A ring around a braid at the share u of its length."""
    P0, t, o, si, size, W = info
    i = int(u * (len(P0) - 1))
    G = np.array([[P0[i] + t[i] * a_ + si[i] * math.cos(x) * (.0185 * size[i] + g_) + o[i] * math.sin(x) * (.0135 * size[i] + g_) for x in np.linspace(0, 2 * math.pi, 10, endpoint=False)] for a_, g_ in ((-h / 2, -.003), (-h * .45, .0032), (h * .45, .0032), (h / 2, -.003))])
    add(name, mat, G, np.repeat(W[i][None], G.shape[0] * 10, 0), wrap=True, kind=kind)


def tail_parts():
    """What hangs from the head: braids and tails with joints of their own."""
    out = []
    if T['hair'] == 'braid':                     # a short thick braid down the back, outside the cloak
        z_ = lambda y: min(ck_v[(np.abs(ck_v[:, 0]) < .05) & (np.abs(ck_v[:, 1] - y) < .04)][:, 2].min() if ((np.abs(ck_v[:, 0]) < .05) & (np.abs(ck_v[:, 1] - y) < .04)).any() else 0, hull.out(V(0, y, 0), V(0, 0, -1))[2]) - .022
        ys = [KNOT[1] - .055 * HS, Y_NECK - .015, Y_NECK - .075, Y_NECK - .150, Y_NECK - .225]
        pts = [KNOT + V(0, .012, .010) * HS, KNOT + V(0, -.018, -.010) * HS] + [V(.006 * k, y, min(z_(y), KNOT[2] - .006 * k)) for k, y in enumerate(ys)]
        rig.add_chain('zopf', 'head', [pts[1], pts[3], pts[5]], stiff=95, damp=11, drag=.035, sway=.012, minX=-.04, maxX=.45, maxZ=.25)
        wf = lambda u: rig.mix(len(u), **{'head': 1 - smoothstep(.02, .14, u), 'zopf1': smoothstep(.02, .14, u) * (1 - smoothstep(.30, .50, u)), 'zopf2': smoothstep(.30, .50, u) * (1 - smoothstep(.62, .82, u)), 'zopf3': smoothstep(.62, .82, u)})
        b, info = plait('zopf', pts, [V(0, .2, -1)] * 3, wf, r=1.05)
        ring_on('zopfband', info, .965, 'strap')
        out.append(b)
    if T['hair'] in ('tail', 'crest'):           # a bunch of locks from the knot
        up = T['hair'] == 'crest'
        back_ = lambda y, z: V(0, y, z)
        pts = [KNOT + V(0, .004, .006) * HS, KNOT + V(0, .010 if not up else .030, -.022 if not up else -.004) * HS, KNOT + (V(0, -.030, -.044) if not up else V(.004, .034, -.040)) * HS, KNOT + (V(0, -.100, -.050) if not up else V(.006, -.012, -.072)) * HS, KNOT + (V(.004, -.185, -.044) if not up else V(.008, -.075, -.078)) * HS]
        rig.add_chain('schweif', 'head', [pts[1], pts[3]], stiff=55, damp=6, drag=.09, sway=.025, minX=-.10, maxX=1.2, maxZ=.6)
        wf = lambda u: rig.mix(len(u), **{'head': 1 - smoothstep(.05, .25, u), 'schweif1': smoothstep(.05, .25, u) * (1 - smoothstep(.55, .80, u)), 'schweif2': smoothstep(.55, .80, u)})
        locks, rc, us = [], [], []
        Q = catmull(pts, 24)
        tq = norm(np.gradient(Q, axis=0))
        nl = sg(40, 26)
        for i in range(nl):
            x, rr_ = i * 2.39996, math.sqrt((i + .5) / nl)
            t_ = np.linspace(0, r_.uniform(.62, 1.10), 6)
            c = np.array([[np.interp(v, np.linspace(0, 1, 24), Q[:, j]) for j in range(3)] for v in t_]) + V(0, -.02, 0) * np.maximum(t_ - 1, 0)[:, None]
            tg = np.array([[np.interp(v, np.linspace(0, 1, 24), tq[:, j]) for j in range(3)] for v in t_])
            s1 = norm(np.cross(tg, V(0, 0, 1) if not up else V(0, .3, 1)))
            o1 = np.cross(tg, s1)
            d_ = s1 * math.cos(x) + o1 * math.sin(x)
            p_ = c + d_ * (np.interp(t_, [0, .10, .5, 1], [.008, .010, .026, .024]) * rr_ * HS * r_.uniform(.7, 1.3))[:, None] + s1 * (.006 * HS * np.sin(t_ * 5 + r_.uniform(0, 6)) * t_)[:, None]
            locks.append(dict(p=p_, s=norm(np.cross(tg, d_)) * (.026 * HS * np.interp(t_, [0, .2, .7, 1.1], [.6, 1, .9, .5]))[:, None], n=norm(d_ + V(0, .2, -.2)), layer=float(np.clip(rr_, .2, 1)), id=float(r_.random()), grey=0.0, **{'from': .3}))
            rc.append(lane_rect(LANES[('lock0', 'lock1', 'dense1', 'thin0')[i % 4]]['cell'], r_))
            us += list(np.tile(t_, 2))
        q = hair_cards('schweif', 'hair', locks, rc, w_head, cols=2)
        q.w = wf(np.clip(np.array(us), 0, 1))
        out.append(q)
        kn = Q[2]
        kt = tq[2]
        s1 = norm(np.cross(kt, V(1, 0, .01)))
        add('haarband', 'leather_metal', np.array([[kn + kt * h * HS + (V(1, 0, 0) * math.cos(x) + s1 * math.sin(x)) * r0 * HS for x in np.linspace(0, 2 * math.pi, 9, endpoint=False)] for h, r0 in ((-.009, .009), (-.008, .0135), (.008, .0135), (.009, .009))]), 'head', wrap=True, kind='strap')
    if WEAR('beard') == 'braided':               # one thick braid from the chin and two thinner ones beside it, with rings
        on_ = lambda x, y, g: ST.out(V(x, y, 0), V(x * .6, 0, 1)) + V(0, 0, g)
        ch = SKINS.out(V(0, EY - .125 * HS, HC[2]), V(0, -.1, 1))
        for k, (x0, L_, r0, name) in enumerate(((0, .290 * HK / .756, 1.22, 'bart'), (.034, .205 * HK / .756, .80, 'bartL'), (-.034, .220 * HK / .756, .80, 'bartR'))):
            top = SKINS.out(V(x0, EY - (.122 - abs(x0) * .5) * HS, HC[2]), V(x0 * 8, -.15, 1)) + V(0, 0, .004)
            ys = np.linspace(top[1] - .055, top[1] - L_, 4)
            pts = [top + V(0, .012, -.006), top + V(x0 * .15, -.026, .016)] + [V(x0 * (1.5 + .25 * j), y, max(on_(x0 * 1.5, y, .026)[2], top[2] + .020 - .018 * j)) for j, y in enumerate(ys)]
            rig.add_chain(name, 'head', [pts[1], pts[3], pts[4]], stiff=80, damp=8, drag=.05, sway=.012, minX=-.7, maxX=.05, maxZ=.35)
            wf = lambda u, name=name: rig.mix(len(u), **{'head': 1 - smoothstep(.02, .20, u), name + '1': smoothstep(.02, .20, u) * (1 - smoothstep(.40, .58, u)), name + '2': smoothstep(.40, .58, u) * (1 - smoothstep(.68, .86, u)), name + '3': smoothstep(.68, .86, u)})
            b, info = plait(name, pts, [V(x0 * 4, .1, 1)] * 3, wf, r=r0 * HS * 1.12, nt=7, tuft=.045)
            out.append(b)
            ring_on(name + 'ring', info, .955, 'brass', h=.020)
            if k == 0:
                ring_on(name + 'ring2', info, .48, 'brass', h=.016)
    return out


# ---- hat, hood ------------------------------------------------------------------------------------------------------------------------------------------
def dome(rim, lift, na=30, nr=8, drop=.012):
    """Rows from the crown down to a line around the head; rim(a) = height over the eyes in head units, lift(t, a) = distance from the skull."""
    c0 = V(0, EY + drop * HS, EAR[2] - .004 * HS)
    top = c0 + V(0, .10, -.010) * HS
    G = np.zeros((nr, na, 3))
    for c, a in enumerate(np.linspace(0, 2 * math.pi, na, endpoint=False)):
        a2 = a if a <= math.pi else a - 2 * math.pi
        h = V(math.sin(a2), 0, math.cos(a2))
        p_ = SCALP.out(V(0, EY + rim(a2) * HS, c0[2]), h, .4, default=V(0, EY + rim(a2) * HS, c0[2]) + h * .088 * HS)
        d1, d0 = norm(p_ - c0), norm(top - c0)
        for r in range(nr):
            t = r / (nr - 1)
            d = norm(lerp(d0, d1, t))
            G[r, c] = SCALP.out(c0, d, .4, default=c0 + d * .09 * HS) + d * lift(t, a2) * HS
    return G, c0


if WEAR('hat'):                                  # a waxed felt hat that has seen many years of rain: soft brim, turned up on the bow side
    na = sg(40, 28)
    G, c0 = dome(rim_hat, lambda t, a: .017 + .010 * smoothstep(0, .5, 1 - t) - .006 * smoothstep(.8, 1, t), na, sg(9, 7))
    G = smooth_grid(G, 2, .4, wrap=True)
    a = np.linspace(0, 2 * math.pi, na, endpoint=False)
    G[0] = G[0].mean(0)
    G[:2, :, 1] -= (.008 * np.exp(-((np.cos(a)) / .5) ** 2) * HS)[None]                               # pinched crown
    r0 = G[-1]
    o_ = norm((r0 - c0) * [1, 0, 1])
    wide = (.062 + .010 * np.cos(a) ** 2 + .004 * np.sin(3 * a + .4)) * HS
    lefty = np.exp(-((a - math.pi / 2) / .8) ** 2)
    wave = (-.012 - .010 * np.cos(a) + .006 * np.sin(2 * a + 1) + .034 * lefty) * HS
    rows, edge = [], None
    for u, h, th in ((.10, -.004, 0), (.45, .10, 0), (.80, .55, 0), (1.0, 1.0, 0), (1.01, 1.0, -.0035), (.80, .55, -.0045), (.45, .10, -.0045), (.06, -.004, -.0045)):
        rows.append(r0 + o_ * (wide * u)[:, None] + V(0, 1, 0) * (wave * h + th * HS - .002)[:, None])
    inner = r0 - o_ * .006 * HS + V(0, .012, 0) * HS
    G = np.concatenate([G, np.array(rows), inner[None]])
    HAT = G
    add('hat', OWN, G, 'head', wrap=True, kind='felt', out=None)
    q = parts['hat']
    k_ = q.pos[:, 1] > r0[:, 1].max() + .02 * HS
    if (q.nrm[k_] * (q.pos[k_] - c0)).sum() < 0:
        q.tris, q.nrm = q.tris[:, ::-1], -q.nrm
    ro = G[sg(9, 7) - 1]
    B_ = np.array([ro + o_ * g_ * HS + V(0, h, 0) * HS for h, g_ in ((.024, -.006), (.022, .0025), (.003, .0050), (.001, .000))])
    add('hatband', 'leather_metal', B_, 'head', wrap=True, kind='strap')
    fc = ro[int(na * .28)] + o_[int(na * .28)] * .006 * HS                      # the feather of a heron
    fd = norm(V(.25, .75, -.75))
    fs = norm(np.cross(fd, V(1, 0, .2)))
    add('feather', OWN, np.array([[fc + fd * L_ * HS + fs * w_ * e * HS + V(.010, 0, 0) * (L_ / .15) ** 2 * HS for e in (-1, -.05, .05, 1)] for L_, w_ in ((-.012, .001), (.02, .008), (.07, .012), (.12, .010), (.155, .001))]), 'head', kind='feather')


def rim_hood(a):
    return np.interp(np.abs(a), np.radians([0, 25, 50, 75, 100, 130, 160, 180]), [.078, .066, .020, -.060, -.130, -.150, -.150, -.150])


if WEAR('hood') == 'up':                         # rides on a joint of its own: not everybody has it on
    na, nr = 24, 7
    c0 = V(0, EY - .010 * HS, HC[2] - .012 * HS)
    G = np.zeros((nr, na, 3))
    pole = norm(V(0, .22, -1))
    e1 = V(1, 0, 0)
    e2 = norm(np.cross(pole, e1))
    e2 = e2 if e2[1] > 0 else -e2
    nh = Surface(np.concatenate([body.v]), body.f[np.concatenate([head_f, NECK_F])])
    for c, f_ in enumerate(np.linspace(-math.pi, math.pi, na)):              # around the back of the head; 0 = up over the crown, both ends meet below in the nape
        up = math.cos(f_ / 1.0)
        th = np.interp(abs(f_), np.radians([0, 40, 80, 110, 140, 180]), np.radians([118, 116, 112, 104, 78, 58]))
        for r in range(nr):
            t = r / (nr - 1)
            d = norm(pole * math.cos(th * t) + (e1 * math.sin(f_) + e2 * math.cos(f_)) * math.sin(th * t))
            hit = nh.out(c0, d, .4, default=c0 + d * .085 * HS)
            rad = max(np.linalg.norm(hit - c0), .080 * HS) + (.0310 - .006 * smoothstep(.5, 1, t) + .012 * smoothstep(.45, 1, t) + .012 * smoothstep(0, 1, up) * smoothstep(.2, .8, t) + .004 * math.sin(f_ * 5 + t * 6)) * HS
            G[r, c] = c0 + d * rad
    G = smooth_grid(G, 3, .45)
    G[:, 0] = G[:, -1] = (G[:, 0] + G[:, -1]) / 2
    G[:, :, 1] -= 0
    E_ = np.concatenate([G, (G[-1] + norm(c0 - G[-1]) * .006 * HS)[None], (G[-2] + norm(c0 - G[-2]) * .009 * HS)[None], (G[-4] + norm(c0 - G[-4]) * .010 * HS)[None]])
    add('hood', 'cloth_pass', E_, 'v_hood', kind='hood')
    q = parts['hood']
    k_ = np.repeat(np.arange(E_.shape[0]), na)[q.src] < nr - 1 if hasattr(q, 'src') else np.ones(len(q.pos), bool)
    if (q.nrm[k_] * (q.pos[k_] - c0)).sum() < 0:
        q.tris, q.nrm = q.tris[:, ::-1], -q.nrm
if WEAR('hood'):                                 # laid back: a thick soft roll round the neck that falls into a point behind (arnt: always, the others while it is down)
    nr, nc = 8, 24
    a, d = ring_dirs(nc)
    back = (1 - np.cos(a)) / 2
    dy = P['neck'][1] - J['neck'][1]
    YR = Y_NECK + dy
    c0 = V(0, YR, P['neck'][2] - .004)
    body_r = rig.skin(body.v, pad_w(w_body))
    ne = Surface(body_r, body.f[bf[(np.abs(bc[:, 0]) < .10) & (bc[:, 1] > Y_NECK - .10) & (bc[:, 1] < Y_NECK + .06)]])
    rn = soft_ring(np.array([np.clip(np.linalg.norm(ne.out(c0 + V(0, .012, 0), q, .3, default=c0 + q * .062) - c0 - V(0, .012, 0)), .045, .085) for q in d]))
    top_s = Surface(ck_rest, ck_f)
    rows = []
    for k in range(nr):
        t = k / (nr - 1)
        h = np.interp(t, [0, .25, .45, .7, 1], [-.030, .022, .036, .000, -.040]) + back * np.interp(t, [0, .25, .45, .7, 1], [.004, .004, .000, -.040, -.115]) - (1 - back) * np.interp(t, [0, .3, .5, 1], [.030, .036, .044, .040])
        o = np.interp(t, [0, .25, .45, .7, 1], [.012, .018, .032, .058, .066]) + back ** 2 * np.interp(t, [0, .25, .45, .7, 1], [.002, .006, .018, .045, .038])
        lump = .0050 * np.sin(5 * a + 9 * t + 1.7 * np.sin(2 * a)) + .0035 * np.sin(11 * a - 7 * t)
        rows.append(c0 + d * (rn + o + lump)[:, None] + V(0, 1, 0) * (h + lump * .8)[:, None])
    G = smooth_grid(np.array(rows), 1, .3, wrap=True)
    for k in range(4, nr):
        G[k] = top_s.push_out(G[k], .008 if k < nr - 1 else .003, 2)
    for k in range(2, nr):                       # over the shoulders it lies on the cape and does not sink into it
        for c in range(nc):
            hit = top_s.out(G[k, c] - V(0, .12, 0), V(0, 1, 0), .22, default=G[k, c] - V(0, 1, 0))
            G[k, c, 1] += np.clip(hit[1] + np.interp(k, [2, 5, nr - 1], [.022, .015, .005]) - G[k, c, 1], 0, .07) * math.sin(a[c]) ** 2
    w_ = transfer_weights(G.reshape(-1, 3), ck_rest, ck_f, ck_w)
    ne_ = np.repeat(np.interp(np.arange(nr), [0, 2, 4], [.8, .5, 0]), nc)[:, None]
    w_ = pad_w(w_) * (1 - ne_) + ne_ * rig.one(len(w_), 'neck')
    add('hoodroll', 'cloth_pass', from_bind(G, w_), w_, wrap=True, kind='hood')


braids = tail_parts()
_first = Part.join('fix', 'hair', [lashes, brow_cards(), *braids, *beard_part, hair_layers[0], hair_layers[1]])
hair_parts = [_first, hair_layers[2]]            # weak devices leave out the last layer
HAIR_STEPS = np.cumsum([len(p_.tris) for p_ in hair_parts]).tolist()
HAIR_ALL = Part.join('all', 'hair', hair_layers + braids + beard_part)
log('hair', [len(p_.tris) for p_ in hair_layers + braids + beard_part], 'steps', HAIR_STEPS)
# ---- sockets -------------------------------------------------------------------------------------------------------------------------------------------
src_ = {b['name']: np.array(b['pos'], float) for b in rig.src['bones']}
sock_ = {q['name']: q for q in rig.src['sockets']}
HK_ = {'handL': fist('L').mean(0), 'handR': fist('R').mean(0)}
for s, sd in SIDES:
    palm = body.palm_normal(s.lower())
    k3 = (body.bone(f'finger3-1.{s}')[0] + body.bone(f'finger4-1.{s}')[0]) / 2
    rig.socket('hand' + s, 'hand' + s, rig.to_rest('hand' + s, HK_['hand' + s] if T[{'L': 'left', 'R': 'right'}[s]] == 'grip' else k3 + palm * .022), rig.rig_socket_rot('hand' + s))
    rig.socket('hip' + s, 'hips', rig.to_rest('hips', on_belt(sd * math.pi / 2, -.03, .02)))
    rig.socket('arm' + s, 'foreArm' + s, P['foreArm' + s] + np.array(sock_['arm' + s]['pos']) - src_['foreArm' + s], sock_['arm' + s].get('rot', [0, 0, 0]))
rig.socket('chest', 'chest', rig.to_rest('chest', ST.out(J['chest'] + V(0, .02, 0), V(0, 0, 1)) + V(0, 0, .03)))
rig.socket('back', 'chest', rig.to_rest('chest', ST.out(J['chest'] + V(0, .05, 0), V(0, 0, -1)) - V(0, 0, .035)), rig.rig_socket_rot('back'))
if 'lanternPivot' in rig.names and 'lantern' in sock_:
    rig.socket('lantern', 'lanternPivot', P['lanternPivot'] + np.array(sock_['lantern']['pos']) - src_['lanternPivot'])
top_y = body.v[B.verts_of('body'), 1].max()
rig.socket('head', 'head', V(0, top_y + P['head'][1] - J['head'][1] + .012, HC[2]))
log('head top', round(top_y + P['head'][1] - J['head'][1], 3), 'eye', EYE.round(3), 'head size', round(HS, 3), 'crown radius', np.round([np.linalg.norm(SCALP.out(V(0, EY + .07 * HS, HC[2]), V(math.sin(a), 0, math.cos(a))) - V(0, EY + .07 * HS, HC[2])) for a in (0, math.pi / 2, math.pi)], 3))

if MODE == 'geo':
    KC = dict(belt=(.3, .18, .1), strap=(.25, .15, .1), sole=(.1, .08, .06), iron=(.4, .4, .42), brass=(.8, .6, .25), horn=(.5, .4, .25), cord=(.5, .42, .3), apron=(.3, .19, .11), scarf=(.6, .42, .15), scarf_end=(.6, .42, .15), roll=(.8, .76, .66), cuff=(.8, .76, .66), collar=(.8, .76, .66),
              felt=(.35, .27, .20), hood=(.5, .4, .25), leather=(.35, .22, .13), bracer=(.35, .22, .13), steelplate=(.55, .56, .60), blade=(.7, .72, .75), darksteel=(.35, .35, .38), bowwood=(.45, .28, .15), grip=(.2, .12, .08), barrier=(.75, .30, .25), board=(.45, .33, .22), shaft=(.7, .6, .4), fletch=(.8, .8, .8))
    top_ = (.8, .76, .66)
    for what in [x for x in ('all', 'close', 'pose') if x in sys.argv] or ('all', 'close'):
        pose = {'foreArmR': euler_yxz(-1.2), 'foreArmL': euler_yxz(-.5), 'upperArmL': euler_yxz(-.15, 0, .10), 'upperArmR': euler_yxz(-.5, 0, -.12), 'thighL': euler_yxz(-.3), 'shinL': euler_yxz(.3)} if what == 'pose' else None
        gs = lambda v, w: rig.skin(v, pad_w(w), pose)
        its = [dict(v=gs(up_v, up_w), f=up_f, color=top_), dict(v=gs(tr_v, tr_w), f=tr_f, color=(.3, .24, .2)), dict(v=gs(body.v, w_body), f=body.f[np.concatenate([head_f, NECK_F, hand_f['L'], hand_f['R'], *([arm_f['L'], arm_f['R']] if ROLLED else [])])], color=(.72, .55, .46), rough=.55),
               dict(v=gs(bo_v, bo_w), f=bo_f, color=(.25, .16, .1)), dict(v=gs(bo_v * [-1, 1, 1], pad_w(bo_w)[:, SWAP()]), f=bo_f[:, ::-1], color=(.25, .16, .1))]
        if SKIRT:
            its.append(dict(v=gs(sk_v, skirt_weights(sk_meta[:, 0], sk_meta[:, 1])), f=sk_f, color=(.35, .42, .50)))
        if VEST:
            its.append(dict(v=gs(ve_v, ve_w), f=VE_F, color=(.35, .22, .13) if not PLATE else (.6, .62, .66)))
        if CAPE:
            its.append(dict(v=gs(ck_v, ck_w), f=ck_f, color=(.55, .30, .18)))
        its += [dict(v=gs(p.pos, p.w), f=p.tris, color=KC.get(p.kind, (.5, .5, .5)), rough=.5) for p in parts.values()]
        its += [dict(v=gs(p.pos, p.w), f=p.tris, color=HAIR, rough=.6) for p in hair_layers[:2] + braids + beard_part]
        dy_ = P['head'][1] - J['head'][1]
        e = EY + dy_
        vws = [([0, 1.0, 5.0], [0, .86, 0], 21), ([3.2, 1.1, 3.8], [0, .86, 0], 21), ([-2.2, 1.3, -4.4], [0, .86, 0], 21)] if what != 'close' else [([.0, e, 1.6], [0, e - .05, 0], 17), ([1.0, e, 1.2], [0, e - .05, 0], 17), ([-.8, e + .2, -1.3], [0, e - .05, 0], 17)]
        sheet(its, vws, f'geo_{what}.jpg', (520, 860) if what != 'close' else (620, 620), 8)
    print('upper', len(up_f) * 2, 'skirt', len(sk_f) * 2 if SKIRT else 0, 'trousers', len(tr_f) * 2, 'boot', len(bo_f) * 2, 'cape', len(ck_f) * 2 if CAPE else 0, 'vest', len(VE_F) * 2 if VEST else 0, {p.name: len(p.tris) for p in parts.values()})
    sys.exit()


# ==== textures ==================================================================================================================================
def paint_hair():
    """Real strands (charlib.hair_lanes), almost white: the material tints them; the lashes come from the lash picture, the woven lane is closed: hair behind hair."""
    m = cached('dorf_hair', [json.dumps(LANES, sort_keys=True), 'a'], lambda: hair_lanes(LANES, 2048, 28))
    c_, s_ = hair_paint(m, [(.62, (.60, .58, .56), (.93, .92, .90)), (.24, (.44, .42, .40), (.78, .76, .73)), (.14, (.80, .79, .77), (1.0, 1.0, .99))], HA, root=.74, deep=.66)
    x0, y0, w, h = [int(round(q * HA)) for q in WOVEN]
    cell = np.s_[y0:min(y0 + h, HA), x0:min(x0 + w, HA)]
    a_ = np.clip(c_[cell][..., 3:], 0, 1)
    c_[cell] = np.concatenate([lerp(np.array([.30, .28, .26]), c_[cell][..., :3], smoothstep(.1, .8, a_)), np.ones_like(a_)], -1)
    s_[cell] = lerp(np.array([.5, .30, .5]), s_[cell], smoothstep(.1, .8, a_))
    x0, y0, w, h = [int(round(q * HA)) for q in LASH]
    uu, vv = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)
    a_ = blur(load_img(PACKS + '/textures/eyelashes_eyelashes02.png', None, 'RGBA')[..., 3], .8)
    a_ = sample(a_[..., None], lerp(_lo[0], _hi[0], uu), lerp(_lo[1], _hi[1], vv))[..., 0]
    c_[y0:y0 + h, x0:x0 + w] = np.concatenate([np.broadcast_to(np.array([.34, .30, .27]), (h, w, 3)), np.clip(a_ * 1.35, 0, 1)[..., None]], -1)
    s_[y0:y0 + h, x0:x0 + w] = (.5, 1, .5)
    return c_.astype(np.float32), s_.astype(np.float32)


SKIN = PACKS + '/textures/skin_'


def spots_of(q, f, r0, r1, seed, keep=.8):
    """Round spots in space, one per cell of 1/f metres at most: strength 0..1 with soft uneven borders. r0, r1 = smallest and largest radius in metres."""
    g_, best = q * f, np.zeros(len(q), np.float32)
    c0 = np.floor(g_).astype(np.int64)
    wob = 1 + (fbm(q * 900, 2, seed) - .5) * .9

    def rnd(c, k):
        h_ = (c[:, 0] * 73856093 ^ c[:, 1] * 19349663 ^ c[:, 2] * 83492791 ^ (seed * 7919 + k * 104729)) & 0x7fffffff
        h_ = (h_ ^ (h_ >> 13)) * 1274126177 & 0x7fffffff
        return ((h_ ^ (h_ >> 16)) % 100003) / 100003.0
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = c0 + [dx, dy, dz]
                at_ = (c + np.stack([rnd(c, 0), rnd(c, 1), rnd(c, 2)], 1)) / f
                e_, on = rnd(c, 3), rnd(c, 4)
                rad_ = lerp(r0, r1, e_ ** 2.2)
                d_ = np.linalg.norm(q - at_, axis=1) * wob / rad_
                best = np.maximum(best, (1 - smoothstep(.45, 1.15, d_)) * (on < keep) * (.45 + .55 * rnd(c, 5)))
    return best


SKINS_ = {
    'irla': dict(mix=(.62, .26, .12), tone=(.600, .400, .305), hand=.93, nose=.72, cheek=.80, freckles=.45, tired=.40, folds=.85, brow=.42, lines=.30, lips=(.585, .325, .280), lip=.58, scalp=(.55, 1.0), stubble=None, browc=.70, fine=1.6, age=.12, grime=.7, deep=.00085,
                 eye=((.50, .56, .50), (.25, .33, .30)), eyered=.35),
    'arnt': dict(mix=(.46, .46, .08), tone=(.575, .390, .300), hand=.93, nose=.70, cheek=.55, freckles=.20, tired=.60, folds=1.05, brow=.55, lines=.34, lips=(.555, .335, .290), lip=.45, scalp=(.50, .95), stubble=(.40, .37, .34), shade=(.84, .84, .85), browc=.70, fine=2.0, age=.40, grime=.8, deep=.00100,
                 eye=((.46, .52, .50), (.22, .28, .28)), eyered=.45),
    'raeuber': dict(mix=(.66, .18, .16), tone=(.600, .400, .305), hand=.92, nose=.75, cheek=.42, freckles=.25, tired=.85, folds=.70, brow=.32, lines=.28, lips=(.560, .330, .285), lip=.45, scalp=(.55, 1.05), stubble=(.20, .150, .115), shade=(.82, .81, .81), browc=.70, fine=1.5, age=0.0, grime=1.4, deep=.00085,
                    eye=((.45, .34, .20), (.24, .165, .09)), eyered=.55),
    'schuetze': dict(mix=(.60, .10, .30), tone=(.620, .425, .330), hand=.92, nose=.70, cheek=.45, freckles=.70, tired=.75, folds=.50, brow=.22, lines=.22, lips=(.580, .330, .290), lip=.55, scalp=(.55, 1.0), stubble=None, browc=.70, fine=1.2, age=0.0, grime=1.2, deep=.00065,
                     eye=((.40, .47, .52), (.20, .27, .33)), eyered=.45),
    'schlaeger': dict(mix=(.70, .16, .14), tone=(.585, .385, .290), hand=.96, nose=.85, cheek=.55, freckles=.15, tired=.65, folds=.70, brow=.40, lines=.28, lips=(.550, .315, .270), lip=.45, scalp=(.55, 1.05), stubble=(.17, .125, .095), shade=(.78, .78, .78), browc=.70, fine=1.5, age=0.0, grime=1.2, deep=.00085,
                      eye=((.42, .36, .24), (.22, .18, .11)), eyered=.45),
    'prisoner': dict(mix=(.40, .52, .08), tone=(.610, .435, .345), hand=.90, nose=.60, cheek=.30, freckles=.10, tired=1.0, folds=1.05, brow=.50, lines=.34, lips=(.545, .345, .305), lip=.40, scalp=(.50, .95), stubble=(.34, .30, .26), shade=(.84, .84, .84), browc=.68, fine=2.1, age=.35, grime=1.6, deep=.00100,
                     eye=((.44, .49, .52), (.21, .27, .31)), eyered=.60),
    'varga': dict(mix=(.58, .34, .08), tone=(.610, .400, .305), hand=.93, nose=.75, cheek=.70, freckles=.55, tired=.50, folds=.95, brow=.48, lines=.32, lips=(.575, .300, .260), lip=.60, scalp=(.50, .95), stubble=None, browc=.72, fine=1.7, age=.18, grime=.8, deep=.00092,
                  eye=((.40, .52, .46), (.18, .30, .25)), eyered=.40),
    'borgrim': dict(mix=(.36, .60, .04), tone=(.440, .335, .262), hand=.92, nose=.60, cheek=.25, freckles=.15, tired=.80, folds=1.25, brow=.70, lines=.42, lips=(.560, .320, .275), lip=.45, scalp=(.55, .95), stubble=(.36, .25, .18), shade=(.88, .86, .85), browc=.80, fine=2.5, age=.55, grime=1.7, deep=.00130,
                    eye=((.50, .42, .26), (.27, .20, .11)), eyered=.60)}
K = SKINS_[WHO]
K.update(nose=K['nose'] * .55, cheek=K['cheek'] * .65)


def paint_skin(size, ao=None):
    """Head, neck, hand, mouth and eye in one atlas: photographs of three ages mixed; own pores, folds, blood, spots of age, stubble, scars and dirt per person."""
    from PIL import ImageDraw
    A, M, Zn = np.zeros((size, size, 8), np.float32), np.zeros((size, size), bool), np.zeros((size, size), np.int8)
    names = [z[0] for z in skin_src]
    for k, (name, uv_, tr_, at_) in enumerate(skin_src):
        a_, m = rasterize(uv_, tr_, size, at_)
        A[m], M[m], Zn[m] = a_[m], True, k + 1
    zone = lambda n_: Zn == (names.index(n_) + 1 if n_ in names else -1)
    p, n, mu, mv = A[..., :3], A[..., 3:6], A[..., 6], A[..., 7]
    get = lambda f: sample(load_img(SKIN + f), mu, mv)
    sx_ = 'female' if WOMAN else 'male'
    mid, old, yng = get(f'middleage_caucasian_{sx_}_bare.jpg'), get(f'old_caucasian_{sx_}_bare.jpg'), get('young_caucasian_female_bare.jpg' if WOMAN else 'young_caucasian_male2_bare.jpg')
    head, hand, neck_ = zone('head'), zone('hand') | zone('arm'), zone('neck')
    fs = size / 2048
    col = mid * K['mix'][0] + old * K['mix'][1] + yng * K['mix'][2]
    for z in (head, hand, neck_):                # every zone gets the same mean tone
        col[z] *= np.array(K['tone']) / col[z].mean(0) * (1.0 if z is head else .97 if z is neck_ else K['hand'])
    lo_ = push_pull(old, M)
    lum = luminance(lo_)
    lines = np.clip(blur(lum, 8 * fs) - blur(lum, 2.0 * fs), -.03, .10)
    lm = luminance(push_pull(mid, M))
    lines2 = np.clip(blur(lm, 7 * fs) - blur(lm, 1.8 * fs), -.03, .10)
    fx, fy, fz = p[..., 0] / HS, (p[..., 1] - EY) / HS, (p[..., 2] - HC[2]) / HS
    ax = np.abs(fx)
    g = lambda cx_, cy_, cz_, r: np.exp(-(((fx - cx_) ** 2 + (fy - cy_) ** 2 + (fz - cz_) ** 2) / r ** 2)) * head
    nose_z = fz[head].max()
    q = (p / HS).reshape(-1, 3)
    n1 = fbm(q * 28, 4, 3).reshape(size, size)
    n2 = fbm(q * 95, 3, 7).reshape(size, size)
    n3 = fbm(q * 420, 2, 9).reshape(size, size)
    col *= (1 + (n1 - .5) * .15)[..., None]
    col *= 1 + (n2 - .5)[..., None] * np.array([.07, .13, .15])
    col *= 1 + (n3 - .5)[..., None] * .07
    tW = arm_param(p.reshape(-1, 3).astype(float), 'L')[0].reshape(size, size)
    # blood
    ears = smoothstep(.070, .082, ax) * np.exp(-(fy / .05) ** 2) * head
    warm = np.clip(K['nose'] * g(0, -.046, nose_z, .026) + K['cheek'] * (g(.048, -.038, .062, .030) + g(-.048, -.038, .062, .030)) + .40 * ears + .25 * g(0, -.10, .08, .025), 0, 1)
    warm = np.where(hand, (.30 * smoothstep(.45, .7, n1) + .22) * smoothstep(2.0, 2.3, tW), warm)
    col = lerp(col, col * np.array([1.06, .78, .73]), warm[..., None])
    # freckles: three sizes, thickest over nose and cheeks
    where = K['freckles'] * np.clip(1.1 * g(0, -.030, .085, .055) + .8 * (g(.045, -.035, .06, .035) + g(-.045, -.035, .06, .035)) + .30 * g(0, .040, .08, .05) + .42 * hand + .30 * neck_, 0, 1)
    fr_ = np.zeros((size, size), np.float32)
    on_ = where > .03
    qf = (p / HS)[on_].astype(np.float64)
    few = np.clip(where[on_] * 1.05, 0, 1)
    f1 = spots_of(qf, 190, .0004, .0017, 31) * smoothstep(.05, .55, few + (n2[on_] - .5) * .7)
    f2 = spots_of(qf, 330, .0003, .0009, 32) * smoothstep(.05, .50, few + (n1[on_] - .5) * .8) * .9
    f3 = spots_of(qf, 105, .0009, .0026, 33, .30) * smoothstep(.25, .70, few + (n1[on_] - .5) * .5) * .8
    fr_[on_] = np.maximum(np.maximum(f1, f2), f3)
    col = lerp(col, col * np.array([.80, .585, .44]), (fr_ * .85)[..., None])
    ex = abs(EYES['L'][0][0]) / HS
    tired = np.clip(np.exp(-(((ax - ex + .004) / .017) ** 2 + ((fy + .0165) / .008) ** 2)) + .6 * np.exp(-(((ax - ex + .014) / .008) ** 2 + ((fy + .004) / .012) ** 2)), 0, 1) * head * (fz > .045)
    col = lerp(col, col * np.array([.86, .73, .72]), (tired * K['tired'])[..., None])
    lid = head * (fz > .035) * (1 - smoothstep(.013, .020, np.abs(ax - ex))) * smoothstep(-.001, .003, fy) * (1 - smoothstep(.010, .016, fy))      # folded away while the eye is open, in full light when it closes
    col = lerp(col, np.array(K['tone']) * (.88 + .3 * (n2[..., None] - .5)), (lid * .50)[..., None])
    # laughter: crow's feet, folds beside the mouth, lines on the brow
    cr = np.zeros((size, size), np.float32)
    ox, oy = ax - ex - .0165, fy + .0015
    rad_, an_ = np.hypot(ox, oy), np.arctan2(oy, ox)
    for a0_, l_ in ((.62, .015), (.28, .021), (-.06, .023), (-.40, .020), (-.75, .013)):
        w_ = .00070 + .001 * rad_
        cr = np.maximum(cr, np.exp(-((an_ - a0_ - .25 * np.sin(rad_ * 120 + a0_ * 9)) * rad_ / w_) ** 2) * smoothstep(.002, .007, rad_) * (1 - smoothstep(l_ * .6, l_, rad_)) * (ox > -.003))
    for sg_, k_ in ((1, 1.0 * K['folds']), (-1, .85 * K['folds'])):
        x_ = fx * sg_
        t_ = np.clip((-.040 - fy) / .040, 0, 1)
        cx_ = .0195 + .0175 * t_ ** .8 + .002 * np.sin(t_ * 5)
        cr = np.maximum(cr, k_ * np.exp(-((x_ - cx_) / (.0013 + .0008 * t_)) ** 2) * smoothstep(-.084, -.072, fy) * (1 - smoothstep(-.046, -.038, fy)))
    for y0_, a_, w0_ in ((.024, .55, .024), (.032, .9, .031), (.041, 1.0, .036), (.051, .8, .032)):
        yl = y0_ + .003 * np.cos(fx * 46 + y0_ * 30) + .0009 * np.sin(fx * 120 + y0_ * 900) + (n1 - .5) * .006
        cr = np.maximum(cr, a_ * K['brow'] * np.exp(-((fy - yl) / .0012) ** 2) * (1 - smoothstep(w0_ * .7, w0_, ax)) * (.6 + .8 * n1))
    cr *= head * (fz > .02)
    col *= (1 - K['lines'] * cr[..., None] * np.array([.8, 1.1, 1.15]))
    lips = head * smoothstep(.02, .07, (mid[..., 0] - mid[..., 1]) - (.215 if WOMAN else .235)) * np.exp(-((fx / .036) ** 4 + ((fy + .073) / .019) ** 4))
    col = lerp(col, np.array(K['lips']) * (.9 + .35 * (n2[..., None] - .5)), (lips * K['lip'])[..., None])
    # scalp: painted hair that runs along the combing, bare along the parting
    hh2 = np.where(head, hair_height(p), -1)
    earm = (ax > .060) * (1 - smoothstep(.8, 1.1, np.hypot((p[..., 1] - EAR[1] + .003) / (.038 * HS), (p[..., 2] - EAR[2] - .004) / (.024 * HS))))
    sc_ = (1 - earm) * np.clip(smoothstep(-.004, .020, hh2 + (n3 - .5) * .022 + (n2 - .5) * .016), 0, 1) * head
    sc_ *= 1 - .75 * (1 - smoothstep(-.012, .034, fy + (n3 - .5) * .02)) * (p[..., 2] > EAR[2])      # the sideburn fades out before the ear
    st_ = fbm(np.stack([np.arctan2(fx, fz + .02) * 34, fy * 26, fz * 40], -1).reshape(-1, 3), 3, 17).reshape(size, size)
    if T['hair'] == 'ring':                      # thin on top: skin shines through
        fr_ = fy + .5 * np.clip(fz + .005, 0, .06) + (n2 - .5) * .030 + (n3 - .5) * .040           # shaved days ago: thins out into the bald skull
        sc_ = np.clip(sc_ * (1 - .55 * smoothstep(.040, .062, fr_) - .43 * smoothstep(.060, .092, fr_)), 0, 1) * (1 - smoothstep(.020, .042, fz))
    hd_ = np.array(HAIR)
    strand = lerp(hd_ * K['scalp'][0], hd_ * K['scalp'][1], np.clip((st_ - .30) * 2.2, 0, 1)[..., None])
    part_ = np.exp(-((fx - .003 + (n2 - .5) * .003) / .0019) ** 2) * (fy > .04) * 0
    col = lerp(col, strand, (np.clip(sc_ * 1.3 - (1 - st_) * .9 * (1 - sc_), 0, 1) * (.92 - .60 * part_))[..., None])
    # stubble
    rr = np.random.default_rng(3)
    stub_h = np.zeros((size, size), np.float32)
    if K['stubble']:
        bf_ = beard_field(fx, fy, fz, n1) * head
        ti_ = np.unravel_index(np.argmax(np.where(head & (ax < .012), fz, -1)), fz.shape)       # no beard on the nose and none on the lobes of the ears
        bf_ = bf_ * smoothstep(.75, 1.05, np.sqrt((fx / .026) ** 2 + ((fy - fy[ti_] - .006) / .021) ** 2 + ((fz - fz[ti_]) / .036) ** 2))
        bf_ = bf_ * (1 - (ax > .062) * (1 - smoothstep(1.0, 1.25, np.hypot((p[..., 1] - EAR[1] + .003) / (.044 * HS), (p[..., 2] - EAR[2] - .004) / (.026 * HS)))))
        im = Image.new('L', (size, size), 0)
        d = ImageDraw.Draw(im)
        ys, xs = np.nonzero(bf_ > .06)
        for i in rr.choice(len(ys), int(60000 * fs ** 2)):
            if rr.random() > bf_[ys[i], xs[i]]:
                continue
            a_, L_ = math.pi / 2 + rr.normal(0, .5), rr.uniform(3, 7) * fs
            d.line([xs[i], ys[i], xs[i] + math.cos(a_) * L_, ys[i] + math.sin(a_) * L_], fill=int(rr.uniform(90, 255)), width=1)
        stub_h = blur(np.asarray(im, np.float32) / 255, .35) * M
        col = lerp(col, col * np.array(K['shade']), (bf_ * .85)[..., None])
        col = lerp(col, np.array(K['stubble']), np.clip(stub_h * .85, 0, 1)[..., None])
        if WEAR('beard'):                        # the shadow of the beard on the skin under it; one of the bandits also goes without it
            col = lerp(col, np.array(K['stubble']) * .9, (smoothstep(.12, .55, bf_) * (.10 if WHO == 'raeuber' else .84) * (.80 + .4 * n1)).clip(0, .92)[..., None])
    # brows: painted hairs under the cards
    yx = np.argwhere(head & (np.abs(fy) < .01) & (fz > .05))
    XS = 1 if np.corrcoef(yx[:, 1], fx[yx[:, 0], yx[:, 1]])[0, 1] > 0 else -1
    im = Image.new('L', (size, size), 0)
    d = ImageDraw.Draw(im)
    dn_ = np.zeros((size, size), np.float32)
    for sd in (1, -1):
        xs_, mid_y = brow_line(sd)
        px = np.abs(p[..., 0])
        near = head & (np.sign(fx) == sd) & (px > xs_[0]) & (px < xs_[-1]) & (fz > .03)
        tt = np.interp(px, xs_, np.linspace(0, 1, 9))
        off_ = (p[..., 1] - np.interp(px, xs_, mid_y)) / HS / np.interp(tt, [0, .3, .7, 1], np.array([.0021, .0026, .0020, .0009]) * BUSHY)
        dens = np.where(near, np.exp(-(off_ ** 2) * 1.6), 0) * np.interp(tt, [0, .12, .8, 1], [.35, 1, .9, .3])
        dn_ = np.maximum(dn_, dens)
        ys, xs = np.nonzero(dens > .1)
        for i in rr.choice(len(ys), int(3600 * fs ** 2)):
            if rr.random() > dens[ys[i], xs[i]]:
                continue
            u_, o_v = tt[ys[i], xs[i]], off_[ys[i], xs[i]]
            a_ = lerp(-1.25, -.15, min(u_ * 1.6, 1)) + .35 * o_v + rr.normal(0, .16)
            L_ = rr.uniform(8, 15) * fs
            d.line([xs[i], ys[i], xs[i] + sd * XS * math.cos(a_) * L_, ys[i] + math.sin(a_) * L_], fill=int(rr.uniform(90, 230)), width=1)
    bp = blur(np.asarray(im, np.float32) / 255, .45)
    col = lerp(col, np.array(HAIR) * K['browc'], np.clip(np.maximum(bp * 1.05, blur(dn_, 1.2) * .50), 0, .85)[..., None])
    # fine lines of the photographs, pores
    col *= (1 - np.clip(lines * K['fine'] + lines2 * K['fine'], -.08, .30) * np.where(sc_ > .5, 0, 1))[..., None]
    pores = np.random.default_rng(8).random((size, size)).astype(np.float32)
    pores = np.clip(blur((pores > .972).astype(np.float32), 1.05 * fs) * 9, 0, 1)
    cheek = np.clip(g(.035, -.035, .075, .035) + g(-.035, -.035, .075, .035) + 1.2 * g(0, -.04, nose_z, .03) + .5 * g(0, .04, .085, .05), .25, 1)
    col *= (1 - pores * .08 * cheek)[..., None]
    # spots of age
    on_ = (head | hand) & (sc_ < .6)
    if K['age']:
        qa_ = (p / HS)[on_].astype(np.float64)
        sp_ = spots_of(qa_, 62, .0010, .0042, 51, .34) * np.where(hand[on_], 1.0, np.clip(smoothstep(-.01, .04, np.abs(fy[on_] - .01)) * .7 + (ax[on_] > .045) * .5, 0, 1))
        ag_ = np.zeros((size, size), np.float32)
        ag_[on_] = sp_
        col = lerp(col, col * np.array([.72, .56, .46]), (blur(ag_, .8 * fs) * K['age'])[..., None])
    burns, rimb = np.zeros((size, size), np.float32), np.zeros((size, size), np.float32)
    if WHO == 'borgrim':                         # a hundred years of sparks: burnt finger tips, scars on the fingers
        tips = np.array([(np.append(body.bone(f'finger{k}-3.L')[1], 1) @ body.finger_mats[f'finger{k}-3.L'].T)[:3] for k in range(1, 6)])
        dt = np.min([np.linalg.norm(p - q_, axis=-1) for q_ in tips], 0) + (n1 - .5) * .016 + (n2 - .5) * .006
        burnt = hand * (1 - smoothstep(.012, .034, dt))
        col = lerp(col, col * np.array([.62, .40, .33]), (burnt * .80)[..., None])
        black = hand * (1 - smoothstep(.004, .019, dt + (n3 - .5) * .008))
        col = lerp(col, np.array([.085, .060, .050]), (black * .72)[..., None])
        hb_ = fbm(q * 62 + 9, 2, 44).reshape(size, size)
        burns = hand * smoothstep(.66, .72, hb_) * smoothstep(.09, .03, dt)
        rimb = hand * np.exp(-((hb_ - .65) / .014) ** 2) * smoothstep(.09, .03, dt)
        fore = hand * smoothstep(.55, .85, tW) * (1 - smoothstep(2.1, 2.5, tW))                 # the arms: old burns, healed pale with a dark border, and scratches
        ha_ = fbm(p.reshape(-1, 3) * 66 + 3, 2, 45).reshape(size, size)
        burns = np.maximum(burns, fore * smoothstep(.70, .75, ha_) * .5)
        rimb = np.maximum(rimb, fore * np.exp(-((ha_ - .695) / .014) ** 2) * .7)
        cut_ = np.abs(fbm(np.stack([p[..., 0] * 22, p[..., 1] * 60, p[..., 2] * 22], -1).reshape(-1, 3), 2, 46).reshape(size, size) - .5) + .3 * (fbm(p.reshape(-1, 3) * 16, 2, 47).reshape(size, size) < .60)
        cr = np.maximum(cr, fore * np.exp(-(cut_ / .006) ** 2) * .8)
        col = lerp(col, np.array([.62, .46, .40]), (fore * np.exp(-(cut_ / .008) ** 2) * .55)[..., None])
        col = lerp(col, np.array([.800, .600, .520]), (burns * .45)[..., None])
        col = lerp(col, col * np.array([.80, .56, .50]), (rimb * .4)[..., None])
    if WHO in ('varga', 'schlaeger', 'raeuber'):     # old cuts: pale, a little sunk, with a redder border
        for x0_, y0_, a_, l_ in {'varga': ((.046, .012, 1.15, .034), (-.020, -.086, .5, .012)), 'schlaeger': ((-.040, .030, .85, .022), (.018, -.112, 1.3, .014)), 'raeuber': ((-.052, -.040, .35, .016),)}[WHO]:
            s_, t_ = (fx - x0_) * math.cos(a_) + (fy - y0_) * math.sin(a_), -(fx - x0_) * math.sin(a_) + (fy - y0_) * math.cos(a_)
            t_ = t_ + .0016 * np.sin(s_ * 190)
            k_ = head * (fz > .02) * smoothstep(l_, l_ * .75, np.abs(s_))
            m_, r2_ = np.exp(-(t_ / .0013) ** 2) * k_, np.exp(-((np.abs(t_) - .0026) / .0012) ** 2) * k_
            col = lerp(col, np.array(K['tone']) * np.array([1.20, 1.18, 1.17]), (m_ * .75)[..., None])
            col = lerp(col, col * np.array([.92, .74, .72]), (r2_ * .6)[..., None])
            cr = np.maximum(cr, m_ * .7)
    if WHO in ('arnt', 'prisoner', 'borgrim', 'schlaeger'):                 # veins and sinews on the backs of old hands
        vn = np.abs(fbm(np.stack([p[..., 0] * 60, p[..., 1] * 28, p[..., 2] * 60], -1).reshape(-1, 3), 2, 61).reshape(size, size) - .5)
        col = lerp(col, col * np.array([.86, .90, .98]), (hand * np.exp(-(vn / .02) ** 2) * .45 * (tW < 2.5))[..., None])
    # earth, flour, soot
    dirt = smoothstep(.56, .82, fbm(q * 17 + 5, 4, 21).reshape(size, size))
    dirt = np.where(head, dirt * .20 * (1 - lips), np.where(hand, dirt * .7 + .12 + K['grime'] * np.clip(lines, 0, .06) * 14 + K['grime'] * .3 * smoothstep(2.35, 2.75, tW), dirt * .3))
    col = lerp(col, col * np.array([.50, .43, .37]), np.clip(dirt * .62, 0, .85)[..., None])
    if WHO == 'borgrim':                         # soot in every fold
        so_ = head * smoothstep(.50, .74, fbm(q * 21 + 2, 4, 71).reshape(size, size)) * .55 + (head | hand) * np.clip(lines, 0, .06) * 8
        rub = fbm(np.stack([q[:, 0] * 9 + 4, q[:, 1] * 24, q[:, 2] * 12], 1), 4, 77).reshape(size, size)          # wiped across brow and cheeks with the back of a hand
        so_ = so_ + smoothstep(.47, .66, rub) * (g(.030, .042, .080, .034) + g(-.042, -.030, .070, .030) * .9 + g(.046, -.022, .064, .022) * .7) * .75
        so_ = so_ + hand * smoothstep(.50, .74, rub) * .40
        col = lerp(col, np.array([.095, .080, .070]), np.clip(so_, 0, .66)[..., None])
    ash = head * smoothstep(.52, .80, fbm(q * 13 + 8, 4, 81).reshape(size, size)) * smoothstep(.2, .9, n[..., 1]) * .12      # dust on brow and cheekbones
    col = lerp(col, np.array([.52, .50, .48]), ash[..., None])
    h = -np.clip(lines, 0, .08) * .0038 - np.clip(lines2, 0, .08) * .0030 - pores * .00010 * cheek + (n3 - .5) * .00010 + (n2 - .5) * .00010
    h += bp * .00020 + stub_h * .00016 - cr * K['deep'] + burns * .00022 - rimb * .00012
    h = np.where(head | hand | neck_, h, 0)
    dpx = np.linalg.norm(np.roll(p, -1, 1) - np.roll(p, 1, 1), axis=-1) / 2
    dpy = np.linalg.norm(np.roll(p, -1, 0) - np.roll(p, 1, 0), axis=-1) / 2
    ok = M & np.roll(M, 1, 0) & np.roll(M, -1, 0) & np.roll(M, 1, 1) & np.roll(M, -1, 1)
    dpx, dpy = np.where(ok, dpx, 1e-3), np.where(ok, dpy, 1e-3)
    tx = np.clip(blur(push_pull(np.sqrt(dpx * dpy)[..., None], ok)[..., 0], 4), 5e-5, 1e-2)
    nor = height_to_normal(push_pull(h[..., None], M)[..., 0], tx, 1.15)
    tz = np.clip(.8 * g(0, -.04, nose_z, .026) + .6 * g(0, .045, .088, .045) + .4 * g(0, -.105, .09, .02) + .35 * (g(.044, -.034, .066, .02) + g(-.044, -.034, .066, .02)) + .5 * tired, 0, 1)
    if ao is not None:
        ao = np.maximum(ao, .85 * lid)
        ao = np.maximum(ao, .40 * sc_)             # the scalp shows between the locks: not a black hole
    rough = .57 - .15 * tz + (n2 - .5) * .12 + pores * .10 + dirt * .16 - lips * .16 + sc_ * .38 - burns * .08 + (.13 if WHO == 'borgrim' else 0)
    occ = np.ones((size, size), np.float32) if ao is None else ao.copy()
    x0, y0, w, _ = CELLS['eye']
    es, x_, y_ = int(round(w * size)), int(round(x0 * size)), int(round(y0 * size))
    ec, er = paint_eye(es, K['eye'], iris_r=.45, seed=5, tired=K['eyered'])
    col[y_:y_ + es, x_:x_ + es], rough[y_:y_ + es, x_:x_ + es], nor[y_:y_ + es, x_:x_ + es], M[y_:y_ + es, x_:x_ + es] = ec, er, (.5, .5, 1), True
    occ[y_:y_ + es, x_:x_ + es] = np.maximum(occ[y_:y_ + es, x_:x_ + es], .80)
    mo = zone('mouth')
    rough[mo], occ[mo] = .55, .35
    col[mo] = (mid * np.array([.34, .22, .22]))[mo]
    for sl, c_ in paint_mouth(size, TCELL, GCELL):
        col[sl], rough[sl], nor[sl], M[sl], occ[sl] = c_, np.where(c_.max(-1) < .21, .95, .38), (.5, .5, 1), True, .50
    col = push_pull(np.clip(col, 0, 1), M)
    orm = push_pull(np.stack([occ, np.clip(rough, .04, .95), np.zeros_like(occ)], -1), M)
    return col, nor, orm

def finish(path, mesh, mats, extras=None):
    """Close the seams of the skin and write the file: first beside its place, so that a file on disk always loads."""
    for p in mesh:
        p.w = pad_w(p.w)
        if p.material == 'skin':                 # vertices split by a UV seam must move together, or a slit opens in motion
            _, inv = np.unique(np.round(p.pos, 5), axis=0, return_inverse=True)
            inv = inv.ravel()
            acc_ = np.zeros((inv.max() + 1, p.w.shape[1]))
            np.add.at(acc_, inv, p.w)
            p.w = (acc_ / acc_.sum(1, keepdims=True))[inv]
    info = write_glb(path + '.part', rig, mesh, mats, extras=extras)
    os.replace(path + '.part', path)
    return info


def uv_metres(p):
    """Metres per unit of the UV layout, for the tiling detail of realMaterials.js."""
    a, b, c = (p.pos[p.tris[:, i]] for i in range(3))
    u, v, w = (p.uv[p.tris[:, i]] for i in range(3))
    s3, s2 = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum(), np.abs((v - u)[:, 0] * (w - u)[:, 1] - (v - u)[:, 1] * (w - u)[:, 0]).sum()
    return round(float(math.sqrt(s3 / s2)), 4)


SKIN_EXTRA = {'metres': uv_metres(skin_parts[0]), 'eyes': [[round(float(x), 5) for x in CELLS['eye']]] * 2, 'eyeAt': [[round(float(q), 5) for q in (*(EYES[s][0] + P['head'] - J['head']), EYES[s][1])] for s in 'LR']}


def hair_mat():
    """gear3.glb carries the pictures; everybody only brings a tint."""
    m = dict(factor=[*[float(x) for x in srgb_lin(np.array(HAIR))], 1], roughness=.6, metallic=0, alphaMode='MASK', alphaCutoff=.40, doubleSided=True, extras={'hair': 2, 'layers': HAIR_STEPS, 'brow': list(BROW)})
    if MODE == 'face':
        c_, s_ = paint_hair()
        return dict(m, color=c_, normal=s_, quality=80, normalQuality=80)
    m['extras']['maps'] = DONOR
    return m


if MODE == 'face':
    c_, n_, o_ = paint_skin(2048 if 'fine' in sys.argv else 1024)
    save_img(c_, TMP + 'tex_skin.jpg')
    MT = {'skin': dict(color=c_, normal=n_, orm=o_, metallic=0, extras=SKIN_EXTRA), 'hair': hair_mat(), 'cloth_x': dict(factor=[.25, .05, .04, 1], roughness=.9)}
    more = [Part.join('more', 'cloth_x', [p for k, p in parts.items() if k in ('hat', 'hatband', 'hood', 'scarf', 'knot', 'collar')])] if not WEAR('hood') or WEAR('hat') else []
    for p in more:
        p.morphs = {}
    finish(TMP + 'head.glb', [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts)] + more, MT)
    sys.exit()


# ==== atlases ====================================================================================================================================
def piece_part(name, v, f, lab, down, w, ratio=1.0, kind=None, mat='cloth_pass'):
    fuv, uv, piece = unwrap_pieces(v, f, lab, down)
    p = Part.from_faces(name, mat, v, f, fuv, uv, w)
    p.piece = np.zeros(len(p.pos), int)
    p.piece[p.tris.ravel()] = np.repeat(np.concatenate([piece, piece]), 3)
    if ratio < 1:
        p = decimate_part(p, ratio)
    p.kind = kind or name
    return p


# The leather and metal of all four is one picture, made like a sheet of trims: pieces of boots on top, below them strips that run around endlessly
# (belts, straps, soles, cord) and small squares of brass, iron, horn and straw. (y, height) or (x, y, size) in shares of the picture, metres of its width.
STRIP = {'belt': (.455, .075, .80, .050), 'strap': (.535, .040, .80, .028), 'sole': (.580, .035, .80, .030), 'cord': (.620, .025, .20, .016)}
CELL = {'brass': (.005, .660, .19, .10), 'iron': (.205, .660, .19, .10), 'horn': (.405, .660, .19, .06), 'straw': (.605, .660, .19, .07)}
BOOT_H = .445


def boot_part():
    f_ = os.path.join(WORK, 'dorf_boot.npz')
    if not os.path.exists(f_):
        sys.exit('build_dorf.py henna first (same PILOT_WORK)')
    d = np.load(f_)
    p = Part.from_faces('bootL', 'leather_metal', bo_v, bo_f, d['fuv'], d['uv'], bo_w)
    p.piece = np.zeros(len(p.pos), int)
    p.piece[p.tris.ravel()] = np.repeat(np.concatenate([d['piece'], d['piece']]), 3)
    p = decimate_part(p, .50)
    p.kind, p.texels, p.metric = 'boot', np.full(len(p.pos), float(d['s'])), p.uv / float(d['s'])
    return p


def gear_uv(p):
    uv, run = p.uv.copy(), (p.kind == 'cord' and not p.name.startswith('tie')) or p.name in ('strapL', 'strapR') or p.name.startswith('armstrap')      # cords are built along their rows
    if p.kind in STRIP:
        y, h, tile, _ = STRIP[p.kind]
        a, b = (uv[:, 1], uv[:, 0]) if run else (uv[:, 0], uv[:, 1])
        p.uv = np.stack([a / tile, y + h * (.02 + .96 * b / max(b.max(), 1e-6))], 1)
    elif p.kind in CELL:
        x, y, s_, m_ = CELL[p.kind]
        c = (uv.max(0) + uv.min(0)) / 2
        p.uv = np.clip((uv - c) / m_ + .5, .02, .98) * s_ + [x, y]


if WRAPS:
    q = piece_part('bootL', bo_v, bo_f, (vertex_normals(bo_v, bo_f)[bo_f].mean(1)[:, 0] > 0).astype(int), {0: (0, -1, 0), 1: (0, -1, 0)}, bo_w, .50, kind='wraps')
else:
    q = boot_part()
parts['bootL'] = q
mirror(q, 'bootR')
for p in list(parts.values()):
    if p.material == 'leather_metal' and p.kind != 'boot' and not getattr(p, 'twin', None):
        gear_uv(p)
for p in parts.values():
    if getattr(p, 'twin', None) and p.material == 'leather_metal':
        p.uv = parts[p.twin].uv.copy()


def cloth_parts():
    out = []
    c = up_v[up_f].mean(1)
    n = norm(np.cross(up_v[up_f[:, 1]] - up_v[up_f[:, 0]], up_v[up_f[:, 2]] - up_v[up_f[:, 0]]))
    lab, hidden, down = np.where(n[:, 2] > -.05, 0, 1), c[:, 1] < (Y_BELT - .024 if SKIRT else HIP - .01), {0: (0, -1, 0), 1: (0, -1, 0)}
    for s, sd, k in (('L', 1, 2), ('R', -1, 4)):
        t, ax = arm_param(c, s)
        m = (t > .17) & (np.sign(c[:, 0]) == sd)
        hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
        lab = np.where(m, np.where((c - ax) @ hinge > 0, k, k + 1), lab)
        down[k] = down[k + 1] = J['hand' + s] - J['upperArm' + s]
        if CAPE:                                 # under the cloak; when the arm goes up nothing can come through
            top = V(sd * .75, .65, 0) - norm(J['foreArm' + s] - J['upperArm' + s]) * np.dot(V(sd * .75, .65, 0), norm(J['foreArm' + s] - J['upperArm' + s]))
            hidden |= m & (t < .33) & ((c - ax) @ norm(top) > -.012)      # its underside shows when the bow is raised
        if WEAR('bracers'):
            hidden |= m & (t > 1.47)
        hidden |= m & (t > T_CUFF + .01) & (np.linalg.norm(c - ax, axis=1) < .12)
    if VEST:                                     # nobody sees the shirt under the waistcoat
        hidden |= UP_BODY & (neckline(c) < -.022) & (np.max([arm_cut(c, s) for s in 'LR'], 0) < -.040) & (c[:, 1] > VEST['hem'] + .03)
    if APRON:                                    # nor behind the leather of the bib
        hidden |= UP_BODY & (np.abs(np.arctan2(c[:, 0], c[:, 2])) < .48) & (c[:, 1] < Y_NECK - .205 * HK) & (c[:, 1] > Y_BELT + .015)
    out.append(piece_part('upper', up_v, up_f[~hidden], lab[~hidden], down, up_w, sg(.9, .44 if LEAN else .54), kind='shirt'))
    if VEST:
        c = ve_v[VE_F].mean(1)
        nz = norm(np.cross(ve_v[VE_F[:, 1]] - ve_v[VE_F[:, 0]], ve_v[VE_F[:, 2]] - ve_v[VE_F[:, 0]]))[:, 2]
        out.append(piece_part('vest', ve_v, VE_F, np.where(nz > -.05, np.where(c[:, 0] > .004, 0, 1), 2), {k: (0, -1, 0) for k in range(3)}, ve_w, sg(.8, .37 if LEAN else .45), kind='cuirass' if PLATE else 'vest', mat=OWN if PLATE else 'cloth_pass'))
    if SKIRT:                                    # outer cloth, lining, hem
        nn = vertex_normals(sk_v, sk_f)
        nn = nn if (nn * (sk_v * [1, 0, 1])).sum() > 0 else -nn
        Nn = nn.reshape(NR, NC, 3)
        w = skirt_weights(sk_meta[:, 0], sk_meta[:, 1])
        rs_ = np.r_[np.arange(NR // 2, NR - 1, 2), NR - 1]           # the lining begins where one can look under the hem
        for nm in ('skirt',):                    # drawn from both sides: a lining of its own would come through where it folds
            rows_, cs_ = (np.arange(NR), np.arange(NC)) if nm == 'skirt' else (rs_, np.arange(0, NC, 2))
            G = SK if nm == 'skirt' else (SK - Nn * .006)[np.ix_(rows_, cs_)]
            I = np.arange(NR * NC).reshape(NR, NC)[np.ix_(rows_, cs_)].ravel()
            p = grid_part(nm, 'cloth_pass', G, wrap=True, w=w[I])
            if np.einsum('ij,ij->', p.nrm, p.pos * [1, 0, 1]) * (1 if nm == 'skirt' else -1) < 0:
                p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
            r_i, c_i = np.repeat(rows_, len(cs_) + 1) / (NR - 1), np.tile(np.r_[cs_, NC] / NC, len(rows_))
            p.param, p.edge, p.kind = np.c_[c_i, r_i], (1 - r_i) * (SK_TOP - Y_HEM), nm
            out.append(p)
        rr_ = np.stack([SK[-1], SK[-1] - Nn[-1] * .006])
        p = grid_part('rim', 'cloth_pass', rr_, wrap=True, w=np.concatenate([w[-NC:], w[-NC:]]))
        if p.nrm[:, 1].mean() > 0:
            p.tris, p.nrm = p.tris[:, ::-1], -p.nrm
        p.param, p.edge, p.kind = np.c_[np.tile(np.arange(NC + 1) / NC, 2), np.ones(2 * NC + 2)], np.zeros(2 * NC + 2), 'rim'
        out.append(p)
    if CAPE:
        nn = vertex_normals(ck_v, ck_f)
        t = ck_m[:, 1]
        dm = np.minimum(np.minimum(ck_m[:, 0], 1 - ck_m[:, 0]) * 1.1, 1 - t)
        inner = ck_v - nn * (.0065 * smoothstep(0, .06, dm))[:, None]          # meets the cloth at its edges
        uvg = grid_uv(CK)
        LEN_ = uvg[..., 1].max()
        for nm, V_, N_ in (('cape', ck_v, nn),):
            I = np.arange(CNC * CNR).reshape(CNR, CNC)
            if nm == 'capelining':
                I = I[np.ix_(np.r_[np.arange(4, CNR - 1, 2 if CNR < 13 else 3), CNR - 1], np.arange(0, CNC, 2))]
            ff, fu = I.ravel()[grid_faces(I.shape[1], I.shape[0])], grid_faces(I.shape[1], I.shape[0])
            a_, b_, c__ = V_[ff[20, 0]], V_[ff[20, 1]], V_[ff[20, 2]]
            if np.dot(np.cross(b_ - a_, c__ - a_), N_[ff[20, 0]]) < 0:
                ff, fu = ff[:, ::-1], fu[:, ::-1]
            q = Part.from_faces(nm, 'cloth_pass', V_, ff, fu, uvg.reshape(-1, 2)[I.ravel()], ck_w, normals=N_)
            q.kind, q.param, q.edge = nm, ck_m[q.src].copy(), np.minimum((1 - ck_m[q.src, 1]) * LEN_, np.minimum(ck_m[q.src, 0], 1 - ck_m[q.src, 0]) * uvg[..., 0].max())
            out.append(q)
    c, f_ = tr_v[tr_f].mean(1), tr_f
    if SKIRT and WHO != 'varga':                 # the seat under a closed skirt is never seen, but would come through it in a crouch
        f_ = tr_f[c[:, 1] < lerp(J['thighL'][1], J['shinL'][1], .34)]
        c = tr_v[f_].mean(1)
    lab = np.where(c[:, 0] > 0, 0, 2) + (vertex_normals(tr_v, tr_f)[f_].mean(1)[:, 2] < 0)
    out.append(piece_part('trousers', tr_v, f_, lab, {k: (0, -1, 0) for k in range(4)}, tr_w, sg(.8, .37 if LEAN else .45)))
    return out + [p for p in parts.values() if p.material == 'cloth_pass']


def attr_maps(plist, size):
    """Per-texel attributes of every part: pos, normal, param, edge, metric uv, metres per texel, kind id."""
    A, M, K = np.zeros((size, size, 16), np.float32), np.zeros((size, size), bool), np.full((size, size), -1, np.int16)
    kinds_ = sorted({p.kind for p in plist})
    for k in kinds_:
        ps = [p for p in plist if p.kind == k and not getattr(p, 'twin', None)]
        for p in ps:
            p.param = getattr(p, 'param', np.zeros((len(p.pos), 2)))
            p.edge = getattr(p, 'edge', np.full(len(p.pos), .05))
        at_ = np.concatenate([np.c_[p.pos, p.nrm, p.param, p.edge, p.metric, 1 / (p.texels * size), p.metric - p.metric.min(0) if hasattr(p, 'size') else np.zeros((len(p.pos), 2)), np.tile(p.size, (len(p.pos), 1)) if hasattr(p, 'size') else np.zeros((len(p.pos), 2))] for p in ps])
        off = np.cumsum([0] + [len(p.pos) for p in ps])
        a_, m = rasterize(np.concatenate([p.uv for p in ps]), np.concatenate([p.tris + o for p, o in zip(ps, off)]), size, at_, grow=1.2)
        s_ = a_[..., 14] > 0                     # patches: exact distance to the border, measured in the layout
        a_[..., 8] = np.where(s_, np.minimum(np.minimum(np.where(a_[..., 14] > 100, 9, a_[..., 12]), np.where(a_[..., 14] > 100, 9, a_[..., 14] - a_[..., 12])), np.minimum(a_[..., 13], a_[..., 15] - a_[..., 13])), a_[..., 8])
        A[m], M[m], K[m] = a_[m], True, kinds_.index(k)
    return A, M, K, kinds_


class Layer:
    """Flat arrays for the texels of one kind: read .p .n .prm .edge .mu .mv, write .col .h .rough .metal .alpha."""
    def __init__(self, A, sel):
        a = A[sel]
        self.sel, self.p, self.n, self.prm, self.edge, self.mu, self.mv = sel, a[:, :3], a[:, 3:6], a[:, 6:8], a[:, 8], a[:, 9], a[:, 10]
        self.u, self.v, self.w_ = a[:, 12], a[:, 13], a[:, 15]
        m = len(a)
        self.col, self.h, self.rough, self.metal, self.alpha = np.zeros((m, 3), np.float32), np.zeros(m, np.float32), np.full(m, .8, np.float32), np.zeros(m, np.float32), np.ones(m, np.float32)
        self.det = None                          # tangent normal of the scanned material

    def noise(self, f, o=3, seed=0):
        return fbm(self.p * f, o, seed).astype(np.float32)

    def fabric(self, tex, colour, keep=1.0, turn=False):
        d, n, r = tex.at(self.mv, self.mu, colour, keep) if turn else tex.at(self.mu, self.mv, colour, keep)
        self.col, self.det, self.rough = d.copy(), n[..., [1, 0, 2]] if turn else n, r * 1.0

    def tint(self, c, k):
        self.col = self.col * lerp(np.ones(3), np.asarray(c, float), np.clip(k, 0, 1)[:, None]).astype(np.float32)

    def cover(self, c, k):
        self.col = lerp(self.col, np.asarray(c, np.float32), np.broadcast_to(np.clip(k, 0, 1), len(self.col))[:, None]).astype(np.float32)


groove = lambda d, w: np.exp(-(d / w) ** 2)       # 0..1 line profile at distance d


def stitch(L, dist, along, depth=.0008, pitch=.0085, w=.0014, thread=None):
    """A row of stitches: thread dashes in a shallow groove."""
    on = np.mod(along / pitch, 1) < .62
    g = groove(dist, w)
    L.h += -depth * g + depth * 1.5 * g * on * groove(dist, w * .55)
    L.col *= (1 - .22 * g * ~on)[:, None]
    L.col = lerp(L.col, L.col * 1.35 + .02 if thread is None else np.asarray(thread, np.float32), (g * on * .6)[:, None])


def compose(A, M, K, kinds_, paint, size, base=None, ao=None, detail=1.0):
    col = np.zeros((size, size, 3), np.float32)
    H, Rr, Me, Al = (np.zeros((size, size), np.float32) for _ in range(4))
    Al += 1
    det = np.zeros((size, size, 3), np.float32) + np.array([.5, .5, 1], np.float32)
    for i, k in enumerate(kinds_):
        sel = K == i
        if not sel.any():
            continue
        L = Layer(A, sel)
        L.ao = np.ones(sel.sum(), np.float32) if ao is None else ao[sel]
        paint(k, L)
        col[sel], H[sel], Rr[sel], Me[sel], Al[sel] = np.clip(L.col, 0, 1), L.h, np.clip(L.rough, .05, 1), np.clip(L.metal, 0, 1), L.alpha
        if L.det is not None:
            det[sel] = L.det
    tx = push_pull(A[..., 11:12], M)[..., 0]
    nor = height_to_normal(push_pull(H[..., None], M)[..., 0], np.maximum(tx, 1e-5))
    nor = blend_normals(nor, det, detail)
    if base is not None:
        nor = blend_normals(base, nor)
    orm = np.stack([ao if ao is not None else np.ones_like(Rr), Rr, Me], -1)
    nor = np.where(M[..., None], nor, np.array([.5, .5, 1], np.float32))
    return push_pull(col, M), nor, push_pull(orm, M), Al


WOOL, LINEN, CORD, SACK, HERR = Textile('caban', .26), Textile('rough_linen', .16), Textile('ribbed_corduroy', .20), Textile('hessian_230', .16), Textile('poly_wool_herringbone', .34)
LEATHER, SCUFF = Textile('brown_leather', .20), Textile('fabric_leather_02', .40)
COL = {'irla': dict(shirt=(.560, .520, .430), vest=(.170, .205, .245), skirt=(.245, .272, .295), cape=(.360, .182, .118), scarf=(.560, .400, .155), trousers=(.225, .200, .165)),
       'arnt': dict(shirt=(.430, .405, .340), vest=(.245, .165, .105), cape=(.205, .225, .155), hood=(.190, .205, .145), trousers=(.250, .215, .165)),
       'raeuber': dict(shirt=(.480, .430, .340), vest=(.265, .175, .112), cape=(.420, .335, .195), hood=(.375, .300, .180), scarf=(.500, .165, .115), trousers=(.235, .205, .165)),
       'schuetze': dict(shirt=(.315, .325, .310), vest=(.225, .152, .102), skirt=(.255, .270, .262), scarf=(.330, .135, .098), trousers=(.255, .220, .170)),
       'schlaeger': dict(shirt=(.400, .350, .265), vest=(.250, .160, .100), scarf=(.470, .155, .110), trousers=(.215, .200, .180)),
       'prisoner': dict(shirt=(.420, .385, .310), trousers=(.260, .235, .190), wraps=(.400, .365, .295)),
       'varga': dict(shirt=(.300, .260, .220), vest=(.40, .40, .41), skirt=(.330, .090, .070), cape=(.355, .085, .065), scarf=(.560, .400, .160), trousers=(.170, .150, .135)),
       'borgrim': dict(shirt=(.330, .290, .235), skirt=(.300, .255, .200), apron=(.215, .130, .080), trousers=(.200, .180, .160))}[WHO]
# patches: garment, centre and half size in metres (cape: along the hem and down, in shares), turn, colour, cloth, side (1 front, -1 back)
PATCH = {'irla': [('cape', .30, .55, .046, .040, .15, (.30, .215, .13), SACK, 0), ('skirt', .115, .45, .046, .050, -.12, (.300, .325, .350), HERR, 1)],
         'arnt': [('cape', .24, .60, .052, .046, .2, (.27, .20, .12), SACK, 0), ('trousers', .115, KNEE + .02, .048, .060, .08, (.300, .245, .165), LEATHER, 1), ('trousers', -.115, KNEE + .02, .048, .060, -.05, (.300, .245, .165), LEATHER, 1)],
         'raeuber': [('cape', .20, .58, .055, .048, .2, (.470, .150, .110), HERR, 0), ('cape', .52, .40, .050, .062, -.12, (.190, .310, .310), WOOL, 0), ('cape', .80, .66, .048, .044, .1, (.32, .26, .17), SACK, 0), ('trousers', .125, KNEE + .03, .050, .062, .08, (.30, .24, .17), SACK, 1), ('trousers', -.09, HIP - .16, .045, .055, -.1, (.185, .195, .200), WOOL, 1)],
         'schuetze': [('skirt', .110, .50, .044, .052, .1, (.420, .335, .200), SACK, 1), ('trousers', -.10, KNEE + .02, .044, .055, -.1, (.20, .19, .18), WOOL, 1), ('skirt', -.05, .55, .050, .050, .2, (.300, .140, .105), HERR, -1)],
         'schlaeger': [('trousers', .150, KNEE + .03, .058, .070, .08, (.33, .26, .17), SACK, 1), ('trousers', -.11, HIP - .18, .052, .062, -.1, (.400, .150, .110), HERR, 1), ('vest', .10, Y_NECK - .24, .050, .055, .1, (.330, .235, .150), LEATHER, -1)],
         'prisoner': [('trousers', .11, KNEE + .04, .046, .055, .1, (.34, .29, .21), SACK, 1), ('trousers', -.10, HIP - .15, .046, .056, -.1, (.19, .20, .21), WOOL, 1)],
         'varga': [('cape', .30, .80, .070, .060, .15, (.250, .075, .060), WOOL, 0), ('cape', .62, .55, .055, .070, -.1, (.420, .335, .200), SACK, 0)],
         'borgrim': [('apron', .10, .60, .050, .055, .12, (.150, .092, .058), LEATHER, 1), ('skirt', -.05, .6, .050, .050, .1, (.38, .31, .21), SACK, -1)]}[WHO]
TATTER = {'raeuber': .055, 'varga': .075, 'prisoner': .03}.get(WHO, 0)      # how far the hem is torn


def sew_patch(L, inside_of, colour, tex, seed):
    """Another cloth, sewn on with coarse stitches. inside_of = signed distance to its border (negative inside)."""
    e = inside_of + (L.noise(60, 2, seed) - .5) * .006
    m = 1 - smoothstep(-.0008, .0008, e)
    if m.max() <= 0:
        return
    d, n, r = tex.at(L.mv, L.mu, colour, 1.1)
    n1 = L.noise(14, 3, seed + 5)
    L.col = lerp(L.col, d * (1 + (n1 - .5) * .5)[:, None], (m * .97)[:, None]).astype(np.float32)
    L.det = lerp(L.det, n, m[:, None]).astype(np.float32) if L.det is not None else n
    L.h += .0016 * m
    L.tint((.42, .36, .32), np.exp(-(e / .0022) ** 2) * .85)
    along = np.arctan2(L.mv, L.mu) * .6 + L.mu * .7 + L.mv * .7
    on = np.mod(along / .0125, 1) < .55
    g = np.exp(-((e + .0045) / .0022) ** 2) * on
    L.h += .0009 * g
    L.col = lerp(L.col, np.array([.52, .46, .36], np.float32), (g * .75)[:, None]).astype(np.float32)


def ash(L, k=1.0, up=None):
    """Dust of the road and of the moor on everything that looks at the sky."""
    u = smoothstep(.35, .92, L.n[:, 1] if up is None else up)
    n = smoothstep(.34, .78, L.noise(17, 4, 91)) * .42 + smoothstep(.55, .80, L.noise(150, 3, 92)) * .22
    L.cover((.400, .365, .310), np.clip(u * n * k * .7, 0, .45))
    L.rough = np.clip(L.rough + .08 * u * n * k, 0, 1)


def torn(L, dist, depth, along, seed=3):
    """Alpha of a hem that has been caught in thorns for years: dist = distance to it."""
    n = fbm(np.stack([along * 9, 0 * along, 0 * along + seed], 1), 3, seed)
    f = fbm(np.stack([along * 60, dist * 8, 0 * along + seed], 1), 2, seed + 1)
    cut_ = depth * (1.7 * smoothstep(.46, .78, n) + .22 * f)
    return dist > cut_, np.exp(-(np.clip(dist - cut_, 0, 1) / .006) ** 2)


def paint_cloth(k, L):
    n1, n2 = L.noise(8, 4, 1), L.noise(42, 3, 2)
    x, y, z = L.p[:, 0], L.p[:, 1], L.p[:, 2]
    v = L.prm[:, 1]
    occ = 1 - np.clip(L.ao, 0, 1)

    def base(tex, colour, keep=1.0, vary=.32, stain=(.62, .52, .43), k_=.5, turn=False):
        L.fabric(tex, colour, keep, turn)
        L.rough = np.clip(.88 + (n2 - .5) * .1, 0, 1)
        L.col *= (1 + (n1 - .5) * vary + (n2 - .5) * vary * .45)[:, None]
        L.tint(stain, k_ * .75 * smoothstep(.40, .85, L.noise(9, 5, 8)))
        L.tint((.50, .44, .40), occ * .70)
        L.h += (n2 - .5) * .0009
    if k in ('shirt', 'collar', 'cuff', 'roll'):
        body_ = COL['shirt']
        guard = WHO == 'schuetze'
        base(LINEN, body_, 1.0, k_=.8 if WHO in ('raeuber', 'prisoner', 'schlaeger', 'schuetze') else .5)
        if guard:                                # weeks behind a barricade: earth and sweat
            L.tint((.60, .52, .42), smoothstep(.44, .72, L.noise(8, 4, 91)) * .7)
            L.cover((.200, .165, .125), smoothstep(.58, .80, L.noise(15, 4, 92)) * .45)
        if WHO == 'borgrim':                     # sweat, coal dust and holes of sparks
            L.tint((.46, .39, .33), smoothstep(.42, .70, L.noise(7, 4, 91)) * .85)
            L.cover((.075, .062, .054), smoothstep(.54, .80, L.noise(13, 4, 92)) * .60)
            L.cover((.07, .055, .045), smoothstep(.74, .78, L.noise(190, 2, 93)) * .65)
        if k == 'shirt':
            for s, sd in SIDES:
                t, ax = arm_param(L.p.astype(float), s)
                m = np.sign(x) == sd
                hinge = norm(np.cross(J['foreArm' + s] - J['upperArm' + s], J['hand' + s] - J['foreArm' + s]))
                sm = np.where(m & (t > .1), np.abs((L.p - ax) @ hinge), 1)
                L.h -= .0012 * groove(sm, .0020)
                L.tint((.60, .50, .42), smoothstep(1.2, 1.85, t) * m * .40)                                   # greyer towards the hands
                L.tint((.55, .46, .38), np.where(m, np.exp(-((t - .02) / .14) ** 2), 0) * (y < J['upperArm' + s][1]) * .5)          # sweat
                el = J['foreArm' + s] + norm(J['foreArm' + s] - (J['upperArm' + s] + J['hand' + s]) / 2) * .055      # elbows: worn, patched
                de = np.linalg.norm(L.p - el, axis=1)
                if (WHO in ('raeuber', 'arnt') or (WHO == 'schuetze' and sd > 0)) and not ROLLED:
                    sew_patch(L, np.where(m, de - .050, 1), {'raeuber': (.36, .30, .20), 'arnt': (.27, .20, .13), 'schuetze': (.42, .34, .20)}[WHO], LEATHER if WHO == 'arnt' else SACK, 61 + (sd > 0))
                else:
                    L.cover(np.minimum(np.array(body_) * 1.45, .8), np.where(m, .35 * np.exp(-(de / .05) ** 2), 0) * n1 * 1.6)
            pl = np.where((z > 0) & (np.abs(x) < .06) & (y > Y_NECK - .20), np.abs(x - .003), 1)              # slit with a lace
            L.h -= .0022 * groove(pl, .0022)
            L.tint((.40, .33, .28), groove(pl, .0028) * .8)
            stitch(L, np.abs(pl - .011), y)
            if WHO == 'schuetze':                # the coat of a toll guard: the wheel on the breast has been unpicked, its shadow stays
                q_ = np.hypot(x - .075, y - (Y_NECK - .205))
                w_ = np.where(z > 0, q_, 9)
                an_ = np.arctan2(y - (Y_NECK - .205), x - .075)
                wheel = np.exp(-((w_ - .034) / .0050) ** 4) + np.exp(-(w_ / .009) ** 4) + (w_ < .034) * np.exp(-(np.sin(an_ * 4) * w_ / .0035) ** 2)
                L.cover(np.array(body_) * 1.45, np.clip(wheel, 0, 1) * .60)
        else:
            stitch(L, np.abs(np.where(np.isfinite(v), v, 0) - .80) * .05, L.mu, thread=(.50, .42, .30))
            if k == 'roll':
                L.h += .0020 * np.sin(v * 95 + 3 * n1)
        ash(L, .75)
    if k == 'vest':
        base(LEATHER, COL['vest'], 1.2)
        L.rough = np.clip(.66 + (n2 - .5) * .22, 0, 1)
        L.cover(np.minimum(np.array(COL['vest']) * 1.7, .6), .55 * smoothstep(.56, .82, L.noise(18, 4, 33)) * smoothstep(.2, .8, n2))
        p_ = L.p.astype(float)
        dn, dh, da = neckline(p_), y - (VEST['hem'] + .010 * np.cos(np.arctan2(x, z) * 2)), np.maximum(arm_cut(p_, 'L'), arm_cut(p_, 'R'))
        dn = np.where(OPENV | (y > VEST['low'] - .01) | (z < 0), dn, -1)
        L.alpha = np.where((dn > 0) | (dh < 0) | (da > 0), 0, 1).astype(np.float32)
        for d_ in (-dn, dh, -da):
            e = np.exp(-(np.clip(d_, 0, 1) / .0065) ** 4)                                                      # bound edge
            L.cover(np.array(COL['vest']) * .60, e * .9)
            L.h += .0014 * e
            stitch(L, np.abs(d_ - .0105), x + y + z, thread=(.50, .40, .26))
        if LACED:                                # front seams, eyelets
            for i in range(6):
                yy, xx = lerp(Y_BELT + .040, VEST['low'] - .012, i / 5), lerp(.012, .024, i / 5)
                hole = np.where(z > 0, np.hypot(np.abs(x) - xx, y - yy), 1)
                L.cover((.10, .07, .05), groove(hole, .0030))
                L.cover((.42, .32, .20), np.exp(-((hole - .0048) / .0014) ** 2) * .8)
            d_c = np.where((z > 0) & (y < VEST['low']), np.abs(x) - np.interp(y, [Y_BELT, VEST['low']], [.003, .012]), 1)
            L.tint((.30, .24, .22), (d_c < 0) * .8)
            stitch(L, np.abs(d_c - .004), y, thread=(.55, .42, .25))
            for xx in (.070, .118):              # quilted in lanes
                dart = np.where(z > 0, np.abs(np.abs(x) - xx - (y - Y_BELT) * .10), 1)
                L.h -= .0018 * groove(dart, .0022)
                stitch(L, np.abs(dart - .003), y, thread=(.40, .36, .28))
        else:
            for sd in (1, -1):                   # flap pockets
                px, py = x - sd * .125, y - (Y_BELT - .035)
                e = np.where(z > 0, np.maximum(np.abs(px) - .042, np.abs(py) - .022), 1)
                L.h += .0024 * (1 - smoothstep(-.001, .0015, e))
                L.tint((.42, .36, .31), groove(e - .001, .0024) * .9)
                stitch(L, np.abs(e + .004), x + y, thread=(.50, .40, .26))
        sd_ = np.abs(np.abs(np.arctan2(x, z)) - 1.62) * .19
        L.h -= .0014 * groove(sd_, .0024)
        ash(L, .9)
    if k in ('skirt', 'rim', 'lining'):
        base(LINEN if WHO == 'borgrim' else WOOL, np.array(COL['skirt']) * (.55 if k == 'lining' else 1), .8, .42)
    if k in ('skirt', 'lining') and WEAR('split'):         # open in front from a hand below the belt: she has to climb and to fight
        an_ = (L.prm[:, 0] + .5) % 1 - .5
        gap = lerp(-.010, .085, smoothstep(.10, .9, v)) + .010 * (L.noise(14, 2, 5) - .5)
        ok_, e_ = torn(L, (1 - v) * (SK_TOP - Y_HEM), TATTER, L.prm[:, 0] * 2.2)
        L.alpha = ((np.abs(an_) > gap) & ok_).astype(np.float32)
        L.tint((.45, .38, .34), np.maximum(e_, np.exp(-((np.abs(an_) - gap) * 1.4 / .008) ** 2)) * .7)
    if k == 'rim' and WEAR('split'):
        L.alpha[:] = 0
    if k == 'skirt':
        fe = L.edge
        if not WEAR('split'):
            for e_ in (.007, .017):
                stitch(L, np.abs(fe - e_), L.mu, .0008, .0095, .0014, (.42, .34, .24))
        if WHO == 'irla':                        # two lines of ochre wool, worn away in places
            for e_, w_ in ((.030, .0035), (.042, .0060)):
                L.cover((.500, .365, .150), np.exp(-((fe - e_) / w_) ** 6) * .80 * smoothstep(.25, .45, n1))
        if WHO in ('schuetze', 'varga'):         # the border of the toll house: brass-coloured braid, half torn off
            on_ = smoothstep(.40, .52, L.noise(5, 3, 77))
            L.cover((.520, .385, .180) if WHO == 'varga' else (.340, .265, .150), np.exp(-((fe - .060) / .010) ** 6) * .85 * on_)
            L.h += .0010 * np.exp(-((fe - .060) / .010) ** 6) * on_
        dust = (1 - smoothstep(.0, .26, fe + (n1 - .5) * .22))
        L.cover((.270, .220, .165), np.clip(dust * (.85 if WHO == 'schuetze' else .60), 0, .75))
        if WHO == 'schuetze':
            L.tint((.55, .47, .38), smoothstep(.46, .74, L.noise(8, 4, 91)) * .7)
            L.cover((.42, .39, .33), np.exp(-(fe / .006) ** 2) * n1 * .7)
        if WHO == 'borgrim':
            L.cover((.055, .038, .028), smoothstep(.780, .800, L.noise(80, 2, 41)) * .9)
    if k == 'apron':                             # forge leather: scorched, greasy, bright where the anvil rubs
        base(LEATHER, COL['apron'], 1.3, .45, (.50, .42, .36), .6)
        L.rough = np.clip(.58 + (n2 - .5) * .28, 0, 1)
        L.cover((.40, .285, .18), .55 * smoothstep(.55, .85, L.noise(16, 4, 33)) * smoothstep(.3, .8, n2))
        soot = smoothstep(.50, .78, L.noise(11, 4, 71))
        L.cover((.070, .055, .046), soot * .55)
        sp = smoothstep(.770, .800, L.noise(75, 2, 43))
        L.cover((.040, .030, .025), sp * .9)
        L.h -= .0010 * sp
        L.cover((.33, .23, .15), np.exp(-((L.noise(75, 2, 43) - .755) / .012) ** 2) * .5)
        for d_ in (.0065, .0115):
            stitch(L, np.abs(L.edge - d_), L.mu + L.mv, thread=(.52, .44, .32))
        ash(L, .25)
    if k in ('cape', 'capelining'):
        c_ = np.array(COL['cape']) * (.62 if k == 'capelining' else 1)
        base(HERR if WHO == 'raeuber' else WOOL, c_, .85, .42)
        fe = L.edge
        if k == 'cape':
            stitch(L, np.abs(fe - .008), L.mu + L.mv, thread=(.42, .38, .28))
            L.cover(c_ * .60, np.exp(-(fe / .0045) ** 2) * .8)
            if WHO == 'varga':                   # thorns in faded thread along the edge
                ph = np.mod((L.mu + L.mv) / .050, 1) - .5
                L.cover((.150, .050, .045), np.exp(-((fe - .055 - .008 * np.sin((L.mu + L.mv) / .050 * math.pi)) / .0030) ** 4) * .85 * smoothstep(.3, .5, n1))
                L.cover((.150, .050, .045), ((np.abs(ph) * .050 < .006 * (1 - np.clip(np.abs(fe - .055) / .022, 0, 1))) & (np.abs(fe - .055) < .022)) * .8 * smoothstep(.3, .5, n1))
        if TATTER:
            ok_, e_ = torn(L, (1 - v) * L.mv.max() if k == 'cape' else (1 - v) * .4, TATTER, L.prm[:, 0] * 2.6, 6)
            L.alpha = ok_.astype(np.float32)
            L.tint((.50, .42, .36), e_ * .7)
        if k == 'cape':
            L.cover((.265, .215, .160), np.clip(smoothstep(.75, 1.0, v + (n1 - .5) * .3), 0, 1) * (.5 if WHO == 'varga' else .30))
            ash(L, 1.1, np.clip(1.15 - v * 1.25, 0, 1))
    if k == 'hood':
        base(HERR if WHO == 'raeuber' else WOOL, COL['hood'], .9, .40)
        stitch(L, np.abs(L.edge - .010), L.mu, thread=(.42, .38, .28))
        L.h += .0009 * np.sin(v * 24 + 7 * n1)
        ash(L, 1.0)
    if k in ('scarf', 'scarf_end'):
        base(HERR, COL['scarf'], 1.3 if WHO == 'schuetze' else .9, .40)
        if WHO == 'schuetze':
            L.tint((.56, .50, .44), smoothstep(.42, .72, L.noise(12, 4, 91)) * .7)
        L.h += .0009 * np.sin(v * 34 + 9 * n1)
        L.tint((.55, .47, .40), smoothstep(.45, .75, n1) * .5)
        ash(L, .5)
    if k == 'wraps':
        base(LINEN, COL['wraps'], 1.1, .45)
        for s, sd in SIDES[:1]:                  # wound around leg and foot: overlapping turns that climb
            an_ = np.arctan2(L.p[:, 0] - leg_c(y.astype(float))[0] if False else x - np.interp(y, [J['footL'][1], KNEE], [J['footL'][0], J['shinL'][0]]), z - .02)
            up_ = np.where(y > SOLE + .10, y, SOLE + .10 - (z - J['footL'][2]) * .9)
            ph = np.mod(up_ / .042 + an_ / (2 * math.pi) + .12 * n1, 1)
            L.h += .0026 * ph
            L.tint((.40, .33, .28), np.exp(-(ph / .07) ** 2) * .85)
            L.col *= (.86 + .22 * ph)[:, None]
        mud = 1 - smoothstep(SOLE + .01, SOLE + .16, y + (n1 - .5) * .12)
        L.cover((.215, .170, .125), np.clip(mud, 0, 1) * .80)
    if k == 'trousers':
        base(WOOL, COL['trousers'], .9, .38)
        L.cover(np.minimum(np.array(COL['trousers']) * 1.7, .8), .5 * np.exp(-((y - KNEE - .03) / .07) ** 2) * (L.n[:, 2] > .2) * n1 * 1.5)
        L.cover((.290, .230, .165), .60 * (1 - smoothstep(Y_BOOT, Y_BOOT + .30, y + (n1 - .5) * .2)))
        L.h -= .0010 * groove(np.abs(L.n[:, 2]), .05)
    for i, (kd, px, py, w_, h_, a_, c_, tex, side) in enumerate(PATCH):
        if kd != k:
            continue
        if kd == 'cape':
            u_, v_ = L.mu - px * L.mu.max(), L.mv - py * L.mv.max()
        elif kd in ('skirt', 'apron'):
            u_, v_ = np.where(np.sign(z) == side, x - px, 9), y - lerp(SK_TOP, Y_HEM, py)
        else:
            u_, v_ = np.where(np.sign(z) == side, x - px, 9), y - py
        u2, v2 = u_ * math.cos(a_) + v_ * math.sin(a_), -u_ * math.sin(a_) + v_ * math.cos(a_)
        sew_patch(L, np.maximum(np.abs(u2) - w_, np.abs(v2) - h_), c_, tex, 100 + i)


WOODT, PLANKT = Textile('rough_wood', .60), Textile('weathered_brown_planks', 1.0)


def rune(q, w=.0038):
    """The mark of Tiefenhall: an anvil under a flame, as strokes. q in units of the plate (-1..1). Returns 0..1."""
    def seg(a, b):
        a, b = np.array(a, float), np.array(b, float)
        t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        return np.linalg.norm(q - a - t[:, None] * (b - a), axis=1)
    d = np.min([seg(*s) for s in (((-.55, -.10), (.55, -.10)), ((-.55, -.10), (-.18, -.38)), ((.55, -.10), (.18, -.38)), ((-.18, -.38), (-.30, -.70)), ((.18, -.38), (.30, -.70)), ((-.30, -.70), (.30, -.70)), ((0, .08), (-.26, .38)), ((-.26, .38), (0, .82)), ((0, .82), (.26, .38)), ((.26, .38), (0, .08)))], 0)
    return np.exp(-(d / .055) ** 4)


def paint_own(k, L):
    """Weapons, hats, plates and boards."""
    n1, n2, n3 = L.noise(24, 4, 1), L.noise(150, 3, 2), L.noise(9, 4, 3)
    occ = 1 - np.clip(L.ao, 0, 1)
    u, v = L.mu - L.mu.min(), L.mv - L.mv.min()

    def steel(c, rough, dark=.75, dents=.0006, pits=1.0):
        t = smoothstep(.50, .74, n1) * dark
        L.col[:] = np.array(c, np.float32) * (1 + (n1 - .5) * .30 + (n2 - .5) * .16)[:, None]
        L.cover((.170, .105, .070), t * .55 * smoothstep(.35, .7, n2) * pits)                       # rust in the pits
        L.cover((.095, .085, .080), t * .60)
        L.rough = np.clip(rough + (n2 - .5) * .22 + t * .30, .1, 1)
        L.metal = np.clip(1 - t * .55, 0, 1)
        L.h += (n1 - .5) * dents + (n2 - .5) * .00016
        sc = smoothstep(.70, .78, fbm(np.stack([L.p[:, 0] * 30 + L.p[:, 1] * 160, L.p[:, 1] * 12, L.p[:, 2] * 40], 1), 2, 12))
        L.cover(np.minimum(np.array(c) * 1.5, .9), sc * .35)

    def wood(tex, c, along=None, keep=1.1):
        d, n, r = tex.at(v if along is None else along, u, c, keep)
        L.col, L.det, L.rough = d.copy(), n, np.clip(r, .45, 1)
        L.col *= (1 + (n1 - .5) * .35)[:, None]

    def leather(c, rough=.60):
        L.fabric(LEATHER, c, 1.2)
        L.rough = np.clip(rough + (n2 - .5) * .28, 0, 1)
        L.col *= (1 + (n1 - .5) * .45)[:, None]
        L.cover(np.minimum(np.array(c) * 1.9, .55), .55 * smoothstep(.55, .82, L.noise(20, 4, 5)) * smoothstep(.3, .75, n2))
    tint = (.50, .44, .40)
    if k == 'felt':
        d, n, r = WOOL.at(L.mu, L.mv, (.235, .190, .145), .5)
        L.col, L.det, L.rough = d.copy(), n, np.full(len(u), .86, np.float32)
        L.col *= (1 + (n1 - .5) * .55 + (n3 - .5) * .4)[:, None]
        L.cover((.300, .255, .200), .5 * smoothstep(.50, .80, n3) * smoothstep(.2, .9, L.n[:, 1]))              # bleached by the weather
        L.tint((.55, .48, .42), np.exp(-((v / max(v.max(), 1e-6) - .52) / .05) ** 2) * .7)
        L.rough = np.clip(L.rough - .22 * smoothstep(.55, .8, L.noise(12, 3, 7)), 0, 1)                         # wax
        L.h += (n1 - .5) * .0016
    elif k in ('bracer', 'leather'):
        leather({'irla': (.255, .160, .095), 'arnt': (.190, .130, .085), 'borgrim': (.170, .105, .068)}.get(WHO, (.220, .140, .085)))
        pv = L.prm[:, 1]
        for e_ in (.12, .88):
            stitch(L, np.abs(pv - e_) * .12, L.mu, thread=(.50, .40, .26))
        if WHO == 'irla' and k == 'bracer':      # a carved line of reeds
            r_ = np.abs(np.sin(L.prm[:, 0] * 60)) * np.exp(-((pv - .5) / .22) ** 4)
            L.h -= .0010 * (r_ > .82)
            L.tint((.45, .38, .32), (r_ > .82) * .7)
    elif k == 'steelplate':
        c = (.400, .390, .380) if WHO == 'varga' else (.330, .315, .300)
        steel(c, .42, dents=.0022)
        e = np.minimum(np.minimum(L.prm[:, 1], 1 - L.prm[:, 1]) * L.w_ if False else 9, L.edge)
        if WHO == 'varga':                       # a brass rim, thorns chased into the steel
            r_ = np.exp(-(np.clip(e - .003, 0, 1) / .0075) ** 6)
            L.cover((.560, .400, .175), r_ * .95)
            L.h += .0012 * r_
            thorn(L, e)
        else:                                    # red paint of the toll house, mostly gone
            r_ = np.exp(-(np.clip(e, 0, 1) / .016) ** 6) * smoothstep(.38, .55, L.noise(30, 3, 8))
            L.cover((.380, .095, .070), r_ * .9)
            L.metal = lerp(L.metal, 0, r_ * .9)
            L.rough = lerp(L.rough, .7, r_)
        for q_ in (.12, .5, .88):                # rivets
            d_ = np.hypot((L.prm[:, 0] - q_) * L.size_u if hasattr(L, 'size_u') else (L.prm[:, 0] - q_) * .22, (L.prm[:, 1] - .80) * .09)
            L.h += .0016 * np.sqrt(np.clip(1 - (d_ / .0048) ** 2, 0, 1))
            L.tint((.45, .40, .38), np.exp(-((d_ - .0058) / .0012) ** 2) * .7)
    elif k == 'cuirass':
        steel((.390, .382, .375), .40, dents=.0016)
        x, y, z = L.p[:, 0], L.p[:, 1], L.p[:, 2]
        p_ = L.p.astype(float)
        hem = VEST['hem'] - .022 * np.exp(-(x / .06) ** 2) * (z > 0)                                              # runs into a point in front
        dn, dh, da = neckline(p_), y - hem, np.maximum(arm_cut(p_, 'L'), arm_cut(p_, 'R'))
        dn = np.where((y > VEST['low'] - .01) | (z < 0), dn, -1)
        L.alpha = np.where((dn > 0) | (dh < 0) | (da > 0), 0, 1).astype(np.float32)
        e = np.minimum(np.minimum(-dn, dh), -da)
        r_ = np.exp(-(np.clip(e, 0, 1) / .0100) ** 6)
        L.cover((.560, .400, .175), r_ * .95)
        L.h += .0022 * r_
        L.tint((.40, .35, .32), np.exp(-((e - .0125) / .0022) ** 2) * .8)
        side = np.abs(np.abs(np.arctan2(x, z)) - 1.55) * .17                                                      # hinge line of the two shells
        L.h -= .0024 * groove(side, .0026)
        L.tint((.30, .26, .24), groove(side, .0032) * .9)
        for yy in (.04, .13, .22):
            b_ = np.exp(-(np.maximum(np.abs(np.abs(np.arctan2(x, z)) - 1.55) * .17 - .024, np.abs(y - Y_BELT - yy) - .011).clip(0) / .0016) ** 2)
            L.cover((.200, .125, .078), b_ * .95)
            L.metal = lerp(L.metal, 0, b_)
            L.rough = lerp(L.rough, .65, b_)
            L.h += .0020 * b_
        c_ = V(0, lerp(Y_BELT, VEST['low'], .60), 0)                                                              # the wheel of the toll, a cut through it
        qx, qy = x, y - c_[1]
        rr_, an_ = np.where(z > 0, np.hypot(qx, qy), 9), np.arctan2(qy, qx)
        wheel = np.clip(np.exp(-((rr_ - .052) / .0055) ** 4) + np.exp(-(rr_ / .012) ** 4) + (rr_ < .052) * np.exp(-(np.sin(an_ * 4) * rr_ / 4 / .0011) ** 2), 0, 1)
        L.cover((.560, .400, .175), wheel * .85 * smoothstep(.22, .42, n3 + .15))
        L.h += .0010 * wheel
        gash = np.where(z > 0, np.abs((qx - .010) * .8 + (qy + .005) * .6), 9) + 9 * (rr_ > .085)
        L.h -= .0040 * groove(gash, .0022)
        L.cover((.080, .070, .066), groove(gash, .0020) * .9)
        thorn(L, np.where(e > .02, e - .012, 9))
    elif k == 'runeplate':
        steel((.420, .410, .400), .40, dents=.0018)
        q = L.prm * 2 - 1
        q = np.stack([q[:, 0], -q[:, 1]], 1)
        R_ = rune(q * [1.35, 1.15])
        L.cover((.060, .055, .055), R_ * .90)
        L.h -= .0022 * R_
        L.cover((.560, .400, .175), np.exp(-(np.clip(L.edge - .003, 0, 1) / .0065) ** 6) * .9)
        for sx in (-.86, .86):
            for sy in (-.84, .84):
                d_ = np.hypot((q[:, 0] - sx) * .075, (q[:, 1] - sy) * .055)
                L.h += .0024 * np.sqrt(np.clip(1 - (d_ / .0050) ** 2, 0, 1))
    elif k in ('blade', 'darksteel', 'brasswork', 'hammersteel'):
        if k == 'blade':
            steel((.560, .555, .550), .30, .55, .0003, .5)
            pu = L.prm[:, 0]
            edge = smoothstep(.10, .0, np.minimum(pu, 1 - pu)) if WHO == 'varga' else smoothstep(.07, .0, np.minimum(np.abs(pu - .5), np.minimum(pu, 1 - pu)))
            L.cover((.760, .755, .745), edge * .55)
            L.rough = np.clip(L.rough - .10 * edge, .1, 1)
        elif k == 'brasswork':
            steel((.560, .400, .175), .38, .65, .0004, .1)
        elif k == 'hammersteel':
            steel((.300, .292, .290), .45, .55, .0010, .5)
            zf = rig.to_rest('w_hammer', L.p.astype(float)) if WHO == 'borgrim' else L.p
            e_ = smoothstep(.55, .85, 1 - L.ao) * 0 + smoothstep(.60, .80, n1) * .35
            L.cover((.62, .61, .60), e_)
        else:
            steel((.250, .240, .235), .52, .7, .0008)
    elif k in ('bowwood', 'shaft'):
        wood(WOODT, (.330, .195, .105) if k == 'bowwood' else (.520, .410, .265))
        L.rough = np.clip(.46 + (n2 - .5) * .2, 0, 1)
        if WHO in ('irla', 'arnt') and k == 'bowwood':        # yew: pale sapwood on the back, whippings of waxed thread
            y_ = rig.to_rest('w_bow', L.p.astype(float))[:, 2] - P['w_bow'][2]
            L.cover((.50, .36, .20), .5 * smoothstep(.55, .8, L.prm[:, 0]))
            for e_ in (.20, .44, .60):
                b_ = np.exp(-((np.abs(y_) - e_) / .009) ** 6)
                L.cover((.250, .100, .060) if WHO == 'irla' else (.120, .110, .090), b_ * .95)
                L.h += .0006 * b_ * np.abs(np.sin(y_ * 2400))
        if k == 'shaft':
            L.cover((.45, .12, .08) if WHO != 'arnt' else (.16, .22, .20), np.exp(-((v / max(v.max(), 1e-6) - .50) / .04) ** 6) * .8)
    elif k == 'grip':
        leather((.130, .085, .055), .62)
        w_ = np.abs(np.sin((v / .012 + L.prm[:, 0]) * math.pi))
        L.h += .0016 * w_ ** .6
        L.tint((.35, .30, .27), (1 - w_) ** 3 * .9)
    elif k == 'horn':
        L.col[:] = np.array([.300, .225, .150]) * (1 + (n1 - .5) * .7)[:, None]
        L.rough[:] = .42
    elif k == 'string':
        L.col[:] = np.array([.46, .40, .30]) * (.8 + .4 * n2)[:, None]
        L.rough[:] = .8
    elif k in ('fletch', 'feather'):
        q_ = L.prm[:, 0] if k == 'fletch' else L.prm[:, 1]
        barb = np.abs(np.sin((L.mu + L.mv * .8) * 1800))
        c = (.52, .47, .40) if k == 'fletch' else (.62, .63, .62)
        L.col[:] = np.array(c) * (.70 + .45 * barb + (n1 - .5) * .4)[:, None]
        L.cover((.20, .18, .17), .7 * (np.mod(q_ * 3.2, 1) < .32))
        L.rough[:] = .75
    elif k == 'barrier':                         # red and white paint of the toll bar, chipped down to the grey wood
        yb = (rig.to_rest('w_club', L.p.astype(float)) - P['w_club']) @ quat_axes(rig.src['weapons']['club']['quat'])[1]
        wood(WOODT, (.420, .350, .270))
        red = np.mod(yb / .30 + .10 * n3, 1) < .5
        paint_ = smoothstep(.36, .50, L.noise(34, 4, 21) + .10 * smoothstep(.1, .5, yb)) * (yb > .15) * (yb < .925) * (1 - .85 * smoothstep(.62, .82, yb) * smoothstep(.4, .6, n1))
        L.col = lerp(L.col, np.where(red[:, None], np.array([.430, .085, .060]), np.array([.640, .600, .520])).astype(np.float32) * (1 + (n1 - .5) * .35)[:, None], (paint_ * .95)[:, None]).astype(np.float32)
        L.h += .0005 * paint_
        L.tint((.45, .38, .33), np.exp(-(np.mod(yb / .15 + .5, 1) - .5) ** 2 / .0008) * .3)
        L.cover((.60, .50, .36), smoothstep(.925, .95, yb) * .75)
        L.cover((.120, .085, .062), smoothstep(.16, .06, yb) * .55)
        L.rough = np.clip(.72 - .12 * paint_ + (n2 - .5) * .2, 0, 1)
    elif k in ('board', 'endgrain'):
        q = rig.to_rest('tuer', L.p.astype(float)) - P['tuer']
        DX_, DY_, DZ_ = quat_axes((0, 0.70711, 0, 0.70711))
        bx, by, bz = q @ DX_, q @ DY_, q @ DZ_
        d, n, r = PLANKT.at(by * .9 + 3.1 * np.floor(bx * 8.2), bx, (.330, .265, .200), 1.1)
        L.col, L.det, L.rough = d.copy(), n, np.clip(r + .08, .5, 1)
        L.col *= (1 + (n1 - .5) * .35 + .16 * np.sin(np.floor((bx + .3) * 8.3) * 2.3))[:, None]
        front = bz > .005
        pt = smoothstep(.42, .60, L.noise(26, 4, 21)) * front * smoothstep(-.52, -.30, by + .1 * n3)          # teal paint in rags
        L.cover((.165, .255, .250), pt * .80)
        L.cover((.200, .160, .120), smoothstep(-.36, -.56, by + (n1 - .5) * .12) * .6)
        cut_ = np.zeros(len(u))
        kc = np.random.default_rng(5)
        for _ in range(9):                       # blows that it has caught
            cx, cy, a_, l_ = kc.uniform(-.26, .24), kc.uniform(-.35, .40), kc.normal(.7, .5), kc.uniform(.03, .08)
            s_, t_ = (bx - cx) * math.cos(a_) + (by - cy) * math.sin(a_), -(bx - cx) * math.sin(a_) + (by - cy) * math.cos(a_)
            cut_ = np.maximum(cut_, np.exp(-(t_ / .0022) ** 2) * (np.abs(s_) < l_) * front)
        L.h -= .0040 * cut_
        L.cover((.52, .42, .29), cut_ * .7)
        for ny in (.255, -.36):
            for nx in (-.24, -.115, .005, .12, .24):
                d_ = np.hypot(bx - nx, by - ny - .02 * math.sin(nx * 40)) + 9 * (~front)
                L.cover((.090, .075, .068), np.exp(-(d_ / .0062) ** 4) * .95)
                L.cover((.170, .095, .060), np.exp(-((bx - nx) / .010) ** 2) * smoothstep(0, -.02, by - ny) * smoothstep(-.09, -.01, by - ny) * front * .45)          # rust runs down
        if k == 'endgrain':
            L.cover((.42, .33, .22), .5)
    elif k == 'badge':                           # enamel plate: a wheel and one copper
        steel((.480, .330, .200), .45, .75, .0010, .4)
        q = rig.to_rest('tuer', L.p.astype(float)) - P['tuer']
        DX_, DY_, DZ_ = quat_axes((0, 0.70711, 0, 0.70711))
        qx, qy = q @ DX_ - PLATE_AT[0], q @ DY_ - PLATE_AT[1]
        rr_, an_ = np.hypot(qx, qy), np.arctan2(qy, qx)
        field = (rr_ < .080) * smoothstep(.30, .46, L.noise(40, 3, 9))
        L.cover((.560, .510, .400), field * .90)
        L.metal = lerp(L.metal, 0, field)
        wheel = np.clip(np.exp(-((rr_ - .055) / .0065) ** 4) + np.exp(-(rr_ / .013) ** 4) + (rr_ < .055) * np.exp(-(np.sin(an_ * 4) * rr_ / 4 / .0013) ** 2), 0, 1)
        L.cover((.330, .080, .060), wheel * field * .95)
        L.h += .0008 * wheel
        L.rough = lerp(L.rough, .5, field)
    L.tint(tint, occ * .80)
    if k in ('steelplate', 'cuirass', 'board', 'felt', 'barrier'):
        ash(L, .45)


def thorn(L, e):
    """A bramble that runs along the rim, chased into the steel."""
    s_ = L.mu + L.mv
    c_ = .024 + .005 * np.sin(s_ / .045 * math.pi)
    d_ = np.abs(e - c_)
    ph = np.mod(s_ / .030, 1) - .5
    th = np.abs(ph) * .030 - .0042 * np.clip(1 - np.abs(e - c_) / .011, 0, 1)
    g = np.maximum(np.exp(-(d_ / .0016) ** 2), ((th < 0) & (np.abs(e - c_) < .011)) * 1.0)
    L.h -= .0009 * g
    L.cover((.075, .065, .062), g * .75)


# ==== put it together ==============================================================================================================================
FAST = MODE == 'fast'
CS, SS, WS = (1024, 1024, 1024) if FAST else (2048, 2048, 2048 if ULTRA or WHO in ('varga', 'schlaeger') else 1024)
AP = cloth_parts()
CP = [p for p in AP if p.material == 'cloth_pass']
pack_parts([p for p in CP if not getattr(p, 'twin', None)], .003, {'lining': .30, 'capelining': .30, 'rim': .4, 'collar': 1.1, 'cuffL': 1.1, 'cuffR': 1.1, 'trousers': .8, 'skirt': .90, 'cape': .75 if WHO == 'varga' else .95, 'hoodroll': .9, 'scarf': 1.1, 'knot': 1.1, 'end0': 1.1, 'end1': 1.1})
for p in CP:
    if getattr(p, 'twin', None):
        p.uv, p.texels, p.metric = (getattr(parts[p.twin], k_).copy() for k_ in ('uv', 'texels', 'metric'))
OP = [p for p in AP if p.material == OWN] + [p for p in parts.values() if p.material == OWN]
if OP:
    pack_parts(OP, .004, {**{p.name: .7 for p in OP if p.kind in ('shaft', 'string')}, **{p.name: 1.5 for p in OP if p.kind in ('fletch', 'grip', 'runeplate', 'badge')}, **{p.name: .55 for p in OP if p.name.startswith(('ledge', 'brace', 'end'))}, **({'hat': 1.4} if WEAR('hat') else {}), **({p.name: 1.5 for p in OP if p.kind in ('blade', 'bowwood', 'darksteel')} if WHO in ('raeuber', 'schuetze') else {})})
GP = [p for p in parts.values() if p.material == 'leather_metal']
tris_of = lambda ps: Part.join('x', '', list(ps))
body_occ = (body.v, body.f[np.concatenate([head_f, hand_f['L'], hand_f['R'], NECK_F])])
HI = {'upper': (up_hi, up_hf), 'trousers': (tr_hi, tr_hf), **({'skirt': (sk_hi, sk_hf)} if SKIRT else {}), **({'vest': (ve_hi, ve_hf)} if VEST and not PLATE else {}), **({'cape': (ck_hi, ck_hf)} if CAPE else {}), **({'bootL': (bo_hi, bo_hf)} if WRAPS else {})}
INNER = ('lining', 'rim', 'capelining', 'fringe')
HELD = ('blade', 'darksteel', 'brasswork', 'hammersteel', 'bowwood', 'shaft', 'grip', 'horn', 'string', 'fletch', 'barrier', 'board', 'endgrain', 'badge')


def bake_own():
    """Things in the hand shade only themselves: in the bind pose they stand where the arms are."""
    S_ = 1024
    out, mask, ao_ = np.zeros((S_, S_, 3), np.float32), np.zeros((S_, S_), bool), np.ones((S_, S_), np.float32)
    for ps, occ_ in ([p for p in OP if p.kind in HELD], []), ([p for p in OP if p.kind not in HELD], [body_occ, (up_v, tri_faces(up_f))]):
        if ps:
            b_ = bake(ps, None, S_, normal=False, ao_samples=24, ao_dist=.10, occluders=occ_)['ao']
            q = tris_of(ps)
            m = rasterize(q.uv, q.tris, S_, np.zeros((len(q.pos), 1)), grow=1.2)[1]
            ao_[m] = b_[m]
    if PLATE:
        q = next(p for p in OP if p.name == 'vest')
        nb = bake([q], (ve_hi, ve_hf), S_, ao=False, extrusion=.018, ray=.038)['normal']
        m = rasterize(q.uv, q.tris, S_, np.zeros((len(q.pos), 1)), grow=.4)[1]
        out[m], mask = nb[m], m
    return {'n': out, 'm': mask, 'ao': ao_}


def bake_cloth():
    S_ = 1024
    out, mask = np.zeros((S_, S_, 3), np.float32), np.zeros((S_, S_), bool)
    by = {p.name: p for p in CP}
    for nm, hi in HI.items():
        nb = bake([by[nm]], hi, S_, ao=False, extrusion=.018, ray=.038)['normal']
        m = rasterize(by[nm].uv, by[nm].tris, S_, np.zeros((len(by[nm].pos), 1)), grow=.4)[1]
        out[m], mask = nb[m], mask | m
    g_ = tris_of([p for p in GP + [q for q in OP if q.kind not in HELD and q.name[:2] not in ('qu', 'qb', 'qa')] if not (SKIRT and p.name.startswith(('boot', 'sole')))])
    cape_ = [p for p in CP if p.kind in ('cape', 'hood')]
    rest_ = [p for p in CP if p.kind not in INNER + ('cape', 'hood') and not getattr(p, 'twin', None)]                  # in the bind pose the cloak stands off with the arms: it only shades itself
    for i, p in enumerate(rest_):                # what alpha cuts away must not throw shade
        if p.kind == 'vest':
            m_ = p.pos[p.tris].mean(1)
            on_ = (np.max([arm_cut(m_, s) for s in 'LR'], 0) < .002) & (m_[:, 1] > VEST['hem'] - .004) & ((neckline(m_) < .002) | (ROUNDV & (m_[:, 2] > 0) & (m_[:, 1] < VEST['low'])))
            rest_[i] = Part('vest', p.material, p.pos, p.nrm, p.uv, p.tris[on_], p.w)
    ao_ = bake(rest_, None, S_, normal=False, ao_samples=24, ao_dist=.14, occluders=[(g_.pos, g_.tris), body_occ])['ao']
    if cape_:
        ab_ = bake(cape_, None, S_, normal=False, ao_samples=24, ao_dist=.08)['ao']
        cq_ = tris_of(cape_)
        ao_ = np.where(rasterize(cq_.uv, cq_.tris, S_, np.zeros((len(cq_.pos), 1)), grow=1.5)[1], ab_, ao_)
    li = [p for p in CP if p.kind in INNER]
    if li:
        li = tris_of(li)
        ao_ = np.where(rasterize(li.uv, li.tris, S_, np.zeros((len(li.pos), 1)), grow=1.5)[1], .6, ao_)
    return {'n': out, 'm': mask, 'ao': ao_}


def bake_skin():
    left = [p for p in skin_parts if getattr(p, 'zone', '') in ('head', 'mouth', 'neck', 'handL', 'armL')]
    c_ = tris_of([p for p in CP if p.kind not in INNER + ('cape', 'hood')] + ([p for p in OP if p.kind in ('felt', 'cuirass')]))
    return {'ao': bake(left, None, 1024, normal=False, ao_samples=40, ao_dist=.09, occluders=[(c_.pos, c_.tris), (HAIR_ALL.pos, HAIR_ALL.tris)])['ao']}


def zoom(a_, s_):
    if a_.shape[0] == s_:
        return a_
    a_ = np.asarray(a_, np.float32)
    ch = [np.asarray(Image.fromarray(a_ if a_.ndim == 2 else a_[..., i]).resize((s_, s_), Image.LANCZOS if s_ < a_.shape[0] else Image.BICUBIC)) for i in range(1 if a_.ndim == 2 else a_.shape[2])]
    return np.clip(ch[0] if a_.ndim == 2 else np.stack(ch, -1), 0, 1)


def fill_ao(a_, M, lo=.0, k=1.0):
    return lerp(1, np.clip(push_pull(blur(a_, .7)[..., None], M)[..., 0], lo, 1), k)


jc = tris_of([p for p in CP if not getattr(p, 'twin', None)])
bk = cached(f'{WHO}{"_u" if ULTRA else ""}_bake_cloth', [jc.pos, jc.uv, jc.nrm, *[h[0] for h in HI.values()], 1], bake_cloth)
sj = tris_of([p for p in skin_parts if getattr(p, 'zone', '') not in ('handR', 'armR')])
bs = cached(f'{WHO}{"_u" if ULTRA else ""}_bake_skin', [sj.pos, sj.uv, jc.pos, HAIR_ALL.pos, 1], bake_skin)
t0 = time.time()
flat_n = np.array([.5, .5, 1], np.float32)
A_, M_, K_, kn_ = attr_maps([p for p in CP if not getattr(p, 'twin', None)], CS)
ms_ = np.asarray(Image.fromarray(bk['m']).resize((CS, CS), Image.NEAREST))
cc, cn_, co_, cal = compose(A_, M_, K_, kn_, paint_cloth, CS, np.where((ms_ & M_)[..., None], zoom(push_pull(bk['n'], bk['m']), CS), flat_n), fill_ao(zoom(bk['ao'], CS), M_, .28), .9)
log('cloth textures', round(time.time() - t0, 1), 's')
aos = zoom(bs['ao'], SS)
skmask = rasterize(sj.uv, sj.tris, SS, np.zeros((len(sj.pos), 1)), grow=.3)[1]
sk_tex = dict(zip('cno', paint_skin(SS, fill_ao(aos, skmask, .15, .9))))
gear = dict(doubleSided=True, roughness=1, metallic=1, extras={'metres': .75, 'maps': DONOR})
if OP:
    jo = tris_of(OP)
    bo = cached(f'{WHO}{"_u" if ULTRA else ""}_bake_own', [jo.pos, jo.uv, 2], bake_own)
    A2, M2, K2, kn2 = attr_maps(OP, WS)
    mo_ = np.asarray(Image.fromarray(bo['m']).resize((WS, WS), Image.NEAREST))
    oc, on2, oo, oal = compose(A2, M2, K2, kn2, paint_own, WS, np.where((mo_ & M2)[..., None], zoom(push_pull(bo['n'], bo['m']) if bo['m'].any() else bo['n'], WS), flat_n), fill_ao(zoom(bo['ao'], WS), M2, .25), .9)
log('all textures', round(time.time() - t0, 1), 's')
mesh = [Part.join('m_skin', 'skin', skin_parts), Part.join('m_hair', 'hair', hair_parts), Part.join('m_cloth', 'cloth_pass', CP), Part.join('m_gear', 'leather_metal', GP)] + ([Part.join('m_own', OWN, OP)] if OP else [])
print('triangles', {p.name: len(p.tris) for p in mesh}, 'sum', sum(len(p.tris) for p in mesh), {p.name: len(p.tris) for p in CP}, 'hair', HAIR_STEPS, {p.zone if hasattr(p, 'zone') else p.name: len(p.tris) for p in skin_parts})
cut_ = (VEST is not None and not PLATE) or TATTER > 0 or bool(WEAR('split'))        # open edges: alpha
MATS = {
    'skin': dict(color=sk_tex['c'], normal=zoom(sk_tex['n'], 1024), orm=zoom(sk_tex['o'], 512), metallic=0, quality=80, normalQuality=78, ormQuality=74, extras=SKIN_EXTRA),
    'hair': hair_mat(),
    'cloth_pass': dict(color=np.concatenate([cc, cal[..., None]], -1) if cut_ else cc, normal=zoom(cn_, 1024), orm=zoom(co_, 512), quality=76, normalQuality=76, ormQuality=72, doubleSided=SKIRT or CAPE or cut_, extras={'metres': uv_metres(tris_of([p for p in CP if p.kind not in INNER]))}, **(dict(alphaMode='MASK', alphaCutoff=.5) if cut_ else {})),
    'leather_metal': gear}
if OP:
    MATS[OWN] = dict(doubleSided=True, color=np.concatenate([oc, oal[..., None]], -1) if PLATE else oc, normal=zoom(on2, WS // 2 if not ULTRA else 1024), orm=zoom(oo, 512), quality=78, normalQuality=76, ormQuality=74, extras={'metres': uv_metres(tris_of(OP))}, **(dict(alphaMode='MASK', alphaCutoff=.5) if PLATE else {}))
if 'tex' in sys.argv:
    for n_, a_ in (('cloth', cc), ('skin', sk_tex['c']), ('clothn', cn_), *([('own', oc), ('ownn', on2)] if OP else [])):
        save_img(zoom(a_, 1024), TMP + f'tex_{n_}.jpg')


def limb_radius(v, a, b, t0_, t1_, q=.8):
    """How thick a limb is with its cloth: radius around the bone line."""
    A_, B_ = J[a], J[b]
    t = (v - A_) @ (B_ - A_) / np.dot(B_ - A_, B_ - A_)
    m = (t > t0_) & (t < t1_) & (np.sign(v[:, 0]) == np.sign(A_[0]))
    r = v[m] - A_ - t[m][:, None] * (B_ - A_)
    return round(float(np.quantile(np.linalg.norm(r, axis=1), q)), 4) if m.any() else .06


CLOTH = []
SHORT = T.get('hem') == 'knee'                   # does not reach the boots
if SKIRT:
    legs_ = body.v[np.unique(body.f[tights])]
    legs_ = legs_[legs_[:, 1] < HIP]
    CLOTH.append({'name': 'skirt', 'cols': GC, 'rows': GR, 'closed': True, 'anchor': 'hips', 'bones': GRID, 'replaces': [b for c in rig.chains for b in c['bones'] if b.startswith('skirt')],
                  'stiff': .7, 'bend': .6, 'damp': .9, 'drag': .9, 'wind': .6, 'inertia': .5, 'thickness': .012, 'capsules':
                  [[a + s, b + s, limb_radius(legs_, a + s, b + s, *q, q=.9) + more, limb_radius(legs_, a + s, b + s, *q2, q=.9) + more] for s in 'LR' for a, b, q, q2, more in (('thigh', 'shin', (.15, .45), (.75, 1.0), .022), ('shin', 'foot', (.0, .3), (.6, .85), .020 if SHORT else .072))]     # (the pelvis tips forward when they stand: much room, or the boots come through in front)
                  + [['thighL', 'thighR', round(.124 * HK, 4), round(.124 * HK, 4)], ['hips', 'chest', round(.13 * HK, 4), round(.14 * HK, 4)]]})
    if WHO == 'borgrim':                         # short thick legs: with full room the apron would ride up to the belt
        for q_ in CLOTH[0]['capsules'][:4]:
            q_[2:] = [round(q_[2] * .66, 4), round(q_[3] * .78, 4)]
    log('capsules', CLOTH[0]['capsules'])
dims = {'height': HEIGHT, 'hipsY': float(P['hips'][1]), 'thighY': float(P['thighL'][1]), 'shinY': float(P['shinL'][1]), 'ankleY': float(P['footL'][1]), 'shoulderY': float(P['upperArmL'][1])}
out = TMP + 'fast.glb' if FAST else OUT
finish(out, mesh, MATS, extras={'dims': dims, 'cloth': CLOTH})
print(out, os.path.getsize(out))
