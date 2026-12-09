import { copyFile, mkdir } from 'node:fs/promises'
const dest = 'public/vendor/maplibre'
await mkdir(dest, { recursive: true })
await Promise.all(
  ['maplibre-gl-csp.js', 'maplibre-gl-csp-worker.js', 'maplibre-gl.css', 'LICENSE.txt'].map(
    (file) => copyFile('node_modules/maplibre-gl/dist/' + file, dest + '/' + file),
  ),
)
