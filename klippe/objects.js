import {blockId,footprint,pieces} from "./core.js";
import {teeth} from "./race.js";

const ink="#15243c", pearl="#fff9de", metal="#9fb7cb", hot="#ff4f50", gold="#ffbe36";
const tau=2*Math.PI;
function finish(c,fill,stroke=ink,width=2.5) {
  if(fill) { c.fillStyle=fill; c.fill(); }
  if(stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(); }
}
function box(c,x,y,w,h,fill,r=3,stroke=ink,width=2.5) {
  c.beginPath(); c.roundRect(x,y,w,h,r); finish(c,fill,stroke,width);
}
function oval(c,x,y,rx,ry,fill,stroke=ink,width=2.5) {
  c.beginPath(); c.ellipse(x,y,rx,ry,0,0,tau); finish(c,fill,stroke,width);
}
function disc(c,x,y,r,fill,stroke=ink,width=2.5) {
  oval(c,x,y,r,r,fill,stroke,width);
}
function path(c,pts,fill,stroke=ink,width=2.5) {
  c.beginPath();
  for(const [x,y] of pts) c.lineTo(x,y);
  if(fill) c.closePath();
  finish(c,fill,stroke,width);
}
function line(c,pts,color=ink,width=2.5) {
  path(c,pts,null,color,width);
}
function bolt(c,x,y) {
  disc(c,x,y,3,metal,ink,1.5);
  line(c,[[x-1,y+1],[x+1,y-1]],pearl,1);
}
function stripe(c,x,y,w,color) {
  line(c,[[x,y],[x+w,y]],color,2);
}
function wood(c,w,h,crate) {
  box(c,-w/2+1,-h/2+1,w-2,h-2,"#a95831",4);
  const count=crate?4:Math.max(1,w/40);
  for(let i=0;i<count;i++) {
    const x=-w/2+i*w/count, y=-h/2;
    box(c,x+1,y+1,w/count-2,h-8,i%2?"#ef9b4a":"#ffc16b",3,ink,1.8);
    stripe(c,x+4,y+5,w/count-9,"#ffeabc");
    for(let n=0;n<3;n++) {
      const a=x+5+(i*3+n)%5, b=y+11+7*n;
      stripe(c,a,b,w/count-14,"#d6863e");
    }
  }
  if(crate) {
    for(const s of [-1,1]) {
      line(c,[[-31,31*s],[31,-31*s]],ink,13);
      line(c,[[-31,31*s],[31,-31*s]],"#f9b252",9);
    }
    for(const x of [-31,31]) for(const y of [-31,31]) bolt(c,x,y);
  } else for(const x of [-w/2+8,w/2-8]) bolt(c,x,-8);
}
function cloud(c,w,color) {
  c.save(); c.scale(w/100,1);
  c.beginPath(); c.moveTo(-34,17);
  c.bezierCurveTo(-55,16,-53,-9,-34,-8);
  c.bezierCurveTo(-30,-21,-19,-19,-13,-13);
  c.bezierCurveTo(-4,-24,14,-20,17,-10);
  c.bezierCurveTo(23,-17,34,-13,36,-6);
  c.bezierCurveTo(54,-6,51,17,34,17);
  c.closePath(); finish(c,color);
  line(c,[[-36,11],[33,11]],"#90cce4",5);
  c.restore();
}
function wheel(c,x,y,r,t) {
  c.save(); c.translate(x,y); c.rotate(t);
  disc(c,0,0,r,metal); disc(c,0,0,r*0.54,ink);
  line(c,[[0,-r+1],[0,-r/2]],pearl,3);
  c.restore();
}
function machine(c,kind,w,t) {
  const edge=w/2;
  box(c,2-edge,-18,w-4,33,"#385471",10);
  if(kind==="belt") {
    for(let x=14-edge;x<edge-8;x+=23) wheel(c,x,0,10,t*6);
    box(c,1-edge,-19,w-2,9,ink);
    for(let i=0;i<8;i++) {
      const x=-edge+4+((i*15+t*72)%(w-10));
      line(c,[[x,-17],[x+4,-14],[x,-12]],gold,2);
    }
  } else {
    box(c,1-edge,-19,w-2,11,"#55e4d7",4);
    stripe(c,6-edge,-16,w-12,pearl);
    for(const x of [13-edge,edge-13]) wheel(c,x,7,10,t*4);
    for(const d of [-1,1]) {
      c.save(); c.translate(0,4); c.rotate((kind==="raft"?0:Math.PI/2)+(d<0?Math.PI:0));
      line(c,[[3,-4],[8,0],[3,4]],gold,3);
      c.restore();
    }
  }
}
function hazard(c,b,t) {
  switch(b.kind) {
    case "spike":
      for(const tooth of teeth) {
        const x=tooth*40-40;
        path(c,[[x-10,15],[x,-19],[x+10,15]],pearl);
        path(c,[[x,12],[x,-14],[x+8,13]],"#94a5bf",null);
        path(c,[[x-3,-7],[x,-18],[x+3,-7]],hot,null);
      }
      box(c,-39,14,78,5,hot,1,ink,2);
      break;
    case "saw":
      c.rotate(t*7);
      path(c,Array.from({length:24},(_,i)=>{
        const a=i/24*tau, r=i%2?13:19;
        return [r*Math.cos(a),r*Math.sin(a)];
      }),pearl,ink,2);
      disc(c,0,0,11,metal,ink,1.5);
      disc(c,0,0,6,hot); bolt(c,0,0);
      break;
    case "mine":
      for(let i=0;i<8;i++) {
        c.rotate(tau/8); box(c,-2,-18,4,8,hot,1,ink,2);
      }
      disc(c,0,0,13,"#39405a");
      disc(c,0,0,5+Math.sin(t*9),hot,pearl,1.5);
      break;
    case "drone":
      for(const d of [-1,1]) {
        line(c,[[10*d,0],[12*d,-12]],ink,4);
        oval(c,12*d,-12,5+3*Math.cos(t*30),2,pearl,ink,2);
        line(c,[[6*d,9],[10*d,15],[14*d,15]],ink,3);
      }
      box(c,-16,-7,32,18,hot,8);
      box(c,-11,-4,22,10,ink,5);
      for(const d of [-1,1]) disc(c,5*d,1,2.5,gold,null);
      break;
    case "rain":
      c.save(); c.translate(0,-7); c.scale(1,0.6); cloud(c,38,"#596789"); c.restore();
      for(const x of [-10,0,10]) disc(c,x,x?8:14,3,"#b7eeff",ink,2);
      break;
    case "gun":
      box(c,-12,5,24,12,"#90513a");
      box(c,-12,-12,28,21,"#55698b",7);
      stripe(c,-4,-7,16,metal);
      box(c,11,-14,7,26,"#f46b51");
      wheel(c,-7,8,9,0);
      break;
    case "fire": case "laser":
      box(c,-18,-15,12,30,metal);
      box(c,-11,-11,19,22,"#394962",5);
      for(let x=-7;x<6;x+=5) line(c,[[x,-7],[x,7]],metal,2);
      if(b.kind==="laser") {
        oval(c,10,0,7,13,"#dc2651");
        oval(c,13,0,3,8,t%3>1.5?pearl:hot,null);
      } else {
        box(c,6,-14,7,28,gold);
        path(c,[[14,-6],[19,0],[14,6]],hot,ink,1.4);
      }
      break;
  }
}
function special(c,b,t) {
  switch(b.kind) {
    case "fan":
      box(c,-18,-12,9,24,metal);
      oval(c,-3,0,10,18,"#6bd9ed");
      for(let i=0;i<3;i++) {
        const a=t*10+i*tau/3;
        oval(c,-3+5*Math.cos(a),10*Math.sin(a),4,6,pearl,ink,1.5);
      }
      disc(c,-3,0,4,gold);
      for(const y of [-7,0,7]) stripe(c,9,y,y?6:10,ink);
      break;
    case "pull":
      c.rotate(-t*3);
      for(let i=0;i<3;i++) {
        c.rotate(tau/3);
        c.beginPath(); c.arc(6,0,11,0,Math.PI);
        finish(c,null,ink,7); finish(c,null,"#d5a5ff",3);
      }
      disc(c,0,0,27,"#00000b","#b48dff",4); oval(c,0,0,37,11,null,"#ffcf94",3); disc(c,0,0,19,"black",null);
      break;
    case "dash":
      for(let i=0;i<3;i++) {
        const x=-17+i*11;
        line(c,[[x,-12],[x+11,0],[x,12]],ink,9);
        line(c,[[x,-12],[x+11,0],[x,12]],i===Math.floor(t*6)%3?pearl:gold,4);
      }
      break;
    case "wing":
      for(const d of [-1,1]) {
        c.save(); c.scale(d,1); c.rotate(Math.sin(t*7)*0.18);
        path(c,[[0,8],[4,-7],[19,-14],[16,-4],[12,-2],[15,1],[9,6],[4,9]],pearl);
        c.restore();
      }
      disc(c,0,3,6,gold);
      break;
    case "shield":
      path(c,[[-16,-12],[0,-18],[16,-12],[14,6],[0,19],[-14,6]],"#47b1ed");
      path(c,[[0,-14],[12,-10],[10,4],[0,14]],"#2161b5",null);
      line(c,[[-7,-1],[-1,5],[8,-6]],pearl,4);
      break;
    case "star":
      c.rotate(0.13*Math.sin(t*5));
      path(c,Array.from({length:10},(_,i)=>{
        const r=i%2?10:19;
        return [r*Math.sin(i*tau/10),-r*Math.cos(i*tau/10)];
      }),gold);
      line(c,[[-8,-3],[-3,-5],[0,-11]],pearl,3);
      break;
    case "gate":
      oval(c,0,0,12,18,ink);
      oval(c,0,0,9,15,null,b.exit?"#ff99d6":"#5dfdea",4);
      disc(c,9*Math.cos(t*5),15*Math.sin(t*5),3,pearl,null);
      break;
    case "ball":
      disc(c,0,0,18,"#ec4691");
      disc(c,-4,-4,12,"#ff83ae",null);
      oval(c,-7,-9,5,3,pearl,null);
      break;
    case "slow":
      disc(c,0,0,38,"#7c65dc75","#6449ad",3);
      disc(c,0,0,21,"#e3e1ff");
      line(c,[[0,-14],[0,0],[10,6]],ink,3);
      disc(c,0,0,4,"#9461f4");
      oval(c,-17,-24,7,3,pearl,null);
      break;
    case "erase":
      c.rotate(-Math.PI/4);
      box(c,-18,-11,36,22,"#f07695");
      box(c,-14,-11,15,22,"#fbf5d9");
      stripe(c,4,-6,9,pearl);
      break;
  }
}

