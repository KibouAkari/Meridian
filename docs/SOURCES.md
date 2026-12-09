# Data and reference register

Reviewed on 8 December 2026. This register distinguishes original implementation, public data, open source software and publisher destinations. Links to external viewers do not grant media redistribution rights.

## Comparison with the requested sites

| Reference | Meridian equivalent | Material difference and evidence |
| --- | --- | --- |
| [Argos Atlas](https://argosatlas.com/) | One globe for cameras, flights, ships and other selectable layers | Its homepage advertises over 200,000 cameras. Meridian loads source catalogues by district or area and claims no comparable count. No conflict, military or intelligence dashboard. |
| [Insecam](http://www.insecam.org/) | Searchable camera points | The supplied page could not be independently inspected. Meridian uses operator-published sources. It does not discover devices or ingest lists of exposed cameras. |
| [LiveATC](https://www.liveatc.net/) | Airport markers, ICAO directory lookup and optional licensed audio | Broadcast playback ordinarily takes place on the publisher's page. Availability at each airport and permissions for embedding were not verified. |
| [Zoom Earth](https://zoom.earth/maps/satellite/) | Dated satellite imagery, radar observations and weather on selection | Zoom Earth describes near-real-time imagery and weather forecasts. Meridian's true-colour layer is daily polar-orbiting imagery. Radar supplies the shorter observation interval. There is no global animated forecast model. |
| [Satellite-map.com](https://satellite-map.com/maps/) | Satellite and street basemaps | The indexed maps page describes Earth imagery and street-level maps. The supplied homepage could not be inspected. Meridian has no street-level photography. |
| [Satmap](https://satmap.space/) | Satellite constellations, selectable active catalogue, ISS and ground tracks | The original is a client-rendered page; its feature inventory could not be confirmed from the page. Meridian derives positions directly from GP elements. |
| [EarthCam](https://www.earthcam.com/) | Selected camera destinations on the globe | Opens the original producer page. The app does not mirror EarthCam's catalogue or rebroadcast its streams. |

## Connected sources

| Source | Scope and handling |
| --- | --- |
| [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) | Public-domain country shapes from the 1:110m [vector release](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson). Only labels and rounded geometry retained. |
| [Blue Marble texture](https://github.com/vasturiano/three-globe/blob/master/example/img/earth-blue-marble.jpg) | Selected image bundled by three-globe, downsampled to 2048 × 1024 WebP. Static geographic texture. Repository notice included. |
| [Leaflet](https://github.com/Leaflet/Leaflet/tree/v1.9.4) | Version 1.9.4, BSD licence. Serves interactive tiles, vectors, scale and point picking locally. |
| [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) | Visible street tiles, native browser caching, map attribution, no bulk download. Choose an appropriate tile host for high traffic. |
| [Photon](https://photon.komoot.io/) | User-submitted place searches over OSM data. Submit-only queries; the public demo has limited capacity. A self-hosted Photon instance is suitable for heavier use. |
| [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/) | EPSG:3857, VIIRS NOAA-20 corrected reflectance, dated imagery. Yesterday UTC is the default to allow processing. The retired Terra data stream was excluded from the current view; see [NASA mission update](https://science.nasa.gov/blogs/science-news/2026/11/17/nasas-terra-mission-to-end/). |
| [Open-Meteo](https://open-meteo.com/en/docs) | On-demand modelled weather. Personal/noncommercial service and commercial plans have different [terms](https://open-meteo.com/en/terms). |
| [RainViewer](https://www.rainviewer.com/api/weather-maps-api.html) | Uses the advertised frame paths and provider tiles. Personal/educational service with [usage restrictions](https://www.rainviewer.com/api.html). Gaps indicate missing coverage or unavailable imagery. |
| [adsb.lol](https://www.adsb.lol/docs/open-data/api) | ODbL 1.0. Regional receiver reports, 30 second refresh. The provider documents 500 keyless requests per day per IP. The UI displays registration, type, altitude, speed, track and report time when supplied. The service does not provide passenger manifests or a guaranteed origin/destination pairing. |
| [Fintraffic Digitraffic](https://www.digitraffic.fi/en/marine-traffic/) | Finnish maritime locations and vessel metadata. Displays Fintraffic CC BY 4.0 attribution. Recent locations and longer-lived vessel metadata are queried separately. |
| [AISStream](https://www.aisstream.io/documentation) | Optional authenticated WebSocket, decoded by a separate persistent receiver. Source and receipt time travel with each position. |
| [CelesTrak GP data](https://celestrak.org/NORAD/documentation/) and [satellite.js](https://github.com/shashwatak/satellite-js) | GP JSON retains six-digit IDs. Satellite.js 6.0.1 (MIT) performs SGP4 propagation and geodetic conversion in a Web Worker. Epoch and prediction time are distinct. |
| [Caltrans CWWP2](https://cwwp2.dot.ca.gov/documentation/cctv/cctv.htm) | One district per request. Normalises the location, service flag and nested image fields. Only approved Caltrans image and video hosts are used. Individual image intervals vary. |
| [Windy Webcams v3](https://api.windy.com/webcams/docs) | Optional key-backed nearby catalogue. Links to Windy's original player page. Review current [terms and plan](https://api.windy.com/webcams/terms) for intended usage. |
| [Radio Browser](https://docs.radio-browser.info/) | Geolocated, working-marked stations; optional name filtering; compatible HTTPS audio on demand. Directory presence does not establish broadcast rights or continuing availability. |
| [LiveATC](https://www.liveatc.net/) and [ARISS](https://www.ariss.org/upcoming-educational-contacts.html) | Airport directory and announced amateur-radio contacts. An ISS downlink is intermittent. Links and optional operator-supplied permissioned streams are handled separately. |

## Other projects considered

[MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) and [CesiumJS](https://cesium.com/platform/cesiumjs/) are alternatives for extensive vector styling, terrain or full 3D scene rendering. This version uses a small local globe renderer and Leaflet. [NASA Worldview](https://worldview.earthdata.nasa.gov/) is a reference viewer for checking GIBS imagery. [OpenSky Network](https://opensky-network.org/) is another aircraft provider with its own access model. [OpenSeaMap](https://www.openseamap.org/) supplies nautical cartography, which is different from live AIS positions. [ARISS station status](https://www.ariss.org/current-status-of-iss-stations.html) provides operational context independently of scheduled contacts.
