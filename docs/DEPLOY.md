# Put ScamGuard on a server

The whole site runs on one small Linux server with Docker.

## Which server

| Choice | Cost | Notes |
|---|---|---|
| Any small VPS | A few dollars a month | Simplest. We suggest 2 processors and 4 GB of memory. We have not measured the smallest that works |
| Oracle Cloud Always Free | Free | [2 Arm processors and 12 GB](https://docs.oracle.com/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm). Oracle may take back a server that sits idle, so keep backups elsewhere |
| Render free plan | Free | **Do not use it for real reports.** [Free databases stop after 30 days and are then deleted](https://render.com/docs/free), and the free plan has no background workers |

Limits were read on 25 December 2026. Look again before you choose.

Reports hold private stories. Ask your lawyer whether they may be stored outside Bangladesh.

## Steps

1. Point your domain's `A` record at the server. Open ports 80 and 443 only, plus SSH for yourself.

2. Install Docker, then get the code onto the server.

3. Make the settings file:

```
cp .env.example .env
chmod 600 .env
```

4. Fill in these lines. Use a different random text for each secret.

| Setting | Value |
|---|---|
| `DEBUG` | `0` |
| `SAMPLES` | `0` |
| `SITE_DOMAIN` | `scamguard.example` |
| `PUBLIC_URL` | `https://scamguard.example` |
| `ALLOWED_HOSTS` | `scamguard.example,backend,127.0.0.1` |
| `TRUSTED_PROXY_COUNT` | `2` (Caddy, then our Node server) |
| `SECRET_KEY` | `openssl rand -hex 48` |
| `LOOKUP_HMAC_KEY` | `openssl rand -hex 32` |
| `POSTGRES_PASSWORD` | `openssl rand -hex 24` |
| `FIELD_ENCRYPTION_KEYS` | `openssl rand -base64 32 \| tr '+/' '-_'` |

5. Start it:

```
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
docker compose exec backend python manage.py createsuperuser
```

6. Check it:

```
curl -s https://scamguard.example/healthz
docker compose exec backend python manage.py check --deploy
```

The deploy check still lists two notes about HTTPS. Caddy already sends visitors to HTTPS, and the "preload" list is your choice.

Do not get `TRUSTED_PROXY_COUNT` wrong. Too high, and a visitor can pretend to have another address and pass the limits. Too low, and all visitors share one limit. If you put Cloudflare in front, add 1.

## Keep the keys safe

- Save `FIELD_ENCRYPTION_KEYS` and `LOOKUP_HMAC_KEY` in a password manager, **away from the backups**. Without the first, every private story is lost. With it, anyone who has a backup can read them.
- To change the encryption key, put the new one first and keep the old one: `new,old`. New data uses the first. All of them can read.
- Changing `LOOKUP_HMAC_KEY` breaks number lookup and tracking codes.

## Backups

Every night, copy the database and both picture folders to another place:

```
docker compose exec -T db pg_dump -U scamguard -Fc scamguard > scamguard.dump
docker compose cp backend:/app/private_media ./private_media
docker compose cp backend:/app/media ./media
```

Delete backups after 30 days. The privacy page promises that private things are deleted, and an old backup breaks that promise. Practise a restore once:

```
docker compose exec -T db pg_restore -U scamguard -d scamguard --clean < scamguard.dump
```

## The copy on Vercel

The public site at scamguard-bd.vercel.app runs from `vercel.json`: two containers (web and backend), five schedules and a Neon database. It is not connected to GitHub, so a push changes nothing there. To put a new version up, from the top folder:

```
npx vercel link --project scamguard-bd
npx vercel deploy --prod
```

Containers there do not run database changes. Run `python manage.py migrate` against the live database **before** the deploy, and `python manage.py seed` after it if the library, contacts or districts changed. Keep `SAMPLES=0`. To go back, promote the earlier deployment in Vercel. The new tables do not disturb the older version.

## Update

```
git pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Database changes run at start. Take a backup first.

## Every day

- Open the staff area at `/desk`. Read new stories, corrections (within 3 days) and held news.
- Look at **Sources**. A failing source says why and never stops the others. Turn it off if it keeps failing.
- Watch `/healthz` with any free uptime service.

## Before you open it

- [ ] `DEBUG=0` and `SAMPLES=0`
- [ ] The lawyer has checked the policy pages, and the owner's name and address are filled in
- [ ] Staff accounts have long passwords. Two-step sign-in is not built. Until it is, consider allowing `/control` only from your own address in the Caddyfile
- [ ] Emergency numbers were called and checked again
- [ ] A backup was restored once
- [ ] Two people can review, so that nobody reviews alone
