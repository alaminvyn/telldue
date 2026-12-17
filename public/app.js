'use strict'
const $ = (s) => document.querySelector(s)
const app = $('#app')
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const fmt = (n) => Number(n).toLocaleString('en-US')
const short = (s) => s.slice(0, 9) + '…' + s.slice(-6)
const utc = (t) => new Date(t).toISOString().slice(11, 23)
const phases = ['opening', 'closing']
const roles = ['brand', 'creator']
let timeout,
  view = 0,
  party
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
async function api(route, data) {
  const r = await fetch('/api/' + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const v = await r.json()
  if (!r.ok) throw Error(v.error)
  return v
}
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
const b64 = (b) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
async function signingKey() {
  if (party) return party
  const db = await new Promise((resolve, reject) => {
    const op = indexedDB.open('telldue-keys', 1)
    op.onupgradeneeded = () => op.result.createObjectStore('signing')
    op.onerror = () => reject(Error('Local key storage unavailable'))
    op.onsuccess = () => resolve(op.result)
  })
  const load = () =>
    new Promise((resolve, reject) => {
      const op = db.transaction('signing').objectStore('signing').get('device')
      op.onsuccess = () => resolve(op.result)
      op.onerror = () => reject(Error('Unable to read key'))
    })
  let key = await load()
  if (!key) {
    key = await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign', 'verify'],
    )
    await new Promise((resolve, reject) => {
      const tx = db.transaction('signing', 'readwrite')
      tx.objectStore('signing').add(key, 'device')
      tx.oncomplete = resolve
      tx.onabort = () => reject(Error('Reload to use the saved key'))
    })
  }
  db.close()
  party = {
    privateKey: key.privateKey,
    publicKey: b64(await crypto.subtle.exportKey('raw', key.publicKey)),
  }
  return party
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
function historical() {
  return fetch('/historical.json').then((r) => r.json())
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
  const demo = await historical(),
    result = await api('review', demo)
  if (v !== view) return
  const opening = result.rows
    .filter((r) => r.phase === 'opening')
    .sort((a, b) => a.index - b.index)
  app.innerHTML = `<section class="hero"><div class="pitch"><div class="eyebrow"><i></i> Sponsorship reconciliation</div>
 <h1>Verified<br>performance.<br><em>Clear obligations.</em></h1>
 <p>Agree on a target. Measure real Bluesky engagement. Give both sides a signed record of what changed.</p>
 <div class="actions">${link('#new', 'Create campaign <span>↗</span>')}${link('#exercise', 'Explore evidence <span>→</span>', 'textlink')}</div>
 </div><div class="art">${ribbons()}
 <div class="feeds">${opening.map((r, i) => `<a class="feed" href="#exercise/${i}"><b>0${i + 1}</b><div>Post 0${i + 1}<small>${fmt(r.likeCount)} likes</small></div><i></i></a>`).join('')}</div>
 <a class="receipt" href="#exercise"><div class="split"><img src="/logo-light.svg" width="36" alt=""><small>HISTORICAL TEST</small></div>
 <h2>Campaign<br>statement</h2>
 <div class="ledger"><div>Signed proofs<b>${result.rows.length} / 6</b></div><div>Net engagement<b>${result.net}</b></div><div>Target<b>+${result.goal}</b></div></div>
 <div class="split seal"><strong>Shortfall</strong><span>↗</span></div></a>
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
    `<div class="actions"><button id="download">Download bundle ↓</button><button class="secondary" id="recheck">Reverify proofs</button>${link('#review', 'Import another', 'textlink')}</div>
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
     return `<button data-index="${i}" aria-pressed="${i === index}" class="post"><span class="split"><b>Post 0${i + 1} · ${fraction}%</b><b>${missing ? '—' : esc(r.contributions[i])}</b></span><progress max="100" value="${fraction}"></progress></button>`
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
  listen('#recheck', async () => {
    const checked = await api('review', data)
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
      'Choose a Telldue JSON bundle to check the pinned signer, manifest, identities, timing and arithmetic on this local server.',
    ) +
    '<section class="panel"><label>Evidence bundle · up to 145 KB<input type="file" id="file" accept=".json,application/json"></label><p id="fileStatus" role="alert"></p>' +
    link('#exercise', 'Open the historical six-proof exercise →', 'textlink') +
    '</section>'
  $('#file').onchange = async (e) => {
    try {
      const file = e.target.files[0]
      if (!file || file.size > 145000) throw Error()
      const data = JSON.parse(await file.text())
      const result = await api('review', data)
      drawEvidence(data, result)
    } catch {
      $('#fileStatus').textContent =
        'Unresolved. Check the bundle format, signatures and file size. No decision can be issued.'
    }
  }
}
function field(name, text, value = '', type = 'text') {
  return (
    '<label>' +
    text +
    '<input type="' +
    type +
    '" name="' +
    name +
    '" required value="' +
    esc(value) +
    '"></label>'
  )
}
function saved() {
  return JSON.parse(localStorage.getItem('agreements') || '{}')
}
function remember(id, info) {
  const list = saved()
  list[id] = { ...list[id], ...info }
  localStorage.setItem('agreements', JSON.stringify(list))
}
async function keysPanel() {
  const { publicKey } = await signingKey()
  return (
    '<section class="keybox"><b>Your browser signing key</b><p>Share this public key with the other participant. Keep this browser profile to sign. Clearing site data removes your private key.</p><code>' +
    publicKey +
    '</code><button id="copyKey" class="secondary">Copy public key</button></section>'
  )
}
function bindKey() {
  listen('#copyKey', async () => {
    await navigator.clipboard.writeText(party.publicKey)
    notice('Public key copied')
  })
}
async function campaigns() {
  const list = Object.entries(saved())
  app.innerHTML =
    title(
      'This browser',
      'Campaigns',
      'Open a saved agreement or share your public signing key.',
    ) +
    link('#new', 'Create campaign ↗') +
    '<section class="list">' +
    (list
      .map(([id, c]) =>
        link(
          '#campaign/' + encodeURIComponent(id),
          esc(c.title) + ' →',
          'item',
        ),
      )
      .join('') || '<p>There are no saved campaigns in this browser.</p>') +
    '</section>' +
    (await keysPanel())
  bindKey()
}
function dateLocal(t) {
  const d = new Date(t)
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
async function builder(c) {
  const m = c?.manifest,
    now = Date.now()
  app.innerHTML =
    title(
      'Agreement builder',
      m ? 'Revise agreement' : 'New campaign',
      'Select three public posts. Both participants must sign the same terms before capture.',
    ) +
    `<form id="builder"><section class="panel"><h2>Agreement</h2>
 ${field('title', 'Campaign name', m?.title || '')}${await keysPanel()}
 <div class="grid">${roles
   .map(
     (
       r,
       i,
     ) => `<div>${field(r, i ? 'Creator name' : 'Sponsor name', m?.parties[r].name)}
 ${field(r + 'Key', (i ? 'Creator' : 'Sponsor') + ' public key', m?.parties[r].key ?? (i ? '' : party.publicKey))}</div>`,
   )
   .join('')}</div>
 <p>The creator can copy their own key from Campaigns in a separate browser profile. Verify keys directly with each other.</p></section>
 <section class="panel"><h2>Deliverables</h2><p>Use AT URIs in the form at://did:plc:…/app.bsky.feed.post/…</p>
 ${[0, 1, 2].map((i) => field('post' + i, 'Post 0' + (i + 1), m?.posts[i].uri)).join('')}
 <button class="secondary" type="button" id="examples">Fill historical post URIs</button>
 ${field('goal', 'Minimum net increase in likes + reposts', m?.minimumNet ?? 1, 'number')}</section>
 <section class="panel"><h2>Measurement windows</h2><p>Local time · ${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)}. Each window lasts five minutes. Each set of three proofs must fall within 120 seconds.</p>
 <div class="grid">${phases.map((p, i) => field(p, (i ? 'Closing' : 'Opening') + ' start', dateLocal(m?.windowsUtc[p].startInclusive ?? now + (i ? 60 : 15) * 60000), 'datetime-local')).join('')}</div>
 <p>Saving a revision clears previous approvals. Drafts are stored only on this local server.</p>
 <button id="save">Resolve posts &amp; save draft →</button><p id="error" role="alert"></p></section></form>`
  $('#copyKey').type = 'button'
  bindKey()
  listen('#examples', async () => {
    const b = await historical()
    b.manifest.posts.forEach(
      (p, i) => ($('#builder').elements['post' + i].value = p.uri),
    )
  })
  $('#builder').onsubmit = async (e) => {
    e.preventDefault()
    const btn = $('#save')
    btn.disabled = true
    $('#error').textContent = 'Checking public post identities…'
    try {
      const f = Object.fromEntries(new FormData(e.target))
      const windowsUtc = Object.fromEntries(
        phases.map((p) => [
          p,
          {
            startInclusive: new Date(f[p]).toISOString(),
            endExclusive: new Date(+new Date(f[p]) + 300000).toISOString(),
          },
        ]),
      )
      const parties = Object.fromEntries(
        roles.map((r) => [r, { name: f[r].trim(), key: f[r + 'Key'].trim() }]),
      )
      const posts = await Promise.all(
        [0, 1, 2].map((i) => api('resolve', { uri: f['post' + i].trim() })),
      )
      const input = {
        title: f.title.trim(),
        posts,
        parties,
        minimumNet: Number(f.goal),
        windowsUtc,
        maximumPhaseSpreadMs: 120000,
      }
      let id = m?.id
      if (m)
        await api('edit', {
          input,
          id,
          token: saved()[id]?.token,
          version: await digest(m),
        })
      else {
        const created = await api('create', input)
        id = created.campaign.manifest.id
        remember(id, { token: created.token })
      }
      remember(id, { title: input.title })
      location.hash = 'campaign/' + id
    } catch (err) {
      $('#error').textContent = err.message
      btn.disabled = false
    }
  }
}
async function campaign(id) {
  const c = await api('read', { id }),
    m = c.manifest,
    version = await digest(m)
  const token = saved()[id]?.token
  remember(id, { title: m.title })
  const key = await signingKey()
  const editable = token && !c.reserved && !c.proofs.length && !c.failed
  const asBundle = {
    manifest: m,
    confirmations: c.confirmations,
    proofs: c.proofs,
  }
  const names = [
    'DRAFT',
    'AGREEMENT_PENDING',
    'AGREED',
    'OPENING_CAPTURE',
    'ACTIVE',
    'CLOSING_CAPTURE',
    'RECONCILED',
  ]
  app.innerHTML =
    title(
      'Revision ' + m.revision + ' · ' + c.state.replaceAll('_', ' '),
      m.title,
      'Target +' +
        fmt(m.minimumNet) +
        ' net likes and reposts across three posts.',
    ) +
    `<div class="actions"><button id="refresh" class="secondary">Refresh</button>
 ${editable ? link('#edit/' + id, 'Edit terms', 'secondary') : ''}
 ${editable && c.state === 'DRAFT' ? '<button id="send">Request confirmations</button>' : ''}
 ${c.pending ? '<button id="share">Copy review link</button>' : ''}
 ${c.outcome ? '<button id="result">Review ' + esc(c.outcome.decision) + ' →</button>' : ''}</div>
 <div class="timeline">${names.map((s, i) => '<span class="' + (i <= names.indexOf(c.state) ? 'on' : '') + '">' + s.toLowerCase().replaceAll('_', ' ') + '</span>').join('')}</div>
 <div class="grid">${roles
   .map(
     (
       r,
     ) => `<div class="panel">${label(r === 'brand' ? 'Sponsor' : 'Creator')}<h3>${esc(m.parties[r].name)}</h3>
 <p>${c.confirmations[r] ? 'Confirmed · key signature' : 'Awaiting confirmation'}</p>${details('Public key', m.parties[r].key)}
 ${c.state === 'AGREEMENT_PENDING' && !c.confirmations[r] && m.parties[r].key === key.publicKey ? '<button data-sign="' + r + '">Sign these terms as ' + r + '</button>' : ''}</div>`,
   )
   .join('')}</div>
 <p>Signing records approval of this exact manifest by the displayed browser key. Legal identity and control of posts require separate checks. Share the private review link only with intended participants on this local server.</p>
 <section class="panel"><h2>Evidence · ${c.proofs.length}/6</h2>
 ${['UNRESOLVED', 'EXPIRED'].includes(c.state) ? '<p>Capture incomplete. No obligation can be authorized.</p>' : ''}
 ${phases
   .map(
     (p) =>
       '<h3>' +
       p +
       '</h3><p>' +
       esc(m.windowsUtc[p].startInclusive) +
       ' to ' +
       esc(m.windowsUtc[p].endExclusive) +
       ' · UTC</p>' +
       m.posts
         .map((post, i) => {
           const att = c.proofs[i + (p === 'closing' ? 3 : 0)]
           return details(
             'Post 0' + (i + 1) + ' · ' + (att ? 'Signed' : 'Pending'),
             att || post,
           )
         })
         .join(''),
   )
   .join('')}
 <p>Maximum phase spread '+m.maximumPhaseSpreadMs/1000+' seconds. Capture requires the local operator.</p><p>Campaign ID · <code>${esc(m.id)}</code></p>
 ${details('Manifest · ' + short(version), canonical(m))}${details('SHA-256', version)}</section>`
  listen('#refresh', () => campaign(id))
  listen('#send', async () => {
    await api('edit', { id, token, version })
    await campaign(id)
  })
  listen('#share', async () => {
    await navigator.clipboard.writeText(location.href)
    notice('Local review link copied')
  })
  listen('[data-sign]', async (el) => {
    const role = el.dataset.sign
    const signature = b64(
      await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        key.privateKey,
        bytes('telldue.agree.v2|' + role + '|' + version),
      ),
    )
    await api('confirm', { id, role, signature })
    await campaign(id)
  })
  listen('#result', async () =>
    drawEvidence(asBundle, await api('review', asBundle)),
  )
}
function guide() {
  app.innerHTML =
    title(
      'Trust model',
      'How Telldue works',
      'Every campaign compares two signed measurements of the same three public records.',
    ) +
    steps() +
    '<section class="panel"><h2>Reading the result</h2><p>Add each post’s change in likes and reposts, including decreases. At or above the target means completed. Below target means shortfall. Incomplete or invalid evidence leaves the result unresolved.</p><h3>What to verify</h3><p>Check participant public keys through a separate channel. Browser signatures establish control of those keys. They cannot establish legal identity or commercial authority.</p><p>We trust the pinned Primus attestor and Bluesky AppView. Cached totals may lag changes. Signed capture timestamps depend on client timing. Counts cannot establish who engaged, why they engaged, or whether an interaction was authentic.</p><p>Imported bundles stay on this local server during verification. For independent offline review use the command in the reviewer guide. No wallet is required.</p>' +
    link('#exercise', 'Inspect the genuine exercise →') +
    '</section>'
}
async function route() {
  const v = ++view
  $('#nav').classList.remove('show')
  $('#menu').setAttribute('aria-expanded', 'false')
  app.innerHTML = '<p class="heading" role="status">Loading…</p>'
  scrollTo(0, 0)
  const [page, id] = location.hash.slice(1).split('/')
  try {
    if (page === 'exercise') {
      const data = await historical(),
        result = await api('review', data)
      if (v === view)
        drawEvidence(
          data,
          result,
          ['0', '1', '2'].includes(id) ? Number(id) : 0,
        )
    } else if (page === 'new') await builder()
    else if (page === 'edit') await builder(await api('read', { id }))
    else if (page === 'campaign') await campaign(id)
    else if (page === 'campaigns') await campaigns()
    else if (page === 'guide') guide()
    else if (page === 'review') importView()
    else await home(v)
  } catch {
    app.innerHTML =
      title(
        'Unable to open',
        'Check this record',
        'The local server or campaign may be unavailable. Refresh to try again.',
      ) + link('#campaigns', 'Back to campaigns')
  }
}
$('#menu').onclick = () =>
  $('#menu').setAttribute(
    'aria-expanded',
    String($('#nav').classList.toggle('show')),
  )
window.onhashchange = route
route()
