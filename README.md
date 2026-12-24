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
