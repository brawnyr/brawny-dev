// A loop's WAV, read as it downloads, so the player can start it in a second or two instead of
// after the whole file is in (a 2-minute loop is ~24 MB: on a phone that was a long silence).
//
// One download. The samples go straight into one AudioBuffer as they arrive; `have` says how
// many frames are in so far. The player plays what's in, a piece at a time, and once the whole
// file is in it loops that buffer with no gap. Anything that isn't plain PCM / float WAV comes in
// whole and gets decoded the old way (`raw`).

const HEAD_MAX = 1 << 16; // a WAV whose data hasn't started by here is left to the browser

export class LoopStream {
  constructor(src) {
    this.src = src;
    this.rate = 0;
    this.channels = 0;
    this.frames = 0;     // frames in the whole loop, from the header
    this.have = 0;       // frames in so far
    this.buffer = null;  // the whole loop, filling up (null: not a WAV we read ourselves)
    this.raw = null;     // the file's bytes, when the browser has to decode it
    this.done = false;
    this.listeners = new Set();
    let header, finish;
    this.header = new Promise((ok, no) => (header = { ok, no }));   // true: streams, false: decode whole
    this.finished = new Promise((ok, no) => (finish = { ok, no }));
    this.finished.catch(() => {});
    this.header.catch(() => {});
    this.run(header, finish);
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  tell() { for (const fn of this.listeners) fn(); }
  get seconds() { return this.frames / this.rate; }
  get streams() { return this.buffer !== null; }

  async run(header, finish) {
    try {
      const r = await fetch(this.src);
      if (!r.ok) throw new Error(`${this.src}: ${r.status}`);
      const reader = r.body?.getReader?.();
      if (!reader) {
        this.raw = await r.arrayBuffer();
        header.ok(false);
      } else {
        await this.read(reader, header);
      }
      this.done = true;
      header.ok(this.streams);
      finish.ok();
    } catch (e) {
      header.no(e);
      finish.no(e);
    } finally {
      this.tell();
    }
  }

  async read(reader, header) {
    let head = new Uint8Array(0), fmt = null, carry = new Uint8Array(0), parts = null;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (parts) { parts.push(value); continue; } // decoding whole: just keep the bytes
      if (!fmt) {
        head = join(head, value);
        const h = parseHeader(head);
        if (h === null && head.length < HEAD_MAX) continue; // need more of the header
        if (!h || !this.start(h)) { parts = [head]; continue; }
        fmt = h;
        carry = this.fill(fmt, head.subarray(h.dataAt));
      } else {
        carry = this.fill(fmt, join(carry, value));
      }
      header.ok(true);
      this.tell();
    }
    if (parts) this.raw = join(...parts).buffer;
    else if (!fmt) this.raw = head.buffer;
  }

  /** Sets up the buffer for a header we can read. False: let the browser decode it. */
  start(h) {
    try {
      this.buffer = new AudioBuffer({ length: h.frames, numberOfChannels: h.channels, sampleRate: h.rate });
    } catch {
      return false;
    }
    this.rate = h.rate;
    this.channels = h.channels;
    this.frames = h.frames;
    this.chans = Array.from({ length: h.channels }, (_, c) => this.buffer.getChannelData(c));
    return true;
  }

  /** Writes the whole frames in bytes into the buffer; returns the bytes of a frame cut short. */
  fill(h, bytes) {
    const stride = h.channels * h.bytes;
    const n = Math.min(Math.floor(bytes.length / stride), this.frames - this.have);
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const read = sampleReader(h, v);
    for (let i = 0; i < n; i++)
      for (let c = 0; c < h.channels; c++)
        this.chans[c][this.have + i] = read(i * stride + c * h.bytes);
    this.have += n;
    return bytes.slice(n * stride);
  }
}

function join(...arrays) {
  const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const a of arrays) { out.set(a, at); at += a.length; }
  return out;
}

/** RIFF/WAVE header: {rate, channels, bytes, float, frames, dataAt}; null if it isn't all in yet;
 *  false if it's not a WAV we read ourselves. */
export function parseHeader(b) {
  if (b.length < 12) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  const tag = (at) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return false;
  let at = 12, fmt = null;
  while (at + 8 <= b.length) {
    const id = tag(at), size = v.getUint32(at + 4, true);
    if (id === 'fmt ') {
      if (at + 8 + 16 > b.length) return null;
      let format = v.getUint16(at + 8, true);
      if (format === 0xfffe) {
        if (at + 8 + 26 > b.length) return null;
        format = v.getUint16(at + 8 + 24, true); // the subformat
      }
      const channels = v.getUint16(at + 10, true), rate = v.getUint32(at + 12, true), bits = v.getUint16(at + 22, true);
      const ok = (format === 1 && (bits === 16 || bits === 24 || bits === 32)) || (format === 3 && bits === 32);
      if (!ok || !channels || !rate) return false;
      fmt = { rate, channels, bytes: bits / 8, float: format === 3 };
    } else if (id === 'data') {
      if (!fmt || !size || size === 0xffffffff) return false;
      return { ...fmt, frames: Math.floor(size / (fmt.channels * fmt.bytes)), dataAt: at + 8 };
    }
    at += 8 + size + (size & 1);
  }
  return null;
}

function sampleReader(h, v) {
  if (h.float) return (o) => v.getFloat32(o, true);
  if (h.bytes === 2) return (o) => v.getInt16(o, true) / 32768;
  if (h.bytes === 3) return (o) => ((v.getUint8(o) | (v.getUint8(o + 1) << 8) | (v.getInt8(o + 2) << 16))) / 8388608;
  return (o) => v.getInt32(o, true) / 2147483648;
}
