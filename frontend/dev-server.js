#!/usr/bin/env node
/**
 * Frontend-server voor photo-mosaic.
 *
 * GEDRAG:
 *   - Zonder argumenten (of met --dev): start de Vite dev-server op 127.0.0.1.
 *     De `--host`-flag wordt hierbij bewust genegeerd.
 *   - Met `--serve` of NODE_ENV=production: serveer de gebouwde `dist/`
 *     via een statische server (geen dev-server, geen kwetsbaar oppervlak).
 *
 * WAAROM DIT BESTAAT
 *   Op 2026-11-29 draaide de Vite dev-server met `vite --host` op 0.0.0.0.
 *   Die is vanaf het internet exploiteerbaar (CVE-2025-31125 / -32395 / -31486:
 *   @fs + import&raw -> RCE). De aanvaller installeerde zo XMRig 6.26.0 naar
 *   xmr.kryptex.network:8029. Het botnet herinstalleerde de miner zodra het
 *   proces stierf.
 *
 *   Daarom:
 *   1. dev-server bindt ALTIJD op 127.0.0.1 (Apache proxyt naar buiten)
 *   2. in productie draait er GEEN dev-server, maar de statische build
 *
 * GEBRUIK
 *   node dev-server.js            # dev-server op 127.0.0.1
 *   node dev-server.js --serve    # statische dist/ (productie)
 *   npm run build && npm run serve
 */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import http from 'node:http'

const here = path.dirname(fileURLToPath(import.meta.url))
const viteBin = path.join(here, 'node_modules', 'vite', 'bin', 'vite.js')
const distDir = path.join(here, 'dist')

const args = process.argv.slice(2)
// systemd zet INVOCATION_ID; als we onder systemd draaien is dit een
// productie-instance en willen we GEEN dev-server (kwetsbaar oppervlak).
const fromSystemd = Boolean(process.env.INVOCATION_ID)
const serveStatic =
  args.includes('--serve') ||
  process.env.NODE_ENV === 'production' ||
  (fromSystemd && !args.includes('--dev'))

// API-paden die naar de FastAPI-backend (8766) moeten.
// Zelfde set als de Vite-proxy in vite.config.js.
const API_PATHS = ['/upload', '/generate', '/download', '/health', '/mosaics']
const BACKEND = process.env.BACKEND_URL || 'http://127.0.0.1:8766'

// ---------------------------------------------------------------------------
// Proxy naar de FastAPI-backend
// ---------------------------------------------------------------------------
function proxyToBackend(req, res, urlPath) {
  const target = new URL(BACKEND + urlPath)
  const opts = {
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port,
    method: req.method,
    path: target.pathname + target.search,
    headers: { ...req.headers, host: target.host },
  }

  const upstream = http.request(opts, (upRes) => {
    res.writeHead(upRes.statusCode || 502, upRes.headers)
    upRes.pipe(res)
  })

  upstream.on('error', (err) => {
    console.error('[dev-server] backend-fout ' + urlPath + ': ' + err.message)
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' })
    }
    res.end(
      JSON.stringify({ detail: 'Backend niet bereikbaar (502)' })
    )
  })

  req.pipe(upstream)
}

// ---------------------------------------------------------------------------
// Modus 1: statische productie-server
// ---------------------------------------------------------------------------
function startStaticServer() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    console.error(
      `[dev-server] dist/index.html ontbreekt. Bouw eerst:  npm run build`
    )
    process.exit(1)
  }

  const PORT = Number(process.env.PORT || 8767)
  const HOST = process.env.HOST || '127.0.0.1'

  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.map': 'application/json; charset=utf-8',
  }

  const server = http.createServer((req, res) => {
    let urlPath
    try {
      urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    } catch {
      res.writeHead(400).end('Bad Request')
      return
    }

    // API-routes doorproxyen naar de FastAPI-backend.
    // Onder de Vite dev-server deed vite.config.js dit; de statische
    // server moet dat zelf doen, anders valt /upload & /generate weg.
    // LET OP: dit MOET vóór de trailing-slash-normalisatie hieronder,
    // anders zou '/upload/' naar '/upload/index.html' worden.
    if (API_PATHS.some((p) => urlPath === p || urlPath.startsWith(p + '/'))) {
      return proxyToBackend(req, res, urlPath)
    }

    if (urlPath.endsWith('/')) urlPath += 'index.html'

    // Pad-traversal blokkeren
    const resolved = path.resolve(distDir, '.' + urlPath)
    if (!resolved.startsWith(path.resolve(distDir))) {
      res.writeHead(403).end('Forbidden')
      return
    }

    let file = resolved
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      // SPA-fallback
      file = path.join(distDir, 'index.html')
      if (!fs.existsSync(file)) {
        res.writeHead(404).end('Not Found')
        return
      }
    }

    const ext = path.extname(file).toLowerCase()
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    })
    fs.createReadStream(file).pipe(res)
  })

  server.listen(PORT, HOST, () => {
    console.log(`[dev-server] statische build op http://${HOST}:${PORT} (dist/)`)
  })

  const shutdown = () => server.close(() => process.exit(0))
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
}

// ---------------------------------------------------------------------------
// Modus 2: dev-server (altijd op 127.0.0.1)
// ---------------------------------------------------------------------------
function startDevServer() {
  const filtered = args.filter((a) => {
    if (a === '--host' || a === '--host=true') return false
    if (a.startsWith('--host=')) return false
    if (a === '--serve') return false
    return true
  })

  const child = spawn(process.execPath, [viteBin, ...filtered], {
    stdio: 'inherit',
    cwd: here,
    env: { ...process.env, HOST: '127.0.0.1' },
  })

  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal)
    else process.exit(code ?? 0)
  })
}

if (serveStatic) startStaticServer()
else startDevServer()
