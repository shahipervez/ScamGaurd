import { createContext, type ReactNode, useContext } from "react";
import bn from "~/locales/bn.json";

export type Locale = "en" | "bn";
const catalogs: Record<Locale, Record<string, string>> = { en: {}, bn };
const LocaleContext = createContext<Locale>("en");

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}
export const useLocale = () => useContext(LocaleContext);

export type T = (text: string, values?: Record<string, string | number>) => string;
export function translate(locale: Locale, text: string, values?: Record<string, string | number>) {
  const found = catalogs[locale][text] || text;
  return values ? found.replace(/\{(\w+)\}/g, (_, k) => String(values[k] ?? "")) : found;
}
/** `t("English sentence with {value}", { value })`. The English sentence is the key. */
export function useT(): T {
  const locale = useLocale();
  return (text, values) => translate(locale, text, values);
}
const tag = (l: Locale) => (l === "bn" ? "bn-BD" : "en-GB");
export function useFormat() {
  const locale = useLocale();
  return {
    number: (n: number) => new Intl.NumberFormat(l10n(locale)).format(n),
    taka: (n: number) => `৳${new Intl.NumberFormat(l10n(locale)).format(n)}`,
    date: (d: string, time = false) => new Intl.DateTimeFormat(tag(locale), { day: "numeric", month: "short", ...(time ? { hour: "numeric", minute: "2-digit" } : { year: "numeric" }), timeZone: "Asia/Dhaka" }).format(new Date(d)),
  };
}
const l10n = (l: Locale) => (l === "bn" ? "bn-BD" : "en-IN"); // lakh and crore grouping