export function tile(c,b,t=0) {
  c.save();
  c.lineCap=c.lineJoin="round";
  c.translate((b.x+b.w/2)*40,(b.y+b.h/2)*40);
  c.rotate(b.r*Math.PI/2);
  if(b.off) c.globalAlpha*=0.28;
  switch(b.kind) {
    case "plank": wood(c,160,40); break;
    case "step": wood(c,40,40); break;
    case "box": wood(c,80,80,true); break;
    case "ice":
      path(c,[[-59,-19],[59,-19],[59,9],[50,18],[-52,18],[-59,10]],"#5fb7de");
      box(c,-58,-17,116,24,"#b6efff",5,null);
      for(const x of [-45,-36,12,37]) line(c,[[x,-13],[x-11,4]],pearl,4);
      stripe(c,-53,-15,106,"white");
      break;
    case "gum":
      if(b.bonded) { box(c,-39,-18,78,36,"#91d853",8); stripe(c,-30,-12,60,pearl); break; }
      box(c,-39,-18,78,35,"#c64e89",9);
      for(let x=-32;x<36;x+=16) oval(c,x,-6,8,12+4*Math.sin(x+t*2),"#ff85b4",ink,2);
      box(c,-38,-18,76,15,"#ff85b4",6,null);
      stripe(c,-31,-13,36,"#ffd1da");
      break;
    case "spring":
      box(c,-35,10,70,9,"#385471");
      for(const d of [-22,22]) {
        const coil=Array.from({length:6},(_,i)=>[d+(i%2?7:-7),-10+i*4]);
        line(c,coil,ink,6); line(c,coil,"#ffdc68",2.5);
      }
      box(c,-39,-19,78,10,"#35e3a8");
      stripe(c,-33,-16,66,pearl);
      break;
    case "belt": case "raft": case "lift": machine(c,b.kind,b.w*40,t); break;
    case "crack":
      box(c,-59,-19,118,37,b.cracking?hot:"#b78d74",5);
      stripe(c,-53,-13,106,"#fee2b9");
      for(const x of [-36,2,37]) {
        line(c,[[x,-18],[x-7,-3],[x+2,0],[x-4,17]],ink,b.cracking?5:3);
        line(c,[[x-5,-2],[x-13,1],[x-17,8]],ink,2);
      }
      break;
    case "cloud": cloud(c,120,pearl); break;
    case "blink":
      c.setLineDash([9,5]);
      box(c,-59,-18,118,36,"#b595fdaf",10);
      c.setLineDash([]);
      for(let x=-40;x<=40;x+=20) disc(c,x,0,4,x/20+2<t%3*2?ink:pearl);
      break;
    case "spike": case "saw": case "mine": case "drone": case "rain":
    case "gun": case "laser": case "fire": hazard(c,b,t); break;
    default: special(c,b,t);
  }
  c.restore();
}

