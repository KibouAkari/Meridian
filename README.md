# Meridian

An interactive Earth atlas with a textured globe, street search, dated satellite imagery and independently selectable feeds. The launch view works with its bundled geography even when providers are offline. The globe texture is a static geographic reference. Current activity comes from the individual layers.

## Run locally

Use Node.js 24 LTS. No package installation, build step, database or account is required for the core app.

```sh
npm start
```

Open <http://127.0.0.1:3000>. Use `npm test` for the offline regression suite. Live feeds need outbound HTTPS. Optional credentials can be loaded with `node --env-file=.env server.mjs`. Never put a secret in `public/`.

## Try the atlas

1. Drag the globe or rotate it using arrow keys. Click a marker to inspect its source and details. Click open terrain for local weather.
2. Select **Zürich Airport**, then enable **Aircraft**. The feed follows the centre of the view. Use **Aviation audio** to open the airport's publisher listing. It covers receivers at an airport, not a conversation matched to a particular aircraft.
3. Select **Gulf of Finland** and enable **Vessels**. Pick a vessel to inspect speed, heading and report time, then request its available metadata.
4. Choose **Satellites** → **Find ISS**. In its card, use **Show predicted orbit** for a 90 minute ground track. The layer menu also offers bright satellites and a paged active catalogue.
5. In **Map**, choose **Satellite** and a date to inspect NOAA-20 VIIRS imagery. Enable **Weather radar** and use its layer options to step through available observations. Radar has regional coverage. Blank or unavailable tiles can occur.
6. Choose **Public cameras** for California traffic camera districts or an optional nearby Windy catalogue. Selected snapshots load on demand. Regional streams with a publisher HLS URL open externally. In **Broadcast radio**, search a station by name and press play in its card.
7. Submit a place, street, country, region or loaded signal in the search field. Exact local names appear first. Local matches remain available when Photon is offline. For an airport outside the built-in catalogue, enter its ICAO code in Aviation audio options.

The checkbox enables a layer. The layer name opens its options. The compact layout moves the sidebar behind **Layers**.

## Coverage and prerequisites

| Feature | What is implemented | Requirements and limits |
| --- | --- | --- |
| Globe and atlas | Rotatable textured Earth, geographic picking, country outlines and labels | Bundled assets. Borders are cartographic references. |
| Street search and map | Photon geocoding and OpenStreetMap raster street tiles | Internet. Public services are capacity limited. |
| Weather | Open-Meteo point conditions, RainViewer radar and frame selector | Modelled weather and radar observations have different timestamps and coverage. |
| Satellite imagery | NASA GIBS daily VIIRS true colour imagery with date control | Swaths, darkness, clouds and processing latency affect availability. This is distinct from the globe texture. |
| Aircraft | Regional ADS-B reports with callsign, registration, type, barometric altitude, speed, track and report time when provided | Approximately 250 nautical miles around the rounded centre. Reception, aircraft equipment and provider rules affect coverage. No airline schedule or booking data. |
| Vessels | Finland's available reports and vessel metadata. Optional AISStream receiver | Worldwide-capable mode needs your AISStream key and a running relay. Coverage depends on receivers and configured areas. |
| Satellites and ISS | Bright, station and active GP catalogues, SGP4 positions, predicted orbit, object epoch and NORAD ID | CelesTrak availability. Predicted positions depend on element age. |
| Cameras | Six publisher destinations, 12 selectable Caltrans district feeds, optional nearby Windy results | Districts load individually. Windy requires an API key. Inventory and online status vary. No fixed camera count is claimed. |
| Broadcast radio | Map points and native audio controls for geolocated HTTPS stations, plus name search | Up to 700 results per query. Stations may go offline or use unsupported codecs. |
| ATC and ISS audio | Ten airport shortcuts, ICAO search, publisher links and scheduled ARISS contacts | In-app audio is available when you supply a permitted public stream in `public/licensed-audio.js`. No continuous ISS voice feed is supplied. |

## Create your GitHub repository

Create an empty repository under your account. Leave README, licence and gitignore unchecked because the project already contains files. Run these commands inside the extracted Meridian directory, replacing OWNER and REPO with your choices.

```sh
git init -b main
git add .
git commit -m "Add Meridian Earth atlas"
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
```

## Vercel

Import the new repository in Vercel. Choose **Other**, the repository root and Node.js 24. The checked-in configuration selects `public` for static output. Leave build and install commands empty. The Node function at `api/feed.mjs` exposes `/api/feed`. A static-only host serves the globe but cannot run the feed API.

Optional project variables are `WINDY_WEBCAMS_KEY`, `ADSB_API_KEY` and `AIS_RELAY_URL`. The keyless aircraft tier allows 500 requests per day per IP; pick an appropriate key for heavier usage. Configure preview and production separately, then redeploy after changes. The relay URL must reach your server over HTTPS from Vercel. Vercel's localhost refers to its own function. Run the AIS WebSocket process on a persistent host.

## Optional wider vessel coverage

On a persistent Node 24 host, copy `.env.example` to `.env`, configure `AISSTREAM_KEY` and choose your geographic boxes. Start the receiver with:

```sh
node --env-file=.env ais.mjs
```

It listens on loopback port 4010 by default. For the local app, set `AIS_RELAY_URL=http://127.0.0.1:4010` and start the app with its environment file. For a remote frontend, expose only the read endpoint through your existing TLS reverse proxy; apply request limits there. Keep the subscription key on the receiver. The receiver reconnects with backoff, stores up to 50,000 latest positions for 15 minutes and returns at most 2,500 recent reports around the requested region. It cannot recover earlier reports after a restart.

## Project layout

| Path | Responsibility |
| --- | --- |
| public/app.js, style.css, index.html | Interaction, layer lifecycle, map, accessible controls and responsive layout |
| public/globe.js | Orthographic projection, texture sampling, geographic picking and globe marker drawing |
| public/orbits.js | Dedicated SGP4 worker and date-line-safe ground tracks |
| public/catalog.js, licensed-audio.js | Publisher directory, presets and optional permitted audio |
| lib/feeds.mjs | Provider allowlists, validation, normalisation, timeout, cache and request coalescing |
| api/feed.mjs, server.mjs | Shared API handler and local HTTP entry point |
| ais.mjs | Optional persistent AIS receiver |
| tests/atlas.test.mjs | Offline regression tests |
| docs/SOURCES.md | Reference comparison, providers, coverage and reuse notes |
| docs/VERIFICATION.md | Test scope, security review, performance decisions and remaining checks |

The frontend uses browser JavaScript, Canvas, Leaflet and a dedicated orbital worker. Node handles network I/O and shares one implementation between local hosting and Vercel. This keeps the installation small and avoids shipping a separate Rust or WebAssembly runtime for the current workload.
