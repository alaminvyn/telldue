'use strict'
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const { readFileSync, existsSync } = require('node:fs')
const example = require('../public/historical.json')
const { review } = require('../src/verification.cjs')
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}
const { extname, basename } = require('node:path')
const privateBundle = process.argv[2]

async function run() {
  const attempts = []
  const headers = readFileSync('dist-reviewer/_headers', 'utf8').match(
    /Content-Security-Policy: (.*)/,
  )[1]
  const server = createServer((req, res) => {
    attempts.push([req.method, req.url])
    const name = req.url === '/' ? 'index.html' : req.url.slice(1)
    if (
      req.method !== 'GET' ||
      basename(name) !== name ||
      !mime[extname(name)] ||
      !existsSync('dist-reviewer/' + name)
    ) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, {
      'Content-Type': mime[extname(name)],
      'Content-Security-Policy': headers,
    })
    res.end(readFileSync('dist-reviewer/' + name))
  })
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  )
  const address = 'http://127.0.0.1:' + server.address().port
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    for (const width of [320, 390, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        reducedMotion: 'reduce',
      })
      const page = await context.newPage()
      page.setDefaultTimeout(8000)
      try {
        await page.goto(address)
        await page.locator('.receipt').waitFor()
        await page.evaluate(() => document.fonts.ready)
        await page.keyboard.press('Tab')
        assert.equal(
          await page.evaluate(() => document.activeElement.textContent.trim()),
          'Skip to content',
        )
        await page.keyboard.press('Enter')
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          'app',
        )
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        assert.equal(
          await page
            .getByRole('link', { name: /create campaign|new campaign/i })
            .count(),
          0,
        )
        await page.getByRole('link', { name: /Explore evidence/ }).click()
        await page
          .getByRole('heading', { name: 'Shortfall', exact: true })
          .waitFor()
        assert.equal(
          (await page.locator('.statement').innerText()).includes('6 / 6'),
          true,
        )
        assert.equal(await page.getByRole('progressbar').count(), 3)
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        if (width !== 320 && process.env.TELLDUE_REVIEWER_SCREENSHOTS === '1')
          await page.screenshot({
            path:
              'docs/static-reviewer-' +
              (width === 390 ? 'mobile' : 'desktop') +
              '.png',
            fullPage: width === 1440,
          })
        assert.deepEqual(
          await page.evaluate(
            (bundle) => TelldueProofs.review(bundle),
            example,
          ),
          review(example),
        )
        await context.setOffline(true)
        const importFile = async (bytes) => {
          await page.locator('#import-another').click()
          await page
            .locator('#file')
            .setInputFiles({
              name: 'proof.json',
              mimeType: 'application/json',
              buffer: Buffer.from(bytes),
            })
        }
        const cases = [
          ['malformed', '{'],
          [
            'tampered counter',
            JSON.stringify({
              ...example,
              proofs: [
                {
                  ...example.proofs[0],
                  data: example.proofs[0].data.replace('"969"', '"960"'),
                },
                ...example.proofs.slice(1),
              ],
            }),
          ],
          [
            'wrong context',
            JSON.stringify({
              ...example,
              proofs: [
                {
                  ...example.proofs[0],
                  additionParams: example.proofs[1].additionParams,
                },
                ...example.proofs.slice(1),
              ],
            }),
          ],
        ]
        for (const [, value] of cases) {
          if (!(await page.locator('#file').count())) await importFile(value)
          else
            await page
              .locator('#file')
              .setInputFiles({
                name: 'proof.json',
                mimeType: 'application/json',
                buffer: Buffer.from(value),
              })
          await page
            .getByRole('alert')
            .filter({ hasText: 'Unresolved' })
            .waitFor()
        }
        await page
          .locator('#file')
          .setInputFiles({
            name: 'proof.json',
            mimeType: 'application/json',
            buffer: Buffer.from(
              JSON.stringify({ ...example, proofs: example.proofs.slice(1) }),
            ),
          })
        await page
          .getByRole('heading', { name: 'Unresolved', exact: true })
          .waitFor()
        assert.equal(
          (await page.locator('.statement').innerText()).includes('5 / 6'),
          true,
        )
        await importFile(JSON.stringify(example))
        await page
          .getByRole('heading', { name: 'Shortfall', exact: true })
          .waitFor()
        if (privateBundle && width === 1440) {
          const evidence = JSON.parse(readFileSync(privateBundle, 'utf8'))
          assert.deepEqual(
            await page.evaluate(
              (bundle) => TelldueProofs.review(bundle),
              evidence,
            ),
            review(evidence),
          )
          const tampered = {
            ...evidence,
            confirmations: {
              ...evidence.confirmations,
              brand: evidence.confirmations.creator,
            },
          }
          await importFile(JSON.stringify(tampered))
          await page
            .getByRole('alert')
            .filter({ hasText: 'Unresolved' })
            .waitFor()
          await page.locator('#file').setInputFiles(privateBundle)
          await page
            .getByRole('heading', { name: 'Shortfall', exact: true })
            .waitFor()
        }
      } finally {
        await context.close()
      }
      console.log(
        width +
          'px passed keyboard, layout, historical review, malformed/tampered/missing imports and offline valid import',
      )
    }
    assert(
      attempts.every(
        ([method, url]) => method === 'GET' && !url.startsWith('/api/'),
      ),
    )
    console.log(
      'Zero API or network requests during offline bundle verification. Browser matched independent Node verification.',
    )
    if (privateBundle)
      console.log(
        'Private Stage 06 bundle passed all proof and bilateral checks, and swapped confirmation was rejected.',
      )
  } finally {
    await browser?.close()
    server.close()
  }
}
run().catch((error) => {
  console.error(error.message.slice(0, 600))
  process.exitCode = 1
})
