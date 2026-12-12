<img src="../public/meridian.png" width="96" alt="Meridian">

# Data and reference register

Reviewed on 9 December 2026. This register distinguishes original implementation, public data, open source software and publisher destinations. Links to external viewers do not grant media redistribution rights.

## Comparison with the requested sites

| Reference | Meridian equivalent | Material difference and evidence |
| --- | --- | --- |
| [Argos Atlas](https://argosatlas.com/) | One globe for cameras, flights, ships and other selectable layers | Its homepage advertises over 200,000 cameras. Meridian loads source catalogues by district or area and claims no comparable count. No conflict, military or intelligence dashboard. |
| [Insecam](http://www.insecam.org/) | Searchable camera points | The supplied page could not be independently inspected. Meridian uses operator-published sources. It does not discover devices or ingest lists of exposed cameras. |
| [LiveATC](https://www.liveatc.net/) | Airport markers, ICAO directory lookup and optional licensed audio | Broadcast playback ordinarily takes place on the publisher's page. Availability at each airport and permissions for embedding were not verified. |
| [Zoom Earth](https://zoom.earth/maps/satellite/) | Dated satellite imagery, radar observations and weather on selection | Zoom Earth describes near-real-time imagery and weather forecasts. Meridian's true-colour layer is daily polar-orbiting imagery. Radar supplies the shorter observation interval. There is no global animated forecast model. |
| [Satellite-map.com](https://satellite-map.com/maps/) | Satellite and street basemaps | The indexed maps page describes Earth imagery and street-level maps. The supplied homepage could not be inspected. Meridian has no street-level photography. |
| [Satmap](https://satmap.space/) | Satellite constellations, selectable active catalogue, ISS and ground tracks | The original is a client-rendered page; its feature inventory could not be confirmed from the page. Meridian derives positions directly from GP elements. |
| [EarthCam](https://www.earthcam.com/) | In-app camera cards | Link-only entries are excluded. The app does not mirror EarthCam's catalogue or rebroadcast its streams. |

## Connected sources

| Source | Scope and handling |
| --- | --- |
| [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) | Public-domain country shapes from the 1:110m [vector release](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson). Only labels and rounded geometry retained. |
| [Blue Marble texture](https://github.com/vasturiano/three-globe/blob/master/example/img/earth-blue-marble.jpg) | Selected image bundled by three-globe, downsampled to 2048 × 1024 WebP. Static geographic texture. Repository notice included. |
| [Leaflet](https://github.com/Leaflet/Leaflet/tree/v1.9.4) | Version 1.9.4, BSD licence. Serves interactive tiles, vectors, scale and point picking locally. |
| [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) | Visible street tiles, native browser caching, map attribution, no bulk download. Choose an appropriate tile host for high traffic. |
| [Photon](https://photon.komoot.io/) | User-submitted place searches over OSM data. Online address queries run on submission. the public demo has limited capacity. A self-hosted Photon instance is suitable for heavier use. |
| [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/) | EPSG:3857, VIIRS NOAA-20 corrected reflectance, dated imagery. Yesterday UTC is the default to allow processing. The retired Terra data stream was excluded from the current view; see [NASA mission update](https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/). |
| [Open-Meteo](https://open-meteo.com/en/docs) | On-demand modelled weather. Personal/noncommercial service and commercial plans have different [terms](https://open-meteo.com/en/terms). |
| [RainViewer](https://www.rainviewer.com/api/weather-maps-api.html) | Uses the advertised frame paths and provider tiles. Personal/educational service with [usage restrictions](https://www.rainviewer.com/api.html). Gaps indicate missing coverage or unavailable imagery. |
| [adsb.lol](https://www.adsb.lol/docs/open-data/api) | ODbL 1.0. Regional receiver reports, 30 second refresh. The provider documents 500 keyless requests per day per IP. The UI displays registration, type, altitude, speed, track and report time when supplied. The service does not provide passenger manifests or a guaranteed origin/destination pairing. |
| [Fintraffic Digitraffic](https://www.digitraffic.fi/en/marine-traffic/) | Finnish maritime locations and vessel metadata. Displays Fintraffic CC BY 4.0 attribution. Recent locations and longer-lived vessel metadata are queried separately. |
| [AISStream](https://www.aisstream.io/documentation) | Optional authenticated WebSocket, decoded by a separate persistent receiver. Source and receipt time travel with each position. |
| [CelesTrak GP data](https://celestrak.org/NORAD/documentation/) and [satellite.js](https://github.com/shashwatak/satellite-js) | GP CSV and JSON retain six-digit IDs. Satellite.js 6.0.1 (MIT) performs SGP4 propagation and geodetic conversion in a Web Worker. Epoch and prediction time are distinct. |
| [Caltrans CWWP2](https://cwwp2.dot.ca.gov/documentation/cctv/cctv.htm) | Includes a December directory of 12 districts and on-demand district refresh. Normalises the location, service flag and nested image fields. Only approved Caltrans image and video hosts are used. Individual image intervals vary. |
| [Windy Webcams v3](https://api.windy.com/webcams/docs) | Optional key-backed nearby catalogue. Preview image with publisher attribution. Review current [terms and plan](https://api.windy.com/webcams/terms) for intended usage. |
| [Radio Browser](https://docs.radio-browser.info/) | Geolocated, working-marked stations; optional name filtering; compatible HTTPS audio on demand. Directory presence does not establish broadcast rights or continuing availability. |
| [LiveATC](https://www.liveatc.net/) and [ARISS](https://www.ariss.org/upcoming-educational-contacts.html) | Airport directory and announced amateur-radio contacts. An ISS downlink is intermittent. Only operator-supplied permitted streams are playable. |

## Other projects considered

[MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) and [CesiumJS](https://cesium.com/platform/cesiumjs/) are alternatives for extensive vector styling, terrain or full 3D scene rendering. Meridian uses MapLibre for tiled imagery, the local renderer for the initial overview and Leaflet for radar and route maps. [NASA Worldview](https://worldview.earthdata.nasa.gov/) is a reference viewer for checking GIBS imagery. [OpenSky Network](https://opensky-network.org/) is another aircraft provider with its own access model. [OpenSeaMap](https://www.openseamap.org/) supplies nautical cartography, which is different from live AIS positions. [ARISS station status](https://www.ariss.org/current-status-of-iss-stations.html) provides operational context independently of scheduled contacts.

## Expanded catalogues and media

The public camera index records operator locations and URLs on 9 December 2026. It contains 3,449 Caltrans entries, 2,277 [Fintraffic weather camera presets](https://www.digitraffic.fi/en/road-traffic/) under CC BY 4.0 and 809 [Transport for London JamCams](https://api.tfl.gov.uk/Place/Type/JamCam). Powered by TfL Open Data. [Singapore LTA images](https://api.data.gov.sg/v1/transport/traffic-images) load separately. A preset is a camera view. Several can share one physical installation. The packaged index contains no saved camera footage.

The city lookup derives from [GeoNames cities15000](https://download.geonames.org/export/dump/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). It retains coordinates, local and ASCII names, population, country and time zone. The airport subset derives from [mwgg/Airports](https://github.com/mwgg/Airports) under MIT, restricted to entries with IATA and four-letter ICAO codes.

[adsbdb](https://www.adsbdb.com/) supplies aircraft and callsign information. [Airport-Data](https://airport-data.com/api/doc/) provides linked thumbnails. Routes can differ from an actual flight. [Wikidata](https://www.wikidata.org/) maps satellite catalogue numbers and MMSIs to Wikimedia Commons image records. Visible photo credits link to the source file and its licensing information. The category illustrations were generated for this project. The orbital eye uses the supplied artwork with a viewport around the emblem.

[HLS.js](https://github.com/video-dev/hls.js) light 1.7.5 loads only for HLS video in browsers without native support. Its licence notice is bundled. Camera snapshots, clips and HLS streams are distinct media types. Airport locations and approved radio channels are separate layers. No LiveATC audio is bundled.

## Tiled globe and source comparison

[God’s Eye View](https://github.com/KibouAkari/gods-eye-view) combines Cesium and Google photorealistic tiles with tracking and public feeds. [Worldview](https://github.com/receptor/worldview) also uses Cesium. Meridian keeps the first screen local and loads MapLibre on demand. The 3D mode combines elevation and mapped building heights. It has no Google key requirement and does not include photogrammetry. Flight paths distinguish observed reports from estimated great-circle segments. A callsign match does not establish the filed route.

* [EOxCloudless](https://cloudless.eox.at) by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024). The cloud-reduced mosaic is historical. Use the public service only within its noncommercial terms. Check the licence before any commercial deployment.
* [OpenFreeMap](https://openfreemap.org/) Liberty style, OpenMapTiles and OpenStreetMap contributors supply roads, names and building geometry. [Mapterhorn](https://mapterhorn.com/attribution) supplies elevation. [SWISSIMAGE](https://www.swisstopo.admin.ch/en/orthoimage-swissimage) provides Swiss aerial imagery, © swisstopo. Detail, dates and coverage vary.
* [City of Austin](https://data.austintexas.gov/resource/b4k4-adkb.json) adds 824 enabled snapshot locations. [DriveBC](https://www.drivebc.ca/api/webcams/) adds 1,034 listed, active views after filtering stale and on-demand entries. These directories store coordinates, labels and IDs. No camera images are stored. Counts reflect the 9 December 2026 export.
* [NYC Ferry](https://www.ferry.nyc/developer-tools/) GTFS Realtime and [MBTA](https://api-v3.mbta.com/docs/swagger/index.html) route type 4 supply vessel locations separately from AIS. Reports older than 30 minutes are excluded.
* [University of Maryland Cyber Events Database](https://spp.umd.edu/research-impact/publications/cyber-events-database-home), October 2026 edition. Group the 2026 rows by affected country ISO3 and month. Join [country centres](https://github.com/google/dspl/blob/master/samples/google/canonical/countries.csv) via ISO 3166. 1,382 of 1,529 records map to 95 countries. Unknown and unmatched locations are excluded. Only monthly totals are shipped. Reporting varies by country. Counts do not indicate attack origin or current threats.

## Additional public camera directories

The compressed expansion in `public/networks.gz` contains 32,526 distinct snapshot URLs on 26 publisher hosts. It includes 1,013 [Hong Kong Transport Department](https://data.gov.hk/en-data/dataset/hk-td-tis_2-traffic-snapshot-images) locations from the English location export. The remaining metadata was selected from the July 2026 [Argus catalogue](https://github.com/GoSlowPoke168/Argus/tree/7a56f8d9676240c9c6c28bc2e278df88ea803914), including OpenCCTV metadata, [licence notice](ARGUS-LICENSE.txt). Publishers include Japan’s river service, Spain’s DGT, Trafikverket, Traffic Wales, Queensland Traffic, USGS, PhenoCam, and the Norwegian Public Roads Administration.

Each record contains a location, name, region and path on a selected public road, river, transport or environmental monitoring host. The export excludes arbitrary device addresses, private feeds, dated archives, embedded third party players and URLs with query strings. Utah entries were reduced to one per coordinate. Camera views can share a physical location. One sample on each included host returned an image during integration checks. This does not establish that every view is active or current. Individual publishers retain their media rights. The browser requests images directly on selection.

Radio Browser searches now include stations with no coordinates. Those stations are available through the country directory and search. A directory health flag does not guarantee playback in a particular region or browser. The player offers an alternative HTTPS address when the publisher supplies one.

The camera directory adds links extracted from the July 25, 2026 [Argus metadata snapshot](https://github.com/GoSlowPoke168/Argus/tree/7a56f8d9676240c9c6c28bc2e278df88ea803914). The importer retains public Windy listing IDs and selected government publisher URLs, removes exact duplicates against networks.gz, and keeps publisher-reported cities. A link count is not a physical-camera or live-playback count. Use node scripts/import-cameras.mjs to rebuild the packaged index. The adjacent licence credits the upstream project.

The cyber overview uses the [CISA KEV catalogue](https://github.com/cisagov/kev-data), Ransomware.live recent claims, and links to MITRE ATT&CK and ITU's 2024 Global Cybersecurity Index. Sources have independent coverage and reporting delays.

TV Atlas / GeoDataViewer supplies 5,352 additional camera locations with YouTube publisher identifiers. The directory embeds the YouTube privacy-enhanced player and the official Windy day player on demand. Timelapse availability is controlled by Windy. Snapshot health records a successful image decode in the current browser and expires after fifteen minutes. The frequency directory accepts operator-approved audio URLs only. Its playback status cannot identify an individual speaker.

The incident map refreshes aggregate Ransomware.live published claims on a thirty-minute interval and identifies the period shown. The dated Maryland fallback is a separate historical series. Country counts indicate reported victim geography. The fallback does not identify live events.

No airport receiver is currently configured. The KLAX airport video was removed because intelligible tower audio and receiver coverage could not be verified.

## Live camera selection

The atlas and camera browser use distinct direct video URLs from Caltrans and a subset of [Live Environment Streams](https://github.com/william-ricchiuti/Live-Environment-Streams) by William Ricchiuti, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The December 2026 conversion to `public/live-roads.gz` retains exact coordinates, name, video URL, country, attribution and format for active HLS or MJPEG rows from five [reviewed sources](https://github.com/william-ricchiuti/Live-Environment-Streams/blob/main/SOURCES-REVIEW.md). The operators are Statens vegvesen (NLOD), Keelung City Government via TDX (Taiwan OGDL 1.0), Iowa Department of Transportation, State of Maryland (MDOT SHA CHART) and [Delaware DOT](https://www.deldot.gov/). Video is delivered by each operator. The catalogue licence applies to metadata.

The earlier snapshot, timelapse and publisher catalogues are excluded from both live views.


## Natural events and local context

[USGS](https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson) supplies the past day of magnitude 2.5+ earthquakes, refreshed each minute. [NASA EONET](https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&limit=500) supplies up to 500 open events from a 30 day query every 15 minutes. Meridian shows the latest reported point per event. Polygon-only events are omitted. Distance is measured along the globe to that point, which can differ from the edge of an affected area.

[God’s Eye View](https://github.com/bilawalsidhu/gods-eye-view) informed the review of camera operators and event layers. Meridian loads the operator feeds independently. The 260 Delaware entries are distinct video URLs, with no guarantee of uninterrupted service.

## Additional road networks

The roads endpoint checks the [Live Environment Streams export](https://github.com/william-ricchiuti/Live-Environment-Streams) by William Ricchiuti (CC BY 4.0) on demand with a daily cache. The subset includes Minnesota DOT and Dinas Perhubungan in Tasikmalaya and Yogyakarta. The upstream review classifies these public agency listings as provisional. Each operator serves its own footage. The packaged fallback includes 973 Minnesota and 101 Indonesian entries plus 2,092 entries across Virginia DOT, Seattle DOT, Louisiana DOTD and Hawaii DOT. The importer limits protocols, hosts, formats, status and coordinates and deduplicates URLs.

Opening a player checks playback in that browser. The HLS player rejects ended playlists and timestamps over three minutes old or over a minute into the future where available. Missing capture times remain unknown. The recent playback filter uses successful local checks from the last fifteen minutes. It does not establish that every camera is online or that an operator broadcasts without delay.

## Japan

The camera index uses Argus metadata credited above. Meridian adapts [Japan Coast Guard](https://www6.kaiho.mlit.go.jp/) playlists under its [terms of use](https://www6.kaiho.mlit.go.jp/info/mics_terms.html). The server limits requests to the indexed stations, rewrites paths, converts Japan Standard Time in segment names to UTC and serves the latest 30 segments. Segments older than two minutes are rejected. Each viewer uses server bandwidth and may request a segment every second. Monitor usage before scaling up. The 72 stations are listings. Playback varies by site and time.

Photos include 29 Japanese MLIT locations. The river service that disallows automated access is excluded. The browser reloads images once per minute while displayed. Operator update intervals vary.
