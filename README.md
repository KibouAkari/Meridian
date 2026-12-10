<p align="center"><img src="public/meridian-logo.webp" width="300" alt="Meridian globe, tower, satellite and aircraft"></p>
<h1 align="center">Meridian</h1>
<p align="center">An interactive Earth atlas for aircraft, ships, public cameras, radio and reported cyber incidents.</p>
<p align="center"><a href="https://meridian-two-vert.vercel.app/">Open the atlas</a> · <a href="https://meridian-two-vert.vercel.app/cameras.html">Browse cameras</a> · <a href="https://meridian-two-vert.vercel.app/cyber.html">Explore cyber reports</a></p>

![Camera directory with country and city filters](docs/camera-directory.jpg)

## Start locally

Use Node.js 24 and run the following in the repository root.

```sh
npm ci
npm start
```

Open <http://127.0.0.1:3000>. Run `npm test` to check the feed adapters and map calculations. Run `npm run build` to prepare the browser assets.

## What you can explore

| View | What you can do | How to read the data |
| --- | --- | --- |
| Atlas | Rotate the globe, select a flight, inspect its photo and follow its track in 3D. | Cyan traces received positions. Amber connects airports matched to the callsign. Aircraft motion between reports is estimated. |
| Cameras | Filter 126,866 indexed listings by country, city or operator. Open footage in the directory. | Snapshots, clips and timelapses update at different rates. **Working now** includes snapshots checked by this browser or a small server sample within 15 minutes. |
| Radio and receivers | Play supported radio stations and configured airport receivers. | A shared tower frequency can carry several aircraft. Operators must authorize streams for the receiver directory. |
| Cyber overview | Select a country to see reports for the displayed period. | The map distinguishes recent published claims from its dated historical fallback. |

## Documentation

[Data sources](docs/SOURCES.md) · [Verification](docs/VERIFICATION.md) · [Contributing](CONTRIBUTING.md)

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
