import {levels,parts,direction,overlap,footprint,WIDTH,HEIGHT,LIMIT,STEP} from "./core.js";

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const moving=(b,t)=>{
  switch(b.kind) {
    case "drone": case "raft": return {...b,x:b.x+2*Math.sin(t*1.8)};
    case "lift": return {...b,y:b.y+2*Math.sin(t*1.8)};
    case "saw": return {...b,x:b.x+Math.cos(t*3),y:b.y+Math.sin(t*3)};
    default: return b;
  }
};
export function field(room,t,spent=new Map()) {
  const solids=[...levels[room.level].terrain], effects=[], objects=[], rays=[];
  for(const [index,b] of room.blocks.entries()) {
    if(t>=(spent.get(index)??Infinity)) continue;
    const pos=moving(b,t), prev=moving(b,t-STEP);
    const p={...pos,index,dx:pos.x-prev.x,dy:pos.y-prev.y};
    const [dx,dy]=direction(b.r);
    objects.push(p);
    if(parts[b.kind].solid) {
      p.off=b.kind==="blink" && t%3>1.9;
      if(!p.off) solids.push(p);
      continue;
    }
    const ray=(length,offset=0,width=0.56)=>{
      const x=p.x+0.5+dx*(offset+length/2),y=p.y+0.5+dy*(offset+length/2);
      const w=dx?length:width,h=dy?length:width;
      const zone={...p,x:x-w/2,y:y-h/2,w,h};
      rays.push(zone);
      effects.push(zone);
    };
    switch(p.kind) {
      case "fan": ray(4,0,1); break;
      case "fire": if(t%2.5<1.35) ray(2.5); break;
      case "laser": if(t%3>1.5) ray(4,0,0.22); break;
      case "gun": ray(0.52,t%1.5*6); break;
      case "rain": {
        const drop={...p,x:p.x+0.22,y:p.y+t%2*7,w:0.56,h:0.56};
        effects.push(drop); rays.push(drop); break;
      }
      case "mine": case "pull": {
        const radius=p.kind==="mine"?1:3;
        effects.push({...p,x:p.x-radius,y:p.y-radius,w:1+radius*2,h:1+radius*2});
        break;
      }
      case "gate": effects.push(...footprint(p)); break;
      default: effects.push(p);
    }
  }
  return {solids,effects,objects,rays};
}

