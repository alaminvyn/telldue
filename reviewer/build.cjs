'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { buildSync } = require('esbuild')
const { review } = require('../src/verification.cjs')

const output = 'dist-reviewer'
const assets = [
  'historical.json',
  'style.css',
  'reviewer-view.js',
  'manrope.woff2',
  'logo.svg',
  'logo-light.svg',
  'social.png',
]
const generated = [
  'index.html',
  'reviewer.js',
  'verify.js',
  '_headers',
  'licenses.txt',
]
const allowed = [...assets, ...generated]
fs.mkdirSync(output, { recursive: true })
if (
  !fs.lstatSync(output).isDirectory() ||
  fs
    .readdirSync(output)
    .some(
      (name) =>
        !allowed.includes(name) ||
        !fs.lstatSync(path.join(output, name)).isFile(),
    )
)
  throw Error('Static reviewer output contains an unexpected file')

const result = review(require('../public/historical.json'))
if (
  !result.historical ||
  result.decision !== 'shortfall' ||
  result.net !== '0' ||
  result.rows.length !== 6
)
  throw Error('Historical bundle failed')
for (const name of assets)
  fs.copyFileSync(path.join('public', name), path.join(output, name))
fs.copyFileSync('reviewer/app.js', path.join(output, 'reviewer.js'))
const template = fs.readFileSync('public/index.html', 'utf8')
const html = template
  .replace(
    '<script defer src="/app.js"></script>',
    '<script defer src="/verify.js"></script>\n    <script defer src="/reviewer.js"></script>',
  )
  .replace('<a href="#campaigns">Campaigns</a>', '')
  .replace(
    'Agree on sponsorship terms, measure three public Bluesky posts and independently review signed Primus evidence.',
    'Verify signed Primus evidence for a historical Bluesky sponsorship test or import an evidence bundle.',
  )
  .replace(
    /<a href="#new" class="btn compact">.*?<\/a>/,
    '<a href="#exercise" class="btn compact">View historical evidence <span>↗</span></a>',
  )
if (
  html.includes('src="/app.js"') ||
  html.includes('href="#campaigns"') ||
  html.includes('href="#new"')
)
  throw Error('Static reviewer template contains operator navigation')
fs.writeFileSync(path.join(output, 'index.html'), html)
buildSync({
  entryPoints: ['reviewer/crypto.mjs'],
  outfile: path.join(output, 'verify.js'),
  bundle: true,
  format: 'iife',
  globalName: 'TelldueProofs',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  legalComments: 'inline',
})
fs.writeFileSync(
  path.join(output, '_headers'),
  `/*
  Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
`,
)
const licenses = [
  'docs/Manrope-license.txt',
  'node_modules/@noble/secp256k1/LICENSE',
  'node_modules/@noble/hashes/LICENSE',
]
fs.writeFileSync(
  path.join(output, 'licenses.txt'),
  licenses.map((name) => fs.readFileSync(name, 'utf8')).join('\n\n'),
)
console.log(
  'Static reviewer',
  allowed.length,
  'files',
  allowed.reduce(
    (sum, name) => sum + fs.statSync(path.join(output, name)).size,
    0,
  ),
  'bytes',
)
