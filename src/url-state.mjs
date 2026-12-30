// Portable, privacy-preserving URL fragment (#s=<base64url>) state encoder/decoder.
// Coordinates stay inside the client-side URL hash so HTTP referrers and server
// logs never receive room dimensions while links work across browsers and devices.

const CUSTOM_PLAN_KEY = 'tv-room-custom-v1'

export function isValidCustomPlan(p) {
  if (!p || typeof p !== 'object' || p.showcase) return false
  const { width, depth, height, openings = [] } = p
  if (
    ![width, depth, height].every(Number.isFinite) ||
    width < 2.4 ||
    width > 12 ||
    depth < 2.4 ||
    depth > 12 ||
    height < 1.8 ||
    height > 5
  )
    return false
  return Array.isArray(openings) && openings.length <= 24
}

const round4 = (n) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 10000) / 10000 : n

function compactValue(val) {
  if (typeof val === 'number') return round4(val)
  if (Array.isArray(val)) return val.map(compactValue)
  if (val && typeof val === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) out[k] = compactValue(v)
    }
    return out
  }
  return val
}

export function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromBase64Url(token) {
  const normalized = String(token).replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '==='.slice((normalized.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

export function encodeSharePayload(layoutState, customPlan = null) {
  const payload = {
    v: 1,
    l: compactValue(layoutState),
  }
  if (isValidCustomPlan(customPlan)) {
    payload.p = compactValue({
      width: customPlan.width,
      depth: customPlan.depth,
      height: customPlan.height,
      openings: customPlan.openings || [],
    })
  }
  return toBase64Url(JSON.stringify(payload))
}

export function encodeShareHash(layoutState, customPlan = null) {
  return '#s=' + encodeSharePayload(layoutState, customPlan)
}

export function buildShareUrl(locationObj, layoutState, customPlan = null) {
  const isCustom = isValidCustomPlan(customPlan)
  const search = isCustom ? '?custom' : ''
  const base =
    locationObj.origin && locationObj.origin !== 'null'
      ? locationObj.origin + locationObj.pathname
      : locationObj.pathname
  return base + search + encodeShareHash(layoutState, customPlan)
}

export function decodeShareHash(hash = '') {
  if (typeof hash !== 'string' || !hash) return null
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  const params = new URLSearchParams(raw)
  const token = params.get('s')
  if (!token || token.length > 65536) return null
  try {
    const parsed = JSON.parse(fromBase64Url(token))
    if (!parsed || parsed.v !== 1 || typeof parsed.l !== 'object' || !parsed.l) return null
    return {
      v: 1,
      layout: parsed.l,
      plan: isValidCustomPlan(parsed.p) ? parsed.p : null,
    }
  } catch {
    return null
  }
}

export function formatCleanUrl(pathname, query, hash = '') {
  const rawQs =
    query instanceof URLSearchParams ? query.toString() : String(query || '').replace(/^\?/, '')
  const qs = rawQs.replace(/(^|&)(custom|example|local)=(?=&|$)/g, '$1$2')
  const h = hash ? (hash.startsWith('#') ? hash : '#' + hash) : ''
  return pathname + (qs ? '?' + qs : '') + h
}

export function readStoredCustomPlan(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(CUSTOM_PLAN_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function writeStoredCustomPlan(plan, storage = globalThis.localStorage) {
  try {
    if (!isValidCustomPlan(plan)) return false
    storage?.setItem(CUSTOM_PLAN_KEY, JSON.stringify(plan))
    return true
  } catch {
    return false
  }
}

export function isCustomPlanMissing(
  room,
  search = '',
  hash = '',
  storage = globalThis.localStorage,
) {
  if (room?.missingCustomPlan) return !decodeShareHash(hash)?.plan
  const params = new URLSearchParams(search)
  if (!params.has('custom')) return false
  if (decodeShareHash(hash)?.plan) return false
  return !readStoredCustomPlan(storage)
}

// Synchronously prime tv-room-custom-v1 before ./room.js evaluates readPlan() on cold boot.
if (typeof window !== 'undefined' && window.location?.hash) {
  const incoming = decodeShareHash(window.location.hash)
  if (incoming?.plan) writeStoredCustomPlan(incoming.plan)
}
