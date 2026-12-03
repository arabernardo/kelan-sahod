// Pure helpers for the release script (no file or network access), so they can be tested.

/** GitHub replaces spaces in uploaded file names with dots: "Kelan Sahod_1.exe" becomes "Kelan.Sahod_1.exe". */
export function githubAssetName(fileName) {
  return fileName.replace(/ /g, '.')
}

/** The installer name Tauri builds for Windows (NSIS, 64-bit): "<productName>_<version>_x64-setup.exe". */
export function installerName(productName, version) {
  return `${productName}_${version}_x64-setup.exe`
}

/** Plain major.minor.patch only (the same rule the updater applies to release versions). */
export function isPlainVersion(version) {
  return typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version)
}

/**
 * The public key is a long base64 text pasted into tauri.conf.json. Anything that is empty,
 * still the placeholder, or not base64-looking means the key was not pasted in yet.
 */
export function isRealPublicKey(key) {
  if (typeof key !== 'string') return false
  const trimmed = key.trim()
  if (trimmed.length < 40) return false
  if (trimmed.includes('PASTE')) return false
  return /^[A-Za-z0-9+/=]+$/.test(trimmed)
}

/**
 * Builds the latest.json that the Tauri updater reads (static JSON format).
 * `signature` is the CONTENT of the .sig file, not its path.
 */
export function buildLatestJson({ version, notes, signature, repo, productName, now = new Date() }) {
  if (!isPlainVersion(version)) throw new Error(`Version must look like 1.2.3, got: ${version}`)
  const sig = String(signature ?? '').trim()
  if (!sig) throw new Error('The signature is empty. Build with TAURI_SIGNING_PRIVATE_KEY set.')
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error(`Repo must look like owner/name, got: ${repo}`)

  const asset = githubAssetName(installerName(productName, version))
  return {
    version,
    notes: notes && notes.trim() ? notes.trim() : `Kelan Sahod v${version}`,
    pub_date: now.toISOString(),
    platforms: {
      'windows-x86_64': {
        signature: sig,
        url: `https://github.com/${repo}/releases/download/v${version}/${asset}`,
      },
    },
  }
}
