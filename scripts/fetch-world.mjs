// Build step: fetch Birmingham, MI map data from OpenStreetMap (Overpass API)
// and write a compact file the 3D explorer loads: public/world-data.json.
// Coordinates are converted to local meters (x = east, z = south) around ORIGIN.
// If every mirror fails, the build still succeeds and the page falls back to
// asking Overpass directly from the player's browser.
import { writeFile } from "node:fs/promises";
import { pack, QUERY, BBOX, ORIGIN } from "../public/world-pack.js";

const MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

async function grab(url) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 120000);
  try {
    const r = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(QUERY), headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "bville-expedition build (https://bville-expedition.netlify.app)" }, signal: ctl.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

for (const m of MIRRORS) {
  try {
    console.log("world: fetching", m);
    const osm = await grab(m);
    const out = pack(osm);
    if (out.b.length < 500) throw new Error("too few buildings: " + out.b.length);
    await writeFile(new URL("../public/world-data.json", import.meta.url), JSON.stringify(out));
    console.log(`world: ${out.b.length} buildings, ${out.r.length} roads, ${out.t.length / 2} trees`);
    process.exit(0);
  } catch (e) { console.log("world: failed", m, e.message); }
}
console.log("world: all mirrors failed; the page will load map data in the browser instead");
