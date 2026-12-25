import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { api, type Schemas } from "./api";
import type { ToCheck } from "./shared";

/** The thing being checked is handed between screens in memory. It is never written to the phone or put in an address. */
let waiting: ToCheck | null = null;
export const hand = (x: ToCheck) => { waiting = x; };
export const take = () => waiting;

export async function check(x: ToCheck): Promise<Schemas["CheckOutput"]> {
  if (x.kind === "text") return api.post("/api/v1/check/", { body: { text: x.text } });
  if (x.kind !== "image") throw new Error("nothing");
  // Smaller, and written afresh: that also drops the place and phone details a photo can carry.
  const edit = ImageManipulator.manipulate(x.uri);
  const first = await edit.renderAsync();
  const long = Math.max(first.width, first.height);
  const ready = long > 2000 ? await ImageManipulator.manipulate(x.uri).resize(first.width >= first.height ? { width: 2000 } : { height: 2000 }).renderAsync() : first;
  const { uri } = await ready.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  const form = new FormData();
  if (Platform.OS === "web") form.append("image", await (await fetch(uri)).blob(), "picture.jpg");
  else form.append("image", new File(uri) as unknown as Blob);
  try { return await api.post("/api/v1/check/", { body: form }); }
  finally { if (Platform.OS !== "web") try { new File(uri).delete(); } catch { /* the phone clears its cache itself */ } }
}
