// One unit is one build cell. Physics and room transitions need no DOM or SDK.
export const WIDTH = 32, HEIGHT = 18, STEP = 1 / 120, LIMIT = 40;
export const colors = ["#ff805e", "#51e2cd", "#ffda57", "#c5a1ff", "#91e375", "#ff92c7"];
export const levels = [
  ["Sonnenhof", "#62bfe6", "#fff3b6", "#907340", [[0,13,6,5],[10,12,4,6],[18,10,4,8],[8,4,3,1],[18,3,3,1],[22,3,3,1],[26,9,6,9]]],
  ["Containerhafen", "#433b83", "#ed91bc", "#483370", [[0,9,6,9],[9,12,5,6],[17,14,5,4],[24,11,2,7],[10,5,3,2],[16,5,3,2],[23,4,3,1],[26,8,6,10]]],
  ["Steilklippen", "#48bdb2", "#fcf4b9", "#207178", [[0,15,6,3],[9,12,3,6],[15,9,3,9],[21,6,2,12],[6,15,2,1],[12,11,1,1],[18,8,1,1],[26,4,6,14]]],
  ["Kupfermine", "#cb6553", "#ffcd76", "#943d48", [[0,8,6,10],[10,10,4,1],[9,0,4,3],[16,12,6,6],[17,0,3,5],[24,10,2,2],[12,15,3,1],[21,15,4,1],[26,12,6,6]]],
  ["Wolkenstadt", "#213872", "#78ebcf", "#283c71", [[0,12,6,6],[10,9,3,9],[16,12,5,1],[23,9,2,9],[8,14,2,1],[14,3,3,1],[19,4,3,1],[26,6,6,12]]],
].map(([name, sky, light, rock, cells]) => ({
  name, sky, light, rock, start: cells[0][1], goal: cells.at(-1)[1],
  terrain: cells.map(([x,y,w,h]) => ({x,y,w,h,kind:"land"})),
}));

// Clockwise quarter turns also determine launch and conveyor direction.
export const parts = Object.fromEntries([
  ["plank","Steg",4,1,"Vier Felder zum Überqueren",true],
  ["box","Kiste",2,2,"Ein fester Block"],
  ["step","Tritt",1,1,"Ein kleiner Vorsprung"],
  ["ice","Eis",3,1,"Bremst kaum"],
  ["gum","Kleber",2,1,"Auf Untergrund setzen. Bremst, bis etwas daran klebt"],
  ["belt","Förderband",3,1,"Schiebt nach rechts oder links",true],
  ["spring","Sprungfeder",2,1,"Katapultiert nach oben"],
  ["crack","Bröselsteg",3,1,"Zerbricht beim Betreten"],
  ["raft","Fähre",3,1,"Fährt seitlich hin und her"],
  ["lift","Aufzug",2,1,"Fährt auf und ab"],
  ["cloud","Wolke",3,1,"Von unten durchlässig"],
  ["blink","Geistersteg",3,1,"Verschwindet regelmäßig"],
  ["spike","Stacheln",2,1,"Jede Berührung ist tödlich",true],
  ["saw","Säge",1,1,"Kreist um einen festen Punkt"],
  ["fire","Flamme",1,1,"Speit Feuer in Intervallen",true],
  ["laser","Laser",1,1,"Pulsiert über vier Felder",true],
  ["gun","Kanone",1,1,"Feuert Kugeln ab",true],
  ["mine","Mine",1,1,"Explodiert bei Annäherung"],
  ["rain","Hagel",1,1,"Lässt Eiskugeln fallen"],
  ["drone","Drohne",1,1,"Patrouilliert horizontal"],
  ["fan","Gebläse",1,1,"Bläst über vier Felder",true],
  ["pull","Schwarzes Loch",1,1,"Saugt dich ein. Der Kern ist tödlich"],
  ["dash","Turbo",1,1,"Gibt einen kurzen Schub",true],
  ["wing","Flügel",1,1,"Erlaubt einen Luftsprung"],
  ["shield","Schutz",1,1,"Fängt einen Fallentreffer ab"],
  ["star","Stern",1,1,"Zählt im Ziel zwei Punkte"],
  ["gate","Portalpaar",1,1,"Versetzt dich vier Felder weit",true],
  ["ball","Gummiball",1,1,"Stößt dich ab"],
  ["slow","Zeitblase",2,2,"Verlangsamt die Bewegung"],
  ["erase","Radierer",1,1,"Entfernt ein gesetztes Bauteil"],
].map(([kind,name,w,h,hint,rotate],i) =>
  [kind,{kind,name,w,h,hint,rotate:!!rotate,solid:i<12,hazard:i>=12 && i<20}]));

