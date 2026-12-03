// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://brawny.dev',
  // the fretboard trainer lived at /notes first
  redirects: { '/notes': '/guitar' },
});
