# The download

CentriMinds as a program for your own computer: one folder with everything in
it, for Windows 10 and 11, macOS 14 or newer, and Linux. For several people,
run it [on a server](self-hosting.md) instead.

## Start and stop

| | |
| --- | --- |
| Windows | Double-click `CentriMinds.exe`. Extract the archive first: the program does not start from inside it. |
| macOS | `centriminds/centriminds` in the Terminal, or double-click `centriminds` |
| Linux | `centriminds/centriminds` in a terminal |

CentriMinds opens in your browser, without a sign-in. The window beside it is
the running program: close it, or press Ctrl+C in it, to stop. Closed the
browser tab, or want a second one? Start the program again: it finds the one
that is running and opens another tab.

Only this computer can reach it. Other users of the same computer cannot open
it either: the browser gets in with a key that only the program can make, and
that works once.

In a terminal there are a few options:

```bash
centriminds --help                      # every command
centriminds open --port 3100            # another address than http://127.0.0.1:3000
centriminds open --no-browser           # print the address instead of opening it
DATA_DIR=/some/folder centriminds       # keep the data somewhere else
```

## When Windows or macOS warn

The downloads are not signed with a certificate from Microsoft or Apple, which
cost money every year. So both systems say that they do not know the program:

- **Windows** shows *Windows protected your PC*: choose *More info*, then *Run
  anyway*. Where [Smart App Control](https://support.microsoft.com/en-us/topic/what-is-smart-app-control-285ea03d-fa88-4d56-882e-6698afdb7003)
  is on, Windows 11 blocks every program like this one and makes no exceptions;
  use Docker there.
- **macOS** holds back unsigned programs that a browser downloaded. The two
  Terminal commands in the [README](../README.md#macos) avoid that.

You need not take our word for what is in a download. GitHub built it from the
source code in this repository and signed a statement about it, which
[GitHub's command line](https://cli.github.com/) checks:

```bash
gh attestation verify centriminds-windows-x64.zip --repo protominds-io/centriminds
```

`SHA256SUMS` on the release page has the checksums.

## Your data

Everything stays in one folder on your computer:

| | |
| --- | --- |
| Windows | `%LOCALAPPDATA%\CentriMinds` |
| macOS | `~/Library/Application Support/CentriMinds` |
| Linux | `~/.local/share/centriminds` |

For a **backup**, stop CentriMinds and copy that folder. Or let it write one,
with checksums and while it runs:

```bash
centriminds backup create --out /path/to/backups
centriminds backup restore /path/to/backups/centriminds-….tar.gz --force   # stop it first
```

**A new version**: stop CentriMinds, delete the program's folder and unpack the
new one. The data folder stays as it is, and the new version brings it up to
date when it starts.

**Back to an older version**: that one cannot read data that a newer version
has brought up to date. A copy of the database from before is in the data
folder, in `.pre-update-<date>`. Stop CentriMinds, delete `app.db` and, if they
are there, `app.db-wal` and `app.db-shm`, and move the `app.db` of that copy in
their place. What you have added since the update is not in it.

**To remove it**, delete the program's folder, and the data folder if you do
not need your measurements any more.

## Moving to a server

Restore a backup of your computer's data on the server
([Backups](self-hosting.md#backups)). Your account there is called
`me@localhost`; give it a password to sign in with:

```bash
docker exec centriminds centriminds users password me@localhost
```

The other way round works too: restore a server's backup on your computer, and
the program opens the first account in it.
