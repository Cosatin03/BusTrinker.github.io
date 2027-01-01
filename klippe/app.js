import {getIdentity,readSaved,save,removeSaved,normalizeCode} from "../session.js";
import {levels,parts,shape,allowed,anchors,snap,removal,glueable,blockId,STEP,LIMIT} from "./core.js";
import {race,tick,results,field} from "./race.js?v=duck1";
import {tile,outline} from "./objects.js";
import {palette,blank,smile,face,icon,paint,cover} from "./art.js?v=duck1";
import {Room,connect,watch,link} from "./network.js";

const app=document.querySelector("#app"), message=document.querySelector("#message");
const key="bustrinker.klippe.v1", profile=key+".profile", identity=getIdentity();
const saved=readSaved(key), user=readSaved(profile);
const params=new URLSearchParams(location.search);
const invite=normalizeCode(params.get("room"));
let session,room,unsub,busy=false,stopView=()=>{},noticeTimer;
let draftLevel=0,draftRounds=0,draftTarget=10,cursor,previousStage=-1,direct=false;
const peers=new Map(),inputs=new Map();

function el(tag,cls="",...children) {
  const node=document.createElement(tag);
  node.className=cls;
  node.append(...children);
  return node;
}
const row=(...nodes)=>el("div","row",...nodes);
const panel=(...nodes)=>el("section","panel",...nodes);
const stack=(...nodes)=>el("section","stack",...nodes);
const title=s=>el("h2","",s),tag=s=>el("div","tag",s),p=s=>el("p","",s);
function btn(label,click,cls="") {
  const b=el("button",cls,label);
  b.type="button"; b.onclick=click;
  return b;
}
function input(value,max=16) {
  const e=el("input");
  e.value=value; e.maxLength=max; e.autocomplete="off";
  return e;
}
function board() {
  const c=el("canvas","board");
  c.width=1280; c.height=720;
  c.setAttribute("aria-label","Spielfeld mit Start links und Ziel rechts");
  return c;
}
function notice(error) {
  clearTimeout(noticeTimer);
  message.textContent=error?.code==="permission-denied"?
    "Firebase verweigert den Zugriff auf den Raum. Bitte Firestore-Regeln prüfen.":error.message||error;
  noticeTimer=setTimeout(()=>message.textContent="",5500);
}
function show(...nodes) {
  stopView(); stopView=()=>{};
  app.replaceChildren(...nodes);
  app.className="";
  document.body.className=""; syncZoom();
}
function home() {
  const c=board(); cover(c);
  const actions=panel(tag("Tablet oder Fernseher"),title("Spielfeld öffnen"),
    btn("Raum erstellen  →",()=>enter("create"),"primary"),
    tag("Auf dem Handy"),btn("Mit Code beitreten",()=>editor(invite),"mint"));
  if(saved?.code && !session) actions.append(btn("Weiter in "+saved.code,()=>enter("resume",saved.code),"quiet"));
  show(el("section","hero",stack(tag("1–6 Spieler  /  5 Strecken"),el("h1","","Kritzelklippe"),c,
    p("Zeichne deinen Kopf, bau mit den anderen einen Parcours und spring als Erster zur Fahne.")),actions));
}
function editor(code) {
  const nickname=input(user?.name||identity.nickname);
  const field=input(code,8); field.autocapitalize="characters"; field.placeholder="ABC123";
  let data=user?.face||smile, color=1, last, pointer;
  const history=[],canvas=el("canvas"),pens=el("div","pens");
  canvas.width=canvas.height=320; canvas.id="editor";
  canvas.setAttribute("aria-label","Zeichenfläche für deinen Kopf");
  const c=canvas.getContext("2d");
  function draw() {
    c.clearRect(0,0,320,320); face(c,data,320);
    c.fillStyle="#2334410e";
    for(let i=0;i<320;i+=20) { c.fillRect(i,0,1,320); c.fillRect(0,i,320,1); }
  }
  function change(value) {
    history.push(data);
    if(history.length>60) history.shift();
    data=value; draw();
  }
  palette.forEach((v,i)=>{
    const b=btn(i?"":"⌫",()=>{
      color=i;
      [...pens.children].forEach((pen,j)=>pen.setAttribute("aria-pressed",j===i));
    });
    b.style.background=v;
    b.setAttribute("aria-label",["Radierer","Schwarz","Weiß","Rot","Gelb","Grün","Blau","Lila","Rosa"][i]);
    b.setAttribute("aria-pressed",i===color);
    pens.append(b);
  });
  function stroke(e) {
    if(pointer!==e.pointerId) return;
    const r=canvas.getBoundingClientRect();
    const cell=n=>Math.min(15,Math.max(0,Math.floor(n*16/r.width)));
    const x=cell(e.clientX-r.left),y=cell(e.clientY-r.top);
    const [a,b]=last||[x,y], n=Math.max(1,Math.abs(a-x),Math.abs(b-y));
    for(let i=0;i<=n;i++) {
      const k=Math.round(a+(x-a)*i/n)+16*Math.round(b+(y-b)*i/n);
      data=data.slice(0,k)+color+data.slice(k+1);
    }
    last=[x,y]; draw();
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    pointer=e.pointerId; last=null; change(data); stroke(e);
  };
  canvas.onpointermove=stroke;
  canvas.onlostpointercapture=()=>pointer=null;
  draw();
  const join=()=>enter("join",normalizeCode(field.value),{face:data,name:nickname.value.trim()});
  show(stack(panel(title("Dein Kopf"),el("div","pair",el("label","","Raumcode",field),el("label","","Name",nickname)),
    canvas,pens,row(btn("Zurück",()=>{data=history.pop()??data;draw();},"quiet"),
      btn("Leeren",()=>change(blank),"quiet"),btn("Vorlage",()=>change(smile),"quiet")),
    btn("Beitreten  →",join,"primary"),btn("Zum Menü",home,"quiet"))));
}
function disconnect() {
  unsub?.();
  for(const peer of peers.values()) peer.close();
  peers.clear(); inputs.clear();
  room=session=null; previousStage=-1;
  removeSaved(key);
  history.replaceState(null,"",location.pathname);
  location.reload();
}
async function enter(type,code,info={}) {
  if(busy) return;
  if(type==="create") code=Array.from(crypto.getRandomValues(new Uint8Array(6)),
    n=>"ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n%32]).join("");
  if(!/^[A-Z0-9]{6}$/.test(code)) return notice("Bitte sechsstelligen Raumcode eingeben.");
  if(type==="join" && !info.name) return notice("Gib deinen Namen ein.");
  busy=true;
  try {
    const next=new Room(await connect(),code,identity.id);
    const data=type==="resume"?await next.resume():await next.send({type,...info});
    session=next;
    if(type==="join") save(profile,info);
    save(key,{code});
    history.replaceState(null,"","?resume="+code);
    apply(data);
    unsub=watch(session.ref,apply,notice);
  } catch(e) { notice(e); } finally { busy=false; }
}
async function send(type,extra={}) {
  if(busy || !room) return false;
  busy=true;
  const stage=room.stage;
  try {
    apply(await session.send({...extra,type,stage}));
    return true;
  } catch(e) {
    if(room?.stage===stage) notice(e);
    return false;
  } finally { busy=false; }
}
const isScreen=()=>room.hostId===identity.id;
const me=()=>room.players.find(p=>p.id===identity.id);
const admin=()=>isScreen() || room.players[0]?.id===identity.id;
function syncPeers() {
  const screen=isScreen(), ids=screen?room.players.map(p=>p.id):[identity.id];
  for(const [id,peer] of peers) if(!ids.includes(id)) {
    peer.close(); peers.delete(id); inputs.delete(id);
  }
  for(const id of ids) {
    if(peers.has(id)) continue;
    const receive=packet=>{
      if(packet.stage!==room.stage) return;
      if(room.phase==="build" && [packet.x,packet.y,packet.r].every(Number.isInteger) &&
          packet.r>=0 && packet.r<4 && packet.x>=6 && packet.x<26 && packet.y>=0 && packet.y<18) {
        inputs.set(id,packet);
        return;
      }
      if(room.phase!=="race") return;
      const prev=inputs.get(id);
      inputs.set(id,{...packet,tap:prev?.tap || (packet.jumpId && packet.jumpId!==prev?.jumpId),at:performance.now()});
    };
    peers.set(id,link(session,id,screen?receive:null,ok=>{
      if(screen) return;
      direct=ok;
      const status=document.querySelector("#connection");
      if(status) status.textContent=connection();
    },notice));
  }
}
function connection() { return direct?"Direkt verbunden":"Über Firebase"; }
function apply(next) {
  if(!next || next.phase==="closed" ||
    (next.hostId!==identity.id && !next.players.some(p=>p.id===identity.id))) return disconnect();
  if(room && next.revision<=room.revision) return;
  room=next;
  const fresh=previousStage!==room.stage;
  if(fresh) {
    previousStage=room.stage;
    inputs.clear();
    draftLevel=room.level; draftRounds=room.rounds; draftTarget=room.target||10;
    cursor={x:14,y:8,r:0};
  }
  syncPeers();
  if(room.phase==="lobby") waiting();
  else if(["result","final"].includes(room.phase)) summary();
  else if(isScreen()) screen(fresh);
  else if(room.phase==="pick") selection();
  else if(room.phase==="build") build();
  else controller();
  if(fresh) scrollTo(0,0);
}
function person(player,...extra) {
  const portrait=el("canvas");
  portrait.width=portrait.height=96;
  face(portrait.getContext("2d"),player.face,96);
  const line=el("div","person",portrait,el("b","",player.name),...extra);
  line.style.setProperty("--color",player.color);
  return line;
}
function select(label,values,value,change) {
  const s=el("select");
  for(const [i,name] of values) s.add(new Option(name,i,false,i===value));
  s.onchange=()=>change(Number(s.value));
  return el("label","",label,s);
}
const installed=()=>navigator.standalone || matchMedia("(display-mode: standalone)").matches;
const fullscreen=()=>document.fullscreenElement || document.webkitFullscreenElement;
function refreshFullscreen() {
  for(const button of document.querySelectorAll(".fullscreen")) {
    button.textContent=fullscreen()?"Verkleinern":"Vollbild";
  }
}
for(const event of ["fullscreenchange","webkitfullscreenchange"])
  document.addEventListener(event,refreshFullscreen);
function full() {
  const button=btn(fullscreen()?"Verkleinern":"Vollbild",async()=>{
    const root=document.documentElement;
    try {
      if(fullscreen()) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else if(root.requestFullscreen) {
        try { await root.requestFullscreen({navigationUI:"hide"}); }
        catch { await root.requestFullscreen(); }
      } else if(root.webkitRequestFullscreen) {
        root.webkitRequestFullscreen();
      } else throw new Error();
    } catch {
      notice("Kein Browser-Vollbild verfügbar. Öffne vor dem Beitritt das Browsermenü → Zum Home-Bildschirm und starte Kritzelklippe über das Symbol.");
    }
  },"quiet fullscreen");
  button.hidden=!!installed();
  return button;
}
function syncZoom() {
  const zoomed=(window.visualViewport?.scale??1)>1.01;
  if(zoomed && !document.body.classList.contains("zoomed")) window.dispatchEvent(new Event("releasecontrols"));
  document.body.classList.toggle("zoomed",zoomed);
}
window.visualViewport?.addEventListener("resize",syncZoom);
syncZoom();

function directionButton(key,label) {
  const button=btn("",null,"direction "+key);
  button.setAttribute("aria-label",label);
  return button;
}
function waiting() {
  const players=panel(tag(room.players.length+" / 6 dabei"));
  for(const player of room.players) {
    const line=person(player);
    if(admin() && player!==me()) line.append(btn("Entfernen",()=>send("kick",{target:player.id}),"quiet"));
    players.append(line);
  }
  const main=stack(tag("Raumcode"),el("div","code",session.code));
  if(isScreen()) {
    const url=new URL(location.pathname,location.origin);
    url.searchParams.set("room",session.code);
    main.append(p("Am Handy "+location.host+" öffnen, Kritzelklippe wählen und den Code eingeben."),
      row(full(),btn("Link kopieren",async()=>{
        try { await navigator.clipboard.writeText(url.href); notice("Einladungslink kopiert."); }
        catch { prompt("Einladungslink",url.href); }
      },"quiet")));
  } else main.append(full(),p(me().name+", dein Handy ist der Controller."));
  const c=board();
  const preview=()=>paint(c,{...room,level:draftLevel});
  if(isScreen()) {
    main.append(c);
    preview();
    const target=select("Punkteziel",[5,10,15,20].map(n=>[n,n]),draftTarget,n=>draftTarget=n);
    target.style.display=draftRounds?"none":"grid";
    players.append(el("div","pair",
      select("Strecke",levels.map((l,i)=>[i,l.name]),draftLevel,n=>{draftLevel=n;preview();}),
      select("Runden",[[0,"Ohne Limit"],...[3,5,8,10].map(n=>[n,n])],draftRounds,n=>{
        draftRounds=n; target.style.display=n?"none":"grid";
      })),target);
    const start=btn("Partie starten",()=>send("start",{level:draftLevel,rounds:draftRounds,target:draftTarget}),"primary");
    start.disabled=!room.players.length;
    players.append(start);
  } else main.append(p("Strecke, Runden und Punkteziel werden am Hauptbildschirm eingestellt. Dort startet auch die Partie."));
  players.append(isScreen()?btn("Raum schließen",()=>send("close"),"quiet"):btn("Verlassen",()=>send("leave"),"quiet"));
  show(el("section","hero",main,players));
}
function progress() {
  return "Runde "+room.round+(room.rounds?" / "+room.rounds:" · Ziel "+room.target+" P.");
}
function heading() { return tag(progress()+" · "+levels[room.level].name); }
function selection() {
  const tiles=el("div","tiles");
  for(const kind of room.choices) {
    const part=parts[kind], owner=room.players.find(p=>p.pick===kind);
    const b=btn(icon(kind),()=>send("pick",{kind}),owner?"claimed":"");
    b.append(part.name,el("small","",owner?"→ "+owner.name:part.hint));
    b.disabled=!!owner || !!me().pick;
    tiles.append(b);
  }
  show(el("section","draft",row(heading(),full()),title(me().pick?parts[me().pick].name+" gehört dir!":"Schnapp dir ein Teil"),
    p(me().pick?"Gleich geht’s ans Bauen.":"Wer zuerst tippt, bekommt das Teil."),tiles));
}
function guardControls(reset) {
  const events=new AbortController();
  const options={signal:events.signal};
  for(const name of ["releasecontrols","pagehide","blur","orientationchange","pointercancel"])
    window.addEventListener(name,reset,options);
  document.addEventListener("visibilitychange",reset,options);
  window.screen.orientation?.addEventListener("change",reset,options);
  return ()=>events.abort();
}
for(const name of ["contextmenu","selectstart","dragstart"]) {
  app.addEventListener(name,e=>{
    if(e.target.closest(".driver,.builder,.draft")) e.preventDefault();
  });
}
function build() {
  const c=board(),kind=me().pick,part=parts[kind];
  if(me().ready) {
    paint(c,room);
    show(stack(heading(),full(),title("Bereit zum Start"),c,p("Behalte das Spielfeld im Blick.")));
    return;
  }
  const erasing=kind==="erase";
  const canGlue=kind!=="gum" && glueable(kind) && anchors(room,kind).length>0;
  let candidate, targets, timer;
  const hint=el("small");
  const publish=()=>peers.get(identity.id)?.send({
    stage:room.stage,x:candidate.x,y:candidate.y,r:candidate.r,valid:!place.disabled,
  });
  const place=btn("Setzen",()=>{
    const {x,y,r,parent}=candidate;
    send("place",{x,y,r,parent,targets:targets && [...targets]});
  },"primary");
  function update() {
    const raw=shape(kind,cursor.x,cursor.y,cursor.r);
    const near=(canGlue || kind==="gum") && snap(room,raw);
    const glued=near && Math.hypot(near.x-raw.x,near.y-raw.y)<=1 ? near:null;
    candidate=glued || raw;
    const valid=allowed(room,candidate);
    targets=erasing?removal(room,candidate):null;
    const scene=glued?{...room,blocks:[...room.blocks,candidate]}:room;
    paint(c,scene,{grid:true,ghost:glued?null:candidate,valid,selected:targets});
    place.disabled=!valid;
    place.textContent=erasing?(valid?"Entfernen ("+targets.size+")":"Teil wählen"):
      valid?(glued?.parent?"Ankleben":"Setzen"):"Kein Platz";
    if(erasing) hint.textContent="Alles rot Markierte wird mit entfernt.";
    else if(glued?.parent) hint.textContent="Haftet an "+parts[room.blocks.find(b=>blockId(b)===glued.parent).kind].name+".";
    else if(kind==="gum") hint.textContent="Kleber direkt an Gelände oder Plattform setzen. Ohne Anbau bremst er.";
    else hint.textContent=part.hint+(canGlue?" · Direkt neben Kleber platzieren zum Befestigen.":"");
    if(!timer) timer=setTimeout(()=>{timer=null;publish();},85);
  }
  function move(x,y) {
    const size=shape(kind,0,0,cursor.r);
    cursor.x=Math.max(6,Math.min(26-size.w,x));
    cursor.y=Math.max(0,Math.min(18-size.h,y));
    update();
  }
  function tap(e) {
    const r=c.getBoundingClientRect();
    move(Math.floor((e.clientX-r.left)*32/r.width),Math.floor((e.clientY-r.top)*18/r.height));
  }
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);tap(e);};
  c.onpointermove=e=>{if(c.hasPointerCapture(e.pointerId)) tap(e);};
  const pad=el("div","pad");
  let repeat;
  function releasePad() { clearTimeout(repeat); }
  for(const [s,x,y] of [["↑",0,-1],["←",-1,0],["→",1,0],["↓",0,1]]) {
    const step=()=>move(cursor.x+x,cursor.y+y);
    const key=directionButton({"↑":"up","←":"left","→":"right","↓":"down"}[s],s);
    key.onkeydown=e=>{ if(e.key==="Enter" || e.key===" ") {e.preventDefault();step();} };
    key.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0) return;
      e.preventDefault();
      key.setPointerCapture(e.pointerId);
      releasePad();
      step();
      repeat=setTimeout(function again(){
        step();
        repeat=setTimeout(again,110);
      },330);
    };
    key.onpointerup=key.onpointercancel=key.onlostpointercapture=releasePad;
    key.oncontextmenu=e=>e.preventDefault();
    pad.append(key);
  }
  const tools=row();
  if(part.rotate) tools.append(btn("Drehen",()=>{
    cursor.r=(cursor.r+(kind==="belt"?2:1))%4;
    move(cursor.x,cursor.y);
  }));
  tools.append(full());
  const bar=el("div","build-bar",icon(kind),el("strong","",part.name),heading(),
    btn("Auslassen",()=>send("pass"),"quiet"));
  show(el("section","builder",bar,pad,c,el("div","actions",tools,place),hint));
  const heartbeat=setInterval(publish,2000);
  const unguard=guardControls(releasePad);
  stopView=()=>{
    clearInterval(heartbeat);clearTimeout(timer);
    releasePad();
    unguard();
  };
  update();
}
function controller() {
  const peer=peers.get(identity.id), stage=room.stage;
  const keys={left:false,right:false,jump:false,crouch:false,fast:false,jumpId:0,stage};
  const pad=el("div","controls"), status=el("small","",connection());
  status.id="connection";
  const cross=el("div","pad"), actions=el("div","race-actions");
  const buttons={}, pointers=new Map();
  function update() {
    for(const name of Object.keys(buttons)) {
      const down=[...pointers.values()].includes(name);
      if(name==="jump" && down && !keys.jump) keys.jumpId++;
      keys[name]=down;
      buttons[name].classList.toggle("held",down);
    }
    for(const key of cross.querySelectorAll("[data-action]")) key.classList.toggle("held",keys[key.dataset.action]);
    peer.send(keys);
  }
  function release(id) { if(pointers.delete(id)) update(); }
  function clear() { pointers.clear(); buttons.fast.setAttribute("aria-pressed","false"); update(); }
  for(const [key,label,cls] of [["left","←",""],["right","→",""],["fast","Sprint","mint"],["jump","Sprung","primary"],["crouch","Ducken","crouch"]]) {
    const b=buttons[key]=cls?btn(label,null,cls):directionButton(key,label);
    b.onpointerdown=e=>{
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      if(key==="fast") {
        if(pointers.has("sprint")) pointers.delete("sprint");
        else pointers.set("sprint","fast");
        b.setAttribute("aria-pressed",pointers.has("sprint"));
      } else pointers.set(e.pointerId,key);
      update();
    };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>release(e.pointerId);
    b.onpointermove=e=>{
      const r=b.getBoundingClientRect();
      if(!e.buttons || e.clientX<r.left-10 || e.clientX>r.right+10 ||
        e.clientY<r.top-10 || e.clientY>r.bottom+10) release(e.pointerId);
    };
    b.oncontextmenu=e=>e.preventDefault();
    (cls?actions:cross).append(b);
  }
  for(const [dir,action,label] of [["up","jump","Springen"],["down","crouch","Ducken halten"]]) {
    const b=directionButton(dir,label);
    b.onpointerdown=e=>{
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,action);
      update();
    };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>release(e.pointerId);
    b.dataset.action=action;
    cross.append(b);
  }
  pad.append(cross,actions);
  buttons.fast.setAttribute("aria-pressed","false");
  const names={ArrowLeft:"left",ArrowRight:"right",Space:"jump",ArrowUp:"jump",ArrowDown:"crouch",ShiftLeft:"fast"};
  function keyboard(e) {
    if(!names[e.code] || e.repeat) return;
    e.preventDefault();
    if(e.type==="keyup") release(e.code);
    else {pointers.set(e.code,names[e.code]); update();}
  }
  show(el("section","driver",row(heading(),status,full()),person(me()),pad,p("Oben springen · Unten zum Ducken halten · Sprint per Tipp umschalten")));
  addEventListener("keydown",keyboard);
  addEventListener("keyup",keyboard);
  const unguard=guardControls(clear);
  const timer=setInterval(()=>{if(pointers.size) peer.send(keys);},500);
  stopView=()=>{
    clearInterval(timer);
    removeEventListener("keydown",keyboard);
    removeEventListener("keyup",keyboard);
    unguard();
    clear();
  };
}
let deadline;
function reset() {
  if(confirm("Partie beenden und Punkte zurücksetzen?")) send("reset");
}
function screen(fresh) {
  const running=room.phase==="race", picking=room.phase==="pick";
  const c=board(), clock=el("strong"), bar=row(), label=running?"Rennen":picking?"Teil wählen":"Parcours bauen";
  const header=row(el("span","",progress()+" · "+label),clock,full(),btn("Abbruch",reset,"quiet"));
  show(header,c,bar);
  document.body.className="live"; app.className="screen";
  const state=running?race(room):null;
  // Only the screen needs frame data. Keep checkpoints off the network.
  const slot=key+".display";
  const stamp=session.code+"/"+room.createdAt+"/"+room.stage;
  if(fresh) {
    deadline=performance.now()+(running?3000:picking?25000:40000);
    try {
      const record=JSON.parse(sessionStorage.getItem(slot));
      if(record?.stamp===stamp) {
        if(running && record.runners) {
          state.t=record.t;
          state.runners=record.runners;
          state.spent=new Map(record.spent);
          state.field=field(room,state.t,state.spent);
        } else if(!running) deadline=performance.now()+Math.max(0,record.end-Date.now());
      } else if(!running) {
        sessionStorage.setItem(slot,JSON.stringify({stamp,end:Date.now()+deadline-performance.now()}));
      }
    } catch { /* Without session storage a reload restarts this phase. */ }
  }
  function scores() {
    bar.replaceChildren();
    for(const player of room.players) {
      const runner=state?.runners.find(p=>p.id===player.id);
      const note=running?(runner.done?(runner.time===null?" ×":" ✓"):" · "+player.score):
        picking?(player.pick?" · "+parts[player.pick].name:" …"):player.ready?" ✓":" …";
      const item=el("span","chip",player.name.slice(0,12)+note);
      item.style.color=player.color;
      bar.append(item);
    }
  }
  scores(); paint(c,room,{state,grid:!running && !picking});
  let frame,last=deadline,buffer=0,done=false,nextTry=0,stopped=false,previous=0;
  async function commit() {
    if(stopped || busy || performance.now()<nextTry) return;
    nextTry=performance.now()+2500;
    await (running?send("finish",{results:results(state)}):send("timeout"));
  }
  let lastGhosts="";
  function paintCursors() {
    const key=JSON.stringify([...inputs]);
    if(key===lastGhosts) return;
    lastGhosts=key;
    paint(c,room,{grid:true});
    const ctx=c.getContext("2d");
    for(const player of room.players) {
      const cursor=inputs.get(player.id);
      if(!cursor || player.ready) continue;
      const b=shape(player.pick,cursor.x,cursor.y,cursor.r);
      ctx.save();
      ctx.globalAlpha=.72;
      tile(ctx,b);
      ctx.globalAlpha=1;
      outline(ctx,b,cursor.valid?player.color:"#ff2647");
      const x=b.x*40,y=Math.max(0,b.y*40-30);
      ctx.fillStyle=player.color;
      ctx.fillRect(x,y,148,28);
      ctx.fillStyle="#10192e"; ctx.textAlign="left"; ctx.textBaseline="middle";
      ctx.font="bold 17px system-ui";
      ctx.fillText(player.name,x+6,y+14,136);
      ctx.restore();
    }
  }
  function animate(now) {
    if(!running && !picking) paintCursors();
    if(stopped) return;
    frame=requestAnimationFrame(animate);
    if(now<deadline) {
      const left=Math.ceil((deadline-now)/1000);
      clock.textContent=left+" s";
      if(running && left!==previous) {
        previous=left;
        paint(c,room,{state});
        const ctx=c.getContext("2d");
        ctx.fillStyle="#19243bcc"; ctx.beginPath(); ctx.arc(640,350,90,0,Math.PI*2); ctx.fill();
        ctx.font="900 112px system-ui"; ctx.textAlign="center"; ctx.textBaseline="middle";
        ctx.fillStyle="white"; ctx.fillText(left,640,350);
      }
      return;
    }
    if(!running || done) { commit(); return; }
    for(const input of inputs.values()) {
      if(now-input.at>1300) Object.assign(input,{jump:false,tap:false,left:false,right:false,crouch:false,fast:false});
    }
    buffer+=Math.min(.1,(now-last)/1000); last=now;
    while(buffer>=STEP && !done) {
      done=tick(state,inputs);
      buffer-=STEP;
    }
    clock.textContent=Math.max(0,Math.ceil(LIMIT-state.t))+" s";
    paint(c,room,{state});
    if(done || now-previous>250) {
      scores(); previous=now;
      try {
        sessionStorage.setItem(slot,JSON.stringify({
          stamp,t:state.t,spent:[...state.spent],runners:state.runners,
        }));
      } catch { /* Storage is optional during play. */ }
    }
  }
  frame=requestAnimationFrame(animate);
  stopView=()=>{stopped=true;cancelAnimationFrame(frame);};
}
function summary() {
  const final=room.phase==="final", sorted=[...room.players].sort((a,b)=>b.score-a.score);
  const wins=sorted.filter(p=>p.score===sorted[0].score);
  const list=stack(heading(),title(final?"Gewonnen · "+wins.map(p=>p.name).join(" & "):"Zwischenstand"));
  if(room.players.length>1 && sorted.every(p=>p.result.time!==null))
    list.append(p("Zu einfach! Alle im Ziel, keine Punkte. Baut die Strecke schwieriger."));
  for(const player of sorted) {
    const r=player.result;
    list.append(person(player,el("small","",r.time===null?"Aus":r.time.toFixed(2)+" s",
      el("div","",["Ziel +"+r.goal,r.first?"Erster +1":"",r.bonus?"Sterne +"+r.bonus:"",
        r.traps?"Fallen +"+r.traps:""].filter(Boolean).join(" · "))),
      el("strong","",player.score+" (+"+r.gain+")")));
  }
  if(admin()) {
    if(!final) list.append(btn("Nächste Runde",()=>send("next"),"primary"));
    list.append(btn("Zur Lobby",final?()=>send("reset"):reset,final?"primary":"quiet"));
  } else list.append(p("Warte auf die nächste Runde."));
  if(!isScreen()) list.append(full());
  show(list);
}
addEventListener("offline",()=>notice("Offline. Verbindung wird wiederhergestellt."));
addEventListener("online",()=>{if(session) location.reload();});
home();
if(invite && invite===saved?.code) enter("resume",invite);
else if(invite) editor(invite);
else if(saved?.code && params.get("resume")===saved.code) enter("resume",saved.code);
