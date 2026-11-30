import {
  createLobby,
  transition,
  seeded,
  VERSION,
} from "./olympiad-core.js?v=visuals2";
export class OlympiadStore {
  constructor(db) {
    this.db = db;
  }
  ref(code) {
    return this.db.collection("olympiadRooms").doc(code);
  }
  async create(code, id, name, settings) {
    return this.db.runTransaction(async (tx) => {
      const ref = this.ref(code);
      if ((await tx.get(ref)).exists) throw new Error("CODE_COLLISION");
      const state = createLobby(id, name, settings);
      tx.set(ref, state);
      return state;
    });
  }
  async command(code, id, command) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    return this.db.runTransaction(async (tx) => {
      const ref = this.ref(code),
        snap = await tx.get(ref);
      if (!snap.exists) throw new Error("Raum nicht gefunden.");
      const state = snap.data();
      const next = transition(
        state,
        id,
        command.type === "join"
          ? { ...command, revision: state.revision }
          : command,
        seeded(seed),
      );
      tx.set(ref, next);
      return next;
    });
  }
  async resume(code, id) {
    const snap = await this.ref(code).get({ source: "server" });
    if (
      !snap.exists ||
      snap.data().version !== VERSION ||
      !snap.data().players.some((p) => p.id === id) ||
      snap.data().phase === "closed"
    )
      throw new Error("Raum nicht mehr verfügbar.");
    return snap.data();
  }
  subscribe(code, callback, error) {
    return this.ref(code).onSnapshot(
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
        if (!snap.exists) {
          error(new Error("Raum wurde geschlossen."));
          return;
        }
        callback(snap.data());
      },
      error,
    );
  }
}
