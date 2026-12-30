/**
 * About, review, corrections, privacy and terms.
 * The last four are drafts for a Bangladeshi lawyer. The day counts repeat DAYS in backend/core/tasks.py; backend/tests/test_public.py compares them.
 * In text, [words](address) becomes a link.
 */
export interface Section { title: string; text?: string[]; list?: string[]; rows?: [string, string][] }
export interface Page { title: string; summary: string; draft: boolean; sections: Section[] }

const OWNER = "To fill in before launch: the owner's name, postal address and email.";

export const PAGES: Record<string, Page> = {
  about: {
    title: "About ScamGuard", draft: false,
    summary: "ScamGuard helps people in Bangladesh check a message before they pay, and learn from what happened to others.",
    sections: [
      { title: "What a result means", list: [
        "High risk: we found strong warning signs, or the exact number or link was reported by several people and approved. Do not pay.",
        "Be careful: we found something that scams often do. Check with the real company first.",
        "No warning found: we found nothing. It can still be a scam. We never say something is genuine.",
      ], text: ["We show the exact words that made us say it, so you can judge for yourself. Fixed rules decide the result. If a language model is connected it may explain the reasons in simpler words, but it cannot call anything high risk."] },
      { title: "Where our information comes from", list: [
        "Stories people send us. A person reviews each one before it is public.",
        "News, police and government pages, and public videos. We show a title, a short summary and a link, never the whole article.",
        "Every item links to its source and has a \"This is wrong\" button.",
      ] },
      { title: "What we are not", text: ["ScamGuard is not the police, a bank, a wallet company or a government service. A report here does not open a case and cannot bring money back. If you lost money, use [the emergency steps](/emergency)."] },
      { title: "Who runs it", text: [OWNER] },
      { title: "Credits", text: ["Map shapes: [geoBoundaries](https://www.geoboundaries.org), CC BY 4.0. Typefaces: Anek and Hind Siliguri, SIL Open Font License."] },
    ],
  },
  moderation: {
    title: "How we review", draft: true,
    summary: "Nothing a visitor writes becomes public until a person has read it.",
    sections: [
      { title: "Before a story is public", list: [
        "Software looks for phone numbers, ID numbers, names, addresses, faces and account numbers, and covers them.",
        "A moderator reads the story, checks what was covered and covers more if needed.",
        "The moderator can publish it, ask you a question through your private link, or decline it and say why.",
        "The public copy is separate. Your original words and pictures stay encrypted.",
      ] },
      { title: "What we do not publish", list: [
        "Names, faces, addresses, workplaces or family of somebody you suspect",
        "Anything that asks people to find, shame or hurt someone",
        "Private pictures, even with parts covered",
        "Details that could identify a child",
        "Claims with no description of what happened",
      ] },
      { title: "When we name a person", text: ["Only when a court, the police or a recognised news outlet has already named them in public. We link to that source and use its exact status: alleged, arrested, charged or convicted. An arrest is not proof of guilt."] },
      { title: "Phone and wallet numbers", list: [
        "Never listed or searchable by part of a number. You can only look up a full number that you already have.",
        "Shown only after at least two independent reports were approved. We always cover the middle digits.",
        "Removed after 12 months, because numbers get new owners.",
        "We write \"reported\", because a report is not proof.",
      ] },
      { title: "False reports", text: ["We limit how many reports one sender can make, look for copied text and sudden groups of reports, and hold anything that looks organised."] },
      { title: "If you disagree", text: ["Use [Correct a record](/dispute) and choose \"I disagree with a decision\". A different moderator should look at it when one is available."] },
    ],
  },
  corrections: {
    title: "Corrections and takedowns", draft: true,
    summary: "We make mistakes, and numbers change owners. Tell us and a person will check.",
    sections: [
      { title: "How to ask", text: ["Press \"This is wrong\" or \"I am the owner\" on the record, or [use this form](/dispute). You do not need an account."] },
      { title: "What happens next", list: [
        "A moderator looks at it within 3 days.",
        "If the request looks right, the record is hidden while we check.",
        "We correct it, remove it, add your reply, or keep it and say why.",
      ] },
      { title: "What helps us", list: [
        "Which part is wrong, and what is right",
        "For a number: since when it has been yours",
        "For news: a link to the correction, release or acquittal",
      ], text: ["Do not send a photo of your ID card. We do not need it."] },
      { title: "News from other sites", text: ["We link to the publisher. If their article is wrong, please ask them too. When they correct it, tell us and we will change our summary."] },
      { title: "Copyright", text: ["If we used something of yours without the right to, use the same form and choose \"Please take it down\"."] },
    ],
  },
  privacy: {
    title: "Privacy", draft: true,
    summary: "We keep as little as we can, encrypt what is private, and delete it on a fixed schedule.",
    sections: [
      { title: "When you check something", text: [
        "We do not store the message, link, number or picture you check. We keep the result, meaning which warning signs were found, for 90 days, so that a shared result page works.",
        "To check a link our server may open that website. Your phone does not. If the services below are connected, they receive only what the list says.",
      ] },
      { title: "What we keep, and for how long", rows: [
        ["Story you send, original words and pictures", "Encrypted. Pictures are deleted 90 days after the story is published. The original words stay encrypted for as long as the story is public. If we decline the story or you withdraw it, all of it is deleted after 30 days."],
        ["Phone or email you leave with a story", "Encrypted. Deleted after 180 days."],
        ["Your internet address", "Never stored as it is. We keep a scrambled code made from it, to stop floods of false reports."],
        ["Account", "Username, and email if you give one, until you delete the account. Passwords are stored only as a one-way hash."],
        ["Alert choices", "Your email or device address, with district and kinds of scam, until you stop alerts. Addresses you never confirm are deleted after 7 days."],
        ["Questions to a family guardian", "Encrypted. Deleted after 30 days."],
        ["A deal you compare", "Never stored. Pictures and voice notes are read on our own server and forgotten."],
        ["A deal you share by private link", "Only when you press the button. We cover numbers, names and addresses first, encrypt the copy, and delete it when the link ends, after 7 days at most, or when you close it."],
        ["What you write to AETHER", "Not stored. Only the result of a check is kept, as above."],
        ["Correction request", "Your contact is deleted 365 days after we close it."],
        ["Emergency drafts and evidence packs", "Made while you wait. Never stored."],
      ] },
      { title: "Services that may receive something", text: ["Each one works only if the owner has connected it."], list: [
        "Google Safe Browsing: part of a scrambled code of a link, not the link itself",
        "RDAP registries: the name of a website, to see how old it is",
        "Anthropic (language model): the message, with personal details removed first, to explain a result in simple words. The same goes for a general question to AETHER",
        "Browser and phone push services and an email service: the alert, and your device or address. Family alerts never contain the message",
        "YouTube: small preview pictures of videos load from YouTube. The player loads only if you press play",
      ] },
      { title: "Cookies", text: ["Only the ones the site needs: staying signed in, protecting forms, your language, and light or dark. No advertising and no tracking."] },
      { title: "Your choices", list: [
        "[Download everything we hold](/account) about your account",
        "[Delete your account](/account) and everything private with it. Published stories stay as anonymous warnings, unless you withdraw them first",
        "Withdraw a story with your private link at [My report](/track)",
        "Stop alerts from any alert message",
      ] },
      { title: "Who is responsible", text: [OWNER, "For the lawyer: which Bangladeshi data protection rules apply, whether data may be stored outside the country, and how we must answer a request from the authorities."] },
    ],
  },
  terms: {
    title: "Terms of use", draft: true,
    summary: "Use ScamGuard to protect people. Do not use it to hurt anyone.",
    sections: [
      { title: "What you can rely on", text: ["We try to be right, but we can miss a scam or warn about something that is fine. The decision to pay is yours. This is general information, not legal or financial advice."] },
      { title: "When you send us something", list: [
        "Tell the truth, as you remember it.",
        "Cover other people's private details. We will cover more.",
        "You keep your rights. You allow us to edit the story for privacy, translate it and publish it as a warning.",
        "You can withdraw it at any time with your private link.",
      ] },
      { title: "What is not allowed", list: [
        "False reports, or reports made to harm a person or a competitor",
        "Trying to find out who a reporter or a reported person is",
        "Threats, hate, or calls to punish somebody",
        "Collecting numbers from the site, or guessing them one after another",
        "Using our name to say that something is genuine",
      ] },
      { title: "What we may do", text: ["We may decline, edit, hide or remove anything, and block accounts that break these rules. You can ask us to [look again](/dispute)."] },
      { title: "For the lawyer", list: [
        "How far we can limit our responsibility under Bangladeshi law",
        "Defamation and cyber law risk when we show reported numbers and news about arrests",
        "Minimum age, and consent for children",
        "Governing law and where disputes are heard",
      ] },
    ],
  },
};