export const overlap = (a,b) => a.x < b.x+b.w && b.x < a.x+a.w && a.y < b.y+b.h && b.y < a.y+a.h;
export const direction = r => [[1,0],[0,1],[-1,0],[0,-1]][r];
export function shape(kind,x,y,r=0) {
  const part = parts[kind], swap = kind !== "belt" && r%2;
  return {kind,x,y,r,w:swap?part.h:part.w,h:swap?part.w:part.h};
}
// The editor always uses rest positions. A glued assembly shares one translation,
// so its members only need to avoid one another in this coordinate system.
export const blockId = b => b.uid ?? [b.kind,b.x,b.y].join("/");
export const drive = b => b.motor || (["raft","lift","drone"].includes(b.kind) ? b.kind : null);
export const glueable = kind => !["erase","lift","raft","drone"].includes(kind);
export function anchors(room,kind) {
  return room.blocks.filter(b=>kind==="gum"
    ? b.kind!=="gum" && (drive(b) || parts[b.kind].solid)
    : b.kind==="gum");
}
export function attach(p,base) {
  return {...p,parent:blockId(base),root:base.root??blockId(base),motor:drive(base)};
}
export function pieces(p) {
  if(p.kind!=="gate") return [p];
  const [dx,dy]=direction(p.r);
  return [p,{...p,x:p.x+4*dx,y:p.y+4*dy,exit:true}];
}
export function footprint(p) {
  return pieces(p).map(b=>{
    switch(drive(p) || p.kind) {
      case "lift": return {...b,y:b.y-2,h:b.h+4};
      case "drone": case "raft": return {...b,x:b.x-2,w:b.w+4};
      case "saw": return {...b,x:b.x-1,y:b.y-1,w:3,h:3};
      default: return b;
    }
  });
}
function touches(a,b) {
  const x=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x);
  const y=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
  return (x===0 && y>0) || (y===0 && x>0);
}
export function removal(room,p) {
  const target=room.blocks.find(b=>pieces(b).some(o=>overlap(p,o)));
  const ids=new Set();
  if(target) {
    ids.add(blockId(target));
    // Parents are always added before their children.
    for(const b of room.blocks) if(ids.has(b.parent)) ids.add(blockId(b));
  }
  return ids;
}
export function allowed(room,p) {
  if (![p.x,p.y,p.r].every(Number.isInteger) || p.r<0 || p.r>3 ||
      (!parts[p.kind].rotate && p.r) || (p.kind==="belt" && p.r%2)) return false;
  if(p.parent) {
    const base=anchors(room,p.kind).find(b=>blockId(b)===p.parent);
    if(!base || !glueable(p.kind) || !touches(p,base) || drive(base)!==p.motor ||
        p.root!==(base.root??blockId(base))) return false;
  }
  if(p.kind==="erase") return removal(room,p).size>0;
  if(p.kind==="gum" && !p.parent && !levels[room.level].terrain.some(b=>touches(p,b))) return false;
  const path=footprint(p);
  if(path.some(b=>b.x<6 || b.x+b.w>26 || b.y<0 || b.y+b.h>HEIGHT ||
      levels[room.level].terrain.some(o=>overlap(b,o)))) return false;
  return room.blocks.every(b=>{
    const same=p.parent && p.root===(b.root??blockId(b));
    const occupied=same?pieces(b):footprint(b);
    return !(same?pieces(p):path).some(a=>occupied.some(o=>overlap(a,o)));
  });
}
// Snap to the closest free edge. A turn or tap can select another joint.
export function snap(room,p) {
  let nearest=null, distance=Infinity;
  if(p.kind==="gum") {
    for(const b of levels[room.level].terrain) {
      for(let x=b.x-p.w+1;x<b.x+b.w;x++) {
        const candidate={...p,x,y:b.y-p.h};
        const d=(x-p.x)**2+(candidate.y-p.y)**2;
        if(d<distance && allowed(room,candidate)) {nearest=candidate; distance=d;}
      }
    }
  }
  for(const base of anchors(room,p.kind)) {
    function tryAt(x,y) {
      const d=(p.x-x)**2+(p.y-y)**2;
      if(d>=distance) return;
      const candidate=attach({...p,x,y},base);
      if(!allowed(room,candidate)) return;
      distance=d;
      nearest=candidate;
    }
    for(let x=base.x-p.w+1;x<base.x+base.w;x++) {
      tryAt(x,base.y-p.h); tryAt(x,base.y+base.h);
    }
    for(let y=base.y-p.h+1;y<base.y+base.h;y++) {
      tryAt(base.x-p.w,y); tryAt(base.x+base.w,y);
    }
  }
  return nearest;
}

