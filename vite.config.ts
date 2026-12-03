import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as {
  version: string
}

const host = process.env.TAURI_DEV_HOST

// https://vite.dev/config/
// `vite build --mode web` makes the browser version (GitHub Pages): ./api is swapped for
// ./api.web, and it is built into dist-web with relative links so it works under any sub-path.
export default defineConfig(({ mode }) => {
  const web = mode === 'web'

  return {
    plugins: [vue()],

    base: web ? './' : '/',
    resolve: web
      ? {
          alias: [
            {
              find: /^\.\/api$/,
              replacement: fileURLToPath(new URL('./src/api.web.ts', import.meta.url)),
            },
          ],
        }
      : {},
    build: web ? { outDir: 'dist-web', emptyOutDir: true } : {},

    // Shown in Settings > About
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },

    // Vite options tailored for Tauri development
    clearScreen: false,
    server: {
      port: 1420,
      strictPort: true,
      host: host || false,
      hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
      watch: {
        // tell Vite to ignore watching `src-tauri`
        ignored: ['**/src-tauri/**'],
      },
    },

    test: {
      environment: 'node',
      include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'],
    },
  }
})
