import { expect, spyOn, test } from "bun:test";
import { createWorker } from "../src/index";
import { parsePostPage, parseVideoPage } from "../src/facebook";
import { parseEmbed } from "../src/instagram";
import { fakeCache } from "./support/fake-cache";

const DISCORD = "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)";

const ctx = {
  waitUntil() {},
  passThroughOnException() {},
} as unknown as ExecutionContext;

function fixture(name: string): Promise<string> {
  return Bun.file(new URL(`./fixtures/instagram/${name}`, import.meta.url)).text();
}

function call(
  app: { fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> },
  input: string,
  headers?: HeadersInit,
): Promise<Response> {
  return app.fetch(new Request(input, { headers }), {} as Env, ctx);
}

function htmlResponse(body: string): Promise<Response> {
  return Promise.resolve(new Response(body, { status: 200 }));
}

test("a discord crawler receives an og page pointing at this service", async () => {
  const html = await fixture("embed-BsOGulcndj-.html");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => htmlResponse(html)) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, "https://bl.example/www.instagram.com/p/BsOGulcndj-/", {
      "User-Agent": DISCORD,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    const body = await res.text();
    expect(body).toContain('<meta property="og:image" content="https://bl.example/media/BsOGulcndj-/1">');
    expect(body).toContain('<meta name="twitter:image" content="https://bl.example/media/BsOGulcndj-/1">');
    expect(body).toContain('<meta property="og:title" content="@world_record_egg">');
    expect(body).toContain('<meta property="og:url" content="https://www.instagram.com/p/BsOGulcndj-/">');
    expect(body).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(body).not.toContain("http-equiv");
    expect(spy).toHaveBeenCalledTimes(1);
  } finally {
    spy.mockRestore();
  }
});

test("the og page does not embed a cdninstagram url", async () => {
  const html = await fixture("embed-BsOGulcndj-.html");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => htmlResponse(html)) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, "https://bl.example/www.instagram.com/p/BsOGulcndj-/", {
      "User-Agent": DISCORD,
    });
    expect(await res.text()).not.toContain("cdninstagram");
  } finally {
    spy.mockRestore();
  }
});

test("an instagram.com post keeps img_index and points the image at this service", async () => {
  const html = await fixture("embed-BsOGulcndj-.html");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => htmlResponse(html)) as unknown as typeof fetch,
  );
  try {
    const res = await call(
      app,
      "https://bl.example/instagram.com/p/BsOGulcndj-?img_index=2&igsh=xyz",
      { "User-Agent": DISCORD },
    );
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain(
      '<meta property="og:url" content="https://instagram.com/p/BsOGulcndj-?img_index=2">',
    );
    expect(body).toContain('<meta property="og:image" content="https://bl.example/media/BsOGulcndj-/1">');
  } finally {
    spy.mockRestore();
  }
});

test("a post with no caption renders an empty og description", async () => {
  const html =
    '<div data-media-type="GraphImage"><span class="UsernameText">u</span><img class="EmbeddedMediaImage" alt="x" src="https://scontent-xyz.cdninstagram.com/v/p.jpg?oe=1"></div>';
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => htmlResponse(html)) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, "https://bl.example/www.instagram.com/p/BsOGulcndj-/", {
      "User-Agent": DISCORD,
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<meta property="og:description" content="">');
  } finally {
    spy.mockRestore();
  }
});

test("a media url redirects to the current signed cdn url", async () => {
  const html = await fixture("embed-BsOGulcndj-.html");
  const mediaUrl = parseEmbed(html)?.media[0]?.url;
  if (mediaUrl === undefined) throw new Error("missing media url");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => htmlResponse(html)) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, "https://bl.example/media/BsOGulcndj-/1");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(mediaUrl);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe("https://www.instagram.com/p/BsOGulcndj-/embed/captioned/");
  } finally {
    spy.mockRestore();
  }
});

test("a media redirect reuses the post cached for the preview", async () => {
  const html = await fixture("embed-BsOGulcndj-.html");
  const mediaUrl = parseEmbed(html)?.media[0]?.url;
  if (mediaUrl === undefined) throw new Error("missing media url");
  const fake = fakeCache();
  const app = createWorker({ cache: () => fake.cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => htmlResponse(html)) as unknown as typeof fetch,
  );
  try {
    await call(app, "https://bl.example/www.instagram.com/p/BsOGulcndj-/", {
      "User-Agent": DISCORD,
    });
    const res = await call(app, "https://bl.example/media/BsOGulcndj-/1");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(mediaUrl);
    expect(spy).toHaveBeenCalledTimes(1);
  } finally {
    spy.mockRestore();
  }
});

