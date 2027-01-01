import {levels,colors,parts,footprint} from "./core.js";
import {tile,drawField,outline} from "./objects.js";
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
  c.translate(p.x*40+15,p.y*40+(p.h??1.25)*40);
  c.scale(scale,scale);
  const step=p.crouched?0:p.ground?Math.sin(17*t)*Math.min(5,Math.abs(p.vx)):5;
  if(p.shield || p.immune>t) dot(c,0,-28,39,"#ffffffaa");
  for(const s of [-1,1]) {
    rect(c,s*8-6,-10-Math.max(s*step,0),13,10,ink,5);
    rect(c,s*17-6,-17+s*step,12,10,p.color,6,ink);
  }
  rect(c,-13,p.crouched?-16:-29,26,p.crouched?10:22,p.color,9,ink);
  if(p.crouched) { c.translate(0,6); c.scale(.8,.68); }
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
  const theme=levels.indexOf(l);
  const beam=(x,y,u,v,col,w)=>{
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  };
  if(theme===0) {
    for(let i=0;i<3;i++) {
      c.beginPath(); c.ellipse(i*600,720,780,300-i*43,0,0,tau);
      c.fillStyle=["#badb79","#86bd67","#639d5e"][i];c.fill();
    }
    for(let i=0;i<20;i++) beam(610,520,i*110-500,720,"#fbdc7977",22);
    // Windmill and hedgerows behind the playable barn, hay bales and silo.
    poly(c,[[264,514],[312,277],[332,277],[376,514]],"#f9e2ae");
    for(let i=0;i<4;i++) {
      const a=i*Math.PI/2+.5;
      beam(322,292,322+106*Math.cos(a),292+106*Math.sin(a),"#ad6752",6);
      beam(322+38*Math.cos(a),292+38*Math.sin(a),322+106*Math.cos(a),292+106*Math.sin(a),"#fff5cf",21);
    }
    dot(c,322,292,12,"#aa5747");
    for(let i=0;i<40;i++) dot(c,i*34,630+Math.sin(i)*10,30,"#578354");
  } else if(theme===1) {
    rect(c,0,588,1280,132,"#22466d");
    for(let i=0;i<70;i++) rect(c,i*239%1280,600+i*41%118,42,3,"#a3ebff66");
    for(const x of [310,860]) {
      beam(x,545,x,126,"#583f66",28);
      beam(x-82,138,x+248,138,"#583f66",17);
      beam(x-75,138,x,65,"#583f66",6);beam(x,65,x+231,138,"#583f66",6);
      for(const d of [0,64]) beam(x+98+d,138,x+98+d,240,"#583f66",3);
    }
  } else if(theme===2) {
    for(let i=0;i<7;i++) {
      const x=i*218;
      poly(c,[[x-290,650],[x,140+i%3*74],[x+255,650]],"#6dabb3");
      const y=140+i%3*74;
      poly(c,[[x-49,y+80],[x,y],[x+47,y+80],[x+8,y+56],[x-8,y+76]],"#fffaeb");
    }
    for(let i=0;i<3;i++) rect(c,495+i*14,455,14,290,i%2?"#aefafa":"#70e1e6");
  } else if(theme===3) {
    rect(c,0,0,1280,720,"#251e36bc");
    for(let x=0;x<1280;x+=64) {
      poly(c,[[x,0],[x+34,75+x%91],[x+69,0]],"#3e283a");
      poly(c,[[x,720],[x+24,622-x%60],[x+69,720]],"#37273a");
    }
    for(const x of [150,574,883,1112]) {
      beam(x,0,x,193,"#38213a",6);
      for(const r of [86,52,30]) dot(c,x,193,r,"#ffab3828");
      rect(c,x-11,177,22,32,"#ffde72",5,ink);
    }
  } else {
    for(let i=0;i<32;i++) {
      const x=i*42, y=310+(i*79)%260;
      rect(c,x,y,40,720-y,"#24395bcc");
      for(let j=0;j<12;j++) rect(c,x+8,y+9+j*22,19,6,j%3?"#69dbd288":"#ffd579");
    }
    for(let i=0;i<4;i++) beam(0,i*60,1280,100+i*83,"#88ffda24",26);
  }
  for(const b of l.terrain) {
    const x=b.x*40,y=b.y*40,w=b.w*40,h=b.h*40;
    const frame=(fill)=>rect(c,x+2,y+2,w-4,h-4,fill,5,ink,4);
    if(theme===0) {
      if(h===40) {
        for(const a of [x+12,x+w-12]) beam(a,0,a,y,ink,4);
        frame("#ab6037");rect(c,x,y,w,10,"#ffc778",3,ink);
      } else if(b.x===10) {
        frame("#df912e");
        for(let j=0;j<h;j+=40) for(let i=0;i<w;i+=80) {
          rect(c,x+i+2,y+j+2,76,36,"#f6c94b",6,"#995128",3);
          for(const k of [14,58]) rect(c,x+i+k,y+j+3,6,34,"#ab6524");
        }
      } else if(b.x===18) {
        frame("#98b5ba");
        for(let j=25;j<h;j+=36) rect(c,x+4,y+j,w-8,5,"#5a747e");
        rect(c,x+20,y+4,18,h-8,"#ffffff55");
        rect(c,x,y,w,18,"#c44535",4,ink);
      } else {
        frame("#ac3b32");
        for(let i=12;i<w;i+=23) rect(c,x+i,y+4,5,h-10,"#842531");
        rect(c,x,y,w,18,"#fff2c8",3,ink);
        if(h>110) {
          const u=x+w/2;
          rect(c,u-53,y+72,106,120,"#77293a",2,"#fff6dc",6);
          for(const s of [-1,1]) beam(u-50*s,y+75,u+50*s,y+187,"#fff6dc",6);
        }
      }
    } else if(theme===1) {
      frame(["#cd5346","#357e93","#ce8339"][b.x%3]);
      for(let i=14;i<w-6;i+=18) rect(c,x+i,y+6,6,h-12,"#19243b55");
      for(let j=0;j<h;j+=80) {
        rect(c,x,y+j,w,9,ink);
        rect(c,x+6,y+j+13,30,12,"#fff6dc");
      }
    } else if(theme===2) {
      frame("#39536a");
      for(let j=10;j<h;j+=41) for(let i=0;i<w;i+=40)
        rect(c,x+i+4,y+j,32,Math.min(37,h-j),"#678391",6,ink,2);
      rect(c,x,y,w,14,"#dffbfa",6,ink);
    } else if(theme===3) {
      frame("#533140");
      for(let j=12;j<h-10;j+=35) for(let i=12;i<w;i+=39)
        poly(c,[[x+i,y+j],[x+i+8,y+j-6],[x+i+17,y+j+4],[x+i+6,y+j+9]],"#a85440");
      for(const a of [y,y+h-14]) rect(c,x,a,w,14,"#b67644",3,ink);
      for(let i=10;i<w;i+=40) dot(c,x+i,y+7,4,ink);
    } else {
      frame("#213556");
      for(let i=12;i<w-10;i+=28) for(let j=32;j<h-18;j+=29)
        rect(c,x+i,y+j,14,17,(i+j)%3?"#497099":"#fed677",2);
      rect(c,x,y,w,12,"#66f8ec",4,ink);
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
export function icon(kind) {
  const el=document.createElement("canvas");
  el.width=96; el.height=64;
  const c=el.getContext("2d"),p=parts[kind],s=Math.min(2.4/p.w,1.6/p.h);
  c.scale(s,s);
  tile(c,{...p,x:(2.4/s-p.w)/2,y:(1.6/s-p.h)/2,r:0});
  return el;
}
const backgrounds=new Map();
export function paint(canvas,room,{state,ghost,grid=false,valid=true,cover=false,selected=null}={}) {
  const c=canvas.getContext("2d"),l=levels[room.level],t=state?.t??0;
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
  const f=state?.field||field(room,t,new Map(),grid);
  drawField(c,room,f,t,grid,selected);
  if(ghost) {
    c.globalAlpha=0.8;
    tile(c,ghost);
    c.globalAlpha=1;
    for(const a of footprint(ghost)) outline(c,a,valid?"white":"#eb1c44");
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
