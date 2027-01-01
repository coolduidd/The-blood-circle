# The Blood Circle — public matchmaking setup

The game now has a public-lobby client and a Cloudflare Durable Object matchmaker.
GitHub Pages serves the game; Cloudflare runs the small live lobby service.

## Deploy the matchmaking server

1. Create or sign in to a Cloudflare account.
2. Install Node.js on your computer if it is not installed.
3. Download/clone this repository to your computer.
4. Open a terminal in the repository folder.
5. Run:

   ```sh
   npx wrangler login
   npx wrangler deploy
   ```

6. Approve the Cloudflare login and wait for deployment to finish. Wrangler prints a Worker address similar to:
   `https://blood-circle-matchmaker.YOUR-SUBDOMAIN.workers.dev`

The `wrangler.toml` file creates the Durable Object binding and its first SQLite migration. Keep that file in the project when deploying.

## Connect the game to the deployed server

1. Open `index.html` in the GitHub repository.
2. Find the line starting with `const MATCHMAKER_URL=`.
3. Replace the placeholder with your actual Worker address, using **wss** and adding `/match`. Example:

   ```js
   const MATCHMAKER_URL='wss://blood-circle-matchmaker.YOUR-SUBDOMAIN.workers.dev/match';
   ```

4. Save/commit the change to the `main` branch.
5. Open the GitHub Pages game and press Play. It will automatically search for a public lobby.

## How matchmaking works

- Each public lobby holds up to four players.
- Matchmaking prefers the most populated lobby that still has a free slot.
- If all current lobbies are full, a new lobby is created.
- Each player is assigned one of the four existing plot arenas.
- Players in the same lobby receive each other's avatar position and supported shared boss events.

The Worker URL is public by design. Do not put Cloudflare API tokens, account passwords, or other private credentials in `index.html` or in a chat message.
