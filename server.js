const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

try {
  process.loadEnvFile(path.join(__dirname, '.env'))
} catch {
  console.error('No .env file found. Copy env.example to .env and fill it in.')
  process.exit(1)
}

const NAMES = ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL']
const missing = NAMES.filter((name) => !process.env[name])
if (missing.length) {
  console.error('Missing in .env: ' + missing.join(', '))
  process.exit(1)
}

const env = process.env
const trim = (url) => url.replace(/\/+$/, '')
const PORT = Number(env.PORT) || 3000
const TYPES = ['pothole', 'broken_light', 'traffic', 'litter', 'other']
const SEVERITIES = ['low', 'medium', 'high']

async function call(label, url, options) {
  let res
  try {
    res = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) })
  } catch (error) {
    throw new Error(`Cannot reach ${label}. Check its URL in .env. (${error.cause?.code || error.message})`)
  }
  const text = await res.text()
  if (!res.ok) throw new Error(`${label} said ${res.status}: ${text.slice(0, 300)}`)
  return text ? JSON.parse(text) : null
}

// AI: base URL + endpoint (/chat/completions) + key
async function analyze(photo) {
  const prompt = `You are classifying a citizen-reported infrastructure photo from Vietnam.
Respond with ONLY a JSON object, no markdown, in this exact shape:
{"issueType": one of ${JSON.stringify(TYPES)}, "severity": one of ${JSON.stringify(SEVERITIES)}, "description": a short Vietnamese sentence describing what is visible}`
  const data = await call('AI model', `${trim(env.AI_BASE_URL)}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.AI_API_KEY}` },
    body: JSON.stringify({
      model: env.AI_MODEL,
      messages: [{ role: 'user', content: [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: photo } },
      ] }],
    }),
  })
  const match = data?.choices?.[0]?.message?.content?.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('The AI answer was not in the expected format. Try again.')
  const result = JSON.parse(match[0])
  return {
    issueType: TYPES.includes(result.issueType) ? result.issueType : 'other',
    severity: SEVERITIES.includes(result.severity) ? result.severity : 'medium',
    description: String(result.description || ''),
  }
}

// Database: base URL + endpoint (/rest/v1/reports) + key
function database(query, options = {}) {
  const key = env.SUPABASE_SECRET_KEY
  const headers = { apikey: key, 'Content-Type': 'application/json' }
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}` // older service_role key
  return call('Supabase', `${trim(env.SUPABASE_URL)}/rest/v1/reports${query}`, { ...options, headers })
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 6e6) return reject(new Error('Photo is too large.'))
      chunks.push(chunk)
    })
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString())) } catch (e) { reject(e) }
    })
  })
}

const isPhoto = (value) => typeof value === 'string' && /^data:image\/(jpeg|png);base64,/.test(value)

const server = http.createServer(async (req, res) => {
  const send = (status, body, type = 'application/json') => {
    res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8` })
    res.end(type === 'application/json' ? JSON.stringify(body) : body)
  }
  try {
    // Only answer requests made to this computer
    if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) return send(403, { error: 'Forbidden' })
    if (req.method === 'GET' && req.url === '/') {
      return send(200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html')
    }
    if (req.method === 'GET' && req.url === '/api/reports') {
      return send(200, await database('?select=*&order=created_at.desc&limit=20'))
    }
    if (req.method === 'POST' && req.headers['content-type'] === 'application/json') {
      const body = await readJson(req)
      if (!isPhoto(body.photo)) return send(400, { error: 'Choose a photo first.' })
      if (req.url === '/api/analyze') return send(200, await analyze(body.photo))
      if (req.url === '/api/reports') {
        await database('', {
          method: 'POST',
          body: JSON.stringify({
            photo: body.photo,
            issue_type: TYPES.includes(body.issueType) ? body.issueType : 'other',
            severity: SEVERITIES.includes(body.severity) ? body.severity : 'medium',
            description: String(body.description || '').slice(0, 1000),
          }),
        })
        return send(201, { ok: true })
      }
    }
    send(404, { error: 'Not found' })
  } catch (error) {
    console.error(error.message)
    send(500, { error: error.message })
  }
})

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Add PORT=3001 to .env.` : error.message)
  process.exit(1)
})
server.listen(PORT, '127.0.0.1', () => console.log(`Open http://localhost:${PORT}`))
