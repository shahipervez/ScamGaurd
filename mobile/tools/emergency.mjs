// Copies the emergency steps and phone numbers into the app, so they open without internet.
// Run the API first, then: npm run emergency
import { writeFileSync } from "node:fs";

const base = process.env.API_URL ?? "http://127.0.0.1:8000";
const answer = await fetch(`${base}/api/v1/emergency/`);
if (!answer.ok) throw new Error(`The API answered ${answer.status}.`);
writeFileSync(new URL("../src/data/emergency.json", import.meta.url), JSON.stringify(await answer.json(), null, 1) + "\n");
console.log("Saved src/data/emergency.json");
