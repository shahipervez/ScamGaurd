# Decisions

| # | Decision | Why |
|---|---|---|
| 1 | Build fresh here; leave the older ScamGuard v3 untouched | The working folder was empty. v3 has a different layout, palette and data model. Its canonical-URL, contrast-check, ClamAV and signed-link ideas were re-implemented. |
| 2 | v3 problems not to repeat | It put an unencrypted reported identifier on the report row, missed numbers written with Bangla digits or odd spacing, and flagged genuine "do not share your OTP" messages as high risk. |
| 3 | Django 5.2 LTS, not 6.x | Supported to April 2028. A student project should not need yearly framework upgrades. |
| 4 | React Router framework mode for SSR | Real HTML for Google, Facebook and WhatsApp without a second framework. |
| 5 | Node server proxies `/api` | Same-origin cookies, no CORS surface, one public host. |
| 6 | English sentences are the translation keys | Strings stay readable in code and a script lists what Bangla still lacks. |
| 7 | All comments are approved before they show | "An unapproved name never appears in any public page" cannot be promised by a filter alone. |
| 8 | A dispute hides a record when a moderator marks it credible, or automatically at 3 independent disputes | Auto-hiding on the first complaint would let a scammer erase a warning with one form. |
| 9 | Phone and wallet share one identifier | The same 11 digits are both. Wallet brand is stored on the report. |
| 10 | Redaction paints solid boxes, not blur | Blurred digits can sometimes be recovered. |
| 11 | "Saved stories" stay on the device | No reason to know which stories someone saves. |
| 12 | YouTube metadata is refreshed or deleted within 30 days | YouTube developer policy on stored API data. |
| 13 | Jugantor and Kaler Kantho RSS return 403 to our crawler | We do not disguise the crawler. Jugantor's published news sitemap allows it, so we use that. |
| 14 | Two approved reports mean "Be careful", three or more mean "High risk" | Two people can be wrong together. Three independent, moderated reports are strong evidence. |
| 15 | The checker opens links without their query string | A pasted reset link can hold a token. Short links are the exception, because the query may be the address. |
| 16 | A broken certificate is a weak sign, not a strong one | Two genuine Bangladeshi sites (Teletalk, BMET) had broken certificates when tested. |
| 17 | Share pictures are drawn with HarfBuzz and our own fill code | Pillow needs an extra system library to shape Bangla, and hosts often lack it. |
| 18 | The optional AI wording uses the official Anthropic SDK, model set by `LLM_MODEL` | It gets a redacted message, returns wording only, and is dropped if it breaks a wording rule. |
| 19 | The five strongest reasons are marked on the sheet; weaker ones fold away | Eight marks on a short message are hard to read in ten seconds. |
| 20 | Every comment waits for a moderator | Recovery scammers target victims. One bad comment can cost someone money. |
| 21 | Publishing always redacts the text again, with no override | A tired moderator must not be able to publish a number by accident. |
| 22 | Three disputes from different people hide a record before a moderator looks | A wrong record harms someone every hour it stays up. One person counts once, so one person cannot hide records alone. |
| 23 | Anonymous senders on one network count as one person | Two devices on one Wi-Fi must not look like two independent reports. |
| 24 | Only the month of an incident is shown | A date with a district and an amount can identify someone. |
| 25 | Faces are found with OpenCV 4, and a moderator must still approve each picture | OpenCV 5 removed this detector. It misses faces turned to the side, so a person always looks. |
| 26 | The tracking code sits after `#` in the link | Browsers never send that part to a server, so it stays out of logs. |
| 27 | Saved stories are kept on the device | What someone saves can reveal what happened to them. |
| 28 | Relevance is scored with word lists, not AI | The same headline always gets the same answer, it costs nothing, and collected text has nothing to give orders to. |
| 29 | A headline that may name someone is always held | The name filter is loose on purpose: holding a harmless headline costs a click, publishing a name can hurt someone. |
| 30 | A name is published only with a recognised outlet and an exact legal status | The database refuses a named case without both. |
| 31 | Jamuna TV is switched off | Its site shows our crawler a bot check. We do not work around bot checks. |
| 32 | Collection stops at 90% of a daily quota | Leaves room for "Run now". |
| 33 | Facebook posts open in a sandboxed frame, on request | Meta's script never runs on our page, and nobody is tracked for reading the list. |
| 34 | YouTube loads only after pressing play | Same reason, and it keeps the page light on slow phones. |
| 35 | Without the LLM, a news item shows our library's sentence about that kind of scam | It is our own writing and always true of the type. It never pretends to describe the article. |
| 36 | If hiding one small group would let someone subtract it from the total, the next smallest is hidden too | Below-5 alone is not enough: a total minus the visible parts gives the hidden one away. |
| 37 | News districts follow the same below-5 rule | One case in a small district can point at one family. |
| 38 | Community reports are violet, news cases are ink, official figures have no chart | The three are never on one axis and never share a colour, so they cannot be added by eye. |
| 39 | Search never looks up phone numbers or links | It sends people to the checker, where exact match, masking and the two-report rule apply. |
| 40 | The library is sorted by the first words people hear, in Bangla | A person who is being called knows what was said, not what the scam is named. |
| 41 | A weekly note needs two cases that week, and an admin's approval | One case is not a trend. Without the LLM the draft is plain counts. |
| 42 | `robots.txt` and `sitemap.xml` are routes | They use the site's own address, and a new case is listed at once. |
| 43 | Official figures are seeded only after reading them in the published document | Page, publisher and date are kept in SOURCES.md. |
| 44 | Emergency steps live in one Python file and one API answer | The site, the phone app and later the offline copy all show the same words. Contacts stay in the database, where staff edit them. |
| 45 | Nothing typed for a GD draft or evidence pack is stored | It holds a name, an address and a story. The PDF is built in memory and sent back. |
| 46 | We do not ask for an NID, even though the police form does | The draft leaves a line to fill in by hand. |
| 47 | A person's own words are copied, not translated, into both drafts | A machine translation in a police paper could change a fact. |
| 48 | Unconfirmed phone numbers are folded away and say so | A wrong number in the first hour costs money. |
| 49 | Emergency pages have their own Bangla switch, in the address | It works without scripts, and whatever language the rest of the site uses. |
| 50 | "Leave this page fast" appears on the blackmail path, with no referrer sent | The next site must not learn where the person was. |
| 51 | PDF fonts are one joined file per weight | ReportLab could not mix our separate Latin and Bangla files in one line. |
| 52 | Practice chats and lessons use invented companies ("Demo Wallet") and no number that can be dialled | A copied chat must not accuse anyone or lead to a real phone. |
| 53 | A trick is named right after your reply, next to the message it was in | You learn from the choice you just made, not from a list at the end. |
| 54 | Follow with nothing chosen means every alert; an urgent alert for the whole country goes to everyone | People expect the simple case to work. Filters should never hide a national warning. |
| 55 | Email alerts need a click in the letter; one letter an hour per address; a confirmed address changes only through its own link | Nobody can sign up, flood or edit somebody else. |
| 56 | Email carries urgent alerts at once and the rest once a week | Daily scam mail would be ignored within a month. |
| 57 | Browser push goes only to the Google, Mozilla, Microsoft and Apple push services | The browser supplies the address. Without the list, our server could be sent anywhere, including inside its own network. |
| 58 | Private links carry the code after the # | That part never reaches a server log or the next site. |
| 59 | The person who wants help sends the guardian invitation; the other accepts; at most 3 guardians | Both say yes, and nobody can appoint themselves to watch a parent. |
| 60 | Family notifications never show the message; questions are encrypted and deleted after 30 days | A locked phone may be lying on a table. |
| 61 | A service worker keeps only the emergency page | That page matters most when there is no internet. Saving more would go stale. |
| 62 | Colours are checked in the browser while editing and again on the server | The preview is quick, but the server decides. |
| 63 | The app reads shared items itself and never uses Expo's `useIncomingShare()` | That helper opens the shared link from the victim's phone, which tells the scammer someone clicked. Our server checks it instead. |
| 64 | Emergency steps are built into the app, and a test compares them with the server's | They must open with no internet, even on the first run, and must not go out of date unnoticed. |
| 65 | A shared screenshot is copied to a new JPEG before it is sent | This drops the location and camera details stored inside the picture. |
| 66 | The QR reader shows what a code says and never opens it. It checks the checksum of payment codes | A sticker placed over a shop's code is a known trick. The person should see the name first. |
| 67 | The app has no comment or story form; it opens the site for those | Evidence redaction and tracking codes already work there. Two copies would drift apart. |
| 68 | The app blocks SMS, call log, contacts, location, storage and advertising ID permissions by name | A library could add one later. The build then removes it. |
| 69 | The app keeps emergency progress for one day, but never for "Someone is threatening me" | The first step is a call, and a phone with little memory may close the app. The threatening person may also use the phone. |
| 70 | 15 wrong passwords in 15 minutes stop an address, and 60 in an hour stop a username, on every sign-in page including `/control` | The API limit alone did not cover Django's own admin page. Counting by username too stops an attack from many addresses. |
| 71 | Pictures may only be JPEG, PNG or WebP, and only those three decoders ever run | Every extra picture format is extra code that a hostile file can attack. |
| 72 | CI ignores one Pillow warning, CVE-2026-137940 | It is in ImageMath, which we never call, and there was no fixed release on 25 December 2026. Remove the exception when there is one. |
| 73 | Policy pages are English drafts in one server file, with the deletion times written in | They are not ready to translate before a lawyer has read them. A test compares the times with the code. |
| 74 | The site may load outside pictures from `i.ytimg.com` only | YouTube previews are the only outside pictures. A leaked tracking picture from anywhere else is blocked. |
| 75 | Port 3000 is open to this computer only, unless `WEB_BIND` says otherwise | On a server, a visitor who reaches it directly could skip HTTPS and fake an address. |
| 76 | Sample stories load by default and stay out with `SAMPLES=0` | A student sees a working site at once. A public server must never show them. |
| 77 | The deal check compares promises. It gives no score | A number looks more certain than the evidence is. "1 year" next to "6 months" can be checked by anyone. |
| 78 | Every promise keeps the line it came from | A reader can make a mistake. The person sees the original words and can correct the text. |
| 79 | What the buyer writes in a chat is left out | "900 taka?" is a question. Counting it as a promise would invent a price change. |
| 80 | A different account name is shown with "this alone proves nothing" | Many small honest shops use the owner's own wallet. |
| 81 | Amounts are matched against every sum of price, fees and advance | A seller who adds a delivery charge that was agreed must not be flagged. |
| 82 | A shared deal is covered on the server, then encrypted | The browser is not trusted to hide a number. Whole messages are never included. |
| 83 | Two codes for a shared deal: one to look, one to close | The person who gets the link must not be able to end it or see when it was opened. |
| 84 | Opening a shared deal is a POST | The code travels in the body, so it never stands in a server log. |
| 85 | AETHER's level and reasons come from the same fixed rules as the checker | One message must never get two different results on one site. |
| 86 | A model may word AETHER's answer to a general question only, and is dropped when it breaks a rule | It never sees a verdict to change. Its text cannot promise money back, call something genuine or name anyone. |
| 87 | AETHER says that it is a program, and sends a person in danger to 999 and to people | It looks alive on purpose, so it must not be mistaken for help from a human. |
| 88 | AETHER's voice was removed (see 101). It used only voices stored on the device | Some browser voices send the text to a company. |
| 89 | On the home page, AETHER is drawn from one 150 KB picture and a small strand map, without a 3D library | The page stays light. Where WebGL is missing, or motion is unwanted, a still picture stands in. |
| 90 | Voice notes are read on our own server, or not at all | A private recording should not go to another company. |
| 91 | Early patterns use shared words and numbers, and only staff see them | A moderator can see why two reports were joined. A pattern is not a finding about anyone. |
| 92 | The cost example only adds numbers the person typed | We do not know the chance of another request, so we do not pretend to. |
| 93 | The site is black and red, on every page, with no light version. Printed pages stay black on white | One look, chosen by the owner. Every pair of colours is still tested for contrast. |
| 94 | The Evidence Vault locks files in the browser with a passphrase (PBKDF2, then AES-GCM) and keeps them on the device | We cannot read, lose or be asked for what we never have. A forgotten passphrase cannot be reset, and the page says so. |
| 95 | The Case Tracker is a notebook on the device. The person marks each step | No police station, bank or wallet sends us updates, so we do not show a status we cannot know. |
| 96 | The Scam Database has cases, stories and kinds of scam. It has no list of people or numbers | A number is looked up one at a time, by exact match, under the same rules as before. |
| 97 | "What is rising" compares news cases of the last 30 days with a usual month in the 60 days before. Kinds under 5 cases are not compared | A small count jumps by chance. The page also says that more cases can mean more reporting. |
| 98 | `/numbers` moved to `/research`, and `/check` opens the AI Scam Detector | Old links and installed phones keep working. |
| 99 | Older videos and Facebook posts are a list looked up by hand (`backend/core/seed/archive.json`), added with `import_archive` | Every video was checked with YouTube and every post was opened before it was listed. We keep the link, title and page name. They are not counted as cases, so no number on the site moves. |
| 100 | A Facebook post opens in Facebook's own public frame, and only after a click. Posts that name a suspect or show a private address are left out | It needs no token and copies nothing. Facebook learns nothing about a visitor who does not ask for a post. |
| 101 | AETHER's own page is one box and one answer. The portrait, voice and examples are gone from it | The owner asked for the content only. |
| 102 | A link on its own gets a plain answer: "looks fake", "may be fake", "own website" or "no sign", never "genuine" for an unknown site | People ask one question about a link. A clean check does not prove a site is honest. |
