// gRPC services behind xenia: HTTP/2 to them from end to end, each
// service's methods routed by its path, and nothing else. Clients speak
// HTTP/2 to xenia, on --listen-tls or with prior knowledge on --listen.
//
//   xenia check && xenia --listen 0.0.0.0:8080

import { defineConfig } from 'xenia';

export default defineConfig({
  upstreams: {
    // h2c to the service; add tls: { ... } for TLS. A streaming call may
    // go an hour with nothing on it once it has its response head.
    greeter: { servers: ['127.0.0.1:50051'], http2: true, tunnelIdleTimeout: 3600 },
  },
  routes: [
    // A method's path is /package.Service/Method. A stream counts against
    // maxRequestBody whole: up to 1 GiB here.
    { prefix: '/helloworld.Greeter/', proxy: 'greeter', maxRequestBody: 1073741824 },
  ],
});
