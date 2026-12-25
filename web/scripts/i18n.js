// Lists every t("...") in the code and adds the ones Bangla still lacks, empty, to bn.json.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const file = "app/locales/bn.json";
const have = JSON.parse(readFileSync(file, "utf8"));
const found = new Set();
for (const f of readdirSync("app", { recursive: true })) {
  if (!/\.tsx?$/.test(f)) continue;
  for (const m of readFileSync(`app/${f}`, "utf8").matchAll(/\bt\(\s*"((?:[^"\\]|\\.)+)"/g)) found.add(JSON.parse(`"${m[1]}"`));
}
// Labels reach t() through a variable, so their texts are read from the file itself.
for (const m of readFileSync("app/lib/labels.ts", "utf8").matchAll(/: "((?:[^"\\]|\\.)+)"/g)) found.add(m[1]);
for (const k of Object.keys(have)) if (have[k]) found.add(k); // never drop a finished translation
const next = Object.fromEntries([...found].sort().map((k) => [k, have[k] ?? ""]));
writeFileSync(file, JSON.stringify(next, null, 1) + "\n");
const missing = Object.values(next).filter((v) => !v).length;
console.log(`${found.size} strings, ${missing} without Bangla.`);
