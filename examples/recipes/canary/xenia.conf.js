// A canary: a new build of the app takes a small share of the requests
// beside the current one, by weight, and a standby takes them all only while
// neither is up. Changing the weights is a reload; taking the canary out at
// once is a drain, which needs no reload.
//
//   xenia --listen 0.0.0.0:8080 --admin /run/xenia/admin.sock
//   xenia ctl drain 127.0.0.1:3002      the canary out, at once
//   xenia ctl undrain 127.0.0.1:3002    ...and back

import { defineConfig } from 'xenia';

export default defineConfig({
  upstreams: {
    app: {
      servers: [
        { address: '127.0.0.1:3001', weight: 19 }, // the current build: 95%
        { address: '127.0.0.1:3002', weight: 1 }, //  the canary: 5%
        { address: '127.0.0.1:3000', backup: true }, // only while neither is up
      ],
    },
  },
  routes: [{ prefix: '/', proxy: 'app' }],
});
