# Harri's Game Hub

One website with all of Harri's games:

- `/` — the hub
- `/traprun/` — Traprun (pass-and-play, solo and online rooms)
- `/voice-changer/` — Voice Changer
- `/zoomies/` — Zoomies at Home
- `/guess-character/` — Guess the Character (solo or up to 10 players; rules in `guess/game.js`, drawings in `guess/characters.js`)
- Harri Battle Chess links to its own Railway site

`server.js` serves the games and runs the online rooms Traprun uses (`/ws`).

## Deploy on Railway

Option A, from GitHub:
1. Put this folder in a new GitHub repository.
2. In Railway: New Project → Deploy from GitHub repo → pick the repository.
3. Railway runs `npm start` automatically. In the service's Settings → Networking, click **Generate Domain** to get the public link.

Option B, from your computer with the Railway CLI:
```
npm i -g @railway/cli
railway login
railway init
railway up
railway domain
```

## Run locally
```
npm install
npm start
```
Then open http://localhost:3000