test("a video og page does not embed a cdn address", async () => {
  const html = await fixture("embed-DJvkjAlvNc8.html");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => htmlResponse(html)) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, "https://bl.example/www.instagram.com/p/DJvkjAlvNc8/", {
      "User-Agent": DISCORD,
    });
    const body = await res.text();
    expect(body).not.toContain("cdninstagram");
    expect(body).not.toContain("fbcdn");
  } finally {
    spy.mockRestore();
  }
});

test("a facebook video og page does not embed a cdn address", async () => {
  const html = await Bun.file(
    new URL("./fixtures/facebook/video-reel-1016339268064528.zh-Hant.html", import.meta.url),
  ).text();
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    const res = await call(
      app,
      "https://bl.example/www.facebook.com/reel/1016339268064528?mibextid=wwXIfr",
      { "User-Agent": DISCORD },
    );
    const body = await res.text();
    expect(body).not.toContain("fbcdn");
    expect(body).not.toContain("video-tpe");
    expect(body).toContain('content="https://bl.example/media/www.facebook.com/reel/');
  } finally {
    spy.mockRestore();
  }
});

test("a facebook og page does not embed a cdn address", async () => {
  const html = await Bun.file(new URL("./fixtures/facebook/post-1Fu5ScGFUZ.zh-Hant.html", import.meta.url)).text();
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    const res = await call(
      app,
      "https://bl.example/www.facebook.com/mannynewsletter/posts/pfbid02w1fJYqdqq36s8V1wsTDognPKniCQ8E6BkEzHehiNe1zWZxgB67EV4Nz9cyLxtnqol?mibextid=wwXIfr",
      { "User-Agent": DISCORD },
    );
    const body = await res.text();
    expect(body).not.toContain("fbcdn");
    expect(body).not.toContain("scontent");
    expect(body).toContain('content="https://bl.example/media/www.facebook.com/');
  } finally {
    spy.mockRestore();
  }
});

const MANNY_MEDIA =
  "https://bl.example/media/www.facebook.com/mannynewsletter/posts/pfbid02w1fJYqdqq36s8V1wsTDognPKniCQ8E6BkEzHehiNe1zWZxgB67EV4Nz9cyLxtnqol";
const MANNY_SHARE =
  "https://bl.example/www.facebook.com/mannynewsletter/posts/pfbid02w1fJYqdqq36s8V1wsTDognPKniCQ8E6BkEzHehiNe1zWZxgB67EV4Nz9cyLxtnqol?mibextid=wwXIfr";
const MANNY_PLUGIN =
  "https://www.facebook.com/plugins/post.php?href=https%3A%2F%2Fwww.facebook.com%2Fmannynewsletter%2Fposts%2Fpfbid02w1fJYqdqq36s8V1wsTDognPKniCQ8E6BkEzHehiNe1zWZxgB67EV4Nz9cyLxtnqol";
const STORY_PLUGIN =
  "https://www.facebook.com/plugins/post.php?href=https%3A%2F%2Fwww.facebook.com%2Fstory.php%3Fstory_fbid%3D1%26id%3D2";

function facebookFixture(name: string): Promise<string> {
  return Bun.file(new URL(`./fixtures/facebook/${name}`, import.meta.url)).text();
}

test("a facebook media url redirects to the current signed image", async () => {
  const html = await facebookFixture("post-1Fu5ScGFUZ.zh-Hant.html");
  const image = (await parsePostPage(html))?.media[0]?.url;
  if (image === undefined) throw new Error("missing image");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, MANNY_MEDIA);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(image);
    expect(res.headers.get("location")?.startsWith("https://scontent.xx.fbcdn.net/v/t39.30808-6/823798199_")).toBe(true);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe(MANNY_PLUGIN);
  } finally {
    spy.mockRestore();
  }
});

test("a facebook media redirect reuses the preview cache", async () => {
  const html = await facebookFixture("post-1Fu5ScGFUZ.zh-Hant.html");
  const image = (await parsePostPage(html))?.media[0]?.url;
  if (image === undefined) throw new Error("missing image");
  const fake = fakeCache();
  const app = createWorker({ cache: () => fake.cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    await call(app, MANNY_SHARE, { "User-Agent": DISCORD });
    const res = await call(app, MANNY_MEDIA);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(image);
    expect(spy).toHaveBeenCalledTimes(1);
  } finally {
    spy.mockRestore();
  }
});

test("a facebook story media url redirects to the signed image", async () => {
  const html = await facebookFixture("post-1Fu5ScGFUZ.zh-Hant.html");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, "https://bl.example/media/www.facebook.com/story.php?story_fbid=1&id=2");
    expect(res.status).toBe(302);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe(STORY_PLUGIN);
  } finally {
    spy.mockRestore();
  }
});

