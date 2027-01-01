// Laravel on PHP-FPM: public/ served from the disk, and every other
// request through public/index.php, the front controller.
//
//   xenia check && xenia --listen 0.0.0.0:8080

import { defineConfig } from 'xenia';

export default defineConfig({
  upstreams: {
    php: {
      servers: ['unix:/run/php/php-fpm.sock'],
      protocol: 'fastcgi',
      healthCheck: {},
    },
  },
  routes: [
    // Vite's fingerprinted build (app-1a2b3c.js): kept for good, and a
    // missing one is a 404, not a page from the app.
    {
      prefix: '/build/',
      root: 'public/build',
      headers: { 'cache-control': 'public, max-age=31536000, immutable' },
    },
    // public/ first, then index.php: routes, forms, the API.
    {
      prefix: '/',
      root: 'public',
      php: { upstream: 'php', headers: { 'x-powered-by': null } },
    },
  ],
});
