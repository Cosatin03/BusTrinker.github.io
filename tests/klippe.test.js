import test from "node:test";
import assert from "node:assert/strict";
import {levels,parts,lobby,transition,shape,allowed,attach,snap,removal,blockId,LIMIT,STEP} from "../klippe/core.js";
import {race,tick,results,field,contact} from "../klippe/race.js";
import {Room,link} from "../klippe/network.js";
import {MemoryFirestore} from "./memory-firestore.js";

const join=name=>({type:"join",name,face:"1".repeat(256)});
const act=(room,id,type,extra={})=>transition(room,id,{type,stage:room.stage,...extra},()=>0);
const start={rounds:3,level:0};
function setup() {
  let room=lobby("tv");
  for(const name of ["A","B"]) room=transition(room,name,join(name));
  return act(room,"tv","start",start);
}

test("DB transactions limit the lobby to six phones and award exactly one copy",async()=>{
  const db=new MemoryFirestore();
  const screen=new Room(db,"ABC123","tv");
  const phones=Array.from({length:7},(_,i)=>new Room(db,"ABC123","P"+i));
  await screen.send({type:"create"});
  await assert.rejects(screen.send({type:"create"}));
  const joins=await Promise.allSettled(phones.map(p=>p.send(join(p.id))));
  assert.equal(joins.filter(r=>r.status==="fulfilled").length,6);
  const draft=await screen.send({type:"start",...start,stage:0});
  assert.equal(new Set(draft.players.map(p=>p.color)).size,6);
  const members=phones.filter(p=>draft.players.some(q=>q.id===p.id));
  const claims=await Promise.allSettled(members.map(p=>p.send({
    type:"pick",kind:draft.choices[0],stage:draft.stage,
  })));
  assert.equal(claims.filter(c=>c.status==="fulfilled").length,1);
  assert.ok(db.retries>0);
  const build=await screen.send({type:"timeout",stage:draft.stage});
  assert.equal(new Set(build.players.map(p=>p.pick)).size,6);
  const place={type:"place",x:14,y:5,r:0,stage:build.stage};
  const puts=await Promise.allSettled(members.map(p=>p.send(place)));
  assert.equal(puts.filter(c=>c.status==="fulfilled").length,1);
  assert.equal((await screen.resume()).blocks.length,1);
  await screen.send({type:"timeout",stage:build.stage});
  await assert.rejects(members[0].send(place));
  assert.equal((await members[1].resume()).phase,"race");
  await screen.send({type:"close",stage:build.stage+1});
  await assert.rejects(members[0].resume());
});

test("actions require membership, correct stage, a valid face and screen authority",()=>{
  const r=setup();
  assert.throws(()=>transition(lobby("tv"),"A",{...join("A"),face:"<svg>"}));
  assert.throws(()=>transition(r,"C",join("C")));
  assert.throws(()=>act(r,"C","pick",{kind:r.choices[0]}));
  assert.throws(()=>act(r,"A","timeout"));
  assert.throws(()=>act(r,"B","reset"));
  assert.throws(()=>act(r,"tv","next"));
  assert.throws(()=>act({...r,schemaVersion:2},"tv","reset"));
  const one=act(r,"A","pick",{kind:r.choices[0]});
  assert.throws(()=>act(one,"A","pick",{kind:r.choices[1]}));
  assert.throws(()=>act(one,"B","pick",{kind:r.choices[0]}));
  assert.equal(r.players[0].pick,null);
});

test("all 30 pieces, endpoints, clearances, rotation and removing placed pieces",()=>{
  const r=setup();
  assert.equal(Object.keys(parts).length,30);
  for(const k of Object.keys(parts)) {
    const p=shape(k,14,6);
    assert.equal(allowed(r,p),k!=="erase" && k!=="gum",k);
    assert.equal(allowed(r,shape(k,0,6)),false);
    assert.equal(allowed(r,shape(k,27,6)),false);
    const f=field({...r,blocks:[p]},2);
    assert.equal(f.objects[0].kind,k);
  }
  assert.equal(shape("plank",8,5,1).h,4);
  assert.equal(allowed(r,shape("gate",23,5)),false);
  assert.equal(allowed(r,shape("lift",10,10)),false);
  const b=act(act(r,"tv","timeout"),"A","place",{x:10,y:7,r:0});
  assert.throws(()=>act(b,"A","pass"));
  b.players[1].pick="erase";
  assert.equal(act(b,"B","place",{x:12,y:7,r:0}).blocks.length,0);
});

