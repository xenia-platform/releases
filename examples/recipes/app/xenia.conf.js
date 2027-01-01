// A web app (Rails, Laravel, Django, Phoenix) behind its public/ folder:
// a file there is served from the disk, and everything else goes to the
// app, as nginx's `try_files $uri $uri/ @app` does.
//
//   xenia check && xenia --listen 0.0.0.0:8080

import { defineConfig } from 'xenia';

export default defineConfig({
  upstreams: {
    app: { servers: ['127.0.0.1:3000'] },
  },
  routes: [
    // Fingerprinted assets (app-3f9c1e.css): kept for good, and a missing
    // one is a 404, not a page from the app.
    {
      prefix: '/assets/',
      root: 'public/assets',
      headers: { 'cache-control': 'public, max-age=31536000, immutable' },
    },
    // public/ first, then the app: a path with no file there, a directory
    // without index.html, a POST, a form's body.
    {
      prefix: '/',
      root: 'public',
      fallback: {
        proxy: 'app',
        headers: { 'x-powered-by': null }, // the app's own, left out
      },
    },
  ],
});
