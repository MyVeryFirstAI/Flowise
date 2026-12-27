globalThis.window??={};globalThis.document??={createElement:()=>({getContext:()=>null}),addEventListener(){}};
const m=await import('REPO/games/glutpfad/src/story/chapters/ch01.js');const c=m.default??Object.values(m)[0];
(c.script??c.ch01.script).forEach((d,i)=>{if(d.lines||d.do==='boss')console.log(i,d.do,JSON.stringify(d.at??''),(d.lines??d.intro??[]).map(l=>`\n    ${l.who}: ${typeof l.text==='string'?l.text:l.text?.human}`).join(''));else if(['milo','npc','goto','thing','teleport','spawn'].includes(d.do))console.log(i,JSON.stringify(d).slice(0,170))});
