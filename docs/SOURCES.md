# Source register

Every address below was requested on 25 December 2026 with the crawler's own user agent. "Works" means it returned current items and robots.txt allows the path.

| Source | Method | Result |
|---|---|---|
| Prothom Alo (Bangla) | `https://www.prothomalo.com/feed/` | Works, 64 items |
| Prothom Alo English | `https://en.prothomalo.com/feed/` | Works, 10 |
| The Business Standard, crime | `https://www.tbsnews.net/bangladesh/crime/rss.xml` | Works, 20. Crawl-delay 10 |
| Dhaka Tribune | `https://www.dhakatribune.com/feed/` | Works, 100 |
| Ittefaq | `https://www.ittefaq.com.bd/feed/` | Works, 100 |
| Independent TV | `https://www.itvbd.com/feed/` | Works, 100 |
| Dismislab | `https://dismislab.com/feed/` | Works, 10 |
| Dismislab English | `https://en.dismislab.com/feed/` | Works, 10 |
| bdnews24 | news sitemap `https://bdnews24.com/news_sitemap.xml` | Works, 193 |
| Jamuna TV | news sitemap `https://www.jamuna.tv/news_sitemap.xml` | Answered with 500 items when tested by hand, but its bot check (Cloudflare) refuses our crawler. We do not work around that. Off |
| Samakal | news sitemap `https://samakal.com/news_sitemap.xml` | Works, 274 |
| Jugantor | news sitemap `https://www.jugantor.com/news_sitemap.xml` | Works, 500. RSS returns 403 |
| FTC consumer alerts | `https://consumer.ftc.gov/blog/gd-rss.xml` | Works, 10. World news |
| GDELT | DOC 2.0 API | Answers, but few Bangladeshi results. Off by default |
| The Daily Star | `/rss.xml`, `/frontpage/rss.xml` | Stale (newest June 2026 and July 2022). Off |
| Channel 24 | daily sitemap | Has links but no headlines. Off |
| Rumor Scanner | sitemap only | No headlines in the sitemap. Off |
| Kaler Kantho | RSS 403, sitemap 404 | Refused. Off |
| Somoy TV | 404 | No feed found. Off |
| BGD e-GOV CIRT | 404 | No feed found. Off |
| Scamwatch (Australia) | 403 | Refused. Off |
| YouTube Data API | channels, uploads lists, `search.list` | Built and tested with recorded answers. **Not connected**: needs a free key |
| Facebook posts | Facebook's public post frame, opened by a click | Working, no token needed. 21 public posts were looked up by hand. New ones come from pasted links |
| Older YouTube videos | Looked up by hand, each checked with YouTube | Working. 203 videos in `core/seed/archive.json`, added with `manage.py import_archive` |
| Facebook pages | Page Public Content Access | Built, off. Needs App Review and business verification ([Meta](https://developers.facebook.com/docs/features-reference/page-public-content-access)) |

## Official figures

| Figure | Where it is written | Read on |
|---|---|---|
| 30,199 suspicious transaction and activity reports, 2024-25 (17,345 the year before) | [BFIU annual report 2024-25](https://www.bb.org.bd/pub/annual/bfiu/annual%20report%202024%202025.pdf), chapter 2.1.1 | 25 December 2026 |

These count reports from banks, mobile wallets and others about anything suspicious, so the page says they are not all scams. We found no official national count of online scams. The date shown is the one in the document's title.

## Map

District shapes come from [geoBoundaries](https://www.geoboundaries.org/) (gbOpen, ADM3), CC BY 4.0, through the npm package `bangladesh-geojson` 1.0.0. `web/scripts/make-map.py` joins and simplifies them. The credit is printed under the map.

## Emergency contacts

| Contact | Number | Check |
|---|---|---|
| bKash | 16247 | Confirmed on bkash.com |
| Nagad | 16167 | Confirmed on nagad.com.bd |
| Bangladesh Bank | 16236 | Confirmed on bb.org.bd |
| Rocket | 16216 | Printed beside "Contact Us" at the top of dutchbanglabank.com, the bank that runs Rocket (read 2026-12-25). The page does not name Rocket next to it |
| Police Cyber Support for Women | 01320000888 | Confirmed on police.portal.gov.bd |
| CID Cyber Police Centre | 01320010148 | Confirmed on a gov.bd page |
| CID Cyber Police Centre | 01320010146, 01320010147 | **Not confirmed** on an official page |
| National emergency | 999 | Listed as জরুরি সেবা ৯৯৯ on fireservice.gov.bd (read 2026-12-25). 999.gov.bd itself did not load |

## General diary (GD) form

The parts of our draft follow the one-page form of the Dhaka Metropolitan Police
(<https://dmp.gov.bd/wp-content/uploads/2016/10/GD-Form.pdf>, read 2026-12-25): officer in charge, station,
subject, name, NID, father, mother, address, account, signature, mobile. The wording is ours.
The NID line is always left empty for the person to fill in by hand.
The online GD portal <https://gd.police.gov.bd/> is linked but did not load for us, so its steps are not described.

`##002#`, which removes call forwarding, is a GSM standard code (3GPP TS 22.030).

## Alerts (read 2026-12-25)

| Service | Cost and limit | Page |
|---|---|---|
| Expo push | No key needed. 100 messages in a request, 600 a second per project. Removed apps show up only in receipts, so we ask again after 30 minutes | <https://docs.expo.dev/push-notifications/sending-notifications/> |
| Telegram Bot API | Free up to about 30 messages a second; we send one per alert, to a channel | <https://core.telegram.org/bots/faq> |
| Web push to Windows | The server must check that the address ends in `notify.windows.com` | <https://learn.microsoft.com/en-us/windows/apps/develop/notifications/push-notifications/wns-overview> |
| Web push to Apple | Addresses end in `.push.apple.com` | <https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers> |

Web push was tested end to end with Microsoft Edge on this computer: sign-up, sending and the notice on screen.
Not tested with a real account: email, Telegram and phone push.

## Places to report outside Bangladesh

Used on `/recover`, from `backend/core/seed/recovery.py`. Looked up on 31 December 2026 through web search and page reads. **Open each one again before launch.**

| Country | Shown | Read at |
|---|---|---|
| India | cybercrime.gov.in, 1930, Sanchar Saathi | sancharsaathi.gov.in documents |
| Malaysia | 997, Semak Mule | malaysia.gov.my, Bank Negara Malaysia booklet |
| Saudi Arabia | SMS to 330330, my.gov.sa | cst.gov.sa for 330330; my.gov.sa was named by a secondary guide and not opened |
| United Arab Emirates | The government's own list | u.ae |
| Singapore | ScamShield, 1799 | scamshield.gov.sg |
| United Kingdom | Report Fraud, 0300 123 2040, 101 in Scotland | gov.uk, reportfraud.police.uk |
| United States | ic3.gov, reportfraud.ftc.gov | ic3.gov. The FTC page showed a government shutdown notice |
| Australia | Scamwatch | scamwatch.gov.au |

AETHER's portrait was supplied by the project owner, who must hold the right to publish it.
