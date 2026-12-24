# Hero City (MVP)

Gioco 2D top-down multiplayer. Node.js + Express + Socket.io, client canvas.

## Avvio locale
```
npm install
npm start
```
Apri http://localhost:3000 in due finestre per testare il multiplayer.

## Controlli
- WASD: muovi, mouse: mira
- 1 / 2 / 3: abilità (2 serve DNA 5, 3 serve DNA 15)
- Spazio: volo (Tech Man) oppure salto (Muscolo Man)
- Tieni 3 con Tech Man (DNA 15+): Unibeam
- E: arresta il criminale più vicino
- M: musica on/off

## Deploy su Render
1. Carica la cartella su un repository GitHub.
2. Su Render: New > Blueprint, scegli il repo (legge render.yaml), oppure New > Web Service con build `npm install` e start `npm start`.
3. Attenzione: sul piano gratuito il disco è temporaneo, quindi gli account in data/users.json si perdono ai riavvii. Per salvarli in modo stabile servono un disco persistente (piano a pagamento) oppure PostgreSQL. Imposta DATA_DIR se usi un disco montato.

## Checklist per Render (come climb-race)
- Lo zip va scompattato e il repository deve avere `package.json` NELLA RADICE (non dentro una sottocartella).
- Build: `npm install` (c'è anche `package-lock.json`). Start: `npm start`. La porta arriva da `PORT`, che Render imposta da solo.
- Il server si mette in ascolto su 0.0.0.0 e usa `trust proxy`, quindi funziona dietro il proxy di Render.
- Piano free: i dati in `data/users.json` si cancellano a ogni deploy o riavvio. Per conservarli serve un disco persistente con `DATA_DIR`.
