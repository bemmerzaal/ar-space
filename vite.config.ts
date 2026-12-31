import { readdirSync, statSync } from 'node:fs'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'

// De camera werkt alleen via https, dus `npm run dev -- --mode https` zet een certificaat aan voor testen op je telefoon.
// Bestandsgroottes voor de laadbalk: GitHub Pages stuurt alleen de ingepakte grootte mee, en die telt niet mee met wat er binnenkomt.
const sizes: Record<string, number> = {}
for (const dir of ['sound']) for (const f of readdirSync(`public/${dir}`)) sizes[`${dir}/${f}`] = statSync(`public/${dir}/${f}`).size
for (const f of ['xr.js', 'xr-slam.js']) sizes[`xr/${f}`] = statSync(`node_modules/@8thwall/engine-binary/dist/${f}`).size

export default defineConfig(({ mode }) => ({
  base: './',
  define: { __SIZES__: JSON.stringify(sizes) },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  plugins: [
    ...(mode === 'https' ? [basicSsl()] : []),
    viteStaticCopy({
      targets: ['xr.js', 'xr-slam.js', 'LICENSE'].map((f) => ({
        src: `node_modules/@8thwall/engine-binary/dist/${f}`,
        dest: 'xr',
        rename: { stripBase: true },
      })),
    }),
  ],
}))
