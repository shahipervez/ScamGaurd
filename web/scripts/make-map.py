"""Builds app/lib/districts-map.json, the 64 district shapes on the map. Run once; the result is committed.

    npm pack bangladesh-geojson@1.0.0 && tar xf bangladesh-geojson-1.0.0.tgz
    pip install shapely
    python web/scripts/make-map.py package/src/data web/app/lib/districts-map.json

Boundaries: geoBoundaries gbOpen ADM3, CC BY 4.0 (Bangladesh Bureau of Statistics, OCHA ROAP), through the npm
package bangladesh-geojson. The package guesses each upazila's district by name, which goes wrong for names that
exist twice and leaves 118 blank, so both are corrected here and checked against the 64 district towns.
"""
import json
import math
import re
import sys
from pathlib import Path

import shapely
from shapely.geometry import Point, box, shape
from shapely.ops import unary_union

src, out = Path(sys.argv[1]), Path(sys.argv[2])
rows = json.loads((src / "bangladesh.geojson").read_text("utf8"))["features"]

BY_NAME = {
    "Chattogram": "Anowara,Bakalia,Bayejid Bostami,Chandgaon,Chittagong Port,Double Mooring,Halishahar,Khulshi,Pahartali,Panchlaish,Patenga",
    "Kishoreganj": "Austagram", "Rangamati": "Baghai Chhari,Kawkhali (Betbunia),Naniarchar", "Rajshahi": "Baghmara,Boalia,Matihar,Rajpara,Shah Makhdum",
    "Jamalpur": "Bakshiganj", "Feni": "Chhagalnaiya,Fulgazi", "Chuadanga": "Chuadanga Sadar", "Cumilla": "Comilla Adarsha Sadar,Comilla Sadar Dakshin,Manoharganj",
    "Cox's Bazar": "Cox's Bazar Sadar", "Sunamganj": "Dakshin Sunamganj", "Meherpur": "Gangni,Meherpur Sadar", "Gazipur": "Gazipur Sadar,Kaliakair",
    "Sylhet": "Golabganj,Jaintiapur", "Natore": "Gurudaspur,Singra", "Chandpur": "Hajiganj,Matlab Dakshin", "Noakhali": "Hatiya,Kabirhat,Senbagh,Subarnachar",
    "Joypurhat": "Joypurhat Sadar", "Lakshmipur": "Kamalnagar,Roypur", "Jhalokathi": "Kanthalia", "Pirojpur": "Kawkhali", "Khagrachhari": "Khagrachhari Sadar",
    "Khulna": "Khalishpur,Khan Jahan Ali,Khulna Sadar,Sonadanga", "Lalmonirhat": "Lalmonirhat Sadar", "Naogaon": "Mahadebpur", "Narsingdi": "Manohardi,Roypura",
    "Moulvibazar": "Maulvi Bazar Sadar", "Narail": "Narail Sadar", "Narayanganj": "Narayanganj Sadar", "Netrokona": "Netrokona Sadar", "Kurigram": "Raumari",
    "Sirajganj": "Royganj", "Gaibandha": "Saghatta", "Faridpur": "Saltha", "Munshiganj": "Serajdikhan", "Bogura": "Shajahanpur,Sonatola",
    "Shariatpur": "Shariatpur Sadar,Zanjira", "Panchagarh": "Tentulia", "Dinajpur": "Fulbari",
}
FIXED = {name: district for district, names in BY_NAME.items() for name in names.split(",")}
SPELLING = {"Jhalokati": "Jhalokathi", "Khagrachari": "Khagrachhari", "Maulvibazar": "Moulvibazar", "Sirajgonj": "Sirajganj", "Netrakona": "Netrokona",
            "Chapai Nawabganj": "Chapainawabganj", "Nawabganj": "Chapainawabganj"}
