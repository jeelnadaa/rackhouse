# Putting Rackhouse online

Invite links always use the address the game was opened from. Nothing has to be changed for them to work on your computer, through a tunnel, or on your own domain.

## On your computer

```powershell
pnpm install
```

```powershell
pnpm build
```

```powershell
pnpm start
```

Open <http://localhost:8787>. It also prints an address for phones on the same Wi-Fi. Open the game through **that** address before you invite them, because a `localhost` link only works on your own computer.

## Through a tunnel

With `pnpm start` still running, open a second terminal:

```powershell
cloudflared tunnel --url http://localhost:8787
```

It prints an address ending in `trycloudflare.com`. Open that, start a party, and send the link. ngrok and similar tools work the same way.

## On Cloudflare, at rackhouse.solarquack.in

One Worker serves the website and runs the parties. Each party is a Durable Object. It all fits in the free plan. [wrangler.jsonc](wrangler.jsonc) holds the settings.

**Before you start:** `solarquack.in` must be a site in your Cloudflare account, and `rackhouse` must not already have a DNS record there. The first deploy creates the record and the HTTPS certificate.

1. Sign in. This opens your browser.

```powershell
pnpm exec wrangler login
```

2. Build and publish. Run this again whenever you want to update the site.

```powershell
pnpm run deploy
```

Then open <https://rackhouse.solarquack.in>. The certificate can take a few minutes the first time.

**For a different address,** change `pattern` in `wrangler.jsonc`. To use only the free `workers.dev` address, delete the `routes` line.

**To try the Cloudflare version on your computer first:**

```powershell
pnpm cloudflare
```

### Publishing by itself from GitHub

In the Cloudflare dashboard, connect this repository to the `rackhouse` Worker. Set the build command to `pnpm build` and the deploy command to `npx wrangler deploy`. This has not been tried. The repository uses GitHub's newer SHA-256 format, which some services cannot read yet. If it fails, publish from your computer as above.

### What the free plan allows

| Limit per day | Roughly |
|---|---|
| 13,000 GB-seconds of running parties | 28 hours of parties, added together. A party where nobody is doing anything can sleep and stop counting |
| 100,000 requests | Opening pages is free. 20 party messages count as one request |

When a limit is reached, parties stop until midnight UTC. Everything else in the game carries on. These figures are from Cloudflare's pages on [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) and [limits](https://developers.cloudflare.com/durable-objects/platform/limits/), read on 31 December 2026.