export function race(room) {
  return {room,t:0,spent:new Map(),field:field(room,0),runners:room.players.map((p,i)=>({
    ...p,lane:i,x:0.25,y:levels[room.level].start-1.25,w:0.77,h:1.25,
    vx:0,vy:0,ground:true,coyote:0.09,wall:0,lock:0,buffer:0,held:false,
    wing:false,shield:false,immune:0,gate:0,dash:0,stars:0,killer:null,time:null,done:false,
  }))};
}
function move(p,input,state) {
  const {solids,effects}=state.field, t=state.t;
  const dir=Number(!!input.right)-Number(!!input.left);
  if(input.tap || (input.jump && !p.held)) p.buffer=0.13;
  p.held=!!input.jump;
  if(p.buffer>0 && (p.coyote>0 || p.wall || p.wing)) {
    if(p.coyote<=0) {
      if(p.wall) { p.vx=-p.wall*9; p.lock=t+0.14; }
      else p.wing=false;
    }
    p.vy=-15.9;
    p.coyote=0;
    p.buffer=0;
    p.ground=false;
  }
  p.buffer-=STEP;
  p.coyote-=STEP;
  const surface=p.ground?p.surface:null;
  const speed=surface==="gum"?3:input.fast?11.2:8;
  const accel=surface==="ice"?6:p.ground?90:52;
  if(t>p.lock && t>p.dash) p.vx+=clamp(dir*speed-p.vx,-accel*STEP,accel*STEP);
  p.vy=Math.min(p.wall?5:21,p.vy+34*STEP);
  let dt=STEP;
  for(const e of effects) {
    if(!overlap(p,e) || state.spent.has(e.index)) continue;
    // Projectiles and area effects cannot hit runners waiting at the start.
    if(p.x+p.w<=6 || p.x>=26) continue;
    const [dx,dy]=direction(e.r);
    const x=p.x+p.w/2-e.x-e.w/2, y=p.y+p.h/2-e.y-e.h/2;
    if(parts[e.kind].hazard) {
      if(t<p.immune) continue;
      if(e.kind==="mine") state.spent.set(e.index,t);
      if(p.shield) { p.shield=false; p.immune=t+1.5; }
      else { p.done=true; p.killer=e.owner; return; }
    } else switch(e.kind) {
      case "star": p.stars++; state.spent.set(e.index,t); break;
      case "shield": case "wing": p[e.kind]=true; state.spent.set(e.index,t); break;
      case "slow": dt=STEP*0.42; break;
      case "fan": p.vx+=dx*110*STEP; p.vy+=dy*92*STEP; break;
      case "pull": p.vx-=x*32*STEP; p.vy-=y*28*STEP; break;
      case "dash": p.vx=dx*17; p.vy=dy*17; p.dash=t+0.25; break;
      case "ball": p.vx=Math.sign(x)*11; p.vy=y<=0?-18:12; p.lock=t+0.15; break;
      case "gate":
        if(t>=p.gate) {
          const sign=e.x===state.room.blocks[e.index].x && e.y===state.room.blocks[e.index].y?1:-1;
          p.x+=sign*4*dx; p.y+=sign*4*dy; p.gate=t+0.8;
        }
        break;
    }
  }
  const ride=solids.find(b=>p.ground && b.index!=null && b.index===p.ride);
  const sx=dt*(clamp(p.vx,-20,20)+(surface==="belt"?p.belt:0))+(ride?.dx||0);
  p.x=clamp(p.x+sx,0,WIDTH-p.w);
  p.wall=0;
  for(const b of solids) {
    if(b.kind==="cloud" || !overlap(p,b) || p.y+p.h<=b.y+0.025 || p.y>=b.y+b.h-0.025) continue;
    p.wall=p.x+p.w/2<b.x+b.w/2?1:-1;
    p.x=p.wall===1?b.x-p.w:b.x+b.w;
    p.vx=0;
  }
  const feet=p.y+p.h;
  p.y=Math.max(0,p.y+clamp(p.vy,-24,24)*dt+(ride?.dy||0));
  p.ground=false;
  p.ride=null;
  for(const b of solids) {
    if(!overlap(p,b)) continue;
    if(p.vy>=0 && feet<=b.y-(b.dy||0)+0.04) {
      p.y=b.y-p.h;
      p.surface=b.kind;
      p.ride=b.index??null;
      p.vy=b.kind==="spring"?-22:0;
      p.ground=b.kind!=="spring";
      p.coyote=p.ground?0.09:0;
      if(b.kind==="belt") p.belt=b.r===0?5:-5;
      if(b.kind==="crack" && !state.spent.has(b.index)) state.spent.set(b.index,t+0.55);
    } else if(b.kind!=="cloud" && p.vy<0) {
      p.y=b.y+b.h;
      p.vy=0;
    }
  }
  if(p.y>HEIGHT) p.done=true;
  if(p.x+p.w>=29 && p.y+p.h<=levels[state.room.level].goal+0.01) {
    p.time=t;
    p.done=true;
  }
}
// Input edges are consumed once, even when a short press ends between two frames.
export function tick(state,inputs) {
  state.t+=STEP;
  state.field=field(state.room,state.t,state.spent);
  for(const p of state.runners) {
    const input=inputs.get(p.id)||{};
    if(!p.done) {
      move(p,input,state);
      if(state.t>=LIMIT) p.done=true;
      if(p.done) p.ended=state.t;
    }
    input.tap=false;
  }
  return state.runners.every(p=>p.done);
}
export function results(state) {
  return state.runners.map(({id,time,killer,stars})=>({id,time,killer,stars}));
}
