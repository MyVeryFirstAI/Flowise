// node scene.mjs jobs.json outdir : {name, beat, hero, obj, dist, t:[...], cam:{a,d,h,look}, js, size}
import fs from 'node:fs';
import { openPilot } from 'REPO/games/glutpfad/pilot/tools/lib.mjs';
const jobs=JSON.parse(fs.readFileSync(process.argv[2])),out=process.argv[3];fs.mkdirSync(out,{recursive:true});
const path={normalize:x=>x},OVER='SCRATCH/k1/regie/overlay/';const [w,h]=[440,300];const q=process.env.Q??'high';
const CLK=`(()=>{const o=performance.now.bind(performance);let add=0,V=null;window.CLK={real:()=>o(),hold(){if(V===null)V=o()+add;},go(ms){V+=ms;},free(){if(V!==null){add=V-o();V=null;}}};performance.now=()=>V===null?o()+add:V;})()`;
const s=await openPilot({file:'kapitel1.html',viewport:{width:w,height:h},mobile:false,route:async(ctx)=>{  await ctx.route(/\/pilot\/(src|assets)\/[^?]*/,async(r)=>{const p=new URL(r.request().url()).pathname.replace(/^\/pilot\//,'');const f=OVER+p;if(fs.existsSync(f)){const body=fs.readFileSync(f);await r.fulfill({status:200,body,headers:{'content-type':p.endsWith('.js')?'text/javascript':p.endsWith('.json')?'application/json':'application/octet-stream','content-length':String(body.length),'cache-control':'no-store'}});}else await r.continue();});},timeout:240000,query:{quality:q,hero:jobs[0].hero??'human',beat:jobs[0].beat}});
const p=s.page;await p.evaluate(CLK);await p.addStyleTag({content:'#ui,#pilot{opacity:0!important}'});
try{ let first=true;
 for(const j of jobs){
  const info=await p.evaluate(async([j,first])=>{CLK.free();const P=window.__pilot,G=P.G;if(!first)await P.jump(j.beat,j.hero??'human');G.game.manual=true;await P.everybody(60000);await P.step(1/30,10);
    CLK.hold();window.S={P,G,THREE:P.THREE,shot(cam,at){const c=G.camera,a=cam.a+(cam.world?0:G.player.yaw);c.position.set(at.x+Math.sin(a)*cam.d,at.y+(cam.h??1.5),at.z+Math.cos(a)*cam.d);c.lookAt(at.x,at.y+(cam.look??1),at.z);c.fov=cam.fov??40;c.updateProjectionMatrix();c.updateMatrixWorld();}};
    if(!S.G.cam.__o){S.G.cam.__o=G.cam.update.bind(G.cam);}
    if(j.obj){const o=G.level.objects[j.obj]??G.level.objects.get?.(j.obj);const op=o.position??o.pos??o.group.position,yaw=o.def?.rot??o.rot??0;S.o=o;const H=G.player;const a=j.side??yaw;H.pos.set(op.x+Math.sin(a)*(j.dist??1.3),0,op.z+Math.cos(a)*(j.dist??1.3));H.pos.y=G.level.heightAt(H.pos.x,H.pos.z);H.yaw=Math.atan2(op.x-H.pos.x,op.z-H.pos.z);H._syncVisual?.();
      if(G.halfling&&j.milo){const m=G.halfling;m.setMode?.('stay');m.pos.set(H.pos.x+j.milo[0],0,H.pos.z+j.milo[1]);m.pos.y=G.level.heightAt(m.pos.x,m.pos.z);}
      G.skipDialogue?.();G.ui.skip?.();P.skip();for(let i=0;i<20;i++){CLK.go(33);await P.step(1/30,1);P.follow();}}
    if(j.js)await (new Function('S','return (async()=>{'+j.js+'})()'))(S);
    return {state:G.state,beat:G.script.beatIndex,obj:S.o&&{k:Object.keys(S.o).slice(0,30),pos:S.o.position??S.o.pos,r:S.o.interactRadius},hero:[G.player.pos.x,G.player.pos.y,G.player.pos.z],target:G.player.interactTarget?.id};
  },[j,first]);first=false;console.log(j.name,JSON.stringify(info));
  let T=0,k=0;for(const t of j.t){const n=Math.round((t-T)*60);T=t;
    const st=await p.evaluate(async([n,cam,go])=>{const{P,G}=S;if(go){if(go===true){G.player._begin?.('interact',.45,'interact','interact');if(S.o)S.o.onInteract?.(G.player);G.events.emit('player:interact',{object:S.o});}}
      for(let i=0;i<n;i++){CLK.go(1000/60);await P.step(1/60,1);const q0=CLK.real();P.follow();(S.cost??=[]).push(CLK.real()-q0);}const at=cam.on==='milo'?G.halfling.pos:G.player.pos;if(cam.d)S.shot(cam,at);await P.draw(1);return G.state+' '+(G.script.beatIndex??'')+' '+G.actors.filter(a=>a.visual?.real).map(a=>a.npcId??a.typeId??a.classId??'?').join(',').slice(0,90)+(cam.log?' LOG '+JSON.stringify((new Function('S','return '+cam.log))(S)):'')+' follow ms mean '+(S.cost.reduce((a,b)=>a+b,0)/S.cost.length).toFixed(2)+' max '+Math.max(...S.cost).toFixed(1)+' asleep '+G.actors.filter(a=>a.visual?.real?.asleep).length;},[Math.max(1,n),j.cam,k===0&&!j.quiet]);
    console.log('  ',t,st);await p.screenshot({path:`${out}/${j.name}-${k++}.png`});}
 }
 console.log([...new Set(s.errors)].slice(0,5).join('\n'));
}finally{await s.close();}
