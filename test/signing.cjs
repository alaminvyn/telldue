const { chromium } = require('playwright-core')
const { server } = require('../src/server.cjs')
const { open } = require('../src/store.cjs')
const assert = require('node:assert/strict')
async function run() {
  const store = open(':memory:')
  const s = server(store)
  await new Promise((resolve) => s.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + s.address().port
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const a = await browser.newPage(),
      b = await browser.newPage()
    for (const page of [a, b]) page.setDefaultTimeout(10000)
    await b.goto(origin + '/#campaigns')
    const key = await b.locator('.keybox code').innerText()
    await a.goto(origin + '/#new')
    for (const [k, v] of Object.entries({
      title: 'Offline consent test',
      brand: 'Test sponsor',
      creator: 'Test artist',
      creatorKey: key,
    }))
      await a.locator('[name=' + k + ']').fill(v)
    await a.locator('#examples').click()
    await a.waitForFunction(() =>
      document.querySelector('[name=post2]').value.startsWith('at://'),
    )
    await a.locator('#save').click()
    await a.locator('#send').click()
    await a.locator('[data-sign=brand]').click()
    await a.getByText('Confirmed · key signature').waitFor()
    await b.goto(a.url())
    await b.locator('[data-sign=creator]').click()
    await b.getByText(/Revision 1 · AGREED$/).waitFor()
    assert.equal(await b.getByText('Confirmed · key signature').count(), 2)
    const response = await a.evaluate(
      async () =>
        (
          await fetch('/api/capture', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          })
        ).status,
    )
    assert.equal(response, 403)
    console.log(
      'In-memory test. Three public reads, two independent browser signing profiles, AGREED and capture denial passed.',
    )
  } finally {
    await browser.close()
    s.close()
    store.close()
  }
}
run().catch((e) => {
  console.error(e.message.slice(0, 350))
  process.exitCode = 1
})
