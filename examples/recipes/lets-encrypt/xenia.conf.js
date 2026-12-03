// HTTPS with Let's Encrypt: certificates for example.com and
// www.example.com, got, renewed and kept by xenia itself. Port 80 must reach
// it, for the CA's HTTP-01 challenges, and --state-dir keeps the account
// and the certificates across restarts.
//
//   xenia check && xenia --state-dir /var/lib/xenia

import { defineConfig } from 'xenia';

export default defineConfig({
  server: {
    listen: ['0.0.0.0:80', { address: '0.0.0.0:443', tls: true }],
  },
  tls: {
    acme: {
      email: 'ops@example.com',
      // Try a setup against staging first: its limits are far higher, and
      // browsers do not trust what it issues.
      // directory: 'https://acme-staging-v02.api.letsencrypt.org/directory',
    },
    redirect: true, // plain HTTP gets 308 to https://; challenges are answered first
    hsts: true,
  },
  routes: [
    { host: 'example.com', prefix: '/', root: 'site' },
    {
      host: 'www.example.com',
      prefix: '/',
      status: 308,
      headers: { location: 'https://example.com/' },
    },
  ],
});
