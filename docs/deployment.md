# Production Deployment Guide (HTTPS + Docker Compose + Backups)

This guide covers deploying the Poultry Farm MIS on a Linux VPS with automatic HTTPS (required for PWA offline installation and smartphone microphone access for UC6 voice notes).

## 1. Prerequisites

- A Linux VPS (Ubuntu 24.04 LTS, >= 2 vCPU, >= 2 GB RAM, >= 20 GB disk).
- Docker Engine + Docker Compose plugin installed.
- A domain name (e.g. `mis.benengbahagia.id`) with an `A` DNS record pointing to the VPS public IPv4 address.
- Firewall open only on ports `22` (SSH), `80` (HTTP -> HTTPS redirect), and `443` (HTTPS). Do **not** expose PostgreSQL (`5432`) or FastAPI (`8000`) publicly.

## 2. Configure Secrets (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` on the server (`chmod 600 backend/.env`) and fill in real production values:

```env
DATABASE_URL=postgresql+psycopg://poultry:<STRONG_DB_PASSWORD>@db:5432/poultry
JWT_SECRET=<64-char random hex string from: openssl rand -hex 32>
CORS_ORIGINS=["https://mis.benengbahagia.id"]
FARM_TIMEZONE=Asia/Makassar
REGISTRATION_ENABLED=false
GEMINI_API_KEY=<your Google AI Studio API key, or leave empty to keep UC5/UC6/UC11 disabled>
GEMINI_MODEL=gemini-2.5-flash
GEMINI_TIMEOUT_SECONDS=60
```

> **Never commit `backend/.env` to Git.** Verify with `git status`.

## 3. Start the Production Stack

```bash
export DOMAIN=mis.benengbahagia.id
export POSTGRES_PASSWORD="<STRONG_DB_PASSWORD>"
docker compose -f docker-compose.prod.yml up -d --build
```

Caddy automatically obtains and renews a Let's Encrypt TLS certificate for `https://$DOMAIN`.

Verify health:

```bash
curl -fsS "https://${DOMAIN}/api/health"
# Expected: {"status":"ok"}
```

## 4. Create the First Farm & Owner Account (No Dev Seed in Production)

`docker-compose.prod.yml` sets `SEED_DEV_DATA=0` so demo passwords are never created in production. To create the first farm and owner account:

1. Temporarily set `REGISTRATION_ENABLED=true` in `backend/.env`, restart backend (`docker compose -f docker-compose.prod.yml up -d backend`), register the owner at `https://$DOMAIN/daftar`, then set `REGISTRATION_ENABLED=false` and restart backend again.
2. In the owner UI, go to **Lainnya -> Atur peternakan** to enter farm name, address, latitude/longitude (for Open-Meteo weather), egg weight, and feed alert threshold.
3. Add chicken houses, active flocks, and worker accounts under **Lainnya -> Kandang & flock** and **Lainnya -> Pengguna**.

## 5. Veterinarian Review Before Field Use (UC9 Safety)

Before workers rely on probable-cause rankings (`UC9`):

1. Review `backend/ml/conditions.json` with the farm's veterinarian.
2. Once approved, fill in `"reviewed_by"` (veterinarian name & license), `"reviewed_on"` (ISO date), and change `"status"` from `"DRAFT_NOT_VET_REVIEWED"` to `"VET_REVIEWED"`.
3. Rebuild and redeploy so the `"Draf: belum ditinjau dokter hewan"` banner clears while `"Ini bukan diagnosis. Hubungi dokter hewan."` remains permanently visible.

## 6. Daily Automated Backups & Restore Test

Make scripts executable:

```bash
chmod +x scripts/backup.sh scripts/restore.sh
```

Schedule a daily cron job (`crontab -e`) at 02:00 WITA:

```cron
0 2 * * * cd /opt/poultry-farm-mis && /opt/poultry-farm-mis/scripts/backup.sh /var/backups/poultry >> /var/log/poultry-backup.log 2>&1
```

Copy `/var/backups/poultry` off-server (e.g., via `rclone` or encrypted object storage) nightly.

### Monthly Restore Drill

Test restoring into a staging directory/VPS at least once before field pilot:

```bash
./scripts/restore.sh /var/backups/poultry/db-YYYYMMDDTHHMMSSZ.sql.gz /var/backups/poultry/photos-YYYYMMDDTHHMMSSZ.tar.gz
```

Confirm:
- Login works, recent daily records and alerts appear, and uploaded photos load in the browser.
- `curl -fsS https://<staging-domain>/api/health` returns `{"status":"ok"}`.
