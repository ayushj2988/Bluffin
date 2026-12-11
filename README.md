# IMPOSTER

A multiplayer pixel-art social deduction party game for the browser. 3 to 8 players, one secret imposter, a word the crew knows and the imposter has to bluff.

React + Vite on the front, one small Node server on the back (it serves the game and runs every room over WebSockets), LiveKit for voice. No database, no accounts, no card needed.

## Put it online (Render)

1. Push this folder to a GitHub repo.
2. On [render.com](https://render.com): **New > Blueprint**, pick the repo, click **Apply**.
   (Or **New > Web Service** with: Build `npm install --include=dev && npm run build`, Start `npm start`, Health check `/healthz`.)
3. Wait for the first deploy, open the `onrender.com` URL, create a room, send the link to friends.

That is all the game needs. It works without any keys.

### Voice chat (optional, one extra step)

Voice uses LiveKit. Without it the game is fully playable and the mic button says voice is not set up.

1. Make a free project at [cloud.livekit.io](https://cloud.livekit.io).
2. Settings > Keys: copy the **WebSocket URL**, then create a key and copy the **API key** and **API secret**.
3. In Render: your service > **Environment**, add these three, then save (it redeploys):

| Name | Value |
| --- | --- |
| `LIVEKIT_URL` | `wss://your-project.livekit.cloud` |
| `LIVEKIT_API_KEY` | the API key |
| `LIVEKIT_API_SECRET` | the API secret |

The secret stays on the server. Browsers only get a 30 minute token that can publish a microphone and listen, nothing else. Each game room is one LiveKit room named after the room code.

### What to know about Render's free plan

- The service goes to sleep after about 15 minutes with no visitors. The next person waits roughly a minute for it to wake up. Open the link yourself before inviting friends.
- Games live in the server's memory. If the service restarts or redeploys, running games end and players land back on the home screen. That is fine for party games and means there is nothing to maintain.
- Free plans and their limits change, so check Render's pricing page if this matters to you.

## Run it on your computer

```bash
npm install
npm run dev        # real server on :3001 + Vite on :5173. Open http://localhost:5173 in two or more tabs as different players
npm run build && npm start   # exactly what Render runs, on http://localhost:3001
npm test           # rules, privacy and real-WebSocket tests
npm run dev:mock   # only for working on screens: fake server with bots and a dev bar, no backend
```

The bots and the bottom dev bar (jump to any phase, add bots, skip the timer) exist only in `npm run dev:mock`. The deployed game and `npm run dev` never show them.

Each browser tab is its own player (its identity lives in `sessionStorage`), so refreshing keeps you in your game and a second tab joins as someone else.

## How it works

```
server/
  index.js      HTTP (serves dist/) + WebSocket entry, origin check, rate limit, security headers
  game.js       GameServer: all rooms in memory, timers, presence, what each player is allowed to see
  engine.js     the rules, pure functions (join, start, vote, results, host transfer ...)
  wordbank.js   words and hints by category and difficulty
  voice.js      LiveKit token minting (optional)
  tests/        engine, privacy and end-to-end socket tests
src/
  components/   pixel UI pieces (no game rules in them)
  screens/      Home, JoinCreate, Lobby, Role, Discussion, Voting, Results
  hooks/        useRoom, usePlayerSecret, useServerClock, useVoice
  services/     the seam: roomService / voiceService pick the mock or the real thing
  mocks/        in-browser fake server and bots for `npm run dev`
  game/ styles/
```

- **The server is the referee.** It picks the imposter and the word, runs the timers, counts votes and decides the winner. Clients only ask.
- **Privacy is what the server sends.** Every player gets the public room, the public player list and only their own secret. The imposter never receives the word. Nobody receives anyone's vote. The imposter, the word and the tally are added to the room only when the round reaches results.
- **Disconnects.** A dropped connection has 8 seconds to come back (a refresh) before the player is marked away. The round carries on without them and the host moves to the next player if needed.
- **Results rule.** The most voted player is eliminated. The crew wins only if that player is the imposter. A tie for first, or no votes, means the imposter wins.

## Notes

- Fonts (Fredoka, Silkscreen) are bundled, so the page makes no third-party requests.
- Microphone permission is asked when voice connects. If you deny it, the app shows a message with a Retry button.
- Needs Node 20 or newer.
