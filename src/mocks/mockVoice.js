// MOCK voice client: fakes connection, mic permission and active speakers. Used when running on mock data.
// The real one is services/livekitVoiceService.js (same interface).
//
//   connect({ token, url, uid, roster })  roster() -> uids in the room (mock only, used to fake speakers)
//   disconnect()
//   setMuted(bool)
//   subscribe(cb)  cb({ status, muted, speakers })   status: idle | connecting | connected | denied | error
//   getState()

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (min, max) => min + Math.random() * (max - min);

export function createVoiceService() {
  let state = { status: 'idle', muted: false, speakers: [] };
  const subs = new Set();
  let attempt = 0;
  let sim = null;
  let micDenied = false;
  let selfUid = null;
  let roster = () => [];

  const set = (patch) => {
    state = { ...state, ...patch };
    subs.forEach((cb) => cb(state));
  };

  function stopSim() {
    clearInterval(sim);
    sim = null;
  }

  function startSim() {
    stopSim();
    const until = {};
    sim = setInterval(() => {
      const now = Date.now();
      const others = roster().filter((u) => u !== selfUid);
      const speaking = () => Object.keys(until).filter((u) => until[u] > now && !(u === selfUid && state.muted));
      if (speaking().length < 2 && others.length && Math.random() < 0.55) {
        until[others[Math.floor(Math.random() * others.length)]] = now + rand(1200, 3200);
      }
      if (!state.muted && selfUid && Math.random() < 0.06) until[selfUid] = now + 1500;
      const next = speaking().sort();
      if (next.join() !== state.speakers.join()) set({ speakers: next });
    }, 600);
  }

  return {
    getState: () => state,

    subscribe(cb) {
      subs.add(cb);
      cb(state);
      return () => subs.delete(cb);
    },

    async connect({ uid, roster: getRoster }) {
      const id = ++attempt;
      selfUid = uid;
      if (getRoster) roster = getRoster;
      set({ status: 'connecting', speakers: [] });
      await sleep(500);
      if (id !== attempt) return;
      if (micDenied) {
        set({ status: 'denied' });
        return;
      }
      set({ status: 'connected', muted: false }); // mic starts unmuted once permission is granted
      startSim();
    },

    disconnect() {
      attempt++;
      stopSim();
      set({ status: 'idle', speakers: [] });
    },

    setMuted(muted) {
      set({ muted, speakers: muted ? state.speakers.filter((u) => u !== selfUid) : state.speakers });
    },

    dev: {
      setMicDenied(v) {
        micDenied = !!v;
      },
    },
  };
}

