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
- `src/pages/guitar.astro` + `src/scripts/notes/`: **brawny.dev/guitar** (type it in; /notes redirects there). What's this note? A solid 3D pixel guitar neck: rosewood board with pearl block inlays and frets on a round-backed maple neck with a skunk stripe, strings over it, tipped back the way it sits in your lap. On a phone held upright it runs up the screen. Drag to turn it any way, two fingers (or right / shift drag) to slide it, pinch or scroll to zoom, double-tap to go back; the view is remembered. A spot lights up on a string and you tap its note; each spot is picked at random (never the open strings or the 12th fret, never the same spot twice in a row). Its own renderer, `neck.js`: it doesn't touch pixeltext.js or the jungle. (A full model of the body and headstock, built from a Fender CAD drawing's measurements, is still defined in `neck.js` but not drawn.)

## Deploy (Vercel + brawny.dev)

1. Push this folder to a GitHub repo.
2. In Vercel: Add New → Project → import the repo (framework auto-detects as Astro).
3. Project → Settings → Domains → add `brawny.dev` (and `www.brawny.dev`).
4. At your domain registrar, set the DNS records Vercel shows you
   (an `A` record for the apex and a `CNAME` for `www`), or switch nameservers to Vercel.

`.dev` domains are HTTPS-only (HSTS preloaded); Vercel issues the certificate automatically.
