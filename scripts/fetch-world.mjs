// Build step: fetch Birmingham, MI map data from OpenStreetMap (Overpass API)
// and write a compact file the 3D explorer loads: public/world-data.json.
// Public Overpass servers go down or refuse at times, so: try each mirror twice,
// then fall back to the copy already published on the live site or the preview.
// If all of that fails the build still succeeds and the page asks OpenStreetMap
// from the player's browser instead.
import { writeFile } from "node:fs/promises";
import { pack, QUERY, MIRRORS } from "../public/world-pack.js";

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, opts = {}, ms = 120000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { ...opts, signal: ctl.signal }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
const ok = d => d && Array.isArray(d.b) && d.b.length > 500;
async function save(d, how) {
  await writeFile(new URL("../public/world-data.json", import.meta.url), JSON.stringify(d));
  console.log(`world: ${how}: ${d.b.length} buildings, ${d.r.length} roads`);
  process.exit(0);
}

for (let round = 0; round < 2; round++) {
  for (const m of MIRRORS) {
    try {
      console.log("world: fetching", m);
      const osm = await get(m, { method: "POST", body: "data=" + encodeURIComponent(QUERY), headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "bVille build (https://playbville.com)" } });
      const d = pack(osm); if (ok(d)) await save(d, "fresh from " + new URL(m).host);
      throw new Error("too few buildings");
    } catch (e) { console.log("world: failed", m, e.message); }
  }
  await sleep(8000);
}
for (const base of [process.env.URL, "https://playbville.com", "https://bville-expedition.netlify.app", "https://deploy-preview-1--bville-expedition.netlify.app"].filter(Boolean)) {
  try { const d = await get(base + "/world-data.json", {}, 30000); if (ok(d)) await save(d, "reused copy from " + base); } catch (e) { console.log("world: no copy at", base, e.message); }
}
console.log("world: all sources failed; the page will load map data in the browser instead");
