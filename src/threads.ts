import { THREADS_HOSTS } from "./clean";
import { ogContent, readHead } from "./summary";

export type ThreadsCard = { title: string; description: string; image: string };

const POST_PATH = /^\/@[^/]+\/post\/[A-Za-z0-9_-]+\/?$/;
const TIMEOUT_MS = 5_000;
// Threads answers other crawlers with the poster's avatar for some posts and never gives them
// og:description; facebookexternalhit gets the 1200x800 card with the post text (2026-12-14).
const CARD_UA = "facebookexternalhit/1.1";

export function isThreadsPostUrl(url: URL): boolean {
  return THREADS_HOSTS.has(url.hostname) && POST_PATH.test(url.pathname);
}

export function parseThreadsCard(html: string): ThreadsCard | null {
  const title = ogContent(html, "og:title");
  const image = ogContent(html, "og:image");
  if (title === "" || !image.startsWith("https://")) return null;
  return { title, description: ogContent(html, "og:description"), image };
}

export async function threadsCard(url: URL): Promise<ThreadsCard | null> {
  const response = await fetch(url.href, {
    headers: { "User-Agent": CARD_UA },
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status !== 200) return null;
  return parseThreadsCard(await readHead(response));
}
