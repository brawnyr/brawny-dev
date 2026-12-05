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
  { id: 'loop1', title: 'loop1', kind: 'loop', src: '/music/loop1.wav', added: '2026-11-28T12:31:21-05:00' },
  { id: 'loop2', title: 'loop2', kind: 'loop', src: '/music/loop2.wav', added: '2026-11-29T21:28:54-05:00' },
  { id: 'loop3', title: 'loop3', kind: 'loop', src: '/music/loop3.wav', added: '2026-11-30T16:53:00-05:00' },
  { id: 'loop4', title: 'loop4', kind: 'loop', src: '/music/loop4.wav', added: '2026-12-02T07:05:00-05:00' },
  { id: 'loop5', title: 'loop5', kind: 'loop', src: '/music/loop5.wav', added: '2026-12-04T06:19:00-05:00' },
  { id: 'loop6', title: 'loop6', kind: 'loop', src: '/music/loop6.wav', added: '2026-12-04T06:55:00-05:00' },
  { id: 'loop7', title: 'loop7', kind: 'loop', src: '/music/loop7.wav', added: '2026-12-04T14:47:00-05:00' },
  { id: 'loop8', title: 'loop8', kind: 'loop', src: '/music/loop8.wav', added: '2026-12-04T17:08:00-05:00' },
  { id: 'loop9', title: 'loop9', kind: 'loop', src: '/music/loop9.wav', added: '2026-12-05T10:41:00-05:00' },
  { id: 'loop10', title: 'loop10', kind: 'loop', src: '/music/loop10.wav', added: '2026-12-05T17:39:52-05:00' },
];
