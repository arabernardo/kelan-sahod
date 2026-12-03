// Creates latest.json for the in-app updater, after `npm run tauri build`.
//
//   npm run release:json
//   npm run release:json -- --notes "Added the update button"
//
// It reads the version from src-tauri/tauri.conf.json, the signature from the .sig file
// Tauri created next to the installer, and writes latest.json into the same folder.
// Upload BOTH files to the GitHub release: the installer (.exe) and latest.json.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildLatestJson, githubAssetName, installerName, isRealPublicKey } from './latest-json-lib.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = 'arabernardo/kelan-sahod'

function fail(message) {
  console.error(`\nERROR: ${message}\n`)
  process.exit(1)
}

const notesIndex = process.argv.indexOf('--notes')
const notes = notesIndex > -1 ? process.argv[notesIndex + 1] : ''

const conf = JSON.parse(readFileSync(join(root, 'src-tauri', 'tauri.conf.json'), 'utf8'))
const { productName, version } = conf

if (!isRealPublicKey(conf.plugins?.updater?.pubkey)) {
  fail(
    'The updater public key in src-tauri/tauri.conf.json is still the placeholder.\n' +
      'Paste the contents of your .key.pub file into plugins.updater.pubkey (see the README), then build again.',
  )
}

const bundleDir = join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis')
const installer = installerName(productName, version)
const sigPath = join(bundleDir, `${installer}.sig`)

if (!existsSync(join(bundleDir, installer))) {
  fail(`Installer not found: ${join(bundleDir, installer)}\nRun "npm run tauri build" first (the version in tauri.conf.json must match).`)
}
if (!existsSync(sigPath)) {
  fail(
    `Signature file not found: ${sigPath}\n` +
      'Set TAURI_SIGNING_PRIVATE_KEY (and TAURI_SIGNING_PRIVATE_KEY_PASSWORD if you set one) in the same terminal, then run "npm run tauri build" again.',
  )
}

const latest = buildLatestJson({
  version,
  notes,
  signature: readFileSync(sigPath, 'utf8'),
  repo: REPO,
  productName,
})

const out = join(bundleDir, 'latest.json')
writeFileSync(out, JSON.stringify(latest, null, 2) + '\n')

console.log(`\nCreated ${out}`)
console.log(`\nNow create the GitHub release with tag v${version} and upload these 2 files:`)
console.log(`  1. ${join(bundleDir, installer)}   (GitHub will show it as ${githubAssetName(installer)})`)
console.log(`  2. ${out}`)
console.log('\nThe release must be published (not a draft, not a pre-release) for apps to see it.\n')
