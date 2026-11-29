import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const publicDir = new URL('../public/', import.meta.url)
const workerFile = new URL('../src/service-worker.js', import.meta.url)

export function pwa() {
  return {
    name: 'lexifield-pwa',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        if (!bundle['index.html']) this.error('The PWA requires index.html.')
        const manifestSource = readFileSync(new URL('manifest.webmanifest', publicDir))
        const manifest = JSON.parse(manifestSource)
        const publicFiles = new Set([
          'manifest.webmanifest',
          'field-cover.webp',
          'icons/apple-touch.png',
          ...manifest.icons.map(({ src }) => src),
        ])
        const fileSources = Object.entries(bundle).map(([file, output]) => [
          file,
          output.type === 'chunk' ? output.code : output.source,
        ])
        for (const file of publicFiles) {
          fileSources.push([file, readFileSync(new URL(file, publicDir))])
        }
        const files = fileSources.map(([file, source]) => [
          file,
          'sha256-' + createHash('sha256').update(source).digest('base64'),
        ])
        const worker = readFileSync(workerFile, 'utf8')
        const revision = createHash('sha256')
          .update(worker)
          .update(JSON.stringify(files))
          .digest('hex')
          .slice(0, 20)
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: 'const precache = ' + JSON.stringify({ revision, files }) + '\n' + worker,
        })
      },
    },
  }
}
