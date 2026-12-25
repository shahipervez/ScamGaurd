# ScamGuard plan

Helps people in Bangladesh recognise a scam before they pay, tell their story if they were scammed, and follow new scams in the news and on YouTube.

## Architecture

```
 phone app (Expo) ─────────────┐
                               ▼
 browser ─► web/server.js ─► Django API (/api/v1) ─► PostgreSQL (full text + trigram)
            SSR + /api proxy        │
                                    ├─► Redis (cache, rate limits, Celery broker)
                                    └─► Celery worker + beat ─► RSS, sitemaps, GDELT, YouTube
```

- **One origin.** The Node server renders pages and proxies `/api` and `/media`, so the browser uses secure same-site session cookies with CSRF. The phone app uses tokens.
- **Every outside service is an adapter** with a "Not connected" state: YouTube, Safe Browsing, LLM, OCR, malware scan, Meta, Telegram, web push, email.
- **Two copies of anything a person writes.** The original is encrypted and staff-only. The public copy is redacted, and only it can reach a public serializer.

| Django app | Owns |
|---|---|
| `core` | District, ThemeSetting, SiteSetting, ModerationAction (audit), encryption, normalising, redaction, masking, contrast |
| `accounts` | User and role, sign-in, export, deletion |
| `scams` | ScamType, Case, Identifier, IdentifierReport, Dispute, OfficialStat, EmergencyContact, TrendSummary |
| `checker` | Rules engine, link checks, sandboxed fetcher, OCR, LLM adapter, CheckResult |
| `stories` | Story, StoryStep, StoryCluster, Evidence, Comment, Reaction |
| `collector` | Source, SourceRun, CollectedItem, QuotaUsage, pipeline |
| `engage` | Lesson, SimulatorScenario, Alert, Subscription, GuardianPair, GuardianQuestion |
| `desk` | Staff API: queue, sources, disputes, theme, alerts, audit |

`CheckRequest` and `CheckResult` from the brief are one table, `CheckResult`: a request row would only exist to hold message text we promise not to keep. `Role` is a field on User (four fixed roles).

## Publication gates

| Record | Public only when |
|---|---|
| Story, step, comment | A moderator approved it, and it is not hidden by a dispute |
| Evidence image | A moderator approved the redacted copy; originals never leave the staff area |
| Phone or wallet | Exact match only, masked, 2+ independent approved reports, under 12 months old, not disputed |
| Collected item | Trusted source + high relevance + no person or number detected, or a moderator approved it |
| Case naming a person | Has a legal status and a source link |
| District count | 5 or more |

## Phases

- [x] 1 Foundation: repo, Docker, auth, roles, data model, design tokens, app shell, CI
- [x] 2 Checker with the light-band hero, rules engine, result page
- [x] 3 Stories, evidence redaction, moderation, disputes, autopsy timeline
- [x] 4 Collection engine: news, YouTube, allowed Facebook routes
- [x] 5 Library, cases, map, trends, search, SEO
- [x] 6 Emergency mode, GD draft, evidence pack
- [x] 7 Simulator, lessons, pause card, guardian, alerts
- [x] 8 Mobile app
- [x] 9 Security, accessibility and speed review; deployment guide; report

Each phase ends with passing tests, screenshots at 390px and 1440px that were looked at and corrected, and one commit.
