// LiveKit voice client. One LiveKit room per game room (named after the room code).
// Token comes from the server's getVoiceToken call: audio publish + subscribe only, short-lived.
// Same interface as the mock; see services/voiceService.js.

import { MediaDeviceFailure, Room, RoomEvent, Track } from 'livekit-client';

export function createLivekitVoiceService() {
  let state = { status: 'idle', muted: false, speakers: [] };
  const subs = new Set();
  let room = null;
  let attempt = 0;

  const set = (patch) => {
    state = { ...state, ...patch };
    subs.forEach((cb) => cb(state));
  };

  async function teardown() {
    const r = room;
    room = null;
    if (r) {
      r.removeAllListeners();
      await r.disconnect().catch(() => {});
    }
    document.querySelectorAll('audio[data-imposter-voice]').forEach((el) => el.remove());
  }

  return {
    getState: () => state,

    subscribe(cb) {
      subs.add(cb);
      cb(state);
      return () => subs.delete(cb);
    },

    async connect({ token, url }) {
      const id = ++attempt;
      await teardown();
      if (id !== attempt) return;
      set({ status: 'connecting', speakers: [] });

      const r = new Room({ audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      room = r;

      // Play everyone else's audio.
      r.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind !== Track.Kind.Audio) return;
        const el = track.attach();
        el.dataset.imposterVoice = '1';
        el.style.display = 'none';
        document.body.appendChild(el);
      });
      r.on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((el) => el.remove()));
      // Who is speaking, from LiveKit's active-speaker events (identity is the player's uid).
      r.on(RoomEvent.ActiveSpeakersChanged, (speakers) => set({ speakers: speakers.map((s) => s.identity) }));
      r.on(RoomEvent.Disconnected, () => {
        if (room === r) set({ status: 'error', speakers: [] });
      });

      try {
        await r.connect(url, token);
      } catch {
        if (id === attempt) set({ status: 'error' });
        return;
      }
      if (id !== attempt) {
        r.disconnect();
        return;
      }
      await r.startAudio().catch(() => {});

      try {
        await r.localParticipant.setMicrophoneEnabled(true); // asks for permission; starts unmuted once granted
        if (id === attempt) set({ status: 'connected', muted: false });
      } catch (e) {
        if (id !== attempt) return;
        const denied = MediaDeviceFailure.getFailure(e) === MediaDeviceFailure.PermissionDenied || e?.name === 'NotAllowedError';
        // Still connected as a listener; the UI shows a message and a retry button.
        set({ status: denied ? 'denied' : 'error' });
      }
    },

    async disconnect() {
      attempt++;
      await teardown();
      set({ status: 'idle', speakers: [] });
    },

    async setMuted(muted) {
      if (!room || state.status !== 'connected') return;
      set({ muted });
      try {
        await room.localParticipant.setMicrophoneEnabled(!muted);
      } catch {
        set({ muted: !muted });
      }
    },
  };
}