test("scores, previous builds, tied easy rounds, final and replay",()=>{
  let room=setup();
  for(let i=1;i<=3;i++) {
    room=act(room,"tv","timeout");
    if(i===1) room=act(room,"A","place",{x:10,y:7,r:0});
    room=act(room,"tv","timeout");
    assert.equal(room.blocks.length,1);
    const scores={results:[{id:"A",time:5,stars:1,killer:null},{id:"B",time:i===1?null:7,stars:0,killer:i===1?"A":null}]};
    assert.throws(()=>act(room,"A","finish",scores));
    room=act(room,"tv","finish",scores);
    assert.equal(room.players[0].score,7);
    assert.throws(()=>act(room,"tv","finish",scores));
    if(i<3) room=act(room,"A","next");
  }
  assert.equal(room.phase,"final");
  const fresh=act(room,"tv","reset");
  assert.equal(fresh.players[0].score,0);
  assert.equal(fresh.blocks.length,0);
  assert.equal(fresh.phase,"lobby");
});

test("all five base courses can be finished with normal jumps",()=>{
  assert.equal(levels.length,5);
  for(const [level,l] of levels.entries()) {
    const state=race({players:[{id:"A"}],blocks:[],level});
    const p=state.runners[0],keys={right:true},inputs=new Map([["A",keys]]);
    const route=l.terrain.filter(b=>b.y>0);
    let i=0;
    while(!p.done) {
      const b=route[i];
      keys.jump=p.ground && p.x>=b.x+b.w-1.25 && i<route.length-1;
      if(keys.jump) i++;
      tick(state,inputs);
    }
    assert.ok(results(state)[0].time>0,l.name);
  }
});

test("traps credit their owner, shields absorb one hit, stars are collected once",()=>{
  const state=race({...setup(),blocks:["shield","star","spike"].map((kind,i)=>({
    ...shape(kind,8+i,7),owner:"B",
  }))});
  const [a,b]=state.runners;
  assert.equal(a.x,b.x);
  for(const x of [8,9,10]) {
    a.x=x; a.y=7; tick(state,new Map());
  }
  assert.equal(a.stars,1);
  assert.equal(a.shield,false);
  assert.equal(a.done,false);
  b.x=9; b.y=7; tick(state,new Map());
  assert.equal(b.stars,0);
  a.immune=0;
  tick(state,new Map());
  assert.equal(a.killer,"B");
  state.t=LIMIT-STEP;
  assert.ok(tick(state,new Map()));
  assert.equal(b.time,null);
});

test("a short jump survives key release; wall jump reverses horizontal velocity",()=>{
  const state=race(setup()),p=state.runners[0];
  const keys={tap:true,jump:false},inputs=new Map([["A",keys]]);
  tick(state,inputs);
  assert.ok(p.vy<0);
  assert.equal(keys.tap,false);
  Object.assign(p,{wall:1,coyote:0,ground:false});
  keys.tap=true;
  tick(state,inputs);
  assert.ok(p.vx<0 && p.vy<0);
});

test("fallback input is isolated by room and delivered once despite repeated snapshots",async()=>{
  const db=new MemoryFirestore(),received=[],errors=[];
  const tv=new Room(db,"ROOM01","tv"),phone=new Room(db,"ROOM01","A");
  const display=link(tv,"A",p=>received.push(p),()=>{},e=>errors.push(e));
  const remote=link(phone,"A",null,()=>{},e=>errors.push(e));
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  await flush();
  remote.send({right:true,stage:3}); await flush();
  remote.send({right:false,stage:3}); await flush();
  await new Room(db,"ROOM02","other").send({type:"create"});
  await flush();
  assert.deepEqual(received.map(p=>p.right),[true,false]);
  display.close();remote.close();
  assert.equal(db.watchers.size,0);
  assert.deepEqual(errors,[]);
});

