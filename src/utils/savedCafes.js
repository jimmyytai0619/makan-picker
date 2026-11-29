// Helpers for "My Cafes": cafes pasted from Instagram or Xiaohongshu.

/**
 * Pulls the first URL out of pasted text. XHS "share" copies text like:
 *   "Best cafe in Cheras! http://xhslink.com/a/AbC123 复制本条信息..."
 * so the user can paste the whole thing and we keep just the link.
 */
export function extractLink(text) {
  const match = text.match(/https?:\/\/\S+/)
  return match ? match[0] : null
}

/** @returns {import('../models').Platform | null} */
export function detectPlatform(link) {
  if (!link) return null
  if (/instagram\.com/i.test(link)) return 'instagram'
  if (/xhslink\.com|xiaohongshu\.com/i.test(link)) return 'xhs'
  return 'other'
}

// crypto.randomUUID() would be nicer, but browsers only allow it on https or
// localhost — it would crash when you test on your phone over http.
function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

/**
 * The cafes to add: skips blanks and names already saved (also duplicates
 * inside one bulk paste).
 * @param {import('../models').SavedCafe[]} existing
 * @param {Array<{ name: string, linkText?: string }>} entries
 * @returns {import('../models').SavedCafe[]} newest first
 */
export function newSavedCafes(existing, entries) {
  const names = new Set(existing.map((c) => c.name.toLowerCase()))
  const added = []
  for (const entry of entries) {
    const name = entry.name.trim()
    const key = name.toLowerCase()
    if (!name || names.has(key)) continue
    const link = extractLink(entry.linkText ?? '')
    added.push({ id: makeId(), name, link, platform: detectPlatform(link), addedAt: Date.now() })
    names.add(key)
  }
  return added
}
