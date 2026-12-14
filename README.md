# better-link

English | [繁體中文](README.zh-TW.md)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/musingfox/better-link)

Turns social media post URLs into clean share links that show a proper preview in chat apps.

Instagram and Facebook links pasted into Discord or Telegram often show no preview, or carry tracking parameters such as `igsh` and `fbclid`. better-link is a Cloudflare Worker that does three things:

- Strips tracking parameters and expands Instagram / Facebook `/share/` short links.
- For Instagram posts, Facebook posts and videos, and Threads posts, fetches the data itself and serves an og preview page. For multi-image posts you can pick which image to show.
- For X / Twitter, TikTok, Bluesky, Reddit and Pixiv, hands crawlers off to existing fix services.

It offers two modes: clean the URL only, or also get a share link that embeds properly. See below.

## Two modes

better-link produces two kinds of links. Pick based on whether you want better-link to stay in the path.

| | Clean only | Share link with embed |
| --- | --- | --- |
| How to get it | `GET /?url=<url>&raw=1` | `GET /?url=<url>`, or replace `https://` with `https://link.example/` |
| What you get | `https://www.instagram.com/p/ABC/` | `https://link.example/www.instagram.com/p/ABC/` |
| Tracking parameters | Removed | Removed |
| `/share/` short links | Expanded | Expanded |
| Preview in chat apps | Whatever the platform gives you, often none for Instagram / Facebook | og preview from better-link or a fix service |
| Depends on better-link after sharing | No, it is the platform's own URL | Yes, every open goes through the Worker |

In both modes a person who opens the link ends up on the cleaned original URL. The difference is only what crawlers see.

### Clean only

Returns the cleaned original URL as plain text. Use this when you want to drop tracking parameters and keep a plain platform URL, for example to archive or to share where previews do not matter.

```sh
curl 'https://link.example/?url=https%3A%2F%2Fx.com%2Fjack%2Fstatus%2F20%3Fs%3D20&raw=1'
# https://x.com/jack/status/20
```

### Share link with embed

Returns a link on the better-link domain. When a chat app's crawler fetches it, better-link answers depending on the platform:

- Instagram posts, Facebook posts and videos: the Worker fetches the post itself and returns og / twitter card HTML. For multi-image Instagram posts, append `/<n>` to pick the n-th image (1-based).
- X / Twitter, TikTok, Bluesky, Reddit, Pixiv: 302 to an existing fix service that renders the embed.
- Threads posts: the Worker reads the post card from Threads itself and returns og / twitter card HTML; the card image goes through `/media/`. Other Threads pages: 302 to the cleaned original URL.
- Everything else: 302 to the cleaned original URL, so no better preview than the original.

Regular browsers always get a 302 to the cleaned original URL and never see an intermediate page. If fetching or parsing fails, crawlers also get that 302: the worst case is a missing preview, never an error page.

```sh
curl 'https://link.example/?url=https%3A%2F%2Fwww.instagram.com%2Fp%2FABC%2F%3Figsh%3Dxyz'
# https://link.example/www.instagram.com/p/ABC/
```

You can also skip the API and replace `https://` in the original URL with `https://link.example/`. This also strips tracking parameters. A `/share/` short link written this way is expanded only when a crawler fetches it; a person is redirected to the short link itself.

The `url` parameter must be percent-encoded in both modes. The examples assume the Worker is deployed at `https://link.example`.

### Telegram Instant View

The og page of an Instagram or Facebook post also carries the whole post in its body: the full caption and every image and video. Telegram's Instant View can show that page inside Telegram, with multi-image posts as a slideshow. Telegram applies only templates it has approved to ordinary links, so better-link uses a link that names your own template instead:

