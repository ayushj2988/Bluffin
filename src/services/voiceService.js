// The single seam between the UI and voice. Same interface for the mock and LiveKit:
//   connect({ token, url, uid, roster })   roster() is used by the mock only
//   disconnect()
//   setMuted(bool)
//   subscribe(cb)  cb({ status, muted, speakers })   status: idle | connecting | connected | denied | error
//   getState()
//
// Same choice as roomService: the real thing by default, the mock only with `npm run dev:mock`.

const useMock = import.meta.env.VITE_USE_MOCK === 'true';

export const voiceService = useMock
  ? (await import('../mocks/mockVoice')).createVoiceService()
  : (await import('./livekitVoiceService')).createLivekitVoiceService();
