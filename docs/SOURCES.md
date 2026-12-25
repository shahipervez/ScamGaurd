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
| Facebook posts | Meta oEmbed Read | Built. **Not connected**: needs App Review and business verification ([Meta](https://developers.facebook.com/docs/features-reference/meta-oembed-read)) |
| Facebook pages | Page Public Content Access | Built, off. Needs App Review and business verification ([Meta](https://developers.facebook.com/docs/features-reference/page-public-content-access)) |

## Emergency contacts

| Contact | Number | Check |
|---|---|---|
| bKash | 16247 | Confirmed on bkash.com |
| Nagad | 16167 | Confirmed on nagad.com.bd |
| Bangladesh Bank | 16236 | Confirmed on bb.org.bd |
| Rocket | 16216 | Appears on dutchbanglabank.com as the Rocket SMS code; helpline use not confirmed |
| Police Cyber Support for Women | 01320000888 | Confirmed on police.portal.gov.bd |
| CID Cyber Police Centre | 01320010148 | Confirmed on a gov.bd page |
| CID Cyber Police Centre | 01320010146, 01320010147 | **Not confirmed** on an official page |
| National emergency | 999 | **Not confirmed**: 999.gov.bd did not load |