export const VERSION = "klippe-1";
function check(ok,msg="Aktion nicht mehr möglich.") {
  if (!ok) throw new Error(msg);
}
export function lobby(id) {
  return {schemaVersion:VERSION, hostId:id, revision:0, stage:0, phase:"lobby",
    players:[], blocks:[], choices:[], level:0, rounds:0, target:10, round:0, createdAt:Date.now()};
}
function phase(room,name) {
  room.phase=name;
  room.stage++;
}
function draft(room,random) {
  room.round++;
  phase(room,"pick");
  const pool=Object.keys(parts).filter(k=>room.blocks.length || k!=="erase");
  const draw = list => list[Math.floor(random()*list.length)];
  const picks=[draw(pool.filter(k=>parts[k].solid)),draw(pool.filter(k=>parts[k].hazard))];
  if (room.blocks.length) picks.push("erase");
  if(!room.blocks.some(drive) && !picks.some(k=>drive({kind:k}))) {
    picks.push(draw(["raft","lift","drone"]));
  }
  if(!picks.includes("gum")) picks.push("gum");
  while(picks.length<Math.max(6,room.players.length+2)) picks.push(draw(pool.filter(k=>!picks.includes(k))));
  room.choices=picks;
  for (const p of room.players) Object.assign(p,{pick:null,ready:false,result:null});
}
function advance(room) {
  if(room.phase==="pick") {
    const free=room.choices.filter(k=>!room.players.some(p=>p.pick===k));
    for (const p of room.players) p.pick ||= free.shift();
    phase(room,"build");
  } else {
    check(room.phase==="build");
    phase(room,"race");
  }
}
export function transition(old,id,a,random=Math.random) {
  check(old?.schemaVersion===VERSION && old.phase!=="closed","Raum nicht gefunden oder geschlossen.");
  const room=structuredClone(old), ps=room.players, me=ps.find(p=>p.id===id);
  const display=id===room.hostId, admin=display || ps[0]?.id===id;
  room.revision++;
  if (a.type==="join") {
    check(!display && !me && room.phase==="lobby","Die Partie läuft schon.");
    check(ps.length<6,"Alle sechs Plätze sind belegt.");
    const name=String(a.name||"").trim();
    check(name && name.length<=16,"Bitte 1 bis 16 Zeichen eingeben.");
    check(!ps.some(p=>p.name.toLowerCase()===name.toLowerCase()),"Name schon vergeben.");
    check(/^[0-8]{256}$/.test(a.face),"Ungültige Zeichnung.");
    ps.push({id,name,face:a.face,score:0,color:colors.find(c=>!ps.some(p=>p.color===c))});
    return room;
  }
  check(a.stage===room.stage,"Die nächste Phase läuft bereits.");
  switch(a.type) {
    case "leave": case "kick":
      check(room.phase==="lobby" && (a.type==="leave"?me:admin));
      room.players=ps.filter(p=>p.id!==(a.type==="leave"?id:a.target));
      break;
    case "close":
      check(display);
      phase(room,"closed");
      break;
    case "reset":
      check(admin);
      room.blocks=[]; room.round=0; room.choices=[];
      room.players=ps.map(({id,name,color,face})=>({id,name,color,face,score:0}));
      phase(room,"lobby");
      break;
    case "start":
      check(display && room.phase==="lobby" && ps.length>0);
      check(Number.isInteger(a.level) && levels[a.level] && [0,3,5,8,10].includes(a.rounds));
      check(a.rounds || [5,10,15,20].includes(a.target));
      room.target=a.rounds?0:a.target;
      room.level=a.level; room.rounds=a.rounds;
      draft(room,random);
      break;
    case "next":
      check(admin && room.phase==="result");
      draft(room,random);
      break;
    case "pick":
      check(me && room.phase==="pick" && !me.pick && room.choices.includes(a.kind));
      check(!ps.some(p=>p.pick===a.kind),"Schon vergeben. Wähle ein anderes Teil.");
      me.pick=a.kind;
      if (ps.every(p=>p.pick)) advance(room);
      break;
    case "place": case "pass":
      check(me && room.phase==="build" && !me.ready);
      if (a.type==="place") {
        let p=shape(me.pick,a.x,a.y,a.r);
        if(a.parent!=null) {
          const base=anchors(room,p.kind).find(b=>blockId(b)===a.parent);
          check(base,"Die Klebestelle ist nicht mehr da.");
          p=attach(p,base);
        }
        check(allowed(room,p),"Dort ist kein Platz. Wähle ein anderes Feld.");
        if(p.kind==="erase") {
          const ids=removal(room,p);
          if(a.targets) check(JSON.stringify([...ids])===JSON.stringify(a.targets),
            "Der Aufbau hat sich geändert. Prüfe die markierten Teile.");
          room.blocks=room.blocks.filter(b=>!ids.has(blockId(b)));
        } else room.blocks.push({...p,owner:id,uid:"b"+room.revision});
      }
      me.ready=true;
      if(ps.every(p=>p.ready)) advance(room);
      break;
    case "timeout":
      check(display);
      advance(room);
      break;
    case "finish": {
      check(display && room.phase==="race" && a.results.length===ps.length);
      const winners=a.results.filter(r=>r.time!==null).sort((a,b)=>a.time-b.time);
      const easy=winners.length===ps.length && ps.length>1;
      for(const p of ps) {
        const r=a.results.find(r=>r.id===p.id);
        check(r && (r.time===null || (Number.isFinite(r.time) && r.time>=0 && r.time<=LIMIT+1)));
        check(Number.isInteger(r.stars) && r.stars>=0 && r.stars<=room.round);
        const traps=a.results.filter(o=>o.id!==p.id && o.killer===p.id).length;
        const goal=r.time===null || easy ? 0 : 3;
        const first=goal && ps.length>1 && r===winners[0] ? 1:0;
        const bonus=easy || r.time===null?0:r.stars*2;
        const gain=goal+first+bonus+traps;
        p.result={time:r.time,goal,first,bonus,traps,gain};
        p.score+=gain;
      }
      phase(room,(room.rounds?room.round===room.rounds:ps.some(p=>p.score>=room.target))?"final":"result");
      break;
    }
    default: throw new Error("Unbekannte Aktion.");
  }
  return room;
}
