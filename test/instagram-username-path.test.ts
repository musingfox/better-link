import { expect, spyOn, test } from "bun:test";
import { createWorker } from "../src/index";
import { fakeCache } from "./support/fake-cache";

const DISCORD = "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)";
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36";

const ctx = {
  waitUntil() {},
  passThroughOnException() {},
} as unknown as ExecutionContext;

function fixture(name: string): Promise<string> {
  return Bun.file(new URL(`./fixtures/instagram/${name}`, import.meta.url)).text();
}

function call(url: string, userAgent: string): Promise<Response> {
  const app = createWorker({ cache: () => fakeCache().cache });
  return app.fetch(new Request(url, { headers: { "User-Agent": userAgent } }), {} as Env, ctx);
}

async function withEmbed<T>(run: (spy: ReturnType<typeof spyOn>) => Promise<T>): Promise<T> {
  const html = await fixture("embed-BsOGulcndj-.html");
  const spy = spyOn(globalThis, "fetch").mockImplementation((() =>
    Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch);
  try {
    return await run(spy);
  } finally {
    spy.mockRestore();
  }
}

async function withFailingFetch<T>(run: (spy: ReturnType<typeof spyOn>) => Promise<T>): Promise<T> {
  const spy = spyOn(globalThis, "fetch").mockImplementation((() =>
    Promise.reject(new TypeError("fetch failed"))) as unknown as typeof fetch);
  try {
    return await run(spy);
  } finally {
    spy.mockRestore();
  }
}

test("a crawler on /<user>/p/<code>/ gets the og page and keeps the username in og:url", () =>
  withEmbed(async (spy) => {
    const res = await call("https://bl.example/www.instagram.com/some.user_1/p/BsOGulcndj-/?igsh=x", DISCORD);
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain(
      '<meta property="og:url" content="https://www.instagram.com/some.user_1/p/BsOGulcndj-/">',
    );
    expect(body).toContain('<meta property="og:image" content="https://bl.example/media/BsOGulcndj-/1">');
    expect(spy).toHaveBeenCalledTimes(1);
  }));

test("a crawler on /<user>/reel/<code>/ gets the og page", () =>
  withEmbed(async () => {
    const res = await call("https://bl.example/www.instagram.com/someone/reel/BsOGulcndj-/", DISCORD);
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain('<meta property="og:url" content="https://www.instagram.com/someone/reel/BsOGulcndj-/">');
    expect(body).toContain('<meta property="og:image" content="https://bl.example/media/BsOGulcndj-/1">');
  }));

test("a username path keeps img_index and uses the first image", () =>
  withEmbed(async () => {
    const res = await call(
      "https://bl.example/instagram.com/someone/p/BsOGulcndj-/2?img_index=2&igsh=x",
      DISCORD,
    );
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain(
      '<meta property="og:url" content="https://instagram.com/someone/p/BsOGulcndj-/?img_index=2">',
    );
    expect(body).toContain('<meta property="og:image" content="https://bl.example/media/BsOGulcndj-/1">');
  }));

test("a browser on a username item link lands on the post with the username kept", () =>
  withFailingFetch(async (spy) => {
    const res = await call("https://bl.example/www.instagram.com/someone/p/ABC/2?igsh=x", CHROME);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://www.instagram.com/someone/p/ABC/");
    expect(spy).toHaveBeenCalledTimes(0);
  }));

test("a username item link keeps img_index when dropping the item number", () =>
  withFailingFetch(async () => {
    const res = await call("https://bl.example/instagram.com/someone/reel/ABC/2?img_index=3", CHROME);
    expect(res.headers.get("location")).toBe("https://instagram.com/someone/reel/ABC/?img_index=3");
  }));

test("a /share/p/ link whose expansion fails still redirects without fetching a preview", () =>
  withFailingFetch(async () => {
    const res = await call("https://bl.example/www.instagram.com/share/p/BBFVaX2n1Y/", DISCORD);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://www.instagram.com/share/p/BBFVaX2n1Y/");
  }));

test("a /share/reel/ link whose expansion fails still redirects", () =>
  withFailingFetch(async () => {
    const res = await call("https://bl.example/www.instagram.com/share/reel/_gdkGEJBn/", DISCORD);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://www.instagram.com/share/reel/_gdkGEJBn/");
  }));

test("a story of an account named p is not read as a username post path", () =>
  withFailingFetch(async () => {
    const res = await call("https://bl.example/www.instagram.com/stories/p/12/", DISCORD);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://www.instagram.com/stories/p/12/");
  }));

test("a story of an account named reel is not read as a username post path", () =>
  withFailingFetch(async () => {
    const res = await call("https://bl.example/www.instagram.com/stories/reel/12/", DISCORD);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://www.instagram.com/stories/reel/12/");
  }));
