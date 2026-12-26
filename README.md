# Fretshift

Guitar practice for faster, cleaner moves between frets and chords. It listens through a microphone or audio interface, shows where each finger goes next, and gives more practice to the moves you find hardest.

The design is described in [docs/spec.md](docs/spec.md).

## Run it in a container

```sh
docker compose up -d --build
```

Open http://localhost:8080 on the same machine.

### Using it from an iPad, phone or another computer

Browsers only allow the microphone over **https** (or on `localhost`). There are three ways to get that. Put the settings in a `.env` file next to `compose.yaml`.

**1. You already have a reverse proxy with https.** Keep the defaults and point the proxy at port 8080.

**2. You have a domain that points to this machine, reachable from the internet.** Certificates are fetched and renewed automatically.

```sh
SITE_ADDRESS=fretshift.example.com
HTTP_PORT=80
HTTPS_PORT=443
```

**3. Home network only.** The container makes its own certificate. The name must resolve to this machine on your network.

```sh
SITE_ADDRESS=fretshift.home.arpa
SITE_TLS=tls internal
HTTP_PORT=80
HTTPS_PORT=443
```

Each device has to trust that certificate once. Copy it out with the command below, then install and trust it on the device.

```sh
docker compose cp fretshift:/data/caddy/pki/authorities/local/root.crt fretshift-ca.crt
```

Keep the address the same once you start using the app. Progress is stored in the browser per address. The Progress screen can save and load a copy.

## Run it on GitHub Pages

Pages serves the app over https, so the microphone works on every device with no certificates to set up.

1. In the repository, open **Settings > Pages** and set the source to **GitHub Actions**. For a private repository this needs a paid GitHub plan.
2. Open **Actions > Publish to GitHub Pages** and choose **Run workflow**. The workflow must be on the `main` branch first.

After that, every push to `main` publishes a new version. The site itself is public, even when the repository is private. Progress stays in each visitor's own browser.

## First use

1. Open **Sound**, turn on the input and check that the bar moves when you play.
2. Use **Match the timing** once for each input, so the app allows for its delay.
3. Go to **Practise** and start a session.

A clean amp tone is easiest to hear. Avoid Bluetooth headphones, as they add a delay.

## Development

Needs Node 22 or later.

```sh
npm install
npm run dev        # start on http://localhost:5173
npm test           # unit tests
npm run build      # type check and production build
```

| Folder | Contents |
|---|---|
| `src/music` | Notes, chords, fingerings and drill patterns |
| `src/audio` | Pitch, strum and chord detection, plus browser audio |
| `src/engine` | Timing, scoring and speed changes |
| `src/progress` | Saved results, statistics and session planning |
| `src/screens`, `src/ui` | What you see |

`music`, `engine`, `progress` (apart from `store.ts`) and the detectors in `audio` do not use the browser, so they can be tested without a guitar.
