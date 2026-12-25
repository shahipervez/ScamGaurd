/** Plain words for the fixed choices the API uses. Each is a translation key. */
export const CONTACT: Record<string, string> = {
  phone: "Phone call", sms: "SMS", facebook: "Facebook", messenger: "Messenger", whatsapp: "WhatsApp", telegram: "Telegram", website: "Website", in_person: "In person", other: "Another way" };
export const PAYMENT: Record<string, string> = {
  bkash: "bKash", nagad: "Nagad", rocket: "Rocket", bank: "Bank transfer", card: "Card", cash: "Cash", crypto: "Crypto", other: "Another way", none: "I did not pay" };
export const LEGAL: Record<string, string> = { alleged: "Alleged", arrested: "Arrested", charged: "Charged", convicted: "Convicted" };
export const AGE: Record<string, string> = { under_18: "Under 18", "18_29": "18 to 29", "30_44": "30 to 44", "45_59": "45 to 59", "60_plus": "60 or older" };
export const REACTION: Record<string, string> = { same: "Same happened to me", helped: "This helped me", strong: "Stay strong" };
export const WHERE: Record<string, string> = { phone: "On your phone", online: "On social media and websites", money: "Work, travel and investment", street: "Face to face" };
export const PLACE: Record<string, string> = { shop: "Shop", school: "School", mosque: "Mosque" };
export const VERDICT: Record<string, string> = { high: "High risk", careful: "Be careful", none: "No warning found" };
export const ANSWER: Record<string, string> = { fake: "Fake. Do not pay.", genuine: "{name} says it is genuine.", call: "Call {name} first." };
export const TRICK: Record<string, string> = {
  trust: "Borrowed trust", urgency: "Rushed you", secrecy: "Asked for secrecy", fear: "Used fear", greed: "Promised easy money", small_yes: "Started small", authority: "Pretended to be official",
  isolation: "Kept you from checking", sunk_cost: "One more payment", code: "Asked for a code" };
