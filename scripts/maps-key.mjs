// Writes public/maps-key.js from the GOOGLE_MAPS_KEY environment variable (set in Netlify).
// The key is a browser key: Google shows it to every visitor anyway, so it must be
// restricted in Google Cloud to playbville.com and bville-expedition.netlify.app.
import { writeFileSync } from "node:fs";
const key = (process.env.GOOGLE_MAPS_KEY || "").trim();
writeFileSync(new URL("../public/maps-key.js", import.meta.url), `window.GMAPS_KEY = ${JSON.stringify(key)};\n`);
console.log(key ? "maps-key.js written" : "GOOGLE_MAPS_KEY not set: Street View page will show its setup notice");
