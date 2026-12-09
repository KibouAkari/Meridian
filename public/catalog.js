export const specs = {
  cameras: [
    'Public cameras',
    '#5ce4ee',
    'Browse public road, river and weather cameras by country. Images refresh at the operator’s interval. Some locations also offer clips or live video.',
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
  satellites: [
    'Satellites',
    '#a3b6ff',
    'Positions calculated from CelesTrak orbital elements. Choose a smaller group for a clearer view.',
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
  ['Tokyo rivers', 35.681, 139.78, 11],
  ['Hong Kong', 22.316, 114.169, 12],
  ['Madrid', 40.42, -3.69, 11],
  ['London cameras', 51.5096, -0.13484, 14],
  ['Zürich Airport', 47.458, 8.555, 11],
  ['San Francisco Bay', 37.79, -122.39, 9],
  ['Gulf of Finland', 60.03, 24.91, 8],
  ['Tokyo Bay', 35.48, 139.85, 9],
]
export const directory = { cameras: [], atc: [] }
