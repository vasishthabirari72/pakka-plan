// Builds the whole app into one HTML file that opens without a server: npm run build:single
import fs from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
const swap = { name: 'local-backend', enforce: 'pre', resolveId(id, from) { if (id === './backend.js' && from) return this.resolve('./backend.local.js', from) } }
const trimFonts = { name: 'woff2-only', enforce: 'pre', transform(code, id) { if (id.includes('@fontsource') && id.endsWith('.css')) return code.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, '').replace(/\/\*[^*]*latin-ext[^*]*\*\/\s*@font-face\s*\{[^}]*\}/g, '') } }
const oneFile = { name: 'one-file', closeBundle() {
  const dir = 'dist-single/', find = e => fs.readdirSync(dir + 'assets').filter(f => f.endsWith(e)).map(f => fs.readFileSync(dir + 'assets/' + f, 'utf8')).join('\n')
  const css = find('.css'), js = find('.js').replace(/<\/script/gi, '<\\/script'), icon = 'data:image/svg+xml;base64,' + fs.readFileSync('public/icon.svg').toString('base64')
  const html = fs.readFileSync(dir + 'index.html', 'utf8').replace(/\s*<link rel="(stylesheet|manifest|modulepreload)"[^>]*>/g, '').replace(/\s*<script type="module"[^>]*><\/script>/g, '').replace('/icon.svg', () => icon)
    .replace('</head>', () => `<style>${css}</style></head>`).replace('</body>', () => `<script type="module">${js}</script></body>`)
  fs.writeFileSync('pakkaplan-app.html', html); fs.rmSync(dir, { recursive: true }); console.log('pakkaplan-app.html', (html.length / 1e6).toFixed(1) + ' MB')
} }
export default defineConfig({ plugins: [swap, trimFonts, react(), oneFile], publicDir: false, build: { outDir: 'dist-single', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 5000 } })