const REEL_SHARE = "https://bl.example/www.facebook.com/reel/1016339268064528?mibextid=wwXIfr";
const REEL_MEDIA = "https://bl.example/media/www.facebook.com/reel/1016339268064528";
const REEL_PLUGIN =
  "https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Freel%2F1016339268064528";
const WATCH_PLUGIN =
  "https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Fwatch%2F%3Fv%3D10153231379946729";
const REEL_HD_PREFIX =
  "https://video.xx.fbcdn.net/o1/v/t2/f2/m366/AQNNAQ5xCFdFoJwc49rZRxFFedNevtjkn0gMUD2Q2ZTbedNDHI8hsvE3jQCPoVExUIF9uQNIrWfd-is2WdzC7kFhefYs2T_GA616SIwm083nqA.mp4?";
const VIDEOS_HD_PREFIX =
  "https://video.xx.fbcdn.net/o1/v/t2/f2/m412/AQO00w7gkHtBwvAKd2SCYhroaNCqSwBQ52S2KsO2HwmohEiR_GoAwy8VIVzshQP4cIHoXexac9D3IR_1OBxPgGE.mp4?_nc_cat=101&";

test("a facebook reel media url redirects to the signed mp4", async () => {
  const html = await facebookFixture("video-reel-1016339268064528.zh-Hant.html");
  const video = (await parseVideoPage(html))?.media[0];
  if (video?.kind !== "video") throw new Error("missing video");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, REEL_MEDIA);
    const location = res.headers.get("location");
    expect(res.status).toBe(302);
    expect(location).toBe(video.url);
    expect(location?.startsWith(REEL_HD_PREFIX)).toBe(true);
    expect(new URL(location ?? "").pathname.endsWith(".mp4")).toBe(true);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe("");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe(REEL_PLUGIN);
  } finally {
    spy.mockRestore();
  }
});

test("a facebook reel media redirect reuses the preview cache", async () => {
  const html = await facebookFixture("video-reel-1016339268064528.zh-Hant.html");
  const video = (await parseVideoPage(html))?.media[0];
  if (video?.kind !== "video") throw new Error("missing video");
  const fake = fakeCache();
  const app = createWorker({ cache: () => fake.cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    await call(app, REEL_SHARE, { "User-Agent": DISCORD });
    const res = await call(app, REEL_MEDIA);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(video.url);
    expect(spy).toHaveBeenCalledTimes(1);
  } finally {
    spy.mockRestore();
  }
});

test("a facebook watch media url redirects to the signed mp4", async () => {
  const html = await facebookFixture("video-watch-10153231379946729.zh-Hant.html");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, "https://bl.example/media/www.facebook.com/watch/?v=10153231379946729");
    const location = res.headers.get("location") ?? "";
    expect(res.status).toBe(302);
    expect(location.startsWith(VIDEOS_HD_PREFIX)).toBe(true);
    expect(location.includes("%3D")).toBe(true);
    expect(location.includes("\\")).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe(WATCH_PLUGIN);
  } finally {
    spy.mockRestore();
  }
});

test("a facebook reel media url is not found when the video is unavailable", async () => {
  const html = await facebookFixture("video-unavailable.zh-Hant.html");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, REEL_MEDIA);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("not found");
    expect(res.headers.get("location")).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe(REEL_PLUGIN);
  } finally {
    spy.mockRestore();
  }
});

test("a facebook media url that is not a post or video is not found", async () => {
  const urls = [
    "https://bl.example/media/www.facebook.com/1",
    "https://bl.example/media/www.facebook.com/story.php",
    "https://bl.example/media/www.facebook.com/reel/abc",
    "https://bl.example/media/www.facebook.com/reel/1016339268064528/extra",
    "https://bl.example/media/www.facebook.com/watch/?v=",
    "https://bl.example/media/www.facebook.com.evil.example/a/posts/1",
  ];
  for (const url of urls) {
    const app = createWorker({ cache: () => fakeCache().cache });
    const spy = spyOn(globalThis, "fetch").mockImplementation(
      (() => Promise.reject(new TypeError("fetch failed"))) as unknown as typeof fetch,
    );
    try {
      const res = await call(app, url);
      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
      expect(await res.text()).toBe("not found");
      expect(res.headers.get("location")).toBeNull();
      expect(spy).toHaveBeenCalledTimes(0);
    } finally {
      spy.mockRestore();
    }
  }
});