function beam(c,b,t) {
  c.save(); c.lineCap=c.lineJoin="round";
  c.translate((b.x+b.w/2)*40,(b.y+b.h/2)*40);
  c.rotate(b.r*Math.PI/2);
  const half=(b.r%2?b.h:b.w)*20;
  if(b.kind==="rain" || b.kind==="gun") {
    disc(c,0,0,10,b.kind==="rain"?"#87e2ff":"#37405c");
    disc(c,-3,-4,3,pearl,null);
  } else if(!b.active) {
    c.setLineDash([5,7]);
    line(c,[[-half,0],[half,0]],"#a82444a8",2);
  } else if(b.kind==="laser") {
    line(c,[[-half,0],[half,0]],"#fd163f55",14);
    line(c,[[-half,0],[half,0]],"#ed1849",8);
    line(c,[[-half,0],[half,0]],pearl,3);
  } else if(b.kind==="fire") {
    const flame=[[0,-9],[0.44,-11],[0.37,-6],[0.8,-10],[0.7,-4],[1,0],[0.8,4],[0.89,10],[0.48,6],[0.56,11],[0,9]];
    for(const scale of [1,0.76,0.48]) {
      path(c,flame.map(([x,y])=>[x*half*2*scale-half,y*scale+Math.sin(17*t+y)*1.5]),
        scale===1?"#ff4029":scale>0.5?gold:pearl,scale===1?"#b63226":null,2);
    }
  } else {
    for(let i=0;i<5;i++) {
      const x=(t*105+i*47)%(2*half)-half, y=i*7-14;
      line(c,[[x,y],[Math.min(x+30,half),y]],"#22749477",5);
      line(c,[[x,y],[Math.min(x+30,half),y]],"#faffff",2);
    }
  }
  c.restore();
}

