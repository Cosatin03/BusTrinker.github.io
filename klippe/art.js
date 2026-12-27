import {levels,colors,parts,footprint} from "./core.js";
import {field} from "./race.js";

export const ink="#19243b";
export const palette=["transparent",ink,"#fff8df","#ff695f","#ffce4d","#53dba5","#48baf3","#9272da","#ff99c8"];
export const blank="0".repeat(256);
export const smile=Array.from({length:256},(_,i)=>{
  const x=i%16,y=Math.floor(i/16);
  if(y>=5 && y<=7 && [4,5,10,11].includes(x)) return 1;
  if((y===10 && [5,10].includes(x)) || (y===11 && x>=6 && x<=9)) return 1;
  return y===9 && [3,4,11,12].includes(x)?3:0;
}).join("");
const tau=Math.PI*2;
function rect(c,x,y,w,h,fill,r=0,stroke=null,line=3) {
  c.beginPath(); c.roundRect(x,y,w,h,r);
  c.fillStyle=fill; c.fill();
  if(stroke) { c.strokeStyle=stroke; c.lineWidth=line; c.stroke(); }
}
function dot(c,x,y,r,color) {
  c.beginPath(); c.arc(x,y,r,0,tau); c.fillStyle=color; c.fill();
}
function poly(c,points,color) {
  c.beginPath();
  points.forEach(([x,y])=>c.lineTo(x,y));
  c.closePath(); c.fillStyle=color; c.fill();
}
function label(c,s,x,y,size,color=ink) {
  c.font="900 "+size+"px system-ui,sans-serif";
  c.textAlign="center"; c.textBaseline="middle";
  c.fillStyle=color; c.fillText(s,x,y);
}
export function face(c,data,size) {
  const scale=size/16;
  for(let i=0;i<256;i++) {
    if(data[i]==="0") continue;
    c.fillStyle=palette[data[i]];
    c.fillRect(i%16*scale,Math.floor(i/16)*scale,scale+0.2,scale+0.2);
  }
}
function runner(c,p,t,scale=1,offset=0) {
  c.save();
  c.translate(p.x*40+15,p.y*40+50);
  c.scale(scale,scale);
  const step=p.ground?Math.sin(17*t)*Math.min(5,Math.abs(p.vx)):5;
  if(p.shield || p.immune>t) dot(c,0,-28,39,"#ffffffaa");
  for(const s of [-1,1]) {
    rect(c,s*8-6,-10-Math.max(s*step,0),13,10,ink,5);
    rect(c,s*17-6,-17+s*step,12,10,p.color,6,ink);
  }
  rect(c,-13,-29,26,22,p.color,9,ink);
  c.rotate(p.vx*0.012);
  rect(c,-22,-57,44,40,p.color,13,ink);
  rect(c,-17,-53,34,32,"#fff5d9",10);
  c.translate(-16,-53);
  face(c,p.face,32);
  c.restore();
  if(p.name) {
    const x=Math.min(1200,Math.max(80,p.x*40+15)), y=Math.max(16,p.y*40-26-offset);
    rect(c,x-75,y-14,150,26,ink,10);
    label(c,p.name.slice(0,12),x,y,15,p.color);
  }
}
function background(c,l) {
  const gradient=c.createLinearGradient(0,0,0,640);
  gradient.addColorStop(0,l.sky); gradient.addColorStop(0.7,l.light); gradient.addColorStop(1,l.rock);
  rect(c,0,0,1280,720,gradient);
  for(const r of [169,138,109,88]) dot(c,858,193,r,r===88?"#fff7cb":"#fff7cb38");
  for(let i=0;i<65;i++) {
    const x=i*277%1280,y=i*i*67%380;
    if(i%5===0) label(c,"✦",x,y,15,"#fffad7");
    else dot(c,x,y,1+i%3,"#fffad791");
  }
  for(const [x,y] of [[121,210],[388,126],[1000,253],[688,292]]) {
    for(let i=0;i<4;i++) rect(c,x+i*27,y-i%3*12,105-i*10,13,"#fff7df73",8);
  }
  for(let i=0;i<3;i++) {
    c.globalAlpha=0.17+i*0.19;
    const points=[[0,720]];
    for(let j=0;j<=32;j++) {
      const x=j*40, y=438+105*i+80*Math.sin(j/3+i*8)+22*Math.sin(34*j);
      points.push([x,y]);
      if(i) for(let k=0;k<4;k++) {
        const a=x+k*10,b=y+30*Math.sin(k)-10;
        poly(c,[[a-20,y+65],[a,b-50],[a+20,y+65]],l.rock);
      }
    }
    poly(c,[...points,[1280,720]],l.rock);
  }
  c.globalAlpha=1;
  for(const b of l.terrain) {
    const x=b.x*40,y=b.y*40,w=b.w*40,h=b.h*40;
    rect(c,x+2,y+2,w-4,h-4,ink,14,ink);
    for(let j=0;j<b.w;j++) {
      const a=x+40*j;
      rect(c,a+4,y+12,32,h-19-j%2*8,l.rock,9);
      rect(c,a+4,y+33,32,h-40-j%2*6,"#151e40a3",7);
      dot(c,a+14,y+26,4,"#ffffff50");
      rect(c,a,y+2,40,18,"#40aa89",8);
      rect(c,a,y,40,11,"#abed98",6);
      if(j%2 && b.h>1) {
        for(let k=0;k<4;k++) dot(c,a+26+Math.sin(k*2)*4,y+19+k*10,7,"#47bd89");
      }
    }
  }
  const y=l.goal*40;
  rect(c,1160,y-135,7,135,ink,3);
  dot(c,1163,y-136,8,"#ffd254");
  poly(c,[[1167,y-129],[1240,y-109],[1167,y-86]],"#ef5257");
  label(c,"★",1186,y-107,24,"white");
  label(c,"ZIEL",1160,y+43,21,"white");
  label(c,"START  →",114,l.start*40+43,21,"white");
}
const glyphs={
  plank:"≡",box:"×",step:"▪",ice:"❄",gum:"●",belt:"❯❯",spring:"⇈",crack:"ϟ",raft:"↔",lift:"↕",cloud:"☁",blink:"◌",
  spike:"▲",saw:"✹",fire:"♨",laser:"⊶",gun:"➤",mine:"✸",rain:"⋮",drone:"◉",fan:"➟",pull:"◎",dash:"➠",
  wing:"⇧",shield:"◇",star:"★",gate:"◍",ball:"●",slow:"◷",erase:"✕",
};
export function tile(c,b,t=0) {
  const part=parts[b.kind], w=b.w*40,h=b.h*40;
  c.save();
  c.translate(b.x*40+w/2,b.y*40+h/2);
  if(b.off) c.globalAlpha=0.28;
  const color=part.hazard?"#ff655d":part.solid?"#ffc556":"#91e5ff";
  rect(c,-w/2+1,-h/2+1,w-2,h-2,ink,9);
  rect(c,-w/2+3,-h/2+3,w-6,h-10,color,6);
  rect(c,-w/2+6,-h/2+4,w-12,4,"#ffffff85",2);
  c.rotate(b.kind==="saw"?t*5:b.r*Math.PI/2);
  if(b.kind==="spike") {
    for(let i=-27;i<=27;i+=18) poly(c,[[i-8,9],[i,-12],[i+8,9]],ink);
  } else if(["star","saw","mine"].includes(b.kind)) {
    const n=b.kind==="star"?10:24;
    poly(c,Array.from({length:n},(_,i)=>{
      const r=i%2?7:15, a=i*tau/n;
      return [r*Math.sin(a),-2-r*Math.cos(a)];
    }),ink);
    if(b.kind!=="star") dot(c,0,-2,4,color);
  } else if(b.kind==="spring") {
    c.beginPath();
    for(const [x,y] of [[-16,9],[13,5],[-13,0],[13,-5],[-16,-9]]) c.lineTo(x,y);
    c.lineWidth=3; c.strokeStyle=ink; c.stroke();
    rect(c,-29,-13,58,5,ink,2);
  } else {
    label(c,glyphs[b.kind],0,-1,25);
    if(["fire","laser","gate"].includes(b.kind)) label(c,"▸",13,-1,12);
  }
  c.restore();
}
export function icon(kind) {
  const el=document.createElement("canvas");
  el.width=96; el.height=64;
  const c=el.getContext("2d"),p=parts[kind],s=Math.min(2.4/p.w,1.6/p.h);
  c.scale(s,s);
  tile(c,{...p,x:(2.4/s-p.w)/2,y:(1.6/s-p.h)/2,r:0});
  return el;
}
const backgrounds=new Map();
export function paint(canvas,room,{state,ghost,grid=false,valid=true,cover=false}={}) {
  const c=canvas.getContext("2d"),l=levels[room.level],t=state?.t||0;
  if(!backgrounds.has(l)) {
    const bg=document.createElement("canvas");
    bg.width=1280; bg.height=720;
    background(bg.getContext("2d"),l);
    backgrounds.set(l,bg);
  }
  c.setTransform(canvas.width/1280,0,0,canvas.height/720,0,0);
  c.drawImage(backgrounds.get(l),0,0);
  if(grid) {
    for(let i=6;i<=26;i++) rect(c,i*40,0,2,720,"#19243b42");
    for(let i=0;i<18;i++) rect(c,240,i*40,800,2,"#19243b42");
  }
  const f=state?.field||field(room,0);
  for(const b of f.rays) {
    rect(c,b.x*40,b.y*40,b.w*40,b.h*40,b.kind==="fan"?"#ffffff99":"#f33851",6);
  }
  for(const b of f.objects) {
    if(b.kind==="gate" || (grid && ["lift","raft","drone","saw"].includes(b.kind))) {
      for(const a of footprint(b)) rect(c,a.x*40,a.y*40,a.w*40,a.h*40,"#ffffff44",9,ink,2);
      if(b.kind==="gate") tile(c,footprint(b)[1]);
    }
    tile(c,b,t);
  }
  if(ghost) {
    c.globalAlpha=0.8;
    tile(c,ghost);
    c.globalAlpha=1;
    for(const a of footprint(ghost)) rect(c,a.x*40,a.y*40,a.w*40,a.h*40,"#ffffff22",6,valid?"white":"#eb1c44",6);
  }
  if(cover) {
    for(const [i,x,y,v] of [[0,8,8,10],[1,14,6,-9],[2,21,5,7]]) {
      runner(c,{x,y,vx:v,color:colors[i],face:smile},0,2.1);
    }
  } else {
    const players=state?.runners||room.players.map((p,i)=>({...p,x:.25+i*.88,y:l.start-1.25,vx:0,ground:true,name:""}));
    const labels=[];
    for(const p of players) {
      if(!p.done) {
        // Spread the avatars out for the countdown. Everyone starts at the same x.
        const x=p.x+(p.lane||0)*0.88*Math.max(0,1-t*2.5);
        const y=p.y*40-26;
        let offset=0;
        while(labels.some(l=>Math.abs(l.x-x)<4 && Math.abs(l.y-y+offset)<28)) offset+=28;
        labels.push({x,y:y-offset});
        runner(c,{...p,x},t,1,offset);
      }
      else if(t-p.ended<0.7) {
        const age=t-p.ended;
        for(let i=0;i<10;i++) {
          const r=age*110, a=tau*i/10;
          dot(c,p.x*40+15+r*Math.cos(a),Math.min(685,p.y*40)+r*Math.sin(a),7-age*9,p.color);
        }
      }
    }
  }
}
export function cover(canvas,level=0) {
  paint(canvas,{level,blocks:[
    {kind:"spring",x:7,y:12,w:2,h:1,r:0},
    {kind:"spike",x:14,y:11,w:2,h:1,r:0},
    {kind:"star",x:18,y:5,w:1,h:1,r:0},
    {kind:"plank",x:22,y:9,w:4,h:1,r:0},
  ]},{cover:true});
}