1. Open [My Templates](https://instantview.telegram.org/my) on a desktop browser, enter a share link from your Worker, and paste [`docs/telegram-instant-view.iv`](docs/telegram-instant-view.iv) as the rules.
2. Press **View in Telegram** and copy the `rhash` value from the `t.me/iv` link it gives you.
3. Add `&iv=<rhash>` when converting.

```sh
curl 'https://link.example/?iv=<rhash>&url=https%3A%2F%2Fwww.instagram.com%2Fp%2FABC%2F'
# https://t.me/iv?url=https%3A%2F%2Flink.example%2Fwww.instagram.com%2Fp%2FABC%2F&rhash=<rhash>
```

Only Instagram and Facebook links are wrapped; other links come back as the plain share link, because their previews come from fix services or the original site, which your template does not cover. A `t.me/iv` link is for Telegram only: other chat apps show it with an empty Telegram preview.

## Endpoints

| Request | Response |
| --- | --- |
| `GET /?url=<url>[&raw=1][&iv=<rhash>]` | `200 text/plain` with the link; `400` for an invalid URL or `iv` |
| `GET /<original host>/<path>` | Crawlers: og preview page or 302 to a fix service. Regular browsers: 302 to the original URL |
| `GET /www.instagram.com/p/<code>/<n>` | The n-th image of a multi-image post (1-based) |
| `GET /media/...` | 302 to a freshly signed CDN image or video URL, used by og tags |
| `GET /log[?q=<text>][&cursor=<cursor>]` | With the shared-link log enabled: logged links, newest first, 30 per page, with Instagram and Facebook media previews. `q` searches the original URLs and the post authors and text recorded at conversion. `403` unless the request passed Cloudflare Access |

## Deploy your own

Click the button to deploy your own copy to Cloudflare:

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/musingfox/better-link)

Cloudflare copies this repository into your GitHub or GitLab account, builds it and deploys the Worker, and connects Workers Builds so that every push to the copy redeploys it. You only need a Cloudflare account; the Workers free plan is enough, and there are no bindings, variables or secrets to fill in. You can rename the Worker on the setup page.

Optional: to record each share link that `GET /?url=` produces, set the build variable `LOG_SHARED_LINKS` to `1` in Workers Builds. The config then declares a KV binding named `SHARED_LINKS`, and each record expires after 90 days. Without the variable no binding is declared and the Worker behaves as before. Unset the variable and redeploy to remove the binding; the namespace and its records stay.

To read the log, open `/log` on your Worker. The page answers `403` until Cloudflare Access protects it: in Zero Trust > Access > Applications, add a self-hosted application whose domain is your Worker's hostname with the path `/log`, and allow only yourself. Protect only that path, not the whole Worker; protecting the Worker also blocks share links and `/media/`, so chat apps lose their previews.

Once deployed, the Worker is reachable at `https://better-link.<your-subdomain>.workers.dev` (or under the name you picked). Use that as `https://link.example` in the examples above, or attach a custom domain in the Cloudflare dashboard.

To deploy manually instead:

```sh
bun install
npx cf auth login   # once; cf does not reuse a Wrangler login
bun run deploy      # cf deploy
```

If you use the shared-link log, run `LOG_SHARED_LINKS=1 bun run deploy` instead. A manual deploy without the variable removes the binding.

## Development

Requires [Bun](https://bun.sh) and Node.js 22.18 or later.

```sh
bun install
bun run dev      # run the Worker locally
bun run check    # typecheck + unit tests
bun run smoke    # end-to-end tests against real Instagram / Facebook, needs network
```

Configuration lives in `cloudflare.config.ts`. The project only uses features of the Workers free plan and needs no bindings by default; the optional shared-link log above is the only binding the config can declare.

Design constraints are written in [`docs/spec/`](docs/spec/) (in Traditional Chinese), e.g. the 10ms CPU limit per request, falling back to the original URL on failure, and never putting expiring CDN URLs directly in og tags. Read the relevant specs before changing code. Instructions for AI agents are in [`CLAUDE.md`](CLAUDE.md) (`AGENTS.md` is a symlink to it).
