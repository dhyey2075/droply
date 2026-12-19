# Droply

File library app with document Q&A (RAG).

## Prerequisites

- Node.js 20+
- Python 3.12+ (for the RAG chat API and indexing worker)
- Redis (Docker Compose in this repo, or any Redis reachable at `REDIS_URL`)
- Env vars configured in `.env` (see `RAG_INGEST_URL`, `RAG_INTERNAL_KEY`, `REDIS_URL`, etc.). Copy from `.env.example` as a starting point.

## Docker Compose (Next + RAG + worker + Caddy)

From `droply`, with `.env` filled in both `droply` and `droply-rag`. For local access, set `DOMAIN=localhost` and `NEXT_PUBLIC_APP_URL=http://localhost` in `droply/.env`:

```bash
IMAGE_TAG=local docker compose up --build -d
```

Open `http://localhost`. The local images use your machine's native architecture; the `local` tag keeps them separate from images prepared for the VPS.

| Service | Container | Public |
| --- | --- | --- |
| Traefik (VPS) | `traefik` | `:80` / `:443` |
| Caddy | `caddy` | internal (Traefik → Caddy → Next) |
| Next.js | `web` | internal only |
| RAG chat | `rag` | internal only |
| Indexing worker | `worker` | internal only |
| Redis | `redis` | internal only |

On the VPS, **Traefik** owns 80/443 and routes by hostname. Droply Caddy stays internal so you can add more apps on the same machine. Local `docker compose up` still publishes Caddy on 80/443.

Caddy reverse-proxies to Next. Next talks to RAG at `http://rag:8001`. Redis is not published.

### Build and push images (local machine)

Build on a machine with enough RAM, then push to Docker Hub. Do not compile Next on a small VPS.

From `droply` (PowerShell). `NEXT_PUBLIC_*` values are baked into the web image at build time:

```powershell
$env:DOCKERHUB_USER = "YOUR_DOCKERHUB_USERNAME"
$env:IMAGE_TAG = "latest"
$env:NEXT_PUBLIC_APP_URL = "https://droply.dhyeyparekh.in"

docker login

docker compose -f docker-compose.yml -f docker-compose.build-amd64.yml build web rag
docker compose -f docker-compose.yml -f docker-compose.build-amd64.yml push web rag
```

That publishes:

- `YOUR_DOCKERHUB_USERNAME/droply-web:latest`
- `YOUR_DOCKERHUB_USERNAME/droply-rag:latest`

Create those repos on Docker Hub (or let the first push create them). Keep them public, or run `docker login` on the VPS so it can pull private images.

### VPS deploy

1. Point a DNS **A record** at the VPS (`droply.dhyeyparekh.in` or whatever you set as `DOMAIN`).
2. Open **80** and **443** on the firewall. Nothing else needs to be public.
3. On the VPS, clone `droply` and `droply-rag` as siblings, copy `.env` files.
4. In `droply/.env` set:

```env
DOMAIN=droply.dhyeyparekh.in
NEXT_PUBLIC_APP_URL=https://droply.dhyeyparekh.in
DOCKERHUB_USER=YOUR_DOCKERHUB_USERNAME
IMAGE_TAG=latest
```

5. In Clerk, add that HTTPS origin (and sign-in redirect URLs).
6. Start **Traefik once** (shared by every app). Copy `droply/traefik/` to the VPS (for example `/var/www/traefik`), then:

```bash
# Droply's Caddy must not bind 80/443 anymore
cd /var/www/DroplyProject/droply
docker compose -f docker-compose.yml -f docker-compose.vps.yml down

cd /var/www/traefik
echo 'ACME_EMAIL=you@example.com' > .env
docker compose up -d
```

7. Copy the latest `docker-compose.yml`, `docker-compose.vps.yml`, and `Caddyfile` onto the Droply folder, then pull and run (no `--build`):

```bash
cd /var/www/DroplyProject/droply
docker compose -f docker-compose.yml -f docker-compose.vps.yml pull
docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d
```

Traefik gets the Let’s Encrypt cert and proxies `https://$DOMAIN` → Droply Caddy → Next. Logs: `docker compose logs -f caddy web worker rag` (Droply) and `docker compose logs -f` in the Traefik folder.

To add another app, join the `proxy` network and label it (change the hostname and port):

```yaml
networks:
  proxy:
    external: true
    name: proxy
services:
  web:
    networks: [default, proxy]
    labels:
      - traefik.enable=true
      - traefik.docker.network=proxy
      - traefik.http.routers.otherapp.rule=Host(`other.example.com`)
      - traefik.http.routers.otherapp.entrypoints=websecure
      - traefik.http.routers.otherapp.tls.certresolver=le
      - traefik.http.services.otherapp.loadbalancer.server.port=3000
```

