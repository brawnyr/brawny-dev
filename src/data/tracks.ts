// The music library. Drop audio files in /public/music/ and list them here —
// the player bar and the Music section both read from this list.
//
// Example:
// {
//   id: 'first-light',
//   title: 'First Light',
//   src: '/music/first-light.mp3',
//   cover: '/music/first-light.jpg',   // square image, shows on lock screen / car display
//   released: '2026-12-01',
// },

export type Track = {
  id: string;
  title: string;
  src: string;
  artist?: string; // defaults to "Brawny"
  album?: string;
  cover?: string;
  released?: string;
};

export const tracks: Track[] = [];
