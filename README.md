# bVille Expedition

A game of Birmingham, Michigan's historic sites. Live at https://bville-expedition.netlify.app

- `public/` is the site (game page, Identity client, data adapter, archive images)
- `netlify/functions/api.mjs` is the server: scores, saved progress, Syndicate actions, photos and field reports (Netlify Blobs), sign-in via Netlify Identity
- `src/` holds the pieces `src/build.py` assembles into `public/index.html`

Admins (who can remove any post) are listed in the `BVILLE_ADMINS` environment variable on Netlify.

## 3D explorer (`public/world.html`)

Walk, bike or float a balloon over Birmingham in 3D (three.js, hosted in `public/vendor/`).
- Buildings, streets, parks, water and trees come from OpenStreetMap. Each Netlify build runs `scripts/fetch-world.mjs`, which writes `public/world-data.json` (not committed). If that download fails, the page asks OpenStreetMap directly from the player's browser.
- The 78 sites come from `public/world-sites.json`. After changing sites in `index.html`, run `python3 scripts/world-sites.py`.
- Found sites are read from the same browser storage the game uses (`bville-exp-found`). `world.html?site=<id>` starts at a site; `index.html#site=<id>` opens that site's card in the game.
- Map data © OpenStreetMap contributors (ODbL).
