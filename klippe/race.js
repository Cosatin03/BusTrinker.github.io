import {levels,parts,blockId,direction,overlap,pieces,drive,WIDTH,HEIGHT,LIMIT,STEP} from "./core.js";

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function moving(b,t) {
  switch(drive(b) || b.kind) {
    case "drone": case "raft": return {...b,x:b.x+2*Math.sin(t*1.8)};
    case "lift": return {...b,y:b.y+2*Math.sin(t*1.8)};
    case "saw": return {...b,x:b.x+Math.cos(t*3),y:b.y+Math.sin(t*3)};
    default: return b;
  }
}

// Four teeth per strip. Transform the runner back into the unrotated strip,
// then compare its deepest point to the nearest sloping edge.
export const teeth=[0.25,0.75,1.25,1.75];
export function contact(p,e) {
  if(!overlap(p,e)) return false;
  const x=p.x+p.w/2-e.x-e.w/2, y=p.y+p.h/2-e.y-e.h/2;
  if(e.kind==="spike") {
    const [dx,dy]=direction(e.r);
    const u=1+x*dx+y*dy, v=0.5+y*dx-x*dy;
    const half=(e.r%2?p.h:p.w)/2;
    const depth=v+(e.r%2?p.w:p.h)/2;
    return depth>0.85 || teeth.some(center=>Math.abs(center-u)<half+depth*0.25/0.85);
  }
  if(["saw","ball","slow","mine","pull","star","gun","rain","drone","gate","shield","wing"].includes(e.kind)) {
    const d=Math.hypot(Math.max(0,Math.abs(x)-p.w/2),Math.max(0,Math.abs(y)-p.h/2));
    return d<e.w/2;
  }
  return true;
}

function reach(p,solids,range,width) {
  const [dx,dy]=direction(p.r);
  const x=p.x+0.5,y=p.y+0.5;
  let length=Math.min(range,dx>0?26-x:dx<0?x-6:dy>0?HEIGHT-y:y);
  for(const b of solids) {
    const gap=dx?Math.abs(y-b.y-b.h/2)-b.h/2:Math.abs(x-b.x-b.w/2)-b.w/2;
    if(gap>=width/2) continue;
    const dist=dx?(b.x+b.w/2-x)*dx-b.w/2:(b.y+b.h/2-y)*dy-b.h/2;
    if(dist>=0) length=Math.min(length,dist);
  }
  return length;
}

