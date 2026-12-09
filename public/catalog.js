export const specs = {
  cameras: [
    'Public cameras',
    '#73d7af',
    'Browse California, London, Finland and Singapore. Select a group to choose a camera. Windy adds nearby locations with a configured key.',
  ],
  flights: [
    'Aircraft',
    '#edbf70',
    'Civil aircraft reports within 250 nautical miles of the view centre. Select an aircraft for its last report.',
  ],
  ships: [
    'Vessels',
    '#67bce9',
    'Finnish waters by default. A configured AIS relay adds wider coverage near the view centre.',
  ],
  satellites: [
    'Satellites',
    '#c49aee',
    'Positions calculated from CelesTrak orbital elements. Choose a smaller group for a clearer view.',
  ],
  radar: [
    'Weather radar',
    '#99d7ee',
    'Precipitation where radar coverage exists. Opens the map. Choose a frame to view an earlier observation.',
  ],
  radio: [
    'Broadcast radio',
    '#e993a8',
    'Geolocated stations from Radio Browser. Select a station and press play.',
  ],
  atc: [
    'Aviation audio',
    '#dddc97',
    'Airport markers are directory lookups. Check LiveATC for receiver availability. Licensed feeds play directly in the selected airport card.',
  ],
}
export const places = [
  ['London cameras', 51.5096, -0.13484, 14],
  ['Zürich Airport', 47.458, 8.555, 11],
  ['San Francisco Bay', 37.79, -122.39, 9],
  ['Gulf of Finland', 60.03, 24.91, 8],
  ['Tokyo Bay', 35.48, 139.85, 9],
]
export const directory = {
  cameras: [
    [
      'Times Square',
      40.758,
      -73.9855,
      'https://www.earthcam.com/usa/newyork/timessquare/',
      'EarthCam',
    ],
    [
      'Temple Bar',
      53.3455,
      -6.2642,
      'https://www.earthcam.com/world/ireland/dublin/',
      'EarthCam',
    ],
    ['Abbey Road', 51.532, -0.178, 'https://www.abbeyroad.com/crossing', 'Abbey Road Studios'],
    [
      'Old Faithful',
      44.4605,
      -110.8281,
      'https://www.nps.gov/yell/learn/photosmultimedia/webcams.htm',
      'National Park Service',
    ],
    ['Sydney Harbour', -33.856, 151.215, 'https://www.webcamsydney.com/', 'Webcam Sydney'],
    [
      'Hawaiʻi Volcanoes',
      19.42,
      -155.29,
      'https://www.nps.gov/havo/learn/photosmultimedia/webcams.htm',
      'National Park Service',
    ],
  ].map(([name, lat, lon, link, source]) => ({
    name,
    lat,
    lon,
    link,
    source,
    details: { Access: 'Publisher camera page' },
  })),
  atc: [
    ['Zürich', 47.458, 8.555, 'LSZH'],
    ['New York JFK', 40.64, -73.78, 'KJFK'],
    ['San Francisco', 37.62, -122.38, 'KSFO'],
    ['Boston Logan', 42.36, -71.01, 'KBOS'],
    ['Tokyo Haneda', 35.55, 139.78, 'RJTT'],
    ['Sydney', -33.94, 151.18, 'YSSY'],
    ['Amsterdam Schiphol', 52.31, 4.76, 'EHAM'],
    ['Los Angeles', 33.94, -118.41, 'KLAX'],
    ['Toronto Pearson', 43.68, -79.63, 'CYYZ'],
    ['Singapore Changi', 1.36, 103.99, 'WSSS'],
  ].map(([name, lat, lon, icao]) => ({
    name,
    lat,
    lon,
    source: 'LiveATC',
    link: 'https://www.liveatc.net/search/?icao=' + icao,
    details: { ICAO: icao, Access: 'Check available feeds with publisher' },
  })),
}
