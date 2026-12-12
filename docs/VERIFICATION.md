<img src="../public/meridian.png" width="96" alt="Meridian">

# Verification and operational limits

## Tests

Run `npm test` from the project root. The suite uses local data and a real local HTTP server. It checks projection and inverse picking at high latitudes and across the date line, coordinate validation, camera host restrictions, aircraft report age, vessel identifiers, zero speed, radio protocols, radar paths, active-catalogue pagination, six-digit orbital identifiers, predicted ground tracks, AIS decoding, restricted static paths, method handling and browser headers.

The desktop and mobile checks ran in WebKit at 1100 × 780 and 390 × 780. They exercised globe rendering, preset navigation, imagery selection, exact-match local search, mobile layer access and returning home. A regression in exact-name search ranking was corrected and rechecked.

A second browser run at both widths used local provider fixtures and the real server and UI. It exercised automatic ISS selection, worker propagation, orbit drawing, weather details, a radio player, aircraft and vessel layer counts and radar frame selection. These tests establish integration behaviour with known responses.

## Security review

| Surface | Check and outcome |
| --- | --- |
| API secrets | Only the server reads Windy credentials. Only the optional receiver reads the AISStream key. The browser never sends either key. Public audio configuration is a public file. |
| Server requests | Public query parameters select from known feeds and validated geographic inputs. The one relay origin is operator configuration. Outbound redirects are disabled, response sizes and timeouts are capped, and concurrent provider requests are limited per process. |
| Browser content | Provider titles and metadata use text nodes. Camera URLs must match approved HTTPS origins. External links have opener isolation. The content security policy limits scripts, workers, frames, image origins and API connections. Radio playback contacts the selected third party directly. |
| Local files | The server serves the public directory and the API. The regression suite confirms a server-side module is unavailable over HTTP. |
| Identity and storage | Public read-only viewer. No login, database, uploads, account history or tracking scripts. Providers still receive relevant requests; a direct media request reveals the listener or viewer IP to its host. Hosting access logs may contain search queries and locations. |
| Dependencies | Bundled libraries plus pinned MapLibre and GTFS Realtime packages with a committed lockfile. This is a scoped source review, not an independent audit or continuous vulnerability monitor. |

## Earlier December 9 baseline

An integration run using live upstream responses loaded 6,543 camera entries, 471 nearby aircraft, 713 Finnish vessel reports, 16,914 propagated positions and 3,226 station entries. These counts depend on the selected area, time and providers. London image and MP4 retrieval, a Finnish snapshot, an aircraft thumbnail, flight routes and ISS image metadata were checked separately. No claim is made that all individual streams work. The original production search ranked a small US town ahead of Zürich. GeoNames now ranks exact matches by population. The active catalogue uses CSV after the JSON endpoint returned an error.

The updated suite passed 17 tests. A separate Chromium run at 1360 × 840 and 390 × 840 exercised globe zoom, city selection, grouped markers, flight detail rendering, camera selection and the ISS ground track using controlled responses. These checks cover in-page behaviour. They do not certify uninterrupted camera playback or ATC audio availability.

## Original baseline measurements

A local Node 24 run with 15,000 synthetic low-Earth orbital element records produced 15,000 positions. Initial parsing and propagation took 780 ms. The next propagation took 410 ms. This single run measured worker computation on the build host, excluding inter-thread copying and browser drawing. It does not predict handset frame rate.

Before the expanded catalogues and artwork, initial local assets totalled approximately 364 KiB when text is individually gzip-compressed and the WebP is counted as stored. This excludes feed results, external tiles and media. The development server serves uncompressed files.

## Resource behaviour

* Globe texture sampling runs on interaction and resize. The intermediate drag surface is 300 px. Full-resolution sampling is capped at 1,200 px per side. There is no permanent 60 fps animation loop.
* The map requests tiles for the current viewport. The atlas geometry, imagery, radar, radio, aircraft, ships and orbital data have distinct loading paths.
* Dense point layers use screen bins. Overlapping markers can represent additional points at closer zoom. The loaded-signal search can retrieve objects omitted by visual decluttering.
* The worker propagates loaded satellites every ten seconds while the page is visible. The default active catalogue uses a compact record array. Smaller groups can be selected from layer options. Marker calculation and message transfer still use more CPU and memory in this mode.
* Upstream requests with identical cache keys share one in-flight request. Ordinary data has a bounded instance-local cache. Orbital groups have a separate two-hour cache. HTTP cache headers also permit CDN reuse. Independent cold instances can contact a provider separately.
* Radio and camera media are loaded only in their detail views. Closing the card removes the player. Default load includes no audio stream or embedded video wall.
* This package has no fleet-scale concurrency, browser battery-life or mobile hardware benchmark. Scaling paid APIs should include shared quota controls and persistent catalogue caching.

## Deployment acceptance

The local runtime and adapters were exercised without live credentials. Provider documentation and sample payloads were compared during development. The build executor could not reach all live provider endpoints directly. Vercel, the licensed streams, a keyed Windy account and a real AISStream subscription were not acceptance-tested.

After importing the repository, check the normal user actions in README on the actual deployment. Record the provider timestamp for one flight and ship; open one California image and its publisher link; request a street, weather, radar frame and imagery date; inspect ISS altitude and ground track; and play a station in the browsers you intend to support. If a feed is unavailable, check its status, credentials, quota and the deployment's egress before treating an empty map as an absence of activity.

## Tiled globe release checks

24 offline tests cover the original cases plus hashed radar paths, hourly weather, radio pagination, date-line routes, ferry outages and catalogue integrity. Desktop and mobile Chromium runs used controlled flight and satellite responses and exercised route fitting, camera selection, ISS orbit display, search and grouped dots. A separate software WebGL run used actual provider tiles around Lugano. Tile latency and graphics performance depend on hardware and provider availability.

The December 9 integration sample returned 8 Singapore views in addition to 8,393 bundled entries, 19,087 unique HTTPS radio records across six pages, 517 regional aircraft reports around Zürich, 705 Finnish AIS records, 38 ferry reports, 13 radar frames and 125 recent-launch orbital records. The recent-launch catalogue overlaps active satellites. These are directory or feed counts. Individual streams were not exhaustively tested. No licensed tower channel or credentialed wide-area feed was available to test.

## Continuous tracking checks

The 27 tests include handling of missing station coordinates, aircraft motion across the date line, stopping estimates for old and grounded reports, and matching every expanded image URL to the approved host list. A Chromium run at 1320 and 390 pixels checked Japan’s 10,628 entries, flight selection without automatic route fitting, compact controls, follow mode and the unlocated station player with controlled aircraft and radio responses. The desktop run selected the aircraft in tilted WebGL mode. The mobile run used the overview globe.

The worldwide Radio Browser query returned 40,860 unique HTTPS records in 14 pages during the sample, including 19,210 geolocated stations. The bundled camera directory returned 40,919 views without Singapore or keyed Windy data. Counts describe index entries, not successful continuous streams. Five second keyed aircraft polling and licensed tower audio require operator configuration and were not tested against live credentials.

Run `python tests/review.py` with Playwright and Chromium installed and a local server started with `PORT=3136 npm start`. The test uses desktop and touch viewports, controlled API responses and an image fixture to exercise radio search, radar replay during failure, overlapping camera layers, country filtering and initial MJPEG health. Verify live video independently against the operators.