test("a facebook media url is not found when the post has no image", async () => {
  const html = await facebookFixture("unavailable.zh-Hant.html");
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.resolve(new Response(html, { status: 200 }))) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, MANNY_MEDIA);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("not found");
    expect(spy).toHaveBeenCalledTimes(1);
  } finally {
    spy.mockRestore();
  }
});

test("a non-facebook media path still uses the instagram route", async () => {
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation(
    (() => Promise.reject(new TypeError("fetch failed"))) as unknown as typeof fetch,
  );
  try {
    const res = await call(app, "https://bl.example/media/fb/1");
    expect(res.status).toBe(404);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe("https://www.instagram.com/p/fb/embed/captioned/");
  } finally {
    spy.mockRestore();
  }
});

test("a facebook media url is not found when the cache binding throws", async () => {
  const app = createWorker({
    cache: () => {
      throw new Error("no cache");
    },
  });
  const res = await call(app, MANNY_MEDIA);
  expect(res.status).toBe(404);
  expect(await res.text()).toBe("not found");
});

test("a facebook reel media url is not found when the cache binding throws", async () => {
  const app = createWorker({
    cache: () => {
      throw new Error("no cache");
    },
  });
  const res = await call(app, REEL_MEDIA);
  expect(res.status).toBe(404);
  expect(await res.text()).toBe("not found");
});

const THREADS_SHARE = "https://bl.example/www.threads.com/@enno_cheng/post/Dg6nmJJI6mW";
const THREADS_MEDIA = "https://bl.example/media/www.threads.com/@enno_cheng/post/Dg6nmJJI6mW";

function threadsFixture(): Promise<string> {
  return Bun.file(new URL("./fixtures/threads/post-Dg6nmJJI6mW.html", import.meta.url)).text();
}

test("a threads og page does not embed a cdn address", async () => {
  const html = await threadsFixture();
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation((() => htmlResponse(html)) as unknown as typeof fetch);
  try {
    const res = await call(app, THREADS_SHARE, { "User-Agent": DISCORD });
    const body = await res.text();
    expect(body).not.toContain("fbcdn");
    expect(body).not.toContain("scontent");
    expect(body).toContain(`<meta property="og:image" content="${THREADS_MEDIA}">`);
  } finally {
    spy.mockRestore();
  }
});

test("a threads media url redirects to the current signed card image", async () => {
  const html = await threadsFixture();
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation((() => htmlResponse(html)) as unknown as typeof fetch);
  try {
    const res = await call(app, THREADS_MEDIA);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")?.startsWith("https://scontent.ftpe7-1.fna.fbcdn.net/v/t39.92108-6/939392000_")).toBe(true);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toBe("https://www.threads.com/@enno_cheng/post/Dg6nmJJI6mW");
  } finally {
    spy.mockRestore();
  }
});

test("a threads media url is not found when the page has no card", async () => {
  const app = createWorker({ cache: () => fakeCache().cache });
  const spy = spyOn(globalThis, "fetch").mockImplementation((() => htmlResponse("<html></html>")) as unknown as typeof fetch);
  try {
    const res = await call(app, THREADS_MEDIA);
    expect(res.status).toBe(404);
    expect(res.headers.get("location")).toBeNull();
  } finally {
    spy.mockRestore();
  }
});

test("a threads media url that is not a post is not found without a fetch", async () => {
  for (const url of [
    "https://bl.example/media/www.threads.com/@zuck",
    "https://bl.example/media/www.threads.com/@zuck/post/CuP48CiS5sx/extra",
    "https://bl.example/media/www.threads.com.evil.example/@zuck/post/CuP48CiS5sx",
  ]) {
    const app = createWorker({ cache: () => fakeCache().cache });
    const spy = spyOn(globalThis, "fetch").mockImplementation(
      (() => Promise.reject(new TypeError("fetch failed"))) as unknown as typeof fetch,
    );
    try {
      const res = await call(app, url);
      expect(res.status).toBe(404);
      expect(spy).toHaveBeenCalledTimes(0);
    } finally {
      spy.mockRestore();
    }
  }
});
