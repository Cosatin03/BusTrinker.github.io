import {lobby,transition,VERSION} from "./core.js";

function script(src) {
  return new Promise((resolve,reject)=>{
    const el=document.createElement("script");
    el.src=src;
    el.onload=resolve;
    el.onerror=()=>{el.remove();reject(new Error("Firebase konnte nicht geladen werden."));};
    document.head.append(el);
  });
}
export async function connect() {
  const base="https://www.gstatic.com/firebasejs/8.10.1/firebase-";
  if(!window.firebase) await script(base+"app.js");
  if(!window.firebase.firestore) await script(base+"firestore.js");
  if(!window.bustrinkerDb) await script("config.js");
  return window.bustrinkerDb;
}
export function watch(ref,next,error) {
  return ref.onSnapshot({includeMetadataChanges:true},snap=>{
    if(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) next(snap.data());
  },error);
}
export class Room {
  constructor(db,code,id) {
    this.db=db;
    this.code=code;
    this.id=id;
    this.ref=db.collection("rooms").doc(code);
  }
  send(action) {
    return this.db.runTransaction(async tx=>{
      const snap=await tx.get(this.ref);
      if(action.type==="create" && snap.exists) throw new Error("Code belegt. Bitte erneut erstellen.");
      const state=action.type==="create"?lobby(this.id):transition(snap.data(),this.id,action);
      tx.set(this.ref,state);
      return state;
    });
  }
  async resume() {
    const data=(await this.ref.get({source:"server"})).data();
    if(data?.schemaVersion!==VERSION || data.phase==="closed" ||
      !(data.hostId===this.id || data.players.some(p=>p.id===this.id)))
      throw new Error("Dieser Platz ist nicht mehr verfügbar.");
    return data;
  }
}

// Exchange local ICE candidates through Firestore. No external signaling or
// relay service. Only the screen subscribes to the fallback control documents.
async function describe(pc,description) {
  await pc.setLocalDescription(description);
  if(pc.iceGatheringState!=="complete") await new Promise(resolve=>{
    const timer=setTimeout(resolve,2000);
    pc.onicegatheringstatechange=()=>{
      if(pc.iceGatheringState==="complete") { clearTimeout(timer); resolve(); }
    };
  });
  return pc.localDescription.toJSON();
}
export function link(room,playerId,receive,status,error) {
  const screen=!!receive, ref=room.ref.collection("players").doc(playerId);
  const channelRef=key=>room.ref.collection("players").doc(key+"-"+playerId);
  let pc,channel,token,closed=false,retry,seq=0,latest=0;
  const write=(target,data)=>target.set?target.set(data):room.db.runTransaction(async tx=>tx.set(target,data));
  const open=()=>channel?.readyState==="open";
  function deliver(packet) {
    if(!packet || packet.token!==token || !Number.isSafeInteger(packet.seq) || packet.seq<=latest) return;
    latest=packet.seq;
    receive(packet);
  }
  function stopPeer() {
    const old=pc;
    pc=channel=null;
    old?.close();
  }
  function attach(c) {
    channel=c;
    c.onopen=()=>status(true);
    c.onclose=()=>{
      if(closed || channel!==c) return;
      status(false);
      if(!screen) retry=setTimeout(offer,1500);
    };
    if(screen) c.onmessage=e=>deliver(JSON.parse(e.data));
  }
  async function offer() {
    stopPeer();
    token=crypto.getRandomValues(new Uint32Array(2)).join("-");
    let offer=null;
    try {
      pc=new RTCPeerConnection({iceServers:[]});
      attach(pc.createDataChannel("keys"));
      offer=await describe(pc,await pc.createOffer());
    } catch { stopPeer(); }
    if(!closed) await write(channelRef("offer"),{token,offer}).catch(error);
  }
  const unsub=watch(channelRef(screen?"offer":"answer"),async data=>{
    if(!data || closed) return;
    if(screen) {
      if(token===data.token) return;
      stopPeer();
      token=data.token; latest=0;
      if(!data.offer) return;
      try {
        const peer=pc=new RTCPeerConnection({iceServers:[]});
        peer.ondatachannel=e=>{if(peer===pc) attach(e.channel);};
        await peer.setRemoteDescription(data.offer);
        const answer=await describe(peer,await peer.createAnswer());
        if(peer===pc) await write(channelRef("answer"),{token,answer});
      } catch { /* Input still works via the separate player document. */ }
    } else if(data.token===token && pc?.signalingState==="have-local-offer") {
      try { await pc.setRemoteDescription(data.answer); } catch { stopPeer(); }
    }
  },error);
  const unsubInput=screen?watch(ref,deliver,error):null;
  if(!screen) offer();
  return {
    send(keys) {
      const packet={...keys,token,seq:++seq};
      if(open()) {
        try { channel.send(JSON.stringify(packet)); return; } catch { stopPeer(); status(false); }
      }
      write(ref,packet).catch(error);
    },
    close() {
      closed=true;
      clearTimeout(retry);
      unsub(); unsubInput?.(); stopPeer();
    },
  };
}