test("glue chains keep offsets, ownership and swept space on every drive",()=>{
  for(const kind of ["raft","lift","drone"]) {
    const base=shape(kind,13,6);
    const step=attach(shape("gum",13,5),base);
    const spike={...attach(shape("spike",13,4),step),owner:"B"};
    const r={...setup(),blocks:[base]};
    assert.ok(allowed(r,step));
    r.blocks.push(step);
    assert.ok(allowed(r,spike));
    r.blocks.push(spike);
    for(const t of [0,0.6,1.9,3.8]) {
      const [a,b,c]=field(structuredClone(r),t).objects;
      assert.equal(c.owner,"B");
      assert.ok(Math.abs(a.y-c.y-2)<1e-8 && a.x===c.x);
      assert.ok(Math.abs(a.dy-b.dy)<1e-8 && a.dx===b.dx);
    }
    assert.equal(allowed(r,shape("step",kind==="lift"?13:11,kind==="lift"?2:4)),false);
    assert.equal(allowed(r,attach(shape("box",8,3),base)),false);
    assert.equal(allowed(r,attach(shape("lift",13,7),base)),false);
    assert.equal(removal(r,shape("erase",13,5)).size,2);
    assert.equal(removal(r,shape("erase",13,6)).size,3);
  }
});

test("adhesive rejects changed or missing parents, conflicts and out-of-bounds paths",()=>{
  let r=act(setup(),"tv","timeout");
  r.players[0].pick="raft"; r.players[1].pick="gum";
  r=act(r,"A","place",{x:8,y:5,r:0});
  const base=r.blocks[0], candidate=snap(r,shape("gum",8,6));
  assert.equal(candidate.parent,blockId(base));
  assert.ok(!allowed(r,attach(shape("spike",7,4),base)));
  assert.ok(!allowed(r,attach(shape("step",11,4),base)));
  assert.throws(()=>act({...r,blocks:[]},"B","place",candidate));
  assert.throws(()=>act({...r,blocks:[base,shape("step",10,6)]},"B","place",candidate));
  r=act(r,"B","place",candidate);
  assert.equal(r.blocks[1].owner,"B");
  assert.equal(r.blocks[1].motor,"raft");
  assert.equal(r.phase,"race");
});

test("tooth edges rotate with the strip and round traps leave corners clear",()=>{
  const probe=(x,y)=>({x:x-.01,y:y-.01,w:.02,h:.02});
  for(let r=0;r<4;r++) {
    const b=shape("spike",10,7,r);
    const at=(u,v)=>probe(b.x+b.w/2+u*Math.cos(r*Math.PI/2)-v*Math.sin(r*Math.PI/2),
      b.y+b.h/2+u*Math.sin(r*Math.PI/2)+v*Math.cos(r*Math.PI/2));
    assert.equal(contact(at(-.75,-.38),b),true);
    assert.equal(contact(at(-.5,-.38),b),false);
    assert.equal(contact(at(-.5,.43),b),true);
  }
  assert.equal(contact(probe(10.03,7.03),shape("saw",10,7)),false);
  assert.equal(contact(probe(10.5,7.5),shape("saw",10,7)),true);
});

test("beams stop at solids, shots leave moving barrels, attached portals work both ways",()=>{
  const base=shape("lift",12,5);
  const room={...setup(),blocks:[base,attach(shape("gun",14,5),base)]};
  const f=field(room,0.5);
  assert.ok(f.objects[1].y>6);
  assert.equal(f.rays[0].y,5.24);
  room.blocks=[shape("laser",10,5),shape("step",13,5)];
  const ray=field(room,2).rays[0];
  assert.equal(ray.x+ray.w,13);
  room.blocks=[base,attach(shape("gate",14,5),base)];
  const state=race(room);
  const p=state.runners[0];
  state.t=0.5;
  Object.assign(p,{x:14,y:6.5});
  tick(state,new Map());
  assert.equal(p.x,18);
  p.gate=0;
  tick(state,new Map());
  assert.equal(p.x,14);
});

test("riders on attached solids are carried by the drive",()=>{
  for(const kind of ["lift","raft"]) {
    const base=shape(kind,14,7);
    const state=race({...setup(),blocks:[base,attach(shape("step",14,6),base)]});
    const p=state.runners[0];
    Object.assign(p,{x:14.1,y:6-p.h,ride:1});
    for(let i=0;i<500;i++) {
      tick(state,new Map());
      const b=state.field.objects[1];
      assert.ok(Math.abs(p.y+p.h-b.y)<0.001 && Math.abs(p.x-b.x-0.1)<0.001);
    }
  }
});

