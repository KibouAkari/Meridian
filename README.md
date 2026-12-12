<p align="center"><img src="public/meridian-logo.webp" width="300" alt="Meridian globe, tower, satellite and aircraft"></p>
<h1 align="center">Meridian</h1>
<p align="center">An interactive Earth atlas for aircraft, ships, public cameras, radio and reported cyber incidents.</p>
<p align="center"><a href="https://meridian-two-vert.vercel.app/">Open the atlas</a> · <a href="https://meridian-two-vert.vercel.app/cameras.html">Browse cameras</a> · <a href="https://meridian-two-vert.vercel.app/cyber.html">Explore cyber reports</a></p>

![Two road cameras in the saved grid](docs/saved-grid.jpg)

Select **Save camera** in the atlas or camera browser, then open **Grid** to monitor up to four views per page. Favourites stay in this browser. Only visible players run. Video latency and availability vary by operator.

![Camera directory with country and city filters](docs/camera-directory.jpg)

## Using the atlas

* **Chase in 3D** turns the camera to the aircraft’s heading. The marker follows the ground track. The view requires WebGL and external terrain tiles.
* **Replay** shows one layer at a time. Drag the time control or press Play. Aircraft and vessel history covers up to 60 refreshes in the current tab. Events appear in observation order. Weather uses the available RainViewer radar frames.
* **Saved** stores up to 20 views in this browser, including location, zoom, map mode and layers. Choose an alert radius to see matching earthquakes from the past day while the tab is open.
* **Search** accepts coordinates, airport codes, names and identifiers. Choose a layer to load its current coverage. Press Enter to include online addresses and radio stations.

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
| Nearby | Explore the map centre or a selected location within 25, 100 or 250 km. | Includes airports and up to four nearest results per enabled category. |
| Natural events | USGS earthquakes of magnitude 2.5+ in the last day and NASA EONET open events. | The observation time on the card can be earlier than the latest refresh. |
| Cameras | Search 6,799 bundled video URLs in Indonesia, Japan, Norway, Taiwan and the United States. Choose **Japan coast** in the atlas for Cape Soya. | The atlas and directory use the same HLS and MJPEG feeds. An indexed location can be offline. |
| Radio and receivers | Select a flight to listen to an available nearby or route airport receiver. | A frequency can carry several aircraft. This release has no approved tower audio URLs configured. |
| Cyber activity | Compare counts by country or switch to an animated simulation. | The reports view labels the time period and source. Simulated routes are fictional and independent of published reports. |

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

See [Request tower audio access](docs/RECEIVERS.md) for provider approval and testing. The airport directory is a location index. A listed airport may have no public receiver. For permitted broadcasts, add a public HTTPS URL and publisher credit to the ICAO entry in `public/licensed-audio.js`. Alternatively set `MERIDIAN_PUBLIC_RECEIVERS` at build time to a JSON object keyed by airport ICAO. Each value is an object or array of objects with `channel`, `credit` and `url`. Only use approved public HTTPS audio URLs. This configuration is published to clients. Never supply keys, signed URLs or credentials. Radio and camera players contact their respective publishers when opened. Aircraft and vessel photos appear when a provider returns a matching image. Source photography is linked to the publisher.

## Camera layers

**Camera dots** isolates video (cyan) and photos (amber). Choose **Video** or **Photos** in the directory to browse each separately. The 21,927 photo URLs are excluded from the video count. A successful image load does not establish the time it was captured.

**All traffic** brings aircraft, ships, satellites, radio, airport receivers and video back together. Coverage depends on the area and your configured providers.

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
