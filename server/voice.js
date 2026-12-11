// LiveKit voice tokens. The API key and secret exist only in the server's environment.
import { AccessToken, TrackSource } from 'livekit-server-sdk';

/** Returns null when LiveKit is not configured; the game still works without voice. */
export function createVoice(env = process.env) {
  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) return null;
  return {
    async createToken({ uid, name, code }) {
      const token = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, { identity: uid, name, ttl: '30m' });
      token.addGrant({
        roomJoin: true,
        room: code, // one LiveKit room per game room, named after the room code
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
        canPublishSources: [TrackSource.MICROPHONE], // audio only
      });
      return { token: await token.toJwt(), url: LIVEKIT_URL, room: code };
    },
  };
}
