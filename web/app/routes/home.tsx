import { Checker } from "~/components/Checker";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/home";

export const meta = ({ matches }: Route.MetaArgs) => seo(matches, {
  title: "ScamGuard: check a message, link or number before you pay",
  description: "Paste a suspicious message, link or wallet number and see what is wrong with it. Free, in Bangla, Banglish and English.", path: "/" });

export default function Home() {
  return <div className="wrap"><Checker /></div>;
}
