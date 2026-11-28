// Videos on the video screen. Paste the YouTube id (the part after `v=` in the link,
// or after `youtu.be/`) and a title written exactly how it should show.
//
// Example: https://www.youtube.com/watch?v=dQw4w9WgXcQ  →  youtube: 'dQw4w9WgXcQ'

export type Video = {
  id: string;
  title: string;
  youtube: string;
};

export const videos: Video[] = [];
