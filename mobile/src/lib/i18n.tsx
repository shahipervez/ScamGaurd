import { createContext, type ReactNode, useContext, useMemo } from "react";
import web from "../../../web/app/locales/bn.json";
import own from "../locales/bn.json";

/** The English sentence is the key. The site's Bangla is shared; src/locales/bn.json holds what only the app says. */
const BN: Record<string, string> = { ...web, ...own };
export type Locale = "en" | "bn";
const Ctx = createContext<Locale>("en");
export const LocaleProvider = ({ locale, children }: { locale: Locale; children: ReactNode }) => <Ctx.Provider value={locale}>{children}</Ctx.Provider>;
export const useLocale = () => useContext(Ctx);

export function useT() {
  const locale = useLocale();
  return useMemo(() => (key: string, values: Record<string, string | number> = {}) =>
    ((locale === "bn" && BN[key]) || key).replace(/\{(\w+)\}/g, (all, k: string) => (k in values ? String(values[k]) : all)), [locale]);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_BN = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const bangla = (s: string) => s.replace(/\d/g, (d) => String.fromCharCode(0x09e6 + Number(d)));
export function useFormat() {
  const bn = useLocale() === "bn";
  return useMemo(() => {
    const digits = (s: string) => (bn ? bangla(s) : s);
    // 12,34,567 as it is written in Bangladesh. Not every phone's JavaScript has Intl for it.
    const number = (n: number) => digits(String(Math.round(n)).replace(/(\d)(?=(\d\d)+\d$)/g, "$1,"));
    return {
      number,
      taka: (n: number) => `৳${number(n)}`,
      date: (iso: string) => { const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso); return digits(`${d.getDate()} ${(bn ? MONTHS_BN : MONTHS)[d.getMonth()]} ${d.getFullYear()}`); },
    };
  }, [bn]);
}