function joint(c,a,b) {
  const x=Math.max(a.x,b.x), y=Math.max(a.y,b.y);
  const w=Math.min(a.x+a.w,b.x+b.w)-x, h=Math.min(a.y+a.h,b.y+b.h)-y;
  c.save(); c.translate((x+w/2)*40,(y+h/2)*40);
  if(h>w) c.rotate(Math.PI/2);
  box(c,-12,-4,24,8,"#a3f739",4,ink,2);
  disc(c,5,4,4,"#a3f739",ink,1.5);
  stripe(c,-8,-1,9,pearl); c.restore();
}
export function outline(c,b,color,fill="#ffffff14") {
  box(c,b.x*40,b.y*40,b.w*40,b.h*40,fill,5,color,3);
}
export function drawField(c,room,f,t,grid,selected) {
  c.save(); c.lineCap=c.lineJoin="round";
  const parents=new Map();
  for(const p of f.objects) {
    const b=room.blocks[p.index];
    parents.set(blockId(b),p);
    if(grid) {
      c.setLineDash([8,6]);
      for(const a of footprint(b)) if(a.w>b.w || a.h>b.h) outline(c,a,"#1d334c88");
      c.setLineDash([]);
    }
    const x=(p.x+0.5)*40,y=(p.y+0.5)*40;
    if(p.kind==="mine" || p.kind==="pull") {
      c.setLineDash([4,7]);
      disc(c,x,y,p.kind==="mine"?60:140,null,p.kind==="mine"?"#b92c4499":"#4c1b9399",2);
      c.setLineDash([]);
    }
    if(!b.parent && p.kind==="saw" && !grid) {
      const a=(b.x+0.5)*40,d=(b.y+0.5)*40;
      line(c,[[a,d],[x,y]],ink,8); line(c,[[a,d],[x,y]],metal,4);
      disc(c,a,d,6,hot);
    }
  }
  for(const b of f.rays) beam(c,b,t);
  for(const p of f.objects) {
    for(const a of pieces(p)) {
      tile(c,a,t);
      if(selected?.has(blockId(room.blocks[p.index]))) outline(c,a,hot,"#fc204466");
    }
  }
  for(const p of f.objects) if(parents.has(p.parent)) joint(c,parents.get(p.parent),p);
  c.restore();
}
