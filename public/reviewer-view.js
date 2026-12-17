'use strict'
const $ = (s) => document.querySelector(s)
const app = $('#app')
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const fmt = (n) => Number(n).toLocaleString('en-US')
const short = (s) => s.slice(0, 9) + '…' + s.slice(-6)
const utc = (t) => new Date(t).toISOString().slice(11, 23)
const phases = ['opening', 'closing']
let timeout,
  view = 0
const notice = (message) => {
  clearTimeout(timeout)
  $('#notice').textContent = message
  timeout = setTimeout(() => ($('#notice').textContent = ''), 6000)
}
const listen = (selector, fn) =>
  document.querySelectorAll(selector).forEach(
    (el) =>
      (el.onclick = async (e) => {
        try {
          await fn(el, e)
        } catch (err) {
          notice(err.message)
        }
      }),
  )
function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'
  if (v && typeof v === 'object')
    return (
      '{' +
      Object.keys(v)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(v[k]))
        .join(',') +
      '}'
    )
  return JSON.stringify(v)
}
const bytes = (s) => new TextEncoder().encode(s)
async function digest(m) {
  return [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', bytes(canonical(m))),
    ),
  ]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
}
const label = (t) => '<div class="label">' + esc(t) + '</div>'
const link = (href, text, cls = 'btn') =>
  '<a href="' + href + '" class="' + cls + '">' + text + '</a>'
