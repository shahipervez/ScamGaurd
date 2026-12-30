# The 12 ideas, and where they are

From the innovation document of December 2026. "New" there means a less common combination, not proof that nobody has tried it. Do a prior-art search before claiming that in a paper.

| # | Idea | Where | How it works | Limits today |
|---|---|---|---|---|
| 1 | DealTrace | `/deal`, the constellation | Post, chat, invoice, payment request, voice and QR are compared. Every difference shows both sides word for word | Screenshots depend on OCR. The person corrects the text first |
| 2 | PromiseLedger | `/deal`, "What was promised, in order" | Each promise as a line in time, marked where it changed and whether that is worse for the buyer | 20 kinds of promises, by fixed patterns |
| 3 | BaitSwitch Radar | `/deal`, "This is not the same item" | Storage, condition, original or copy, model, size, colour, price, fees and pay on delivery | Compares words, not product photos |
| 4 | CrowdSignal | `/desk/patterns` | Groups reports from different people by shared numbers, sites, words and tricks | Compares the newest 300 reports each time the page opens |
| 5 | Evidence Passport | `/deal`, "Ask someone you trust", and `/passport` | Private link for 1 hour to 7 days, covered on the server, encrypted, with a log and a close button | Text only. Pictures are not shared |
| 6 | ReturnRoute | `/recover`, and `/emergency` for Bangladesh | Country, payment and kind of scam give an ordered checklist and official places | 8 countries besides Bangladesh |
| 7 | Impersonation DNA | `/lookalike` | Name, address, logo and age of the website, with the differing letters marked | Cannot see who owns a page |
| 8 | QR-to-Pay Inspector | `/deal`, "The QR code" | Reads payment codes and links, checks the code's checksum, compares name, number and amount. Never opens or pays | One code per picture |
| 9 | VoiceClaim Check | `/deal`, "Voice note" | Speech to text on our own server, unsure words listed, then compared like the rest | Needs `VOICE_MODEL`. Not yet measured on real Bangla voice notes |
| 10 | ScamCost | `/deal`, "What this could become" | Adds up what was asked and what more requests would make of it | Only the numbers typed in. No prediction |
| 11 | FamilyShield | `/passport#...` | A trusted person answers "Do not pay", "Ask first" or "Looks fine to me", on the whole deal or one finding | No push message when an answer arrives |
| 12 | ScamPattern Translator | `/aether` | Each suspicious phrase quoted and explained in Bangla and English, with one safe next step | Fixed patterns. New wording needs a new rule |

## AETHER

`/aether`. One picture, brought to life in the browser: every strand drifts along its own direction, the eyes follow the pointer and blink, and the words a person gives it fly into its core. Its light turns red, amber or green with the result, and the phrases that gave the scam away circle it.

It decides nothing by itself. See `backend/aether/mind.py`.

## Before calling this research

- Label a set of real, consented deals and measure precision and recall for each field and each mismatch.
- Test on Bangla, Banglish, English and blurred screenshots separately.
- Count false alarms on honest sellers first. They are the people this could hurt.
