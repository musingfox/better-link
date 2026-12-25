export const INSTAGRAM_HOSTS = new Set(["instagram.com", "www.instagram.com"]);
export const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
]);

export const X_HOSTS = new Set([
  "x.com",
  "www.x.com",
  "mobile.x.com",
  "twitter.com",
  "www.twitter.com",
  "mobile.twitter.com",
  "m.twitter.com",
]);

export const THREADS_HOSTS = new Set(["threads.net", "www.threads.net", "threads.com", "www.threads.com"]);

const INSTAGRAM_PARAMS = new Set(["img_index"]);
const X_SHARE_PARAMS = new Set(["s", "t"]);
const THREADS_SHARE_PARAMS = new Set(["xmt"]);
const REDDIT_HOSTS = new Set([
  "reddit.com",
  "www.reddit.com",
  "old.reddit.com",
  "new.reddit.com",
  "m.reddit.com",
  "np.reddit.com",
  "sh.reddit.com",
  "redd.it",
]);
const REDDIT_SHARE_PARAMS = new Set(["share_id"]);
const TIKTOK_HOSTS = new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"]);
const TIKTOK_SHARE_PARAMS = new Set(["_r", "_t"]);
const YOUTUBE_PARAMS = new Set(["v", "t", "list", "index"]);

const BLOCKED_NAMES = new Set([
  "fbclid",
  "gclid",
  "igsh",
  "igshid",
  "mibextid",
  "si",
  "rdid",
  "share_url",
  "__cft__",
  "__tn__",
  "is_from_webapp",
  "sender_device",
  "refsrc",
  "_rdr",
  "tg_rhash",
]);

function segmentName(segment: string): string {
  // URLSearchParams drops one leading "?", which is not form-decoding.
  const decoded = new URLSearchParams(`_${segment}`).keys().next().value ?? "_";
  return decoded.slice(1);
}

function blocked(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.startsWith("utm_") || BLOCKED_NAMES.has(lower) || /^__cft__\[\d+\]$/.test(lower);
}

function keepSegment(hostname: string, name: string): boolean {
  if (INSTAGRAM_HOSTS.has(hostname)) return INSTAGRAM_PARAMS.has(name);
  if (YOUTUBE_HOSTS.has(hostname)) return YOUTUBE_PARAMS.has(name);
  if (X_HOSTS.has(hostname) && X_SHARE_PARAMS.has(name.toLowerCase())) return false;
  if (THREADS_HOSTS.has(hostname) && THREADS_SHARE_PARAMS.has(name.toLowerCase())) return false;
  if (REDDIT_HOSTS.has(hostname) && REDDIT_SHARE_PARAMS.has(name.toLowerCase())) return false;
  if (TIKTOK_HOSTS.has(hostname) && TIKTOK_SHARE_PARAMS.has(name.toLowerCase())) return false;
  return !blocked(name);
}

export function cleanUrl(input: URL): URL {
  const out = new URL(input.href);
  const raw = input.search.startsWith("?") ? input.search.slice(1) : input.search;
  const survivors = raw.split("&").filter((segment) => {
    if (segment.length === 0) return false;
    return keepSegment(input.hostname, segmentName(segment));
  });
  out.search = survivors.length === 0 ? "" : `?${survivors.join("&")}`;
  return out;
}
