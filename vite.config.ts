import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { loadEnv } from 'vite'
import { defineConfig, type Plugin } from 'vitest/config'
import pkg from './package.json' with { type: 'json' }
import { headersFile } from './src/lib/security'

/** The commit this was built from, so a published version can be recognized. */
function build(): string {
  try {
    return execFileSync('git', ['describe', '--always', '--dirty', '--exclude=*'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return 'unknown'
  }
}

/** The date of this version in the changelog, where every published version has one. */
function published(): string {
  const date = readFileSync('CHANGELOG.md', 'utf8').split('\n').find((l) => l.startsWith(`## ${pkg.version} (`))?.match(/\d{4}-\d\d-\d\d/)?.[0]
  if (!date) throw new Error(`CHANGELOG.md has no date for ${pkg.version}`)
  return date
}

/** Installed next to production on the same phone, QA must have another name. */
function qaName(): Plugin {
  let out = ''
  return {
    name: 'xkytick-qa-name',
    configResolved: (c) => {
      out = join(c.root, c.build.outDir)
    },
    transformIndexHtml: (html) => html.replace('<title>XkyTick<', '<title>XkyTick QA<').replace('title" content="XkyTick"', 'title" content="XkyTick QA"'),
    closeBundle: () => {
      const file = join(out, 'manifest.webmanifest')
      const manifest = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
      writeFileSync(file, JSON.stringify({ ...manifest, name: 'XkyTick QA', short_name: 'XkyTick QA' }, null, 2))
    },
  }
}

/**
 * Who answers for this installation, on the legal pages. It comes from
 * XKYTICK_CONTROLLER in `.env.local`, which is never committed (SETUP.md).
 */
function controller(name: string): Plugin {
  const text = name.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
  return { name: 'xkytick-controller', transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%CONTROLLER%', () => text) } }
}

/** The version published, and its main script, which tells an open app that a newer one was published. */
function versionFile(): Plugin {
  return {
    name: 'xkytick-version',
    generateBundle(_, bundle) {
      const entry = Object.values(bundle).find((f) => f.type === 'chunk' && f.isEntry && f.name === 'app')
      if (entry) this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version, build: build(), entry: `/${entry.fileName}` }) })
    },
  }
}

/** The security headers of the files Cloudflare serves without asking the Worker. */
function securityHeaders(): Plugin {
  return {
    name: 'xkytick-headers',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: headersFile() })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [svelte(), versionFile(), securityHeaders(), controller(loadEnv(mode, process.cwd(), 'XKYTICK_').XKYTICK_CONTROLLER?.trim() || 'xkyriver'), ...(mode === 'qa' ? [qaName()] : [])],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(build()),
    __APP_DATE__: JSON.stringify(published()),
    __APP_QA__: JSON.stringify(mode === 'qa'),
  },
  // The landing page in English (/) and Portuguese (/pt/), and the app (/app/).
  // Devices with a session get the app at / too (worker/index.ts).
  build: {
    outDir: mode === 'qa' ? 'dist-qa' : 'dist',
    rollupOptions: { input: { landing: 'index.html', 'landing-pt': 'pt/index.html', app: 'app/index.html', privacy: 'privacy/index.html', terms: 'terms/index.html', 'privacy-pt': 'pt/privacy/index.html', 'terms-pt': 'pt/terms/index.html' } },
  },
  server: { port: 5176, strictPort: true },
  test: { include: ['src/**/*.test.ts', 'worker/**/*.test.ts', 'scripts/**/*.test.mjs'] },
}))
