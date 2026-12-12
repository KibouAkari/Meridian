export const specs = {
  cameras: [
    'Video cameras',
    '#5ce4ee',
    'Choose a country or find live road cameras near the map centre. Video availability depends on the operator.',
  ],
  stills: [
    'Camera photos', '#ffd685',
    'Latest images from public operators, including Japanese road cameras. Capture times may be unavailable.',
  ],
  flights: [
    'Aircraft',
    '#ffa960',
    'Civil reports within 250 nautical miles of the centre. Configured wide coverage adds regions east and west. Select an aircraft for its last report.',
  ],
  ships: [
    'Vessels',
    '#599fe3',
    'Finnish waters plus NYC Ferry and Boston MBTA vessel reports. A configured AIS relay adds wider coverage near the view centre.',
  ],
  airports: [
    'Airports', '#d1c5ff',
    'Airport locations and codes. Select an airport to explore nearby aircraft reports.',
  ],
  satellites: [
    'Satellites',
    '#a3b6ff',
    'Positions calculated from CelesTrak orbital elements. Choose a smaller group for a clearer view.',
  ],
  quakes: [
    'Earthquakes', '#ffc36b',
    'USGS earthquakes of magnitude 2.5 and above over the past day. Checked every minute.',
  ],
  nature: [
    'Natural events', '#f78568',
    'NASA EONET open events from the last 30 days. Each marker uses the latest reported point. Checked every 15 minutes.',
  ],
  cyber: [
    'Cyber events',
    '#ff806b',
    'University of Maryland · January to October 2026. Reported events grouped by affected country. Markers show country centres, not attack origins or individual targets.',
  ],
  radar: [
    'Weather & radar',
    '#a1dcf5',
    'Precipitation where radar coverage exists. Opens the map. Choose a frame to view an earlier observation.',
  ],
  radio: [
    'Broadcast radio',
    '#7cdec2',
    'Map pins require coordinates. The worldwide directory also includes stations without a map location. HTTPS streams play on demand where supported.',
  ],
  atc: [
    'Aviation audio',
    '#ffda9d',
    'Only airports with an authorized audio stream appear here. A tower channel may carry several aircraft.',
  ],
}
export const places = [
  ['Kristiansand', 58.14116, 7.93988, 11],
  ['Hong Kong', 22.316, 114.169, 12],
  ['Madrid', 40.42, -3.69, 11],
  ['Keelung', 25.13, 121.748, 12],
  ['Zürich Airport', 47.458, 8.555, 11],
  ['San Francisco Bay', 37.79, -122.39, 9],
  ['Gulf of Finland', 60.03, 24.91, 8],
  ['Japan coast', 45.52138889, 141.9363889, 9],
  ['Tokyo Bay', 35.48, 139.85, 9],
]
export const directory = { cameras: [], atc: [] }
