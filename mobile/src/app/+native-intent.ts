import { route } from "../lib/shared";

/** Called with every address the phone opens the app with. A share arrives here first. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  return route(path);
}