DHAKA_CITY = box(90.32, 23.67, 90.52, 23.91)
towns, bangla = {}, {}
for line in re.search(r'DISTRICTS = """\n(.*?)"""', (Path(__file__).parents[2] / "backend/core/seed/places.py").read_text("utf8"), re.S).group(1).splitlines():
    name, bn, _, lat, lon = line.split("|")
    towns[name], bangla[name] = Point(float(lon), float(lat)), bn

shapes = [shape(r["geometry"]).buffer(0) for r in rows]
names = [r["properties"]["source_name"] for r in rows]
given = [r["properties"]["district_name"] for r in rows]
twice = {n for n in names if names.count(n) > 1}
known = {}
for i, name in enumerate(names):
    if name in FIXED and name not in twice:
        known[i] = FIXED[name]
    elif DHAKA_CITY.contains(shapes[i].centroid) and given[i] in {"", "Magura", "Kushtia"}:
        known[i] = "Dhaka"
    elif given[i] and name not in twice and name not in {"Companiganj", "Daulatpur", "Mirpur", "Mohammadpur", "Sreepur", "Pirganj"}:
        known[i] = SPELLING.get(given[i], given[i])
# A name that exists twice belongs to a neighbour the package gives for that name, or else to its longest border.
for name in twice:
    for i in [i for i, x in enumerate(names) if x == name]:
        if i in known:
            continue
        options = {SPELLING.get(d, d) for d, x in zip(given, names, strict=True) if x == name and d}
        near = {}
        for j, d in known.items():
            touch = shapes[i].buffer(0.003).intersection(shapes[j]).area
            if touch:
                near[d] = near.get(d, 0) + touch
        known[i] = max({d: a for d, a in near.items() if d in options} or near, key=lambda d: near[d])

missing = [names[i] for i in range(len(rows)) if i not in known]
assert not missing, missing
merged = {d: unary_union([shapes[i].buffer(0.0006) for i in known if known[i] == d]) for d in towns}
assert set(known.values()) == set(towns), set(known.values()) ^ set(towns)
bad = 0
for d, area in merged.items():
    parts = sorted(getattr(area, "geoms", [area]), key=lambda p: -p.area)
    far = [round(p.area / area.area, 3) for p in parts[1:] if p.area / area.area > 0.04 and p.distance(parts[0]) > 0.02]
    outside = area.distance(towns[d])
    if outside > 0.02 or far:
        bad += 1
        print("CHECK", d, "town outside by", round(outside, 3), "separate parts", far)
for name in sorted(twice):
    print(name, [known[i] for i, x in enumerate(names) if x == name])
print("districts", len(merged), "to check", bad)

# Shared borders are simplified together, so neighbours still meet.
W = 1000
x0, y0, x1, y1 = unary_union(list(merged.values())).bounds
k = math.cos(math.radians(23.7))
scale = W / ((x1 - x0) * k)
keys = list(merged)
simple = shapely.coverage_simplify([merged[d] for d in keys], 0.012)
data = {}
for d, area in zip(keys, simple, strict=True):
    parts = [p for p in getattr(area, "geoms", [area]) if p.area > 0.0012 or p.area == max(q.area for q in getattr(area, "geoms", [area]))]
    path = ""
    for p in parts:
        pts = [(round((x - x0) * k * scale), round((y1 - y) * scale)) for x, y in p.exterior.coords[:-1]]
        path += f"M{pts[0][0]} {pts[0][1]}l"
        # Steps instead of positions, which halves the file.
        path += "".join(f" {b[0] - a[0]} {b[1] - a[1]}" for a, b in zip(pts, pts[1:], strict=False) if a != b).replace(" -", "-").lstrip() + "z"
    data[re.sub(r"[^a-z]+", "-", d.lower().replace("'", "")).strip("-")] = {"name": d, "name_bn": bangla[d], "d": path}
out.write_text(json.dumps({"width": W, "height": round((y1 - y0) * scale), "districts": data}, separators=(",", ":"), ensure_ascii=False), "utf8")
print(out.stat().st_size, "bytes")
