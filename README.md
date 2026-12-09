# brawny.dev

Brawny's loops, plus a guitar note trainer at /guitar.
Built with [Astro](https://astro.build); static output, deploys to Vercel with zero config.

## Run it

```
npm install
npm run dev      # http://localhost:4321
npm run build    # outputs to dist/
```

## Add a loop

Print it on the MAKEBETTERMACHINE (in music-tools). Each print goes up here by itself: the WAV is
copied to `public/music/`, listed in `src/data/tracks.ts`, committed, pushed, and Vercel deploys it.

The player bar plays the whole library front to back, loops, remembers where you left off,
and exposes play/pause/next/previous/seek plus title + cover art to lock screens, Bluetooth,
and car displays via the Media Session API.

> Lots of audio will eventually outgrow the git repo; move files to object storage
> (Vercel Blob, Cloudflare R2, etc.) and point `src` at those URLs.

## Where things live

- `src/scripts/jungle.js`: the living background (vines, circuit traces, flowers, pulses)
- `src/scripts/player.js`: the music player
- `src/styles/global.css`: palette and layout
- `src/pages/index.astro`: the home page
- `src/pages/guitar.astro` + `src/scripts/notes/`: **brawny.dev/guitar** (/notes redirects there). A 3D pixel
  guitar neck: a spot lights up on a string and you tap its note. Drag to turn it, two fingers (or right / shift
  drag) to slide, pinch or scroll to zoom, double-tap to reset. `neck.js` is its own renderer, apart from the jungle.

## Deploy (Vercel + brawny.dev)

1. Push this folder to a GitHub repo.
2. In Vercel: Add New → Project → import the repo (framework auto-detects as Astro).
3. Project → Settings → Domains → add `brawny.dev` (and `www.brawny.dev`).
4. At your domain registrar, set the DNS records Vercel shows you
   (an `A` record for the apex and a `CNAME` for `www`), or switch nameservers to Vercel.

`.dev` domains are HTTPS-only (HSTS preloaded); Vercel issues the certificate automatically.
