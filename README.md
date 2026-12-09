<img src="public/meridian-logo.webp" width="132" alt="Meridian globe, radio tower, satellite and aircraft">

# Meridian

An interactive Earth atlas with a textured globe, street search, dated satellite imagery and independently selectable feeds. The launch view works with its bundled geography even when providers are offline. Zooming past the local overview loads a tiled globe with place, road and water labels. Select **3D** to tilt terrain and see buildings where mapped. Current activity comes from the individual layers.

## Explore

[Atlas](https://meridian-two-vert.vercel.app/) · [Camera directory](https://meridian-two-vert.vercel.app/cameras.html) · [Airport receivers](https://meridian-two-vert.vercel.app/receivers.html) · [Cyber overview](https://meridian-two-vert.vercel.app/cyber.html)

Camera cards preview operator snapshots or open embedded publisher players. **Working now** means this browser successfully loaded an image in the past fifteen minutes. The timestamp records receipt, not the camera exposure time. Cross-origin players cannot confirm individual frames.

The cyber map groups published claims by reported victim country and displays its reporting period. During a provider outage it labels the historical edition. It does not infer network attack paths. Airport audio requires an operator-approved HTTPS receiver in `public/licensed-audio.js`. Playback status records checks on this device.

[Contributing](CONTRIBUTING.md) · [Source register](docs/SOURCES.md) · [Verification notes](docs/VERIFICATION.md)

## Run locally

Use Node.js 24 LTS. The start script prepares local MapLibre assets. Basic viewing needs no account or database.

```sh
npm ci
npm start
```

Open <http://127.0.0.1:3000>. Use `npm test` for the offline regression suite. Live feeds need outbound HTTPS. Optional credentials can be loaded with `node --env-file=.env server.mjs`. Never put a secret in `public/`.

## Try the atlas

1. Rotate the globe by dragging. Scroll, pinch, or press the plus and minus buttons to zoom in place. Arrow keys rotate a focused globe. The home button resets the view.
2. Select a small ringed dot to inspect its members. Filter by layer, name or identifier, or zoom into the group. Open a layer name and select **Browse** for all loaded entries, including objects on the far side of Earth.
3. Type **Zurich** for accent-insensitive city suggestions. Choose a result with the arrow keys and Enter. Submit a street address to query Photon. Camera names, callsigns, aircraft registrations, MMSIs, satellite names, NORAD identifiers and airport codes are searchable.
4. Select **Public cameras** and pick a country or the 20 closest cameras to the map centre. Choose **London cameras** and search for **Piccadilly Circus**. The card shows local time, a snapshot and a recent clip. California cameras with HLS feeds offer in-page live video. Availability depends on the operator.
5. Select an aircraft without leaving your current view. **Follow** recentres on new reports. **Fit route** changes the framing on request. **Compact view** leaves more room for the map. A callsign lookup can supply the airline and route, and a matching registration may have a photo. Dashed lines estimate the route through the latest report. Solid blue tracks use observations received in the current browser session. Configured airport channels play in the card. The directory does not identify which aircraft is speaking.
6. Visit the Gulf of Finland to inspect vessels. Select **Vessel details** for additional AIS metadata. Ship and satellite photos use matching identifiers where available. A labelled illustration appears otherwise.
7. In **Satellites**, select **Find ISS** and **Show predicted orbit**. Use the catalogue selector for smaller constellations or science missions. Enable **Broadcast radio** to play supported HTTPS stations.
8. In **Map**, switch between street tiles and daily satellite imagery. Select **Weather & radar** to see recent observations. The temperature card opens a 12 hour forecast for the centre. **Cyber events** shows monthly counts by affected country.

## Coverage and prerequisites

| Feature | What is implemented | Requirements and limits |
| --- | --- | --- |
| Globe and atlas | Offline overview, cloud-reduced Sentinel mosaic, Swiss aerial photography, terrain and buildings | WebGL 2 and network for detail. EOX 2024 imagery is for noncommercial use. The global layer stops adding pixels at tile zoom 14. Swiss coverage is finer. |
| Street search and map | 34,270 indexed GeoNames entries plus Photon and OpenStreetMap tiles | Internet. Public services are capacity limited. |
| Weather | Open-Meteo point conditions and hourly temperature, precipitation, gusts and thunderstorm outlook, RainViewer radar and frame selector | Modelled weather and radar observations have different timestamps and coverage. |
| Satellite imagery | NASA GIBS daily VIIRS true colour imagery with date control | Swaths, darkness, clouds and processing latency affect availability. This is distinct from the globe texture. |
| Aircraft | Regional ADS-B reports with callsign, registration, type, barometric altitude, speed, track and report time when provided | Approximately 250 nautical miles around the rounded centre. Reception, aircraft equipment and provider rules affect coverage. No airline schedule or booking data. |
| Vessels | Finland AIS plus NYC Ferry and Boston MBTA ferry reports. Optional AISStream receiver | Worldwide-capable mode needs your AISStream key and a running relay. Coverage depends on receivers and configured areas. |
| Satellites and ISS | Active, bright, station, weather, science, GPS, Galileo and Starlink GP catalogues, SGP4 positions, predicted orbit, object epoch and NORAD ID | CelesTrak availability. Predicted positions depend on element age. |
| Cameras | 126,866 indexed listings including Japan, Hong Kong, Europe, southern Africa, North America and Oceania, plus Singapore and optional Windy | An individual district can request a refreshed feed. Windy requires an API key. Inventory and online status vary. No fixed camera count is claimed. |
| Broadcast radio | Country browser, name search, native HTTPS player and map points where coordinates exist | Up to twenty pages of 5,000 candidates per query before filtering. Stations may go offline or use unsupported codecs. |
| ATC and ISS audio | 7,829 searchable airports, configured channel markers and scheduled ARISS contacts | In-app audio is available when you supply a permitted public stream in `public/licensed-audio.js`. No continuous ISS voice feed is supplied. |

## GitHub

[Repository](https://github.com/KibouAkari/Meridian) · [Hosted atlas](https://meridian-two-vert.vercel.app/)

## Vercel

Import the repository in Vercel. Choose **Other**, the repository root and Node.js 24. The checked-in configuration selects `public` for static output. Keep the project defaults so npm installs dependencies and runs the configured build. The Node function at `api/feed.mjs` exposes `/api/feed`. A static-only host serves the globe but cannot run the feed API.

Optional project variables are `WINDY_WEBCAMS_KEY`, `ADSB_API_KEY` and `AIS_RELAY_URL`. For wider coverage, use ADSB_WIDE=1 with ADSB_API_KEY only if your quota supports up to three queries per refresh. With a suitable aircraft quota, ADSB_FAST=1 and ADSB_API_KEY enable five second updates. The default is 30 seconds. Marker motion between reports uses speed and heading for up to 45 seconds. The keyless aircraft tier allows 500 requests per day per IP; pick an appropriate key for heavier usage. Configure preview and production separately, then redeploy after changes. The relay URL must reach your server over HTTPS from Vercel. Vercel's localhost refers to its own function. Run the AIS WebSocket process on a persistent host.

## Optional wider vessel coverage

On a persistent Node 24 host, copy `.env.example` to `.env`, configure `AISSTREAM_KEY` and choose your geographic boxes. Start the receiver with:

```sh
node --env-file=.env ais.mjs
```

It listens on loopback port 4010 by default. For the local app, set `AIS_RELAY_URL=http://127.0.0.1:4010` and start the app with its environment file. For a remote frontend, expose only the read endpoint through your existing TLS reverse proxy; apply request limits there. Keep the subscription key on the receiver. The receiver reconnects with backoff, stores up to 50,000 latest positions for 15 minutes and returns at most 2,500 recent reports around the requested region. It cannot recover earlier reports after a restart.

## Media and data

The airport directory is a location index. A listed airport may have no public receiver. For permitted broadcasts, add a public HTTPS URL and publisher credit to the ICAO entry in `public/licensed-audio.js`. Only use feeds approved for this use. Radio and camera players contact their respective publishers when opened. Aircraft and vessel photos appear when a provider returns a matching image. Source photography is linked to the publisher.

## Project layout

| Path | Responsibility |
| --- | --- |
| public/app.js, style.css, index.html | Interaction, layer lifecycle, map, accessible controls and responsive layout |
| public/globe.js | Orthographic projection, texture sampling, geographic picking and globe marker drawing |
| public/traffic.js | Aircraft overlay, heading estimates and observed tracks across all three views |
| public/earth.js, routes.js | Tiled globe, terrain, labels and great-circle interpolation |
| public/orbits.js | Dedicated SGP4 worker and date-line-safe ground tracks |
| public/catalog.js, licensed-audio.js | Publisher directory, presets and optional permitted audio |
| lib/feeds.mjs | Provider allowlists, validation, normalisation, timeout, cache and request coalescing |
| api/feed.mjs, server.mjs | Shared API handler and local HTTP entry point |
| ais.mjs | Optional persistent AIS receiver |
| tests/atlas.test.mjs | Offline regression tests |
| docs/SOURCES.md | Reference comparison, providers, coverage and reuse notes |
| docs/VERIFICATION.md | Test scope, security review, performance decisions and remaining checks |

The frontend uses browser JavaScript, Canvas, MapLibre GL JS, Leaflet and a dedicated orbital worker. Node handles network I/O and shares one implementation between local hosting and Vercel. This keeps the installation small and avoids shipping a separate Rust or WebAssembly runtime for the current workload.
