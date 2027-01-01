// WordPress on PHP-FPM: its files from the disk, its .php files run by
// PHP-FPM, and every other path (a pretty permalink) through index.php,
// as nginx's `try_files $uri $uri/ /index.php?$args` does.
//
//   xenia check && xenia --listen 0.0.0.0:8080

import { defineConfig } from 'xenia';

export default defineConfig({
  server: {
    // wp-admin, wp-login.php and xmlrpc.php are this site's own: no probes.
    probes: { ignore: ['wp-admin', 'wp-login', 'xmlrpc'] },
  },
  upstreams: {
    php: {
      servers: ['unix:/run/php/php-fpm.sock'],
      protocol: 'fastcgi',
      healthCheck: {}, // FCGI_GET_VALUES: no script runs
    },
  },
  routes: [
    // Uploads are files, never scripts: a .php uploaded there is not run.
    {
      prefix: '/wp-content/uploads/',
      root: 'wordpress/wp-content/uploads',
      headers: { 'cache-control': 'public, max-age=86400' },
    },
    // The rest: wp-admin/, wp-login.php and the themes' files from the
    // disk, the scripts run, and any other path for index.php.
    {
      prefix: '/',
      root: 'wordpress',
      php: { upstream: 'php', maxRequestBody: 64 * 1024 * 1024 },
    },
  ],
});
