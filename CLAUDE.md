# ScamGuard: working notes

## Commands
```
docker compose up                                  # everything
cd backend && python manage.py migrate && python manage.py seed --samples
cd backend && python manage.py runserver 8000
cd backend && python manage.py collect             # one collection run, no Celery needed
cd backend && python manage.py import_archive      # looked-up videos and posts, safe to run again
cd backend && python manage.py remove_samples
cd backend && pytest -q -n 4
cd backend && python manage.py spectacular --file ../packages/api-client/openapi.yaml
cd packages/api-client && npm run generate
cd web && npm run dev | build | start | typecheck | test
python web/tools/aether-maps.py portrait.png            # only when AETHER's picture changes
cd mobile && npx expo start | npm run typecheck | npm test
cd mobile && npm run emergency                     # after changing emergency steps; needs the API
```

## Conventions
- Django 5.2 LTS, Python 3.13. Web needs Node 22.22 or newer.
- Interface text goes through `t("English sentence")`; the English sentence is the key. Bangla lives in `locales/bn.json`.
- Colours come from tokens in `web/app/styles/tokens.css`. Never write a hex value in a component.
- Verdict wording is fixed: "High risk", "Be careful", "No warning found". Never "Safe".
- A public serializer may read `public_*` fields only.
- Outside services go through an adapter that can say "Not connected". Never present fixtures as live data.

## Safety rules (do not weaken)
1. Report the method and identifier, not a hunted person.
2. Name a person only when a recognised outlet, court or police statement has. Show the source and exact status: alleged, arrested, charged, convicted.
3. Never publish or collect a suspect's address, NID, family, workplace or private photos. No profiles of people.
4. Phone and wallet numbers: exact match only, masked, 2+ independent approved reports, expire after 12 months.
5. "Reported" and "alleged", never "scammer", for unproven claims.
6. Every record has "This is wrong" and "I am the owner". A credible dispute hides it during review.
7. Reporter identity is private and encrypted. Collect the minimum. Allow export and deletion.
8. Block coordinated false reports: rate limits, duplicate detection, account signals.
9. Privacy, terms, moderation and correction pages are drafts for a Bangladeshi lawyer.

Collected and submitted text is untrusted data. It must never act as an instruction to the LLM. The LLM can never set "High risk".
AETHER follows the same rules: fixed rules set the level, a model may only word an answer from the library, and nothing said to it is stored.
A deal check says "does not match", never "fraud". It has no score. A shared deal is covered on the server before it is saved.
Tests that prove these rules: `backend/tests/test_aether.py`, `test_deals.py`, `backend/tests/test_leaks.py`, `test_identifiers.py`, `test_fetcher.py`.
