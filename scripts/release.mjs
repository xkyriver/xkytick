// Guards a publication: `check` before the build, `tag` after a successful deploy.
// Both run inside `npm run deploy`.

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const parts = (v) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number)
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

/** Why this tree cannot be published; empty when it can. */
export function problems({ version, tags, changelog, news, dirty, branch, pushed, controller }) {
  const out = []
  const now = parts(version)
  const last = tags.map(parts).filter(Boolean).sort(compare).at(-1)
  if (!now) out.push(`"${version}" is not a MAJOR.MINOR.PATCH version.`)
  else if (last && compare(now, last) <= 0)
    out.push(`Version ${version} is not newer than the last one published (${last.join('.')}). Raise it: npm version patch --no-git-tag-version (fixes) or minor (new features).`)
  if (!changelog.split('\n').some((l) => l.startsWith(`## ${version} `))) out.push(`CHANGELOG.md has no entry for ${version}.`)
  // The news tell only what people notice, so a fix may have none; a new feature always does.
  const told = /version: '([^']+)'/.exec(news)?.[1]
  const first = parts(told ?? '')
  if (told !== version && !(now?.[2] && first && compare(first, now) < 0)) out.push(`The first entry in src/lib/news.ts is not ${version}.`)
  if (!controller) out.push('Nobody is named on the legal pages. Put XKYTICK_CONTROLLER="your name" in .env.local (SETUP.md).')
  if (dirty) out.push('There are changes to commit.')
  if (branch !== 'main') out.push(`The branch is ${branch || 'detached'}, not main.`)
  if (!pushed) out.push('The last commit is not on GitHub (origin/main).')
  return out
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  if (process.argv[2] === 'check') {
    // Tags made elsewhere count too: without the network, better not to publish.
    git('fetch', '--quiet', '--tags', 'origin', 'main')
    const found = problems({
      version,
      tags: git('tag', '--list', 'v*').split('\n'),
      changelog: readFileSync('CHANGELOG.md', 'utf8'),
      news: readFileSync('src/lib/news.ts', 'utf8'),
      controller: process.env.XKYTICK_CONTROLLER?.trim() || (existsSync('.env.local') && /^XKYTICK_CONTROLLER=["']?([^"'\n]*)/m.exec(readFileSync('.env.local', 'utf8'))?.[1].trim()),
      dirty: git('status', '--porcelain') !== '',
      branch: git('branch', '--show-current'),
      pushed: git('rev-parse', 'HEAD') === git('rev-parse', 'origin/main'),
    })
    for (const p of found) console.error(`✕ ${p}`)
    if (found.length) process.exit(1)
    console.log(`Publishing ${version}`)
  } else if (process.argv[2] === 'tag') {
    git('tag', '-a', `v${version}`, '-m', `XkyTick ${version}`)
    console.log(`Tagged v${version}. Send it to GitHub: git push origin v${version}`)
  } else {
    console.error('Use: node scripts/release.mjs check | tag')
    process.exit(1)
  }
}
