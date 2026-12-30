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
/** The pieces of a deal, and what they promise. */
export const PIECE: Record<string, string> = { listing: "The post", chat: "The chat", voice: "Voice note", invoice: "The invoice", payment: "The payment request", qr: "The QR code" };
export const PROMISE: Record<string, string> = {
  price: "Price", delivery_fee: "Delivery charge", advance: "Advance", extra_fee: "Extra charge", total: "Amount asked", pay_when: "When you pay", delivery_time: "Delivery time", warranty: "Warranty", returns: "Returns",
  storage: "Storage", condition: "New or used", original: "Original or copy", colour: "Colour", size: "Size", model: "Model", shop: "Name", wallet: "Wallet", account_type: "Account", payee: "Payment number", link: "Website" };
export const OPINION: Record<string, string> = { stop: "Do not pay", ask: "Ask first", fine: "Looks fine to me" };
