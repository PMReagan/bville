# Writes public/world-sites.json (the 78 sites, trimmed) from the game's DATA block.
# Run after changing sites in public/index.html:  python3 scripts/world-sites.py
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
s = (root / "public/index.html").read_text()
i = s.index("const DATA = ") + len("const DATA = ")
data, _ = json.JSONDecoder().raw_decode(s[i:])
out = []
for x in data["sites"]:
    ph = (x.get("archive") or x.get("photos") or [[None]])[0][0]
    out.append({"id": x["id"], "name": x["name"], "addr": x["addr"], "year": x.get("yearLabel") or x.get("year"),
                "lat": x["lat"], "lon": x["lon"], "tour": x["tour"], "type": x.get("type", ""),
                "lost": bool(x.get("lost")), "clue": x.get("clue", ""), "photo": ph})
(root / "public/world-sites.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print(len(out), "sites")
