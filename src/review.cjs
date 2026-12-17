const fs = require('node:fs')
const { review } = require('./verification.cjs')
try {
  const path = process.argv[2] || 'public/historical.json'
  if (fs.statSync(path).size > 150000) throw Error()
  const result = review(JSON.parse(fs.readFileSync(path, 'utf8')))
  console.log(JSON.stringify(result, null, 2))
  if (result.decision === 'unresolved') process.exitCode = 1
} catch {
  console.error('Unresolved. Evidence validation failed.')
  process.exitCode = 1
}