Stop Droply with `docker compose down` (Traefik stays up).

## Local processes (without Docker)

Local development needs **four** processes running together.

### 1. Redis (port 6379)

From `droply`:

```bash
docker compose up redis
```

### 2. Next.js app (port 3000)

From `droply`:

```bash
npm install
npm run dev
```

App: [http://localhost:3000](http://localhost:3000)

### 3. Indexing worker (BullMQ, Python)

This process does download / chunk / embed / upsert. It is **not** the FastAPI server.

From `droply-rag`:

```bash
.\.venv\Scripts\activate
python -m app.ingest.worker
```

Consumes the `indexing` queue and the `indexing-dlq`. Failed jobs retry with exponential backoff + jitter, then move to the DLQ for slower retries.

### 4. Droply RAG chat API

Chat only (`/health`, `/chat`). Do not send ingest traffic here.

From `droply-rag`:

```bash
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8081
```

Health: [http://localhost:8081/health](http://localhost:8081/health)

Droply `.env` (chat still uses the RAG URL):

```env
RAG_INGEST_URL=http://localhost:8081
RAG_INTERNAL_KEY=dev-rag-internal-key-change-me
REDIS_URL=redis://127.0.0.1:6379
```

droply-rag `.env` also needs `REDIS_URL` and `APP_URL=http://localhost:3000` so the worker can publish indexing SSE.

If 50 files upload at once, all jobs are enqueued immediately, but only `INDEX_CONCURRENCY` run at a time; the rest stay `PENDING` until a slot frees.

## Quick reference

| Service          | Command                                      | URL                    |
| ---------------- | -------------------------------------------- | ---------------------- |
| Redis            | `docker compose up redis`                    | redis://127.0.0.1:6379 |
| Next.js          | `npm run dev`                                | http://localhost:3000  |
| Indexing worker  | `python -m app.ingest.worker` (droply-rag)   | —                      |
| RAG chat API     | `uvicorn main:app --reload --port 8081`      | http://localhost:8081  |

## Useful scripts

```bash
npm run db:push
npm run db:studio
npm run db:enable-pgvector
npm run lint
npm run build
```

## Learn More

- [Next.js Documentation](https://nextjs.org/docs)
- [BullMQ](https://docs.bullmq.io/)
- [droply-rag README](../droply-rag/README.md) (sibling folder)

### Trash retention

Apply [scripts/trash-retention.sql](scripts/trash-retention.sql) once before deploying
to an older database. It adds the timestamp and expiry index and gives undated
Trash entries a full 30 days from migration. It does not delete any files.

The standalone Next.js production server starts a cleanup pass 30 seconds after
startup and repeats hourly. Restore closes after exactly 30 days (UTC). The
next pass removes expired ImageKit objects and database rows, retrying storage
failures on subsequent passes. Keep the server running for automatic cleanup.
Development and build processes do not schedule cleanup. Set
`TRASH_CLEANUP=off` to disable the timer for a production preview.

### Optional video streaming

Select a video (up to 100 MB) and check **Make this streamable**. Uploads keep
the original on ImageKit. The file menu also supports conversion after upload
and retry after failure. Select **Play stream** or the play icon to watch.
Playback uses hls.js with native HLS fallback. The stream is private to the
signed-in owner. Existing copy and share actions still use the original.

- Deploy the updated Compose files together with the web image. From a source
  checkout with the existing environment configured, run
  `docker compose build web` followed by `docker compose up -d web video-worker`.
  Both services use the same image. In the VPS deployment, pull and start
  both services with the existing VPS overlay.
- The worker requires Docker Engine 26+ with volume subpaths, a Linux Docker
  socket and an amd64 host or amd64 emulation. The first job pulls a pinned
  FFmpeg image. The worker is a trusted service with host Docker privileges.
  Keep Redis private. The web and FFmpeg containers have no Docker socket.
- For local development, run Redis and Docker, then run
  `node --env-file=.env video/worker.cjs` alongside `npm run dev` from the same
  directory. Both processes must use the same Redis URL and working directory.
  The default local output directory is `.hls`. Compose uses a persistent
  `droply-hls` volume. Back it up with application data.
- `POST /api/videos/{id}` queues a conversion. The indexing SSE connection
  sends `video` events for queued, converting, ready and failed jobs. The
  authenticated playlist is `/api/videos/{id}/index.m3u8`. Each job creates
  a network-disabled FFmpeg container with a 30-minute timeout and automatic
  removal. Output is a single H.264/AAC rendition, up to 1080p, with four-second
  segments. Moving a file to Trash blocks playback immediately. Permanent
  cleanup also removes its stream.
- Run `node --test video/convert.test.cjs` to check conversion and failure
  cleanup with a generated sample. No ImageKit or Clerk credentials are needed.
