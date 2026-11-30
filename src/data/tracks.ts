// Everything playable on the site. Drop audio in /public/music/ and list it here.
//
// kind: 'song' → full songs. Plays through the normal player, so lock-screen /
//                car controls work. mp3 or m4a is fine.
// kind: 'loop' → loops. Repeats forever with no gap.
//                Use WAV for loops: mp3 adds tiny silences that click on repeat.

export type Track = {
  id: string;
  title: string;
  kind: 'song' | 'loop';
  src: string;
  cover?: string; // square image, shows on lock screen / car display
};

export const tracks: Track[] = [
  { id: 'loop1', title: 'loop1', kind: 'loop', src: '/music/loop1.wav' },
  { id: 'loop2', title: 'loop2', kind: 'loop', src: '/music/loop2.wav' },
];
