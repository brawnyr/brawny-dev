# brawny.dev

Brawny's personal library: music first, then imagery, video, and lab experiments.
Built with [Astro](https://astro.build); static output, deploys to Vercel with zero config.

## Run it

```
npm install
npm run dev      # http://localhost:4321
npm run build    # outputs to dist/
```

## Add music

1. Put audio files (mp3/m4a) and square cover art in `public/music/`.
2. List them in `src/data/tracks.ts`.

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
- `src/pages/notes.astro` + `src/scripts/notes/`: what's this note? A guitar neck seen from the chair (low e on top, the head turns toward the spot), a spot lights up and you tap its note. Notes you miss come back sooner (kept in localStorage). Its own renderer, `neck.js`: it doesn't touch pixeltext.js or the jungle. The arrow at the top right of the home page goes there.

## Deploy (Vercel + brawny.dev)

1. Push this folder to a GitHub repo.
2. In Vercel: Add New → Project → import the repo (framework auto-detects as Astro).
3. Project → Settings → Domains → add `brawny.dev` (and `www.brawny.dev`).
4. At your domain registrar, set the DNS records Vercel shows you
   (an `A` record for the apex and a `CNAME` for `www`), or switch nameservers to Vercel.

`.dev` domains are HTTPS-only (HSTS preloaded); Vercel issues the certificate automatically.