function title(kicker, name, description = '') {
  return (
    '<section class="heading">' +
    label(kicker) +
    '<h1>' +
    esc(name) +
    '</h1><p>' +
    esc(description) +
    '</p></section>'
  )
}
async function historical() {
  const response = await fetch('/historical.json')
  if (!response.ok) throw Error('Historical evidence unavailable')
  return response.json()
}
function ribbons() {
  const path = (start, end) =>
    'M -10 ' +
    start +
    ' C 180 ' +
    start +
    ' 170 ' +
    end +
    ' 385 ' +
    end +
    ' S 530 170 690 220'
  return (
    '<svg aria-hidden="true" class="ribbons" viewBox="0 0 680 550" fill="none">' +
    [85, 275, 470]
      .map(
        (start, k) =>
          Array.from(
            { length: 24 },
            (_, i) =>
              '<path stroke="currentColor" stroke-opacity="' +
              (0.14 + i / 110) +
              '" d="' +
              path(start + i * 2.8, 230 + 28 * k + i * 1.6) +
              '"/>',
          ).join('') +
          '<path class="flow" d="' +
          path(start + 30, 250 + 28 * k) +
          '"/>',
      )
      .join('') +
    '</svg>'
  )
}
async function home(v) {
  let result
  try {
    const reviewed = await reviewEvidence(await historical())
    if (reviewed.historical) result = reviewed
  } catch {
    // Keep the landing page usable when historical evidence cannot be verified.
  }
  if (v !== view) return
  const complete = result?.decision === 'completed'
  const shortfall = result?.decision === 'shortfall'
  const decided = complete || shortfall
  const status = complete ? 'Completed' : shortfall ? 'Shortfall' : 'Unresolved'
  const opening = (result?.rows ?? [])
    .filter((r) => r.phase === 'opening')
    .sort((a, b) => a.index - b.index)
  app.innerHTML = `<section class="hero"><div class="pitch"><div class="eyebrow"><i></i> Sponsorship reconciliation</div>
 <h1>Verified<br>performance.<br><em>Clear obligations.</em></h1>
 <p>${reviewerOnly ? 'Verify a historical campaign or import signed evidence. This reviewer checks proofs in your browser.' : 'Agree on a target. Measure real Bluesky engagement. Give both sides a signed record of what changed.'}</p>
 <div class="actions">${reviewerOnly ? link('#review', 'Verify a bundle <span>↗</span>') : link('#new', 'Create campaign <span>↗</span>')}${link('#exercise', 'Explore evidence <span>→</span>', 'textlink')}</div>
 </div><div class="art">${ribbons()}
 <div class="feeds">${opening.map(({ index, likeCount }) => `<a class="feed" href="#exercise/${index}"><b>0${index + 1}</b><div>Post 0${index + 1}<small>${fmt(likeCount)} likes</small></div><i></i></a>`).join('')}</div>
 <a class="receipt" href="#exercise"><div class="split"><img src="/logo-light.svg" width="36" alt=""><small>HISTORICAL TEST</small></div>
 <h2>Campaign<br>statement</h2>
 <div class="ledger"><div>Signed proofs<b>${result?.rows.length ?? 0} / 6</b></div><div>Net engagement<b>${decided ? esc(result.net) : '—'}</b></div><div>Target<b>${decided ? '+' + fmt(result.goal) : '—'}</b></div></div>
 <div class="split seal"><strong>${status}</strong><span>↗</span></div></a>
 <div class="artcaption">THREE POSTS &nbsp; / &nbsp; TWO WINDOWS &nbsp; / &nbsp; ONE OUTCOME</div></div></section>
 <section class="strip"><span>Evidence by <b>Primus zkTLS</b></span><span>Source <b>Bluesky AppView</b></span><span>Review <b>Wallet-free</b></span></section>
 <section class="below"><h2>One record for both sides.</h2>${steps()}</section>`
}
function steps() {
  return (
    '<div class="steps">' +
    [
      [
        'Agree',
        'Pin three posts, the measurement windows and one net engagement target. Both participants sign the same terms.',
      ],
      [
        'Measure',
        'An operator captures likes and reposts twice for each post. Primus signs each response and the campaign context.',
      ],
      [
        'Reconcile',
        'Compare opening and closing totals. A missing or invalid proof leaves the decision unresolved.',
      ],
    ]
      .map(
        ([h, p], i) =>
          '<article>' +
          label('0' + (i + 1)) +
          '<h3>' +
          h +
          '</h3><p>' +
          p +
          '</p></article>',
      )
      .join('') +
    '</div>'
  )
}
function download(name, text) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
function details(name, value) {
  return (
    '<details><summary>' +
    esc(name) +
    '</summary><pre>' +
    esc(typeof value === 'string' ? value : JSON.stringify(value, null, 2)) +
    '</pre></details>'
  )
}
function drawEvidence(data, r, index = 0) {
  const m = data.manifest
  const caption = r.historical
    ? 'Historical exercise · Fictional participants'
    : 'Imported agreement · Key confirmations'
  const completed = r.decision === 'completed',
    missing = r.decision === 'unresolved'
  const sum = (rows) =>
    rows.reduce(
      (n, row) => n + BigInt(row.likeCount) + BigInt(row.repostCount),
      0n,
    )
  const rows = phases.map((p) =>
    r.rows.filter((row) => row.phase === p).sort((a, b) => a.index - b.index),
  )
  const totals = rows.map(sum)
  const goal = m.minimumNet ?? m.rule.minimumNet
  app.innerHTML =
    title(
      caption,
      m.title || 'Bluesky sponsorship review',
      r.historical
        ? '17 Dec 2026 · Genuine Primus evidence from a test campaign. No commercial agreement.'
        : 'Check the signing keys with the participants before relying on this record.',
    ) +
    `<div class="actions"><button id="download">Download bundle ↓</button><button class="secondary" id="recheck">Reverify proofs</button><a id="import-another" class="textlink" href="#review">Import another</a></div>
 <section class="statement ${r.decision}"><div>${label('Reconciliation')}<h2>${completed ? 'Completed' : missing ? 'Unresolved' : 'Shortfall'}</h2>
 <p>${missing ? 'Waiting for the full set of valid proofs.' : completed ? 'Net engagement met the agreed target.' : 'Net engagement fell below the agreed target.'}</p></div>
 <div>${label('Net engagement')}<strong>${missing ? '—' : esc(r.net)}</strong><span> / +${fmt(goal)} goal</span></div>
 <div>${label('Signatures verified')}<strong>${r.rows.length} / 6</strong><div class="progress">${[0, 1, 2, 3, 4, 5].map((i) => '<i class="' + (i < r.rows.length ? 'filled' : '') + '"></i>').join('')}</div></div></section>
 <section class="comparison"><h2>Measurement timeline</h2>
 <div class="timing">${phases.map((phase, i) => `<section><b>${i ? 'Closing' : 'Opening'} · ${rows[i].length}/3</b><p>${esc(new Date(m.windowsUtc[phase].startInclusive).toISOString().replace('T', ' ').slice(0, 19))} UTC</p><strong>${rows[i].length === 3 ? totals[i].toLocaleString('en-US') : '—'}</strong> interactions<details><summary>Capture times</summary>${rows[i].map((row) => '<p>Post 0' + (row.index + 1) + ' · ' + utc(row.timestamp) + ' UTC</p>').join('')}<p>End · ${esc(m.windowsUtc[phase].endExclusive)}<br>Maximum spread · ${m.maximumPhaseSpreadMs / 1000}s</p></details></section>`).join('<span>→</span>')}</div>
 <div class="reviewgrid"><div><h3>Post contribution</h3><p>Share of opening interactions · Net change</p>
 ${m.posts
   .map((post, i) => {
     const row = rows[0].find((a) => a.index === i)
     const fraction =
       row && totals[0]
         ? Number(
             ((BigInt(row.likeCount) + BigInt(row.repostCount)) * 1000n) /
               totals[0],
           ) / 10
         : 0
     return `<button data-index="${i}" aria-pressed="${i === index}" class="post"><span class="split"><b>Post 0${i + 1} · ${fraction}%</b><b>${missing ? '—' : esc(r.contributions[i])}</b></span><progress aria-label="Post ${i + 1} share of opening interactions" max="100" value="${fraction}"></progress></button>`
   })
   .join('')}</div>
 <div class="panel"><h3>Post 0${index + 1}</h3><p class="mono">${esc(m.posts[index].uri)}</p>
 <table><thead><tr><th>Metric</th><th>Open</th><th>Close</th></tr></thead><tbody>${['likeCount', 'repostCount'].map((key, i) => '<tr><th>' + (i ? 'Reposts' : 'Likes') + '</th>' + rows.map((list) => '<td>' + fmtOrDash(list.find((a) => a.index === index)?.[key]) + '</td>').join('') + '</tr>').join('')}</tbody></table>
 ${phases
   .map((p) => {
     const n = r.rows.findIndex((row) => row.phase === p && row.index === index)
     return n < 0
       ? '<p>Missing ' + p + ' proof</p>'
       : details(p + ' · ' + utc(r.rows[n].timestamp) + ' UTC · Verified', {
           digest: r.rows[n].hash,
           signer: r.signer,
           attestation: data.proofs[n],
         })
   })
   .join('')}</div></div>
 <h3>Calculation &amp; agreement</h3><p>${missing ? 'All six proofs are required.' : totals[1] + ' closing − ' + totals[0] + ' opening = ' + esc(r.net) + ' net likes and reposts. Target ≥ ' + fmt(goal) + '.'}</p>
 ${details('SHA-256 · ' + short(r.manifestDigest), r.manifestDigest)}${details('Canonical manifest', canonical(m))}${details('Participant confirmations', r.historical ? 'Fictional exercise only' : data.confirmations)}
 <p>Primus signs the reported counters. Cached data, attribution and engagement quality remain limitations. ${link('#guide', 'Review trust assumptions', 'textlink')}</p></section>`
  listen('[data-index]', (el) => {
    const y = scrollY
    drawEvidence(data, r, Number(el.dataset.index))
    scrollTo(0, y)
    document
      .querySelector('[data-index="' + el.dataset.index + '"]')
      .focus({ preventScroll: true })
  })
  listen('#download', () =>
    download('telldue-evidence', JSON.stringify(data, null, 2)),
  )
  listen('#import-another', (_, event) => {
    if (location.hash === '#review') {
      event.preventDefault()
      importView()
      $('#file').focus()
    }
  })
  listen('#recheck', async () => {
    const checked = await reviewEvidence(data)
    drawEvidence(data, checked, index)
    notice(checked.rows.length + ' signatures reverified')
  })
}
const fmtOrDash = (n) => (n === undefined ? '—' : fmt(n))
function importView() {
  app.innerHTML =
    title(
      'Independent review',
      'Verify an evidence bundle',
      reviewerOnly
        ? 'Choose a Telldue JSON bundle. Your browser checks signatures, timing and arithmetic without uploading the file.'
        : 'Choose a Telldue JSON bundle to check the pinned signer, manifest, identities, timing and arithmetic on this local server.',
    ) +
    '<section class="panel"><label>Evidence bundle · up to 145 KB<input type="file" id="file" accept=".json,application/json"></label><p id="fileStatus" role="alert"></p>' +
    link('#exercise', 'Open the historical six-proof exercise →', 'textlink') +
    '</section>'
  let selection = 0
  $('#file').onchange = async (e) => {
    const selected = ++selection
    const activeView = view
    const stillCurrent = () => activeView === view && selected === selection
    $('#fileStatus').textContent = ''
    try {
      const file = e.target.files[0]
      if (!file || file.size > 145000) throw Error()
      const data = JSON.parse(await file.text())
      const result = await reviewEvidence(data)
      if (stillCurrent()) drawEvidence(data, result)
    } catch {
      if (!stillCurrent()) return
      $('#fileStatus').textContent =
        'Unresolved. Check the bundle format, signatures and file size. No decision can be issued.'
    }
  }
}
function guide() {
  app.innerHTML =
    title(
      'Trust model',
      'How Telldue works',
      'Every campaign compares two signed measurements of the same three public records.',
    ) +
    steps() +
    '<section class="panel"><h2>Reading the result</h2><p>Add each post’s change in likes and reposts, including decreases. At or above the target means completed. Below target means shortfall. Incomplete or invalid evidence leaves the result unresolved.</p><h3>What to verify</h3><p>Check participant public keys through a separate channel. Browser signatures establish control of those keys. They cannot establish legal identity or commercial authority.</p><p>We trust the pinned Primus attestor and Bluesky AppView. Cached totals may lag changes. Signed capture timestamps depend on client timing. Counts cannot establish who engaged, why they engaged, or whether an interaction was authentic.</p><p>' +
    (reviewerOnly
      ? 'This site reviews evidence in your browser. It does not collect live proofs or sign agreements.'
      : 'Imported bundles stay on this local server during verification. For independent offline review use the command in the reviewer guide.') +
    ' No wallet is required.</p>' +
    link('#exercise', 'Inspect the genuine exercise →') +
    '</section>'
}
$('#menu').onclick = () =>
  $('#menu').setAttribute(
    'aria-expanded',
    String($('#nav').classList.toggle('show')),
  )
$('.skip-link').onclick = (event) => {
  event.preventDefault()
  app.focus()
  app.scrollIntoView()
}
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && $('#nav').classList.contains('show')) {
    $('#nav').classList.remove('show')
    $('#menu').setAttribute('aria-expanded', 'false')
    $('#menu').focus()
  }
})
