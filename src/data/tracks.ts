// Everything playable on the site. Drop audio in /public/music/ and list it here.
//
// kind: 'song' → full songs. Plays through the normal player, so lock-screen /
//                car controls work. mp3 or m4a is fine.
// kind: 'loop' → loops. Repeats forever with no gap.
//                Use WAV for loops: mp3 adds tiny silences that click on repeat.
// added: when it went up on the site (shown beside the title, in the visitor's time).

export type Track = {
  id: string;
  title: string;
  kind: 'song' | 'loop';
  src: string;
  added: string; // ISO date and time with offset, e.g. 2026-11-29T21:28:54-05:00
  cover?: string; // square image, shows on lock screen / car display
};

export const tracks: Track[] = [
  { id: 'loop1', title: 'loop1', kind: 'loop', src: '/music/loop1.wav', added: '2026-12-13T10:20:04-05:00' },
  { id: 'loop1 e2 (Claude)', title: 'loop1 e2 (Claude)', kind: 'loop', src: '/music/loop1 e2 (Claude).wav', added: '2026-12-14T07:30:57-05:00' },
];