export function field(room,t,spent=new Map(),rest=false) {
  const solids=[...levels[room.level].terrain], effects=[], objects=[], rays=[];
  const used=new Set(room.blocks.map(b=>b.parent).filter(Boolean));
  for(const [index,b] of room.blocks.entries()) {
    if(t>=(spent.get(index)??Infinity)) continue;
    const pos=rest?b:moving(b,t), prev=rest?b:moving(b,t-STEP);
    const p={...pos,index,dx:pos.x-prev.x,dy:pos.y-prev.y};
    objects.push(p);
    if(parts[b.kind].solid) {
      p.bonded=b.kind==="gum" && used.has(blockId(b));
      p.off=b.kind==="blink" && t%3>1.9;
      p.cracking=spent.has(index);
      if(!p.off) solids.push(p);
    }
  }
  for(const p of objects) {
    if(parts[p.kind].solid) continue;
    const [dx,dy]=direction(p.r);
    function ray(range,width,active=true) {
      const length=reach(p,solids,range,width);
      if(length<=0) return;
      const x=p.x+0.5+dx*length/2,y=p.y+0.5+dy*length/2;
      const w=dx?length:width,h=dy?length:width;
      const zone={...p,x:x-w/2,y:y-h/2,w,h,active};
      rays.push(zone);
      if(active) effects.push(zone);
    }
    function shot(period,speed,right,down) {
      // Firing cadence and lifetime are independent. Multiple rounds may be in flight.
      const oldest=Math.max(0,Math.ceil((t-(right?WIDTH:HEIGHT)/speed)/period));
      for(let n=Math.floor(t/period);n>=oldest;n--) {
        const shotId="shot:"+p.index+":"+n;
        if(spent.has(shotId)) continue;
        const launch=n*period, distance=0.5+(t-launch)*speed;
        const source=moving(room.blocks[p.index],launch);
        const x=source.x+0.5+right*distance;
        const y=source.y+0.5+down*distance;
        const ball={...p,shotId,x:x-0.26,y:y-0.26,w:0.52,h:0.52};
        if(x<-.26 || x>WIDTH+.26 || y<-.26 || y>HEIGHT+.26) continue;
        if(solids.some(s=>contact(s,ball))) {
          spent.set(shotId,t);
          continue;
        }
        effects.push(ball);
        rays.push(ball);
      }
    }
    switch(p.kind) {
      case "fan": ray(4,1); break;
      case "fire": ray(2.5,0.56,t%2.5<1.35); break;
      case "laser": ray(4,0.18,t%3>1.5); break;
      case "gun": shot(1.5,6,dx,dy); break;
      case "rain": shot(2,7,0,1); break;
      case "mine": case "pull": {
        const radius=p.kind==="mine"?1:3;
        effects.push({...p,x:p.x-radius,y:p.y-radius,w:1+radius*2,h:1+radius*2});
        break;
      }
      case "gate": effects.push(...pieces(p)); break;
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
  // Keep the feet fixed and only stand when the space above is clear.
  if(input.crouch && p.ground && !p.crouched) {
    p.crouched=true;
    p.y+=p.h-0.8;
    p.h=0.8;
  } else if(p.crouched && !input.crouch) {
    const head={x:p.x,y:p.y+p.h-1.25,w:p.w,h:1.25-p.h};
    if(head.y>=0 && !solids.some(b=>b.kind!=="cloud" && overlap(head,b))) {
      p.crouched=false;
      p.y=head.y;
      p.h=1.25;
    }
  }
  const dir=p.crouched?0:Number(!!input.right)-Number(!!input.left);
  if(p.crouched && p.ground && p.surface!=="ice") p.vx=0;
  if(input.tap || (input.jump && !p.held)) p.buffer=0.13;
  if(p.crouched) p.buffer=0;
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
    if(!contact(p,e) || state.spent.has(e.index)) continue;
    // Projectiles and area effects cannot hit runners waiting at the start.
    if(p.x+p.w<=6 || p.x>=26) continue;
    const [dx,dy]=direction(e.r);
    const x=p.x+p.w/2-e.x-e.w/2, y=p.y+p.h/2-e.y-e.h/2;
    if(parts[e.kind].hazard) {
      if(e.shotId) {
        if(state.spent.has(e.shotId)) continue;
        state.spent.set(e.shotId,t);
        state.field.rays=state.field.rays.filter(ray=>ray!==e);
      }
      if(t<p.immune) continue;
      if(e.kind==="mine") state.spent.set(e.index,t);
      if(p.shield) { p.shield=false; p.immune=t+1.5; }
      else { p.done=true; p.killer=e.owner; return; }
    } else switch(e.kind) {
      case "star": p.stars++; state.spent.set(e.index,t); break;
      case "shield": case "wing": p[e.kind]=true; state.spent.set(e.index,t); break;
      case "slow": dt=STEP*0.42; break;
      case "fan": p.vx+=dx*110*STEP; p.vy+=dy*92*STEP; break;
      case "pull": {
        if(t<p.immune) break;
        const distance=Math.hypot(x,y);
        if(distance<0.92) {
          if(p.shield) { p.shield=false; p.immune=t+1.5; break; }
          p.done=true; p.killer=e.owner; return;
        }
        const force=Math.max(0,4-distance)*56*STEP/distance;
        p.vx-=x*force; p.vy-=y*force;
        break;
      }
      case "dash": p.vx=dx*17; p.vy=dy*17; p.dash=t+0.25; break;
      case "ball": p.vx=Math.sign(x)*11; p.vy=y<=0?-18:12; p.lock=t+0.15; break;
      case "gate":
        if(t>=p.gate) {
          const sign=e.exit?-1:1;
          p.x+=sign*4*dx; p.y+=sign*4*dy; p.gate=t+0.8;
        }
        break;
    }
  }
  const ride=solids.find(b=>p.ground && b.index!=null && b.index===p.ride);
  const sx=dt*(clamp(p.vx,-20,20)+(surface==="belt" && !p.crouched?p.belt:0))+(ride?.dx||0);
  p.x=clamp(p.x+sx,0,WIDTH-p.w);
  p.wall=0;
  for(const b of solids) {
    if(b.kind==="cloud" || !overlap(p,b) || p.y+p.h<=b.y-(b.dy||0)+0.001 || p.y>=b.y+b.h-(b.dy||0)-0.001) continue;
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
      p.surface=b.bonded?"step":b.kind;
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