test("a projectile stopped by a wall stays spent until the next shot",()=>{
  const state=race({...setup(),blocks:[shape("gun",10,7),shape("step",13,7)]});
  const empty=new Map();
  for(let i=0;i<120;i++) tick(state,empty);
  assert.equal(state.field.rays.length,0);
  for(let i=0;i<70;i++) tick(state,empty);
  assert.equal(state.field.rays.length,1);
  assert.ok(state.field.rays[0].x<13);
});

test("target mode continues after an easy round and finishes at the points threshold",()=>{
  let r=act(act(setup(),"tv","reset"),"tv","start",{level:0,rounds:0,target:5});
  for(const time of [4,null]) {
    assert.ok(r.choices.includes("gum"));
    r=act(act(r,"tv","timeout"),"tv","timeout");
    r=act(r,"tv","finish",{results:[{id:"A",time:3,stars:1},{id:"B",time,stars:0}]});
    if(time) {
      assert.equal(r.players[0].score,0);
      r=act(r,"tv","next");
    }
  }
  assert.equal(r.phase,"final");
});
test("black hole core kills and credits its owner, glue works on terrain",()=>{
  const r=setup();
  assert.ok(allowed(r,shape("gum",10,11)));
  const state=race({...r,blocks:[{...shape("pull",15,7),owner:"B"}]});
  Object.assign(state.runners[0],{x:15,y:7});
  tick(state,new Map());
  assert.equal(state.runners[0].killer,"B");
});

test("only the screen can choose the match settings and start",()=>{
  const r=transition(lobby("tv"),"A",join("A"));
  assert.throws(()=>act(r,"A","start",start));
  assert.equal(act(r,"tv","start",start).phase,"pick");
});

test("shots coexist beyond a firing interval and leave through the screen edge",()=>{
  for(const [kind,x,y,r,t] of [["gun",7,1,0,3.5],["gun",24,1,2,3.5],["rain",7,0,0,2.2]]) {
    const room={...setup(),blocks:[shape(kind,x,y,r)]};
    const state=race(room);
    while(state.t<t) tick(state,new Map());
    assert.ok(state.field.rays.some(b=>b.shotId==="shot:0:0"));
    assert.ok(state.field.rays.length>=2);
    while(state.t<t+1) tick(state,new Map());
    assert.ok(!state.field.rays.some(b=>b.shotId==="shot:0:0"));
  }
});

test("a shield consumes the projectile before it hits a second runner",()=>{
  const state=race({...setup(),blocks:[shape("gun",10,7)]});
  for(const p of state.runners) Object.assign(p,{x:11,y:7});
  state.runners[0].shield=true;
  tick(state,new Map());
  assert.equal(state.runners[0].shield,false);
  assert.equal(state.runners[1].done,false);
  assert.equal(state.field.rays.length,0);
});

test("crouch keeps feet planted, blocks sprint and jump, checks headroom",()=>{
  const state=race(setup()),p=state.runners[0],feet=p.y+p.h;
  const keys={crouch:true,right:true,fast:true,jump:true},inputs=new Map([[p.id,keys]]);
  p.vx=9;
  for(let i=0;i<30;i++) tick(state,inputs);
  assert.equal(p.x,0.25);
  assert.equal(p.h,0.8);
  assert.equal(p.y+p.h,feet);
  state.room.blocks.push(shape("step",0,feet-2));
  inputs.clear();
  tick(state,inputs);
  assert.ok(p.crouched);
  state.room.blocks=[];
  tick(state,inputs);
  assert.equal(p.h,1.25);
  assert.equal(p.y+p.h,feet);
});
test("crouching on ice preserves momentum but cannot accelerate",()=>{
  const state=race(setup()),p=state.runners[0];
  Object.assign(p,{surface:"ice",vx:5});
  tick(state,new Map([[p.id,{crouch:true,right:true}]]));
  assert.ok(p.vx>4.9 && p.vx<5 && p.x>0.25);
});
