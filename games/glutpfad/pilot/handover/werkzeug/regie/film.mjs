// node film.mjs --out dir --hero human --quality high --size 640x296 --strip n --t s,s  jobs...   job: beat.shot | beat.line for boxes; b.* all
import fs from 'node:fs'; import path from 'node:path';
import { openPilot, parseArgs } from 'REPO/games/glutpfad/pilot/tools/lib.mjs';
const args=parseArgs(), out=args.out; fs.mkdirSync(out,{recursive:true});
const [w,h]=(args.size??'640x296').split('x').map(Number), OVER='SCRATCH/k1/regie/overlay/';
const jobsIn=String(args.jobs??'').split(',').filter(Boolean);
const T0=Date.now(), el=()=>((Date.now()-T0)/1000).toFixed(0);
const s=await openPilot({file:'kapitel1.html',viewport:{width:w,height:h},mobile:true,dpr:Number(args.dpr??1),timeout:240000,query:{quality:args.quality??'high',hero:args.hero??'human',beat:Number(jobsIn[0]?.split('.')[0]??5)>5?args.first??5:5},
 route:async(ctx)=>{ if(args.repo)return; await ctx.route(/\/pilot\/(src|assets)\/[^?]*/,async(r)=>{const p=new URL(r.request().url()).pathname.replace(/^\/pilot\//,'');const f=OVER+p;if(fs.existsSync(f)){const body=fs.readFileSync(f);await r.fulfill({status:200,body,headers:{'content-type':p.endsWith('.js')?'text/javascript':p.endsWith('.json')?'application/json':'application/octet-stream','content-length':String(body.length),'cache-control':'no-store'}});}else await r.continue();});}});
const CLK=`(()=>{const o=performance.now.bind(performance);let add=0,V=null;window.CLK={real:()=>o(),hold(){if(V===null)V=o()+add;},go(ms){V+=ms;},free(){if(V!==null){add=V-o();V=null;}}};performance.now=()=>V===null?o()+add:V;})()`;
const p=s.page; console.log('open',el()); await p.evaluate(CLK);
if(args.nohud) await p.addStyleTag({content:'#ui,#pilot{opacity:0!important}'});
await p.addStyleTag({content:'*{transition-duration:0s!important}'});
if(args.eval) await p.evaluate(args.eval);
await p.evaluate(()=>{
 const P=window.__pilot,G=P.G; window.F={cur:null,
  setup(n){const list=F.list,stage=new Set(['milo','npc','teleport','object','cutscene','fade','wait','sfx','music','env','weather','title','thing','npcMove','ember']);let k=n;while(k>0&&stage.has(list[k-1].do))k--;return k;},
  async run(n,i,t){ // cutscene or box
   const list=F.list,def=list[n]; P.pilot.frozen=false;G.game.manual=true;
   const box=def.do!=='cutscene', bark=def.mode==='bark';
   const at=()=>G.script.beatIndex===n;
   const cur=()=>{const b=G.script.main?.cur;return b?.type==='cutscene'&&at()?b:null;};
   const c=F.cur, b0=box?null:cur();
   if(box? !(c&&c.n===n&&G.state==='dialogue'&&(c.i<i||(c.i===i&&c.t<=t))) : (!b0||b0.i>i||(b0.i===i&&b0.t>t+1e-3))){ P.skip(); G.ui.skipDialogue?.(); P.skip(); await P.jump(n===84?80:F.setup(n)); G.game.manual=true; F.cur={n,i:0,t:0};
     if(n===84){ for(let q=0;q<20;q++){G.game.frame(1/30,false);P.follow();} const o=G.level.objects.dorffeuer,H=G.player,m=G.halfling,ox=o.x??o.pos.x,oz=o.z??o.pos.z,a=F.liftSide??5.2;
      H.pos.set(ox+Math.sin(a)*4.1,0,oz+Math.cos(a)*4.1);H.pos.y=G.level.heightAt(H.pos.x,H.pos.z);H.yaw=Math.atan2(ox-H.pos.x,oz-H.pos.z);m.setMode?.('stay');m.pos.set(H.pos.x+2.1,0,H.pos.z+1.6);m.pos.y=G.level.heightAt(m.pos.x,m.pos.z);if(m.hold){m.hold.x=m.pos.x;m.hold.z=m.pos.z;}m.setMode?.('stay');if(m.path)m.path=null;
      for(let q=0;q<12;q++){G.game.frame(1/30,false);P.follow();} o.onInteract?.(H);G.events.emit('player:interact',{object:o}); } }
   F.cur??={i:0,t:0}; F.cur.n=n; const h=1/30; CLK.hold();
   for(let k=0;k<9000;k++){
    if(box){ if(at()&&G.state==='dialogue'){ if(F.cur.i===i&&F.cur.t>=t)break; if(F.cur.i<i){F.cur.i++;F.cur.t=0;G.ui.advanceDialogue?.(true);const D=F.D;D.click();} F.cur.t+=h; } else if(bark&&at()){ if(F.cur.t>=t)break;F.cur.t+=h;} }
    else {const b=cur(); if(b&&(b.i>i||(b.i===i&&b.t>=t)))break;}
    if(G.script.beatIndex>n){CLK.free();return 'past '+G.script.beatIndex;}
    if(G.script.beatIndex<n&&k>200&&k%30===0&&F.list[G.script.beatIndex]?.do==='goto'){const d=F.list[G.script.beatIndex];const q=Array.isArray(d.to)?{x:d.to[0],z:d.to[1]}:G.level.pos(d.to);G.game.teleportParty(q.x,q.z);}
    CLK.go(1000*h); G.game.frame(h,false); P.follow(); P.pilot.director.update?.(h,true); if(n===84)P.pilot.world.update?.(h,G.camera); if(k%10===9)await new Promise(r=>setTimeout(r));
   }
   CLK.free(); P.pilot.frozen=true; return G.state;
  }};
 F.D={click(){const d=document.querySelector('.gp-dlg');const now=performance.now.bind(performance);let q=now();performance.now=()=>q+=200;d.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));d.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));performance.now=now;}};
});
await p.evaluate(async()=>{const m=await import('/src/story/chapters/index.js');F.list=m.getChapter('ch01').script;});
if(args.js) console.log(JSON.stringify(await p.evaluate(args.js)));
try{
 const info=await p.evaluate(()=>F.list.map((b,i)=>({i,do:b.do,n:b.shots?.length??b.lines?.length,durs:b.shots?.map(x=>x.dur),mode:b.mode})));
 const jobs=[];for(const j of jobsIn){const[b,i]=j.split('.');const e=info[+b];const all=i===undefined||i==='*';for(let k=0;k<(e.n??1);k++)if(all||+i===k)jobs.push([e,k]);}
 for(const[e,k]of jobs){ const dur=e.durs?.[k]??Number(args.boxdur??3);
  const ts=args.t?String(args.t).split('/').map(Number):Array.from({length:Number(args.strip??1)},(_,q,)=>dur*(args.strip?(q+0.5)/Number(args.strip):0.5));
  let n=0;for(const t0 of ts){const t=Math.min(t0,dur-0.08);
   const st=await p.evaluate(([n,i,t])=>F.run(n,i,t),[e.i,k,Math.max(0.05,t)]);
   const extra=args.log?await p.evaluate(args.log):'';
   const d=await p.evaluate(()=>{const d=__pilot.draw(1);return d.calls+' '+Math.round(d.triangles/1e3)+'k';});
   const f=`${out}/${e.i}.${k}${ts.length>1?'-'+(n++):''}.png`;await p.screenshot({path:f,timeout:90000});
   console.log(el(),path.basename(f),st,d,extra?JSON.stringify(extra):'');}}

 if(args.cams){ const C=JSON.parse(fs.readFileSync(args.cams));
  for(const c of C){ if(c.at){const[b,i,t]=c.at;console.log(await p.evaluate(([n,i,t])=>F.run(n,i,t),[b,i,t]));}
   await p.evaluate((c)=>{const P=window.__pilot,G=P.G,D=P.pilot.director;D._u??=D.update;const g=(q)=>[q[0],G.level.heightAt(q[0],q[2])+q[1],q[2]];
     D.update=()=>{const k=G.camera;k.position.set(...g(c.from));k.up.set(0,1,0);k.lookAt(...g(c.look));k.fov=c.fov??40;k.updateProjectionMatrix();k.updateMatrixWorld();P.pilot.post.focus=null;};D.update();P.pilot.mood.cut();P.pilot.mood.update(0.1,G.camera);P.pilot.world.setMood({...(c.air??{})},0);P.pilot.post.cut();},c);
   const d=await p.evaluate(()=>{const d=__pilot.draw(3);return d.calls+' '+Math.round(d.triangles/1e3)+'k';});
   await p.evaluate(()=>{const D=__pilot.pilot.director;D.update=D._u;});
   await p.screenshot({path:`${out}/${c.name}.png`,timeout:90000});console.log(el(),c.name,d);}}
}catch(err){console.log('failed',err.message.slice(0,1500));}
const E=[...new Set(s.errors)].filter(e=>!/404/.test(e));if(E.length)console.log('errors:',E.slice(0,5).join('\n').slice(0,3000));
await s.close();process.exit(0);
