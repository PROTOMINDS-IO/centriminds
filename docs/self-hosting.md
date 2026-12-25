# Self-hosting

With Docker, CentriMinds is one container that keeps everything in one data
volume. This page covers the settings, using it from other computers,
accounts, backups and updates. For yourself alone,
[the download](desktop.md) needs no Docker.

## On your own computer

With Docker (Docker Desktop on Windows and macOS), in a copy of this
repository:

```bash
docker compose up -d --build --wait     # `make up` does the same
```

Then open http://localhost:3000 and create your account. It needs no
settings: only this computer can reach it, it signs sessions with a secret it
made itself, and once the first account exists sign-up is closed.

## Settings

All optional. Copy `.env.example` to `.env`, change what you need and start
the app again.

| Variable | Default | |
| --- | --- | --- |
| `LISTEN` | `127.0.0.1:3000` | Address and port on which Docker publishes the app; read by `docker-compose.yml` only. |
| `ALLOW_REGISTRATION` | unset | Unset, only the first visitor can create an account. `false`: nobody can. `true`: everyone who can open the page. |
| `REGISTRATION_EMAILS` | empty | Comma-separated addresses that may sign up at any time, and no others. |
| `JWT_SECRET` | made on first start | Signs the sessions; at least 32 characters (`openssl rand -hex 32`). The app's own is kept in the data volume. |
| `JWT_EXPIRE_DAYS` | `7` | Days a sign-in lasts (1–90). |
| `JWT_ALGORITHM` | `HS256` | `HS256`, `HS384` or `HS512`. |
| `MAX_UPLOAD_MB` | `100` | Largest measurement file (1–1024). |
| `AUTH_ATTEMPTS_PER_MINUTE` | `10` | Sign-in and sign-up attempts per visitor. |
| `FORWARDED_ALLOW_IPS` | `127.0.0.1` | Reverse proxies whose word about the visitor's address is taken ([On a server](#on-a-server)). |
| `API_DOCS` | `false` | `true` serves interactive API documentation at `/docs`. |
| `DATA_DIR` | `/data` | The database and the uploads. Without Docker: `./data`, or the folder in [docs/desktop.md](desktop.md#your-data) for the download. |

A wrong value stops the start; `docker compose logs` names it.

## In your network

`LISTEN=0.0.0.0:3000` in `.env` lets other computers open it at
`http://<this computer's address>:3000`. The connection is not encrypted, so
use this only in a network you trust, and create your own account first:
whoever opens a new instance first owns it.

## On a server

Put a reverse proxy with HTTPS in front. With a domain that points to the
server, [Caddy](https://caddyserver.com/) does that and gets the certificate
by itself. Save this as `docker-compose.override.yml`, which Compose reads on
its own:

```yaml
services:
  centriminds:
    ports: !reset [] # only Caddy reaches the app …
    environment:
      FORWARDED_ALLOW_IPS: "*" # … so it can believe what Caddy says about visitors
  caddy:
    image: caddy:2
    command: >-
      caddy reverse-proxy --from centriminds.example.com --to centriminds:3000
      --header-down "Strict-Transport-Security: max-age=31536000"
    ports: ["80:80", "443:443"]
    volumes: ["caddy_data:/data"]
    restart: unless-stopped

volumes:
  caddy_data:
```

Before it is public, create your account: otherwise the first visitor does.

```bash
docker compose up -d --build --wait centriminds
docker exec centriminds centriminds users add you@example.com --name "Your Name"
docker compose up -d
```

If you have a reverse proxy already, let it forward to `127.0.0.1:3000` and
leave `ports` as it is. The sign-in limit counts attempts per visitor, so the
app has to know who is asking: the proxy must send `X-Forwarded-For`, and
`FORWARDED_ALLOW_IPS` must name the address the proxy connects from. For a
proxy on the same machine that is Docker's own network,
`FORWARDED_ALLOW_IPS=172.16.0.0/12,192.168.0.0/16`.

## Accounts

There is no administrator in the web app. Whoever can run commands on the
machine manages the accounts:

```bash
docker exec centriminds centriminds users list
docker exec centriminds centriminds users add bob@example.com --name Bob
docker exec centriminds centriminds users password bob@example.com
docker exec centriminds centriminds users disable bob@example.com
```

`add` and `password` print a generated password, once; its owner changes it in
*Settings*. A disabled account cannot sign in and keeps its data; `enable`
lets it in again.

## Backups

Only the data needs a backup: the database and the uploaded measurement
files. An archive is a consistent snapshot taken while the app keeps running,
with a checksum for every file.

```bash
docker exec centriminds centriminds backup create --stdout > centriminds.tar.gz
docker exec -i centriminds centriminds backup verify - < centriminds.tar.gz
```

PowerShell before version 7.4 damages binary data on its way into a file, which
`verify` would then report: on Windows, run these two in the Command Prompt.

A restore verifies the archive before it touches anything, and moves the data
it replaces to `.pre-restore-<utc>/` in the data volume instead of deleting
it. The app must be stopped:

```bash
docker compose stop
docker compose run --rm -v "$PWD:/backup:ro" centriminds \
  backup restore /backup/centriminds.tar.gz --force
docker compose up -d --wait
```

Keep archives somewhere else than the machine they came from: they hold your
measurements and your users' password hashes. The secret that signs sessions
is not in them, so after a restore on a new machine everyone signs in again.

## Updates

Take a backup, then:

```bash
git pull
docker compose up -d --build --wait --remove-orphans
```

Changes to the database are applied when the app starts. An older version
cannot read a newer database: to go back, restore the backup as well. A copy of
the database from before the update also stays in the data volume, in
`.pre-update-<utc>/`.

## A folder instead of a volume

To see the files on your disk, mount a folder as `/data`. The app runs as user
1000, so on Linux either give it the folder (`chown 1000 centriminds-data`) or
run it as yourself, in `docker-compose.override.yml`:

```yaml
services:
  centriminds:
    user: "1001:1001" # your `id -u` and `id -g`
    volumes: !override
      - ./centriminds-data:/data
```

Use a local disk: SQLite's locking is not reliable on network shares.
