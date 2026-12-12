import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import coast from './api/coast.mjs'
import handler from './api/feed.mjs'
const root = fileURLToPath(new URL('./public/', import.meta.url))
const config = JSON.parse(await readFile(new URL('./vercel.json', import.meta.url)))
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.txt': 'text/plain',
  '.svg': 'image/svg+xml',
}
http
  .createServer(async (req, res) => {
    for (const h of config.headers[0].headers) res.setHeader(h.key, h.value)
    try {
      const uri = new URL(req.url, 'http://localhost')
      if (uri.pathname === '/api/coast') return await coast(req,res)
      if (uri.pathname === '/api/feed') return await handler(req, res)
      const file = path.resolve(
        root,
        '.' + decodeURIComponent(uri.pathname === '/' ? '/index.html' : uri.pathname)
      )
      if (!file.startsWith(root) || req.method !== 'GET') throw Error()
      const body = await readFile(file)
      res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream')
      res.end(body)
    } catch {
      res.writeHead(404)
      res.end('Not found')
    }
  })
  .listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () =>
    console.log('Meridian listening on port ' + (process.env.PORT || 3000))
  )
