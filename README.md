# ScamGuard

Check a message before you pay. See what happened to others. Know what to do in the first minutes after a scam.

A website, a phone app and a collector of scam news for Bangladesh.

![The home page: paste a message and check it](docs/screenshots/home-red.jpg)

![The AI Scam Detector marks the exact words that look like a scam](docs/screenshots/detector-red.jpg)

| Page | Address | What it does |
|---|---|---|
| Home | `/` | Check a message, link, number or screenshot |
| AI Scam Detector | `/detector` | The same check for text, a link, a screenshot or a QR code |
| DealTrace AI | `/deal` | Compares the post, the chat and the payment request |
| Scam Database | `/database` | Cases in the news, stories and kinds of scam |
| Scam Map | `/map` | What is reported in each district |
| Report Center | `/report` | Tell a story, write a GD draft, correct a mistake |
| Evidence Vault | `/vault` | Proof locked on your own device |
| Case Tracker | `/tracker` | Your complaint to the wallet, police and cyber unit, step by step |
| Admin Dashboard | `/admin` | Staff only: what is waiting for a person |
| Research Dashboard | `/research` | What is rising, and all the numbers |

## Start it

You need [Docker](https://docs.docker.com/get-docker/).

```
docker compose up
```

Open <http://localhost:3000>. The first start takes a few minutes. It adds districts, scam types, emergency contacts, news sources, lessons and a few **fictional** stories marked "Sample".

Make yourself an admin, then sign in at <http://localhost:3000/sign-in>:

```
docker compose exec backend python manage.py createsuperuser
```

Remove the sample stories. Set `SAMPLES=0` in `.env` too, or the next start adds them again:

```
docker compose exec backend python manage.py import_archive   # adds the looked-up videos and posts
docker compose exec backend python manage.py remove_samples
```

## Start it without Docker

You need Python 3.13, Node 22.22 or newer, PostgreSQL 17, and Tesseract with the `eng` and `ben` languages for reading screenshots.

1. Create a PostgreSQL user and database named `scamguard`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`.
3. Start the API:

```
cd backend
pip install -r requirements-dev.txt
python manage.py migrate
python manage.py seed --samples
python manage.py runserver 8000
```

4. In a second terminal, start the site:

```
cd web
npm install
npm run dev
```

Without Redis, background jobs run at once and the hourly collection does not start by itself. Run it by hand:

```
cd backend
python manage.py collect
```

For the phone app, see [mobile/README.md](mobile/README.md).

## Keys

Everything works without keys. A missing one shows "Not connected" on the staff page **Sources**, and the rest carries on. Put keys in `.env`, never in the code.

| Setting | What it adds | Where to get it | Free limit | Without it |
|---|---|---|---|---|
| `YOUTUBE_API_KEY` | Scam videos from chosen channels and searches | [Google Cloud console](https://console.cloud.google.com/apis/library/youtube.googleapis.com) | [100 searches and 10,000 other units a day](https://developers.google.com/youtube/v3/determine_quota_cost) | News still arrives. Pasted YouTube links still play |
| `SAFE_BROWSING_API_KEY` | Google's list of dangerous links | [Google Cloud console](https://console.cloud.google.com/apis/library/safebrowsing.googleapis.com) | Free for [non-commercial use only](https://developers.google.com/safe-browsing) | Our own link checks: age, lookalikes, redirects |
| `ANTHROPIC_API_KEY` | Simpler explanations and summary drafts | [Claude Console](https://platform.claude.com/) | None, paid per use. The default is the cheapest current model | Fixed rules and ready-made sentences |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Browser alerts | `python manage.py vapid` | Free, made on your computer | Alerts are shown on the site |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHANNEL_ID` | Alerts in a Telegram channel | [@BotFather](https://core.telegram.org/bots#how-do-i-create-a-bot) | Free | Alerts are shown on the site |
| `EMAIL_HOST` and the other `EMAIL_` settings | Email alerts and weekly digest | Any SMTP account | Depends on the provider | Digests are written, not sent |
| `META_ACCESS_TOKEN` | Used together with the next row | A Meta developer app | Free | Posts still open in Facebook's own frame |
| `META_PAGE_CONTENT_APPROVED` | Reading public Facebook Pages | [Meta App Review](https://developers.facebook.com/docs/features-reference/page-public-content-access) | Free after approval | People paste links or send screenshots |
| `VOICE_MODEL` | Voice notes as text in Check a deal | `pip install -r requirements-voice.txt`, then a [faster-whisper](https://github.com/SYSTRAN/faster-whisper) model name such as `small` | Free, on your own server | People type what they heard |
| `CLAMAV_HOST` | Virus scan of pictures | Run [ClamAV](https://docs.clamav.net/) | Free | Pictures are still rebuilt from pixels |

To try Claude on your own computer you can sign in instead of making a key. A server needs a key.

```
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

Phone alerts have no key here. They need an Expo project and a Firebase key, described in [mobile/README.md](mobile/README.md).

## Test it

```
cd backend && pytest -q -n 4 && ruff check .
cd web && npm run typecheck && npm test
cd mobile && npm run typecheck && npm test
bash web/tests/leaks.sh http://localhost:3000 01712345678     # searches every public page for a text that must not be there
```

The tests that protect people: `test_leaks.py` (private data never becomes public), `test_identifiers.py` (numbers: masked, two reports, expiry), `test_fetcher.py` (blocked internet addresses), `test_accounts.py` (password guessing).

## Where things are

| Folder | What |
|---|---|
| `backend/checker` | Rules, link checks, reading screenshots |
| `backend/deals` | Comparing a whole deal, QR codes, lookalike pages, voice notes, private links |
| `backend/aether` | AETHER: what it answers and why |
| `backend/stories` | Stories, covering private details, comments |
| `backend/scams` | Scam library, cases, numbers, map, emergency papers, disputes |
| `backend/collector` | News collection and sources |
| `backend/engage` | Lessons, chats, alerts, family guardian |
| `backend/desk` | Staff area |
| `web/app/aether` | AETHER's portrait, strand map and WebGL scene |
| `web` | The site. React with server rendering |
| `mobile` | The phone app. Expo |
| `packages/api-client` | Typed API client, made from the API schema |

## Read next

- [Put it on a server](docs/DEPLOY.md)
- [Decisions and why](docs/DECISIONS.md)
- [Every source, and what was checked](docs/SOURCES.md)
- [Security, accessibility and speed review](docs/REVIEW.md)
- [Roadmap](docs/ROADMAP.md)

## Before the public can use it

- A Bangladeshi lawyer must check the privacy, terms, review and corrections pages. They are drafts.
- Fill in who runs the site, in `web/app/content/pages.server.ts`.
- A native speaker should check the Bangla. The interface in Bangla is off (`BANGLA_UI=0`) because most of it is not translated yet. The emergency steps are fully in Bangla.
- At least two people should share the review work every day.

## Credits

District map: [geoBoundaries](https://www.geoboundaries.org/), CC BY 4.0. Typefaces: Anek and Hind Siliguri, SIL Open Font License.
