const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
async function check() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    for (const [name, width, height] of [
      ['desktop', 1440, 960],
      ['mobile', 390, 844],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        reducedMotion: 'reduce',
      })
      page.setDefaultTimeout(6000)
      const errors = []
      page.on('pageerror', (e) => errors.push(e.name))
      await page.goto('http://127.0.0.1:4173/')
      await page.locator('.receipt').waitFor()
      await page.evaluate(() => document.fonts.ready)
      assert.equal(
        await page
          .locator('.receipt')
          .evaluate((el) => getComputedStyle(el).animationName),
        'none',
      )
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      )
      await page.screenshot({ path: 'docs/' + name + '.png' })
      await page.locator('.pitch a[href="#exercise"]').click()
      await page.locator('.shortfall').waitFor()
      await page.locator('[data-index="1"]').click()
      await page.locator('details summary').first().click()
      await page.getByRole('button', { name: 'Reverify proofs' }).click()
      await page.getByText('6 signatures reverified').waitFor()
      await page.evaluate(
        () => (document.querySelector('#notice').textContent = ''),
      )
      assert((await page.locator('img:not([alt])').count()) === 0)
      assert((await page.locator('h1').count()) === 1)
      await page.keyboard.press('Tab')
      assert(
        await page.evaluate(() => document.activeElement !== document.body),
      )
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      )
      await page.screenshot({
        path: 'docs/' + name + '-review.png',
        fullPage: true,
      })
      if (width < 700) await page.locator('#menu').click()
      await page.locator('nav a[href="#review"]').click()
      await page
        .locator('#file')
        .setInputFiles({
          name: 'invalid.json',
          mimeType: 'application/json',
          buffer: Buffer.from('{}'),
        })
      await page.getByText(/Unresolved\. Check/).waitFor()
      await page.locator('#file').setInputFiles('public/historical.json')
      await page.locator('.shortfall').waitFor()
      await page.locator('.compact').click()
      await page.locator('#examples').click()
      await page.waitForFunction(() =>
        document.querySelector('[name=post0]').value.startsWith('at://'),
      )
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      )
      assert.deepEqual(errors, [])
      console.log(
        name,
        'layout, reduced motion, proof inspection, invalid and valid import, builder passed',
      )
      await page.close()
    }
    const p = await browser.newPage({ viewport: { width: 1200, height: 630 } })
    await p.goto('http://127.0.0.1:4173/')
    await p.locator('.receipt').waitFor()
    await p.evaluate(() => document.fonts.ready)
    assert.equal(
      await p
        .locator('.receipt')
        .evaluate((el) => getComputedStyle(el).animationName),
      'float',
    )
    const png = await p.evaluate(async () => {
      const image = new Image()
      image.src = '/logo.svg'
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 512
      canvas.getContext('2d').drawImage(image, 0, 0, 512, 512)
      return canvas.toDataURL().split(',')[1]
    })
    fs.writeFileSync('public/logo.png', Buffer.from(png, 'base64'))
    await p.evaluate(() => {
      document
        .querySelectorAll('header nav,header .btn,.actions,.artcaption')
        .forEach((el) => el.remove())
      document.querySelector('.hero').style.padding = '20px 0'
    })
    await p.screenshot({ path: 'public/social.png', animations: 'disabled' })
  } finally {
    await browser.close()
  }
}
check().catch((e) => {
  console.error(e.message.slice(0, 600))
  process.exitCode = 1
})
