import test from "node:test";
import assert from "node:assert/strict";
import {levels,parts,lobby,transition,shape,allowed,LIMIT,STEP} from "../klippe/core.js";
import {race,tick,results,field} from "../klippe/race.js";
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
    assert.equal(allowed(r,p),k!=="erase",k);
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
    assert.equal(room.players[0].score,7+2*(i-1));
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
