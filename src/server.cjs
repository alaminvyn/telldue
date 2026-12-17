const http = require('node:http')
const fs = require('node:fs')
const { open } = require('./store.cjs')
const {
  review,
  check,
  uuid,
  identity,
  requestFor,
} = require('./verification.cjs')
const maximumBodyBytes = 150000
const types = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  svg: 'image/svg+xml',
  json: 'application/json',
  png: 'image/png',
  woff2: 'font/woff2',
}
async function resolve(uri) {
  const did = uri.split('/')[2]
  const post = { uri, authorDid: did, cid: 'b' + 'a'.repeat(58) }
  const r = await fetch(requestFor(post).url, {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  })
  check(r.ok)
  let bytes = 0,
    chunks = []
  for await (const part of r.body) {
    bytes += part.length
    check(bytes < 256000)
    chunks.push(part)
  }
  const { posts } = JSON.parse(Buffer.concat(chunks))
  check(posts.length === 1 && posts[0].uri === uri)
  const value = { uri, cid: posts[0].cid, authorDid: posts[0].author.did }
  identity(value)
  return value
}
function server(store = open()) {
  let reset = 0,
    count = 0,
    lookups = 0
  async function handleRequest(req, res) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'",
    )
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    function send(code, obj) {
      res.writeHead(code, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(obj))
    }
    try {
      const host = '127.0.0.1:' + req.socket.localPort
      check(req.headers.host === host)
      if (req.method === 'GET') {
        const name = req.url === '/' ? 'index.html' : req.url.slice(1)
        if (
          !/^[a-z0-9-]+\.(html|js|css|svg|png|woff2|json)$/.test(name) ||
          !fs.existsSync('public/' + name)
        )
          return send(404, { error: 'Unavailable' })
        res.writeHead(200, {
          'Content-Type': types[name.split('.')[1]] + '; charset=utf-8',
        })
        return res.end(fs.readFileSync('public/' + name))
      }
      if (
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['content-type'] !== 'application/json'
      )
        return send(403, { error: 'Access denied' })
      // Deny capture before reading a request body or invoking a handler.
      if (req.url === '/api/capture') {
        res.setHeader('Connection', 'close')
        return send(403, { error: 'Operator terminal required.' })
      }
      if (Number(req.headers['content-length']) > maximumBodyBytes) {
        res.setHeader('Connection', 'close')
        return send(413, { error: 'Request body too large.' })
      }
      if (Date.now() > reset) {
        reset = Date.now() + 60000
        count = 0
        lookups = 0
      }
      if (++count > 120) return send(429, { error: 'Please wait one minute.' })
      let n = 0,
        parts = []
      for await (const p of req.iterator({ destroyOnReturn: false })) {
        n += p.length
        if (n > maximumBodyBytes) {
          res.setHeader('Connection', 'close')
          send(413, { error: 'Request body too large.' })
          return
        }
        parts.push(p)
      }
      const body = JSON.parse(Buffer.concat(parts))
      if (req.url === '/api/review') return send(200, review(body))
      if (req.url === '/api/resolve') {
        check(
          ++lookups <= 18 &&
            typeof body.uri === 'string' &&
            body.uri.length < 180,
        )
        return send(200, await resolve(body.uri))
      }
      if (req.url === '/api/create') return send(201, store.create(body))
      check(uuid.test(body.id))
      if (req.url === '/api/read') return send(200, store.read(body.id))
      if (req.url === '/api/edit')
        return send(
          200,
          store.edit(body.id, body.token, body.version, body.input),
        )
      if (req.url === '/api/confirm')
        return send(200, store.approve(body.id, body.role, body.signature))
      return send(404, { error: 'Unavailable' })
    } catch {
      const messages = {
        '/api/review':
          'Unresolved. The bundle failed integrity or agreement checks.',
        '/api/resolve':
          'Unable to confirm this public post. Check its AT URI and connection.',
        '/api/create':
          'Check the two distinct public keys, three unique posts, goal and future windows.',
        '/api/edit':
          'Update rejected. Refresh and check the owner browser, revision and timing.',
        '/api/confirm':
          'Signature rejected. Check the role, key and current agreement.',
      }
      send(400, {
        error:
          messages[req.url] || 'Request rejected. Check the link or input.',
      })
    }
  }
  return http.createServer(
    {
      headersTimeout: 10000,
      requestTimeout: 20000,
      connectionsCheckingInterval: 1000,
    },
    handleRequest,
  )
}
module.exports = { server }
if (require.main === module) server().listen(4173, '127.0.0.1')
