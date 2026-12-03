import { describe, expect, it } from 'vitest'
import { buildLatestJson, githubAssetName, installerName, isPlainVersion, isRealPublicKey } from './latest-json-lib.mjs'

const KEY = 'dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEFCQ0RFRjEyMzQ1Njc4OTA='
const base = { version: '0.1.5', notes: 'Hello', signature: 'SIGNATURE-TEXT\n', repo: 'arabernardo/kelan-sahod', productName: 'Kelan Sahod' }

describe('latest.json helpers', () => {
  it('names the installer like Tauri and like GitHub', () => {
    expect(installerName('Kelan Sahod', '0.1.5')).toBe('Kelan Sahod_0.1.5_x64-setup.exe')
    expect(githubAssetName('Kelan Sahod_0.1.5_x64-setup.exe')).toBe('Kelan.Sahod_0.1.5_x64-setup.exe')
  })

  it('builds the static JSON the updater expects', () => {
    const json = buildLatestJson({ ...base, now: new Date('2026-12-02T08:00:00Z') })
    expect(json).toEqual({
      version: '0.1.5',
      notes: 'Hello',
      pub_date: '2026-12-02T08:00:00.000Z',
      platforms: {
        'windows-x86_64': {
          signature: 'SIGNATURE-TEXT',
          url: 'https://github.com/arabernardo/kelan-sahod/releases/download/v0.1.5/Kelan.Sahod_0.1.5_x64-setup.exe',
        },
      },
    })
  })

  it('uses a default note and trims the signature', () => {
    const json = buildLatestJson({ ...base, notes: '   ', signature: '  abc \n' })
    expect(json.notes).toBe('Kelan Sahod v0.1.5')
    expect(json.platforms['windows-x86_64'].signature).toBe('abc')
  })

  it('refuses bad versions, empty signatures and bad repos', () => {
    expect(() => buildLatestJson({ ...base, version: 'v0.1.5' })).toThrow()
    expect(() => buildLatestJson({ ...base, version: '0.1' })).toThrow()
    expect(() => buildLatestJson({ ...base, signature: '  ' })).toThrow(/signature/i)
    expect(() => buildLatestJson({ ...base, signature: undefined })).toThrow()
    expect(() => buildLatestJson({ ...base, repo: 'no-slash' })).toThrow()
  })

  it('checks plain versions', () => {
    expect(isPlainVersion('0.1.5')).toBe(true)
    for (const bad of ['0.1', '0.1.5-beta', 'v0.1.5', '', undefined]) expect(isPlainVersion(bad)).toBe(false)
  })

  it('recognizes a pasted public key and rejects the placeholder', () => {
    expect(isRealPublicKey(KEY)).toBe(true)
    expect(isRealPublicKey(`  ${KEY}\n`)).toBe(true)
    expect(isRealPublicKey('PASTE_YOUR_UPDATER_PUBLIC_KEY_HERE')).toBe(false)
    expect(isRealPublicKey('')).toBe(false)
    expect(isRealPublicKey('short')).toBe(false)
    expect(isRealPublicKey('C:\\Users\\me\\.tauri\\kelan.key.pub')).toBe(false) // a path, not the key
    expect(isRealPublicKey(undefined)).toBe(false)
  })
})
