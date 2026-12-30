import AsyncStorage from '@react-native-async-storage/async-storage';

const OVERRIDE_KEY = '@vy_signal_override_v1';
const CACHE_KEY = '@vy_signal_registry_cache_v1';

export const REGISTRY_URLS = [
  'https://voice-yok-proxy-production.up.railway.app/nodes.json',
];

export const BUILTIN_CANDIDATES = [
  'https://voice-yok-proxy-production.up.railway.app',
  'https://voiceyokproxy-22tuvse4.back4.app',
];

export function normalizeSignalUrl(raw) {
  return String(raw || '').trim().replace(/\/+$/, '');
}

async function fetchWithTimeout(url, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { 'Cache-Control': 'no-cache' },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRegistryCandidates() {
  const collected = [];

  for (const regUrl of REGISTRY_URLS) {
    try {
      const sep = regUrl.includes('?') ? '&' : '?';
      const res = await fetchWithTimeout(`${regUrl}${sep}t=${Date.now()}`, 2500);
      if (!res.ok) continue;
      const data = await res.json();
      const list = [
        data?.primary,
        ...(Array.isArray(data?.fallbacks) ? data.fallbacks : []),
        ...(Array.isArray(data?.nodes) ? data.nodes : []),
      ]
        .map(normalizeSignalUrl)
        .filter(Boolean);

      if (list.length > 0) {
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(list)).catch(() => {});
        collected.push(...list);
        break;
      }
    } catch (_) {}
  }

  if (collected.length === 0) {
    try {
      const cached = await AsyncStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          collected.push(...parsed.map(normalizeSignalUrl).filter(Boolean));
        }
      }
    } catch (_) {}
  }

  return [...new Set([...collected, ...BUILTIN_CANDIDATES.map(normalizeSignalUrl)])];
}

export async function checkNodeHealth(baseUrl, timeoutMs = 2500) {
  const clean = normalizeSignalUrl(baseUrl);
  if (!clean) return false;
  try {
    const res = await fetchWithTimeout(`${clean}/health`, timeoutMs);
    return res.ok;
  } catch (_) {
    return false;
  }
}

export async function resolveBestSignalUrl({ manualOverride = '', preferManual = true } = {}) {
  const manual = normalizeSignalUrl(manualOverride);

  if (preferManual && manual && (await checkNodeHealth(manual, 2500))) {
    return { url: manual, source: 'manual', online: true };
  }

  const candidates = await fetchRegistryCandidates();
  for (const candidate of candidates) {
    if (await checkNodeHealth(candidate, 2500)) {
      return { url: candidate, source: 'registry', online: true };
    }
  }

  return {
    url: manual || candidates[0] || BUILTIN_CANDIDATES[0],
    source: 'fallback',
    online: false,
  };
}

export async function saveManualOverride(rawUrl) {
  const clean = normalizeSignalUrl(rawUrl);
  if (clean) await AsyncStorage.setItem(OVERRIDE_KEY, clean);
  else await AsyncStorage.removeItem(OVERRIDE_KEY);
  return clean;
}

export async function loadManualOverride() {
  try {
    return normalizeSignalUrl(await AsyncStorage.getItem(OVERRIDE_KEY));
  } catch (_) {
    return '';
  }
}
