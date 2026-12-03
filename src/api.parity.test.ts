// The desktop api.ts and the browser api.web.ts must offer exactly the same things, because one
// is swapped for the other at build time. They are compared as text so this test also runs on
// machines that have not built the WebAssembly module.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf-8')

/** Names of `export function/const/type ...` in a source file. */
function exportedNames(source: string): string[] {
  const names = [...source.matchAll(/^export (?:async )?(?:function|const|type) (\w+)/gm)].map((m) => m[1])
  for (const m of source.matchAll(/^export type \{ ([^}]+) \}/gm)) {
    names.push(...m[1].split(',').map((n) => n.trim()))
  }
  return [...new Set(names)].sort()
}

const desktop = read('./api.ts')
const web = read('./api.web.ts')

describe('api.ts and api.web.ts', () => {
  it('export the same names', () => {
    expect(exportedNames(web)).toEqual(exportedNames(desktop))
  })

  it('the web build turns the desktop-only features off', () => {
    expect(web).toMatch(/features: Features = \{ layout: false, startup: false, updates: false \}/)
    expect(desktop).toMatch(/features: Features = \{ layout: true, startup: true, updates: true \}/)
  })

  it('use the same holiday list and feedback form addresses as the Rust side', () => {
    const remoteRs = read('../src-tauri/src/remote.rs')
    const commandsRs = read('../src-tauri/src/commands.rs')
    const holidaysUrl = remoteRs.match(/HOLIDAYS_URL: &str =\s*"([^"]+)"/)?.[1]
    const feedbackUrl = commandsRs.match(/FEEDBACK_URL: &str =\s*"([^"]+)"/)?.[1]
    expect(holidaysUrl).toBeTruthy()
    expect(feedbackUrl).toBeTruthy()
    expect(web).toContain(`'${holidaysUrl}'`)
    expect(web).toContain(`'${feedbackUrl}'`)
  })

  it('keep the browser keys for saved settings under one prefix', () => {
    expect(web).toContain("const PREFIX = 'kelan-sahod:'")
  })
})
