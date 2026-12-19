// Shared by the build step (Node) and the 3D page (browser): turns an Overpass
// JSON answer into the compact world format.
export const ORIGIN = [42.5468, -83.2147];               // Maple & Old Woodward
export const BBOX = [42.5310, -83.2440, 42.5650, -83.1880]; // s, w, n, e (sites + margin)

// public Overpass servers, tried in order (some go down or refuse at times)
export const MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

export const QUERY = `[out:json][timeout:110];
(
  way["building"](${BBOX});
  relation["building"](${BBOX});
  way["highway"](${BBOX});
  way["railway"="rail"](${BBOX});
  way["natural"="water"](${BBOX});
  relation["natural"="water"](${BBOX});
  way["waterway"~"^(river|stream|canal)$"](${BBOX});
  way["leisure"~"^(park|golf_course|pitch|playground|garden|nature_reserve)$"](${BBOX});
  relation["leisure"~"^(park|golf_course|nature_reserve)$"](${BBOX});
  way["landuse"~"^(grass|cemetery|recreation_ground|forest|meadow|village_green)$"](${BBOX});
  way["natural"~"^(wood|scrub)$"](${BBOX});
  way["amenity"="parking"](${BBOX});
  node["natural"="tree"](${BBOX});
);
out geom qt;`;

const R = 6371008.8, RAD = Math.PI / 180;
const KX = R * RAD * Math.cos(ORIGIN[0] * RAD), KZ = R * RAD;
export const toXZ = (lat, lon) => [(lon - ORIGIN[1]) * KX, (ORIGIN[0] - lat) * KZ];
const r1 = v => Math.round(v * 10) / 10;

function flat(geom) {
  const out = [];
  for (const g of geom) { const [x, z] = toXZ(g.lat, g.lon); out.push(r1(x), r1(z)); }
  // drop a repeated closing point
  const n = out.length;
  if (n >= 4 && out[0] === out[n - 2] && out[1] === out[n - 1]) out.length = n - 2;
  return out;
}
function outers(el) {
  if (el.type === "way") return el.geometry ? [el.geometry] : [];
  const rings = [];
  for (const m of el.members || []) if (m.role === "outer" && m.geometry && m.geometry.length > 3) rings.push(m.geometry);
  return rings;
}

// building kind: 0 house, 1 small (garage/shed), 2 commercial/other, 3 civic/church, 4 apartments
const KIND = {
  house: 0, detached: 0, residential: 0, semidetached_house: 0, bungalow: 0, terrace: 0, yes_small: 0,
  garage: 1, garages: 1, shed: 1, carport: 1, roof: 1, greenhouse: 1, hut: 1,
  church: 3, chapel: 3, school: 3, civic: 3, public: 3, government: 3, library: 3, train_station: 3,
  apartments: 4, dormitory: 4,
};
const ROADS = { motorway: 0, trunk: 0, primary: 0, secondary: 1, tertiary: 1, residential: 2, unclassified: 2, living_street: 2, service: 3, footway: 4, path: 4, pedestrian: 4, cycleway: 4, steps: 4 };

function area(p) { let a = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return Math.abs(a) / 2; }

export function pack(osm) {
  const b = [], r = [], w = [], wl = [], g = [], pk = [], t = [], rl = [], names = [], nameIx = {};
  const nm = s => { if (!s) return -1; if (!(s in nameIx)) { nameIx[s] = names.length; names.push(s); } return nameIx[s]; };
  for (const el of osm.elements || []) {
    const tg = el.tags || {};
    if (el.type === "node") { if (tg.natural === "tree") { const [x, z] = toXZ(el.lat, el.lon); t.push(r1(x), r1(z)); } continue; }
    if (tg.building) {
      for (const ring of outers(el)) {
        const p = flat(ring); if (p.length < 6) continue;
        const A = area(p);
        let k = KIND[tg.building] ?? 2;
        if (tg.building === "yes") k = A < 45 ? 1 : A < 380 ? 0 : 2;
        const lv = parseFloat(tg["building:levels"]);
        let h = parseFloat(tg.height);
        if (!(h > 0)) h = lv > 0 ? lv * 3.3 + (k === 0 ? 1 : 0.5) : k === 0 ? 8.2 : k === 1 ? 3.2 : k === 4 ? 12 : k === 3 ? 11 : A > 1500 ? 10 : 8;
        const roof = tg["roof:shape"] || (k <= 1 && A < 650 ? "gabled" : "flat");
        b.push([k, r1(Math.min(h, 80)), roof === "flat" ? 0 : roof === "hipped" ? 2 : 1, p, nm(tg.name)]);
      }
      continue;
    }
    if (tg.highway && el.geometry) { const c = ROADS[tg.highway]; if (c === undefined) continue; r.push([c, nm(tg.name), flat(el.geometry)]); continue; }
    if (tg.railway === "rail" && el.geometry) { rl.push(flat(el.geometry)); continue; }
    if (tg.waterway && el.geometry) { wl.push([tg.waterway === "river" ? 12 : 4, flat(el.geometry)]); continue; }
    if (tg.natural === "water") { for (const ring of outers(el)) { const p = flat(ring); if (p.length >= 6) w.push(p); } continue; }
    if (tg.amenity === "parking") { for (const ring of outers(el)) { const p = flat(ring); if (p.length >= 6) pk.push(p); } continue; }
    const gk = tg.landuse === "cemetery" ? 2 : (tg.natural === "wood" || tg.landuse === "forest" || tg.natural === "scrub") ? 1 : tg.leisure === "pitch" ? 3 : 0;
    for (const ring of outers(el)) { const p = flat(ring); if (p.length >= 6) g.push([gk, p]); }
  }
  return { v: 1, origin: ORIGIN, bbox: BBOX, made: new Date().toISOString().slice(0, 10), names, b, r, rl, w, wl, g, pk, t };
}
