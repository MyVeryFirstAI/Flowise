import fs from 'node:fs';
import * as THREE from 'REPO/games/glutpfad/src/three.js';
const A='SCRATCH/k1/ablauf/';
const pre="const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }; const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b; const GRADE = 33;";
const mk=(f)=>new Function('THREE',pre+fs.readFileSync(A+f,'utf8')+';return gradeTable')(THREE);
const o=mk('grade.old.js'),n=mk('grade.new.js'),look={contrast:1.07,saturation:1.05,lift:0.01,tint:[1.02,1,0.97],split:0.8,gain:1.2};
const a=new Uint16Array(33**3*4),b=new Uint16Array(33**3*4);
for(let i=0;i<5;i++){let t=performance.now();for(const _ of o(look,a));const x=performance.now()-t;t=performance.now();for(const _ of n(look,b));console.log(x.toFixed(1),(performance.now()-t).toFixed(1));}
const H=THREE.DataUtils.fromHalfFloat;let m=0;for(let i=0;i<a.length;i++)m=Math.max(m,Math.abs(H(a[i])-H(b[i])));console.log("max diff of 255:",m*255);
