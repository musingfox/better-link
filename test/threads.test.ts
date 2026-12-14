import { expect, spyOn, test } from "bun:test";
import { isThreadsPostUrl, parseThreadsCard, threadsCard } from "../src/threads";

function fixture(): Promise<string> {
  return Bun.file(new URL("./fixtures/threads/post-Dg6nmJJI6mW.html", import.meta.url)).text();
}

test("the card carries the title, the post text and the decoded card image", async () => {
  const card = parseThreadsCard(await fixture());
  expect(card?.title).toBe("鄭宜農 Enno Cheng (@enno_cheng) on Threads");
  expect(card?.description.startsWith("地獄開局是要發新歌預告的時候")).toBe(true);
  expect(card?.image.startsWith("https://scontent.ftpe7-1.fna.fbcdn.net/v/t39.92108-6/939392000_")).toBe(true);
  expect(card?.image).toContain("&_nc_map=urlgen_bucketless&");
  expect(card?.image).not.toContain("&amp;");
});

test("a page without og:image has no card", () => {
  expect(parseThreadsCard('<meta property="og:title" content="a on Threads" />')).toBeNull();
});

test("a page without og:title has no card", () => {
  expect(parseThreadsCard('<meta property="og:image" content="https://scontent.example/a.jpg" />')).toBeNull();
});

test("a relative og:image is no card", () => {
  expect(parseThreadsCard('<meta property="og:title" content="a on Threads" /><meta property="og:image" content="/x.jpg" />')).toBeNull();
});

test("a card without og:description has an empty description", () => {
  const card = parseThreadsCard(
    '<meta property="og:title" content="a on Threads" /><meta property="og:image" content="https://scontent.example/a.jpg" />',
  );
  expect(card).toEqual({ title: "a on Threads", description: "", image: "https://scontent.example/a.jpg" });
});

test("only post urls on threads hosts are threads posts", () => {
  expect(isThreadsPostUrl(new URL("https://www.threads.com/@enno_cheng/post/Dg6nmJJI6mW"))).toBe(true);
  expect(isThreadsPostUrl(new URL("https://threads.net/@zuck/post/CuP48CiS5sx/"))).toBe(true);
  expect(isThreadsPostUrl(new URL("https://www.threads.com/@zuck"))).toBe(false);
  expect(isThreadsPostUrl(new URL("https://www.threads.com/@zuck/post/CuP48CiS5sx/media"))).toBe(false);
  expect(isThreadsPostUrl(new URL("https://www.example.com/@zuck/post/CuP48CiS5sx"))).toBe(false);
});

test("the card is fetched as facebookexternalhit", async () => {
  const html = await fixture();
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    const card = await threadsCard(new URL("https://www.threads.com/@enno_cheng/post/Dg6nmJJI6mW"));
    expect(card?.title).toBe("鄭宜農 Enno Cheng (@enno_cheng) on Threads");
    expect(spy.mock.calls[0]?.[0]).toBe("https://www.threads.com/@enno_cheng/post/Dg6nmJJI6mW");
    const init = spy.mock.calls[0]?.[1] as RequestInit | undefined;
    expect(new Headers(init?.headers).get("User-Agent")).toBe("facebookexternalhit/1.1");
  } finally {
    spy.mockRestore();
  }
});

test("a non-200 answer has no card", async () => {
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response("", { status: 404 }))) as unknown as typeof fetch,
  );
  try {
    expect(await threadsCard(new URL("https://www.threads.com/@a/post/B"))).toBeNull();
  } finally {
    spy.mockRestore();
  }
});
