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
