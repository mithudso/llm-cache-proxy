// Runtime limits use one validated source. Optional JSON configuration is checked
// before it can affect cache matching or token accounting.
export function readLimits(env = {}) {
  const integer = (name, fallback, min = 1, max = Number.MAX_SAFE_INTEGER) => {
    const value = env[name] === undefined || env[name] === '' ? fallback : Number(env[name]);
    if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(`invalid ${name}: expected integer ${min}..${max}`);
    return value;
  };

  return {
    port: integer('CACHE_PORT', 4000, 0, 65535),
    upstreamPort: integer('CACHE_UPSTREAM_PORT', 443, 1, 65535),
    ttlMs: integer('CACHE_TTL_SEC', 604800, 0, Math.floor(Number.MAX_SAFE_INTEGER / 1000)) * 1000,
    maxEntries: integer('CACHE_MAX_ENTRIES', 5000),
    maxRequestBytes: integer('CACHE_MAX_REQUEST_BYTES', 32 * 1024 * 1024),
    maxResponseBytes: integer('CACHE_MAX_RESPONSE_BYTES', 32 * 1024 * 1024),
    upstreamTimeoutMs: integer('CACHE_UPSTREAM_TIMEOUT_MS', 120000, 1, 2147483647),
    maxMonitors: integer('CACHE_MAX_MONITORS', 100),
  };
}


// Pure optional-configuration validators shared by the proxy and CLI.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function validatePrices(raw) {
  if (!record(raw) || !Object.entries(raw).every(([key, price]) => key.length > 0 && Array.isArray(price) && price.length === 2 && price.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0))) {
    throw new Error('invalid prices.json: expected model names mapped to two nonnegative token prices');
  }
  return raw;
}

export function validateNormalization(raw) {
  if (!record(raw)) throw new Error('invalid normalize.json: expected an object');
  const patterns = name => {
    const list = raw[name] ?? [];
    if (!Array.isArray(list) || !list.every(p => typeof p === 'string')) throw new Error(`invalid normalize.json: ${name} must be an array of strings`);
    return list;
  };
  const suffixTurns = raw.suffix_turns ?? 3;
  if (!Number.isSafeInteger(suffixTurns) || suffixTurns < 1 || (raw.suffix_only !== undefined && typeof raw.suffix_only !== 'boolean')) {
    throw new Error('invalid normalize.json: suffix_only must be boolean and suffix_turns a positive integer');
  }
  if (raw.text_blocks !== undefined && typeof raw.text_blocks !== 'boolean') throw new Error('invalid normalize.json: text_blocks must be boolean');
  return {
    text_blocks: raw.text_blocks ?? false,
    systemRe: patterns('system_strip').map(p => new RegExp(p, 'g')),
    messageRe: patterns('message_strip').map(p => new RegExp(p, 'gs')),
    suffix_only: raw.suffix_only ?? false,
    suffix_turns: suffixTurns,
  };
}

function updateUsage(usage, fields) {
  for (const key of ['input_tokens', 'output_tokens']) {
    const value = fields?.[key];
    if (Number.isSafeInteger(value) && value >= 0) usage[key] = value;
  }
}

// Read only provider usage fields. Tool arguments can contain the same names.
// SSE output_tokens values are cumulative, so the latest delta wins.
function inspectStream(text, usage, onEvent) {
  const frames = text.split(/\r?\n\r?\n/);
  const unfinished = frames.pop().trim();
  let stopped = false;
  for (const frame of frames) {
    let event = '';
    const lines = [];
    for (const field of frame.split(/\r?\n/)) {
      if (field.startsWith('event:')) event = field.slice(6).trim();
      if (field === 'data' || field.startsWith('data:')) lines.push(field.slice(5));
    }
    if (event === 'error' || (stopped && (event || lines.length))) return false;
    if (!lines.length) {
      if (event === 'message_stop') return false;
      continue; // comments and other non-dispatched SSE fields
    }
    let data;
    try { data = JSON.parse(lines.join('\n')); } catch { return false; }
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.type === 'error') return false;
    if (event === 'message_stop') {
      if (data.type !== undefined && data.type !== event) return false;
      stopped = true;
    }
    if (event === 'message_start') updateUsage(usage, data.message?.usage);
    if (event === 'message_delta') updateUsage(usage, data.usage);
    onEvent?.(event, data);
  }
  return stopped && !unfinished;
}

export function inspectResponse(text, streaming = false, onEvent) {
  const usage = { input_tokens: 0, output_tokens: 0 };
  if (streaming) return { complete: inspectStream(text, usage, onEvent), usage };
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { complete: false, usage }; }
  updateUsage(usage, parsed?.usage ?? parsed);
  return { complete: !!parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.type !== 'error' && !('error' in parsed), usage, parsed };
}
