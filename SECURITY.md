# Security

## Reporting a vulnerability

Please report security problems privately, not in an issue or a pull
request: with *Report a vulnerability* on the
[repository's Security tab](https://github.com/protominds-io/centriminds/security)
(GitHub's private vulnerability reporting), or by email to
[info@protominds.io](mailto:info@protominds.io) with "Security" in the
subject. Describe what you found, how to reproduce it and which version it
affects. You will get an acknowledgement and hear back when a fix is
released.

Fixes come with the next version; older versions are not maintained.

## Running your own instance

There is no hosted version of CentriMinds: every instance is run by the
people who use it. Get it only from this repository's
[releases](https://github.com/protominds-io/centriminds/releases);
[docs/desktop.md](docs/desktop.md#when-windows-or-macos-warn) shows how to
check where a download was built. On anything but your own computer (the
commands are in [docs/self-hosting.md](docs/self-hosting.md)):

- **Create your account before others can reach it**: whoever opens a new
  instance first owns it. After that, sign-up is closed unless you open it
  (`ALLOW_REGISTRATION`, `REGISTRATION_EMAILS`).
- **Put TLS in front**: the app speaks plain HTTP. Use a reverse proxy that
  terminates TLS and sends HSTS, and do not publish the app's port directly
  to the internet.
- **Name that proxy** in `FORWARDED_ALLOW_IPS`: the sign-in rate limit counts
  per client IP. The app ignores `X-Forwarded-For` from anyone it was not
  told about, so behind an unnamed proxy all visitors count as one. Name only
  addresses that nothing but the proxy can connect from.
- **Keep it updated**: take each new version, and keep the host's operating
  system and Docker patched.

## How the application is protected

- **Accounts**: passwords are hashed with bcrypt (at least 8 characters, at
  most bcrypt's 72 bytes). Sign-in and sign-up are rate limited per client
  IP, which a client cannot set with a header. By default only the first
  visitor can create an account. A failed sign-in does not tell whether the
  address has an account, neither by its message nor by its timing.
- **Sessions**: one signed JWT per sign-in, valid for `JWT_EXPIRE_DAYS`
  (7 by default) and kept in the browser's local storage. Each token carries
  the account's session version, and the API refuses it once that has moved
  on: changing the password signs the account out on every other device,
  and *Sign out everywhere* (Settings) ends every session, the current one
  included. The signing secret is random and made by the instance itself on
  its first start, in a file only it can read; there is no default one.
- **The download** has no password. It listens on 127.0.0.1 only, and the
  program opens the browser with a ticket: signed with that same secret, so
  only someone who can read the data folder can make one, and good for one
  sign-in within ten minutes (`backend/app/tickets.py`). Websites open in the
  same browser and other users of the computer have none.
- **Data**: every measurement belongs to one account. The API checks ownership
  on each request and answers 404 for anyone else's, so its existence does not
  leak.
- **Browser**: a Content-Security-Policy that allows scripts only from the
  app's own origin (no inline scripts), plus `nosniff`, referrer,
  permissions and opener policies (`backend/app/web.py`). The app makes no
  third-party requests; its fonts are self-hosted.
- **Uploads**: the size is capped (`MAX_UPLOAD_MB`), and a larger body is cut
  off while it arrives. `.odx` files are parsed as data, with limits on their
  size and axes, and never executed.
- **The container** runs as a non-root user without any capabilities, on a
  read-only file system: it can write to its data volume and to `/tmp`, not
  to its own code. Compose publishes it to the computer it runs on only.
- **Repository**: no secrets are committed. CI scans every commit with
  gitleaks (`.gitleaks.toml`), and `.env` files are ignored by Git.

## Known limitations

- Sessions end all at once, not one device at a time, and there is no list
  of where the account is signed in. Signing out forgets the token in that
  browser only: a copy taken earlier stays valid until it expires or the
  account's sessions are ended (by a password change or *Sign out
  everywhere*).
- On Linux, the download hands its ticket to the browser on the command line,
  which every user of the computer can list. Someone who is logged in at the
  same time and watches for it could sign in before the browser does. On a
  machine shared with people you do not trust, run a server with accounts
  instead.
- Rate limits are counted inside the API process. That is exact for one
  instance, which is how CentriMinds is meant to run; several would need a
  shared store.
