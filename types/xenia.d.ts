// Types for xenia 1.12.0 configs, from `xenia types`: run it again after
// upgrading xenia. The rules in full:
// https://xenia-server.org/configuration/

/** Base64 to a binary string, as xenia configs have it. */
declare function atob(data: string): string;
/** A binary string to base64. */
declare function btoa(data: string): string;

declare module 'xenia' {
  /**
   * Returns `config` as it is: wrapping the default export in it lets
   * editors check the config against these types.
   */
  export function defineConfig(config: Config): Config;

  /**
   * The environment variable `name`'s value, as xenia started with it (a
   * reload sees that environment; `xenia check` sees its own shell's).
   * Without it: `fallback`, or an error. The names read are listed by
   * `xenia check` and GET /snapshot; values never are.
   */
  export function env(name: string, fallback?: string): string;

  /** Seconds; fractions are allowed unless it says whole. */
  export type Seconds = number;

  /** The default export of a config. Unknown keys are errors. */
  export interface Config {
    /** The routes, in order; each is static, proxied or served from files. */
    routes: Route[];
    /** Timeouts and limits; a reload changes them without a restart. */
    server?: Server;
    /** Groups of HTTP/1.1 servers that proxy routes forward to, by name. */
    upstreams?: Record<string, Upstream>;
    /** HTTPS for `--listen-tls`. */
    tls?: Tls;
    /**
     * Feature flags and their values, switched live through the admin
     * interface. A name is 1-32 lowercase letters, digits, `_` or `-`,
     * starting with a letter; at most 64.
     */
    flags?: Record<string, boolean>;
    /** Rate limits that routes count clients' requests against; at most 64. */
    limits?: Record<string, Limit>;
    /** Response caches in memory that proxy routes keep responses in. */
    caches?: Record<string, Cache>;
    /**
     * Pages for the errors the server answers with itself, by status or by
     * class: an `.html` file of at most 64 KiB, relative to the config, read
     * when it compiles. A status's own page wins over its class's, and that
     * over the built-in page; the status stays. An upstream's own error
     * responses go to the client as they are, unless its route's
     * `errorPages` says otherwise.
     */
    errorPages?: ErrorPages;
    /**
     * What a host has of its own: a DNS name, or `*.` and one, compared
     * without case, chosen as a route's host is. At most 64.
     */
    sites?: Record<string, Site>;
    /**
     * How responses are compressed on routes that compress: what a route's
     * `compress` object leaves out comes from here.
     */
    compression?: Compression;
    /**
     * Where the access log and the error log go, and what access lines
     * hold. The `--access-log` and `--access-log-format` flags win over
     * `log.access`. A change to a destination or a format takes effect at
     * the next restart or upgrade; `errors.level` changes on a reload.
     */
    log?: Log;
    /**
     * W3C Trace Context: every request gets a trace-id and a span-id,
     * continuing a client's `traceparent` where `trust` admits it, and
     * upstreams get `traceparent` (and `tracestate`) with a span of their
     * own for each try. JSON access lines gain `trace_id` and `span_id`.
     * Without it, a client's `traceparent` goes upstream untouched.
     */
    tracing?: Tracing;
  }

  export interface Tracing {
    /**
     * The share of new traces marked sampled, 0 to 1; a continued trace
     * keeps its parent's choice. @default 1 with `export`, else 0
     */
    sample?: number;
    /**
     * Whose `traceparent` is continued: every client's, none (every trace
     * starts at xenia), or those of peers in the list of addresses and
     * CIDR blocks. @default 'always'
     */
    trust?: 'always' | 'never' | string[];
    /**
     * Spans of sampled requests, sent to an OpenTelemetry collector over
     * OTLP/HTTP with JSON bodies: a SERVER span per request, a CLIENT span
     * per try upstream. It starts with the process; a reload changes its
     * settings.
     */
    export?: TracingExport;
  }

  export interface TracingExport {
    /** The collector's traces URL, http:// or https://, as `'http://collector:4318/v1/traces'`. */
    endpoint: string;
    /** Fields sent with every request (up to 16), as `{ authorization: env('OTLP_TOKEN') }`. */
    headers?: Record<string, string>;
    /** The resource's `service.name`. @default 'xenia' */
    service?: string;
    /** More resource attributes (up to 32): names of letters, digits, `.`, `_` and `-`. */
    resource?: Record<string, string>;
    /** Seconds a request to the collector may take, 0.001-120. @default 10 */
    timeout?: Seconds;
    /** For an https:// endpoint, the CAs its certificate is checked against: a file or up to 16. @default the system's */
    ca?: string | string[];
  }

  /**
   * A destination: an absolute file path, `'-'` (standard output),
   * `'stderr'`, `'syslog'` (the local syslog socket), `'udp://host:port'`
   * (port 514 by default) or `'tcp://host:port'` (601 by default, RFC 6587
   * octet counting). IPv6 addresses go in brackets.
   */
  export type LogTo = string;

  /**
   * A field's source: `request.header.NAME`, `response.header.NAME`,
   * `query.NAME`, `cookie.NAME`, `route` (the route's `name`),
   * `upstream.connect`, `upstream.first_byte`, `upstream.tls` (seconds, or
   * null), `response.first_byte` (seconds from the request to its response
   * head), `tls.version`, `tls.cipher` or `sni`.
   */
  export type LogSource = string;

  export interface Log {
    access?: AccessLog;
    errors?: ErrorLog;
  }

  export interface AccessLog {
    /** Where access lines go. Without it, nothing is logged unless a flag says so. */
    to?: LogTo;
    /** @default 'json' */
    format?: 'json' | 'combined';
    /**
     * Extra keys of JSON lines, by name: a name is 1-64 letters, digits,
     * `_`, `-` or `.`, and none of a line's own keys. Values are cut at 256
     * bytes, and a missing one is null. At most 32.
     */
    fields?: Record<string, LogSource>;
    /** Syslog only: a facility name, `kern` to `local7`. @default 'local0' */
    facility?: string;
    /** Syslog only: the app name, 1-48 printable ASCII characters but `[`, `]` and `:`. @default 'xenia' */
    tag?: string;
  }

  export interface ErrorLog {
    /** Where the error log goes. @default 'stderr' */
    to?: LogTo;
    /** `'error'` leaves out what is only information. @default 'info' */
    level?: 'info' | 'error';
    /** Syslog only: a facility name. @default 'daemon' */
    facility?: string;
    /** Syslog only: the app name. @default 'xenia' */
    tag?: string;
  }

  /**
   * A size: a whole number of bytes, or a string of one and a unit, as
   * `'1KiB'`, `'512 B'`, `'4MiB'` (B, KiB, MiB or GiB).
   */
  export type Size = number | string;

  /** Compression settings, the config's `compression` or a route's `compress`. */
  export interface Compression {
    /**
     * The content types compressed, replacing the default list: up to 64,
     * each `'type/subtype'`, `'type/*'` (every subtype) or a suffix like
     * `'+json'`. Case and parameters do not matter.
     * @default ['text/*', 'application/json', 'application/javascript', 'application/x-javascript', 'application/ecmascript', 'application/xml', 'application/wasm', 'font/ttf', 'font/otf', 'application/vnd.ms-fontobject', 'image/x-icon', 'image/vnd.microsoft.icon', '+json', '+xml']
     */
    types?: string[];
    /** Bodies smaller than this go as they are. @default '1KiB' */
    minSize?: Size;
    /**
     * The levels responses are compressed at as they go (proxied bodies,
     * files): gzip 1-9, br 0-11, zstd 1-19. `xenia check` warns above
     * gzip 6, br 6 and zstd 12: the CPU per byte, and br's and zstd's
     * memory per stream, grow fast. Cached copies and static bodies, made
     * once, keep their higher levels.
     * @default { gzip: 1, br: 3 (4 for small files), zstd: 3 }
     */
    levels?: { gzip?: number; br?: number; zstd?: number };
  }

  /** Pages by status or class, as `errorPages` gives them. */
  export type ErrorPages = Partial<Record<ErrorStatus | '4xx' | '5xx', string>>;

  /** A host's own settings. */
  export interface Site {
    /**
     * Its pages, which come before the server's: a status's own page,
     * else its class's, else the server's response for it.
     */
    errorPages?: ErrorPages;
  }

  /** The errors the server answers with itself, which can have pages. */
  export type ErrorStatus =
    | 400 | 401 | 403 | 404 | 405 | 408 | 412 | 413 | 416 | 421 | 425 | 429 | 431
    | 500 | 501 | 502 | 503 | 504 | 505;

  /** What every kind of route has. */
  interface RouteBase {
    /**
     * Serve only this host: a DNS name, or `*.` and one (exactly one more
     * label), compared without case. Without it, the route is in the
     * default site.
     */
    host?: string;
    /** Served over plain HTTP even with `tls.redirect`. @default false */
    allowHttp?: boolean;
    /**
     * `false`: what the route serves has no access log line (health checks,
     * noisy assets). Its refusals still have one: `401`, `403` from
     * `allow`/`deny`, `429` from its limit. Metrics count every request.
     * @default true
     */
    accessLog?: boolean;
    /**
     * A name for the route, unique in the config: 1-64 letters, digits,
     * `_`, `-` or `.`. Access log fields read it as `route`.
     */
    name?: string;
    /**
     * `false`: no request this route answers counts as a probe (Bot
     * Spotter), as for an app that serves `/wp-admin` itself. A route that
     * names the path exactly is the config's own answer anyway, unless it
     * refuses. @default true
     */
    probes?: boolean;
    /** Only to clients with a verified certificate, else `403`. @default false */
    clientCert?: boolean;
    /**
     * Only clients at these addresses or in these CIDR blocks
     * (`'10.0.0.0/8'`, `'2001:db8::/32'`, `'192.0.2.7'`), up to 64; any
     * other gets a `403`. The client is the one `server.trustedProxies`
     * make out. Never empty: leave it out to take every client.
     */
    allow?: string[];
    /** Never clients at these addresses or in these blocks, up to 64: a `403`, even if `allow` has them. */
    deny?: string[];
    /** Only with a user's name and password from an htpasswd file (bcrypt), else `401`. */
    basicAuth?: BasicAuth;
    /** Served only while the flag is on (`'name'`) or off (`'!name'`). */
    flag?: string;
    /**
     * Only requests with these fields, from these clients: all must hold.
     * Among the routes on one path, those naming the request's method come
     * first, then those for any; in each, the first in the config whose
     * conditions hold takes it.
     */
    when?: When;
    /** Count each client's requests against this rate limit. */
    limit?: string;
    /**
     * Compress responses worth it, in zstd, br or gzip, for clients that
     * take one; an object turns it on with its own settings over the
     * config's `compression`.
     * @default true, false on proxy routes
     */
    compress?: boolean | Compression;
    /** Extra response headers, up to 32; names the server sets are refused. */
    headers?: Record<string, string>;
  }

  /**
   * A field's condition: a value it must have, one of several, `true` for
   * there whatever its value, or `false` for not there.
   */
  export type WhenValue = string | string[] | boolean;

  /** What a route's request must have (`when`): at least one of these. */
  export interface When {
    /** Header fields by name, compared without case; any of a field's lines may match. */
    header?: Record<string, WhenValue>;
    /** Query parameters by name, decoded (`%20` and `+` as a space). */
    query?: Record<string, WhenValue>;
    /** Cookies by name, compared exactly; a value in quotes without them. */
    cookie?: Record<string, WhenValue>;
    /**
     * Clients at these addresses or in these CIDR blocks, up to 64, as
     * `allow` makes them out.
     */
    client?: string[];
  }

  /** A route's users, as `htpasswd -B` writes them. */
  export interface BasicAuth {
    /**
     * The htpasswd file, relative to the config: `name:hash` lines, bcrypt
     * hashes (`$2y$`, `$2b$` or `$2a$`) of cost 4 to 14. Read when the
     * config compiles, as on each reload.
     */
    file: string;
    /** What the browser's prompt names. @default 'Restricted' */
    realm?: string;
  }

  /** Exactly one of `path`, `prefix` and `pattern`. */
  type Match =
    | {
        /** Exact match: starts with `/`, visible ASCII, no `?` or `#`. */
        path: string;
        prefix?: never;
        pattern?: never;
      }
    | {
        /** Matches every path that starts with it: starts and ends with `/`. */
        prefix: string;
        path?: never;
        pattern?: never;
      }
    | {
        /**
         * Matches paths of its shape: `/users/:id/posts/*rest`. `:name`
         * takes one segment (not empty), `*name`, last only, the rest of
         * the path (maybe empty); up to 8. `rewrite` and `redirect` take
         * them as `{name}`. An exact path wins over it, it over a prefix;
         * among patterns, the first in the config that matches.
         */
        pattern: string;
        path?: never;
        prefix?: never;
      };

  /** What only file routes have. */
  interface NoFileFields {
    root?: never;
    file?: never;
    index?: never;
    listing?: never;
    precompressed?: never;
    sendfile?: never;
    followSymlinks?: never;
    contentTypes?: never;
    fallback?: never;
  }

  /** What only proxy routes have. */
  interface NoProxyFields {
    proxy?: never;
    rewrite?: never;
    cache?: never;
    ttl?: never;
    staleWhileRevalidate?: never;
    staleIfError?: never;
    cacheKey?: never;
    exposeTags?: never;
    errorPages?: never;
    upstreamHeaders?: never;
    maxRequestBody?: never;
    buffer?: never;
    mirror?: never;
  }

  /** What only redirect routes have. */
  interface NoRedirectFields {
    redirect?: never;
    keepQuery?: never;
  }

  /** A route that answers with its own response. */
  export type StaticRoute = RouteBase &
    Match &
    NoFileFields &
    NoProxyFields &
    NoRedirectFields & {
      /** An HTTP token, or up to 16; `HEAD` is answered from `GET`. @default 'GET' */
      method?: string | string[];
      /** 200-599, except 204, 205 and 304. @default 200 */
      status?: number;
      /**
       * `''` sends none.
       * @default 'text/plain; charset=utf-8' for strings, 'application/octet-stream' for bytes
       */
      contentType?: string;
      /** A string (sent as UTF-8) or bytes; at most 1 MiB, 64 MiB per config. @default '' */
      body?: string | Uint8Array | ArrayBuffer;
    };

  /** A route that forwards to an upstream group. */
  export type ProxyRoute = Omit<RouteBase, 'headers'> &
    Match &
    NoFileFields &
    NoRedirectFields & {
      /** The upstream group to forward to. */
      proxy: string;
      /** An HTTP token, or up to 16. @default every method */
      method?: string | string[];
      /**
       * Replaces the part of the path the route matched; on a prefix route
       * it starts and ends with `/`. On a pattern route it replaces the
       * path, with `{name}` for what a capture took (`/v2/users/{id}`);
       * the rest (`*name`) only last, after a `/`.
       */
      rewrite?: string;
      /** The cache to keep the upstream's responses in. */
      cache?: string;
      /** Whole seconds a response stays fresh when the upstream gives no lifetime; 1 s to a year. */
      ttl?: Seconds;
      /** Whole seconds past its lifetime a response may be served while it is refreshed. */
      staleWhileRevalidate?: Seconds;
      /** Whole seconds past its lifetime a response may be served while the upstream fails. */
      staleIfError?: Seconds;
      /** What of a request makes the key its response is kept under; with `cache`. */
      cacheKey?: CacheKey;
      /** Pass the cache's tag field (`tagHeader`) on to clients, for debugging; with `cache`. @default false */
      exposeTags?: boolean;
      /**
       * The upstream's error responses that a page replaces, the site's or
       * the server's: `true` for every 4xx and 5xx that has one, or the
       * statuses (400-599). The status stays, and so do Allow,
       * WWW-Authenticate, Proxy-Authenticate, Retry-After and Content-Range.
       * @default false
       */
      errorPages?: boolean | number[];
      /**
       * Response fields, up to 32 with upstreamHeaders' own: a value
       * replaces the upstream's field, `null` leaves it out (`server`,
       * `x-powered-by`). Names the server sets are refused. Responses
       * xenia makes itself (502, 504) do not get them.
       */
      headers?: Record<string, string | null>;
      /**
       * Request fields sent upstream, up to 32: a value replaces the
       * client's (`host` replaces Host, and :authority over HTTP/2), `null`
       * leaves the client's out. X-Forwarded-For and -Proto, X-Request-Id,
       * X-Client-* and the framing are xenia's; `host` can be set, not left
       * out.
       */
      upstreamHeaders?: Record<string, string | null>;
      /**
       * Bytes in a request body, in place of `server.maxRequestBody` for
       * this route, higher or lower. @default server.maxRequestBody
       */
      maxRequestBody?: number;
      /** Hold bytes in memory so the upstream, or the client, need not wait for the other. */
      buffer?: Buffer;
      /**
       * A group that gets a copy of the requests (a shadow), whose answers
       * are dropped: a name, for all of them with a body up to 1 MiB.
       */
      mirror?: string | Mirror;
      status?: never;
      contentType?: never;
      body?: never;
    };

  /**
   * A route's mirror: a copy of a share of its requests goes to another
   * group, without retries, and its answer is dropped; the client's is the
   * route's group's alone. Requests the cache answers, WebSockets and gRPC
   * are not copied.
   */
  export interface Mirror {
    /** The group the copies go to. */
    upstream: string;
    /** The share of requests copied, 1 to 100. @default 100 */
    percent?: number;
    /**
     * A body copied, at most, out of the worker's 64 MiB of buffers; a
     * request with a larger one is not copied, nor with any when 0.
     * @default 1048576
     */
    maxBody?: number;
  }

  /**
   * Bytes held in memory, up to 64 MiB each, out of each worker's 64 MiB;
   * what does not fit streams as without them.
   */
  export interface Buffer {
    /**
     * A response's bytes a slow client has yet to take, so the upstream's
     * connection is free once it has answered.
     */
    response?: number;
    /**
     * A request body read before connecting, so a slow upload does not
     * hold the upstream; past this many bytes it goes, and the rest streams.
     */
    request?: number;
  }

  /**
   * A route that redirects: to `redirect`, and on a prefix route with the
   * path after the prefix too (`/old/a` to `/new/a`), then the query. On a
   * pattern route, `redirect` has `{name}` for what a capture took.
   */
  export type RedirectRoute = Omit<RouteBase, 'headers'> &
    Match &
    NoFileFields &
    NoProxyFields & {
      /**
       * A path (not `//`), or an `http://` or `https://` URL with a host;
       * at most 2048 visible characters. Only an exact path's or a
       * pattern's target, with `keepQuery: false`, may have a query or a
       * fragment.
       */
      redirect: string;
      /** @default 308 */
      status?: 301 | 302 | 303 | 307 | 308;
      /** Send the request's query along. @default true */
      keepQuery?: boolean;
      /** An HTTP token, or up to 16. @default every method */
      method?: string | string[];
      contentType?: never;
      headers?: never;
      body?: never;
    };

  /**
   * A file route's fallback: a proxy route on its path, for what it has
   * no file for (a 404: a name with no file, a directory without an index
   * file, a hidden file), every method but `GET` and `HEAD`, and requests
   * with a body. Its path, host, flag, allowHttp, clientCert, allow, deny,
   * basicAuth, limit, accessLog and probes are the file route's.
   */
  export interface Fallback {
    /** The upstream group to forward to. */
    proxy: string;
    /** As a proxy route's. */
    rewrite?: string;
    /** As a proxy route's. */
    cache?: string;
    ttl?: Seconds;
    staleWhileRevalidate?: Seconds;
    staleIfError?: Seconds;
    cacheKey?: CacheKey;
    exposeTags?: boolean;
    /** As a proxy route's. @default false */
    errorPages?: boolean | number[];
    /** As a proxy route's: a value sets a response field, `null` leaves the upstream's out. */
    headers?: Record<string, string | null>;
    /** As a proxy route's: request fields sent upstream. */
    upstreamHeaders?: Record<string, string | null>;
    /** As a proxy route's. @default server.maxRequestBody */
    maxRequestBody?: number;
    /** As a proxy route's. */
    buffer?: Buffer;
    /** As a proxy route's. */
    mirror?: string | Mirror;
    /** @default false */
    compress?: boolean | Compression;
  }

  /**
   * A file route's PHP: its `.php` files run on a FastCGI group (PHP-FPM)
   * and are never sent as they are; the rest of the path after a script
   * is `PATH_INFO`; a directory's `index.php` runs; what has no file runs
   * the front script. Requests with a body, and every method but `GET` and
   * `HEAD`, go by their path alone: to the `.php` file it names, else to
   * the front. Takes what a fallback does, but `proxy`.
   */
  export interface Php extends Omit<Fallback, 'proxy' | 'rewrite' | 'mirror'> {
    /** The FastCGI group (`protocol: 'fastcgi'`) the scripts run on. */
    upstream: string;
    /** The script below the root for what has no file, or `false` for a 404. @default 'index.php' */
    front?: string | false;
    /** @default the route's */
    compress?: boolean | Compression;
  }

  /** A route that serves the files in a directory. */
  export type FileRoute = RouteBase &
    NoProxyFields &
    NoRedirectFields & {
      /** File routes take the prefix form: starts and ends with `/`. */
      prefix: string;
      path?: never;
      pattern?: never;
      /** The directory, relative to the config file. */
      root: string;
      file?: never;
      /** File routes answer `GET` and `HEAD`. @default 'GET' */
      method?: 'GET';
      /** A name or up to 8: the file to serve for a directory; `[]` for none. @default ['index.html'] */
      index?: string | string[];
      /** A directory without an index file gets a page listing it. @default false */
      listing?: boolean;
      /**
       * Serve `name.zst`, `name.br` or `name.gz` beside `name` to clients that
       * take them: of those there are, the one whose coding the client weighs
       * highest; zstd, then br, then gzip on a tie. @default false
       */
      precompressed?: boolean;
      /**
       * Send files' bytes with `sendfile(2)` (plain HTTP/1.x, files over 64 KiB). `false` for
       * file systems where it misbehaves: FUSE, some network mounts. @default true
       */
      sendfile?: boolean;
      /** Follow symbolic links below the root, wherever they lead. @default false */
      followSymlinks?: boolean;
      /** Up to 64 extensions and their content types, over the built-in ones: `{ md: 'text/markdown' }`. */
      contentTypes?: Record<string, string>;
      /** Where what has no file goes: the app, as `try_files $uri $uri/ @app` does. */
      fallback?: Fallback;
      /**
       * Run `.php` files on a FastCGI group: its name, or the settings.
       * `index` is then `['index.php', 'index.html']` unless given. Not with `fallback`.
       */
      php?: string | Php;
      status?: never;
      contentType?: never;
      body?: never;
    };

  /**
   * A route that serves one file: on its path, or for every path under its
   * prefix (an SPA's `index.html`, while longer prefixes go elsewhere).
   */
  export type SingleFileRoute = RouteBase &
    Match &
    NoProxyFields &
    NoRedirectFields & {
      /** The file, relative to the config file. Its name gives the content type. */
      file: string;
      root?: never;
      /** Single-file routes answer `GET` and `HEAD`. @default 'GET' */
      method?: 'GET';
      /**
       * Serve `name.zst`, `name.br` or `name.gz` beside the file to clients that
       * take them: of those there are, the one whose coding the client weighs
       * highest; zstd, then br, then gzip on a tie. @default false
       */
      precompressed?: boolean;
      /**
       * Send files' bytes with `sendfile(2)` (plain HTTP/1.x, files over 64 KiB). `false` for
       * file systems where it misbehaves: FUSE, some network mounts. @default true
       */
      sendfile?: boolean;
      /** Serve the file through a symbolic link. @default false */
      followSymlinks?: boolean;
      /** Up to 64 extensions and their content types, over the built-in ones: `{ md: 'text/markdown' }`. */
      contentTypes?: Record<string, string>;
      /** Where requests go while the file is missing, and every method but `GET` and `HEAD`. */
      fallback?: Fallback;
      index?: never;
      listing?: never;
      status?: never;
      contentType?: never;
      body?: never;
    };

  export type Route = StaticRoute | ProxyRoute | RedirectRoute | FileRoute | SingleFileRoute;

  /** Timeouts are seconds, 0.05-3600. */
  /** The categories of Bot Spotter's rules. */
  export type ProbeCategory =
    | 'secrets'
    | 'vcs'
    | 'backups'
    | 'source'
    | 'admin'
    | 'exploits'
    | 'fingerprint'
    | 'traversal'
    | 'methods';

  /** Bot Spotter's rules, by name. */
  export type ProbeRule =
    | 'traversal'
    | 'log4shell'
    | 'cgi-bin'
    | 'phpunit-eval'
    | 'laravel-ignition'
    | 'boaform'
    | 'hnap'
    | 'thinkphp'
    | 'env-file'
    | 'htpasswd'
    | 'htaccess'
    | 'aws-credentials'
    | 'ssh-key'
    | 'npmrc'
    | 'pgpass'
    | 'docker-config'
    | 'git-credentials'
    | 'netrc'
    | 'git-dir'
    | 'svn-dir'
    | 'hg-dir'
    | 'ds-store'
    | 'wp-config'
    | 'app-config'
    | 'sql-dump'
    | 'backup-file'
    | 'editor-swap'
    | 'backup-archive'
    | 'actuator-secrets'
    | 'actuator'
    | 'wp-admin'
    | 'phpmyadmin'
    | 'admin-panel'
    | 'tomcat-manager'
    | 'server-status'
    | 'wp-login'
    | 'xmlrpc'
    | 'composer'
    | 'package-json'
    | 'readme'
    | 'script-source'
    | 'trace-method'
    | 'webdav'
    | 'write-method';

  export interface Probes {
    /** Recent probes kept for `xenia probes`, 0-1,000,000. @default 4096 */
    events?: number;
    /** Rules or categories not counted. */
    ignore?: (ProbeRule | ProbeCategory)[];
  }

  export interface Server {
    /** To a complete request head. @default 10 */
    headerTimeout?: Seconds;
    /** The keep-alive gap between requests. @default 30 */
    idleTimeout?: Seconds;
    /** A queued response must move 1 KiB per window. @default 30 */
    writeTimeout?: Seconds;
    /** How long a drain waits for in-flight responses. @default 10 */
    shutdownTimeout?: Seconds;
    /** Open connections per process. @default 10000 */
    maxConnections?: number;
    /**
     * Open connections per client address (IPv6 by its /64), 1 to 1,000,000;
     * more are closed at accept. Trusted proxies are not counted. @default none
     */
    maxConnectionsPerClient?: number;
    /** Bytes in a proxied request body. @default 16777216 */
    maxRequestBody?: number;
    /** Keep a client's well-formed `X-Request-Id`. @default false */
    trustRequestId?: boolean;
    /** Serve HTTP/2: `h2` by ALPN on TLS, prior knowledge on plain listeners. @default true */
    http2?: boolean;
    /**
     * `true`: each worker accepts connections on a socket of its own, and
     * the kernel spreads them by a hash (`SO_REUSEPORT` on Linux,
     * `SO_REUSEPORT_LB` on FreeBSD); faster for a new connection per
     * request, slower for few long-lived ones (HTTP/2, a proxy in front).
     * `false`, and on other systems, Unix sockets and sockets from systemd:
     * one thread accepts and hands each connection to the least busy worker.
     * @default false
     */
    acceptInWorkers?: boolean;
    /**
     * Up to 64 addresses or prefixes (`'10.0.0.0/8'`, `'::1'`), and
     * `'unix'` for every peer on a Unix socket, whose `X-Forwarded-For`
     * names the client: for rate limits, `allow` and `deny`, the
     * `X-Forwarded-For` sent upstream and the access log; and whose
     * `X-Forwarded-Proto: https` makes a request count as https.
     */
    trustedProxies?: string[];
    /**
     * Warnings on the last minute's responses, in `GET /status`, `/metrics`
     * and `xenia top`: none unless a threshold is set.
     */
    warn?: {
      /** The share of 5xx responses that warns, 0.0001-1: `0.05` is 5%. */
      status5xx?: number;
      /** The p99 that warns, 0.001-10 seconds, as latency's buckets bound it. */
      p99?: Seconds;
      /** Responses the minute must have before either warns. @default 100 */
      minRequests?: number;
    };
    /**
     * Bot Spotter: requests for secrets, repositories, backups, admin
     * panels and known exploits, counted by how they were answered. `false`
     * turns it off. @default on
     */
    probes?: boolean | Probes;
    /**
     * Up to 16 listeners, with `--listen` and `--listen-tls` together:
     * `'0.0.0.0:80'`, `'[::]:80'`, `'unix:/run/xenia/web.sock'`, or
     * `{ address: '0.0.0.0:443', tls: true }`. They add to the command
     * line's; a reload binds new ones and closes those gone. Bound as the
     * user xenia serves as: ports below 1024 need `--listen` or the
     * `cap_net_bind_service` capability.
     */
    listen?: (string | Listener)[];
  }

  export interface Listener {
    /** `'0.0.0.0:443'`, `'[::]:443'` or `'unix:/run/xenia/web.sock'`. */
    address: string;
    /** @default false */
    tls?: boolean;
    /**
     * HTTP/3 too, over QUIC: UDP at the same address and port. Needs
     * `tls: true`; not for a socket, nor with `proxyProtocol`.
     * @default false
     */
    http3?: boolean;
    /** A socket's file mode, `0o600` to `0o777`. @default 0o660 */
    mode?: number;
    /**
     * Every connection begins with a PROXY protocol header (version 1 or 2)
     * from a proxy in `trustedProxies`, naming the client. @default false
     */
    proxyProtocol?: boolean;
  }

  /** A server with settings of its own; a plain string is `{ address }`. */
  export interface UpstreamServer {
    /** `'IPv4:port'`, `'[IPv6]:port'`, `'unix:/path'` or `'host:port'`. */
    address: string;
    srv?: never;
    /**
     * Its share of requests beside the others': a server of weight 3 gets three
     * for each one a server of weight 1 gets. Each of a name's addresses has
     * it. 1-100. @default 1
     */
    weight?: number;
    /**
     * Takes requests only while no other server of the group is up (drained,
     * marked down or failing its health check). @default false
     */
    backup?: boolean;
  }

  /**
   * Servers from DNS SRV records (`'_http._tcp.app.internal'`; the string
   * `'srv:_http._tcp.app.internal'` is the same). Each record's target
   * gives addresses, with the record's port. The lowest priority's are the
   * servers, every higher priority's backups; the weights are the records',
   * scaled to 1-100 within each priority.
   */
  export interface UpstreamSrv {
    srv: string;
    address?: never;
    weight?: never;
    /** Every one of its servers takes requests only while no other is up. @default false */
    backup?: boolean;
  }

  /** What affinity goes by, besides the client and the URI: one of these. */
  export type AffinityBy =
    | { header: string; cookie?: never; setCookie?: never }
    | { cookie: string; header?: never; setCookie?: never }
    | { setCookie: string; header?: never; cookie?: never };

  export interface Upstream {
    /**
     * 1-64 servers: `'IPv4:port'`, `'[IPv6]:port'`, `'unix:/path'`,
     * `'host:port'` or `'srv:name'`, or `{ address, weight, backup }` or
     * `{ srv, backup }`.
     */
    servers: (string | UpstreamServer | UpstreamSrv)[];
    /** @default 2 */
    connectTimeout?: Seconds;
    /** From the request being written to the response head, and gaps in the body. @default 30 */
    responseTimeout?: Seconds;
    /** How long an idle connection is kept for reuse. @default 60 */
    keepaliveTimeout?: Seconds;
    /** Idle connections kept per server, per worker; 0 keeps none. @default 32 (FastCGI: 0) */
    keepalive?: number;
    /** How long a server sits out after a failed connect. @default 10 */
    downTime?: Seconds;
    /**
     * Each new connection begins with a PROXY protocol header of this
     * version naming the client; idle connections are reused for that
     * client only. Not with `http2`. @default none
     */
    proxyProtocol?: 1 | 2;
    /** @default 'round-robin' */
    balance?: 'round-robin' | 'least-connections';
    /**
     * Keep each client on one server: by its address (`'client'`), the
     * path and query (`'uri'`), a request field, a cookie of the app's, or
     * one xenia sets itself (`setCookie`), naming the server by a hash.
     * Servers are ranked by a hash of the key and their address, so every
     * worker and host agrees, and a server that comes or goes moves only its
     * own clients. A request without the key is balanced. Not with
     * `slowStart`. @default none
     */
    affinity?: 'client' | 'uri' | AffinityBy;
    /**
     * A server that comes back (healthy again, its time set aside over, or
     * undrained) takes 10% of its share at first, and all of it after this
     * many seconds, 1 to 3600. Not with `affinity`. @default none
     */
    slowStart?: Seconds;
    /** Check each server actively. */
    healthCheck?: HealthCheck;
    /** Set servers aside that fail requests, counted across workers. @default off */
    passiveHealth?: PassiveHealth;
    /** Send a failed request on to another server. @default off */
    retries?: Retries;
    /** How long a WebSocket tunnel may go without a byte either way. @default 300 */
    tunnelIdleTimeout?: Seconds;
    /** Connect over TLS. @default plain HTTP */
    tls?: UpstreamTls;
    /** How often names are looked up again at most, 1 s to a day; a DNS answer's TTL may bring it sooner. @default 30 */
    resolveInterval?: Seconds;
    /** The addresses a name's servers may have. @default 'any' */
    family?: 'any' | 'ipv4' | 'ipv6';
    /** Speak HTTP/2 to the servers: h2 by ALPN over TLS, prior knowledge in plain. WebSocket upgrades stay HTTP/1.1. @default false */
    http2?: boolean;
    /**
     * What the servers speak: `'http2'` is `http2: true`; `'fastcgi'` is
     * FastCGI (PHP-FPM), for php routes alone, without tls or proxyProtocol.
     * @default 'http1'
     */
    protocol?: 'http1' | 'http2' | 'fastcgi';
  }

  export interface HealthCheck {
    /** The path and query to request; none for FastCGI, whose check asks FCGI_GET_VALUES. */
    path?: string;
    /** The `Host` field. @default the TLS server name, else the server as configured */
    host?: string;
    /** How often each server is checked. @default 5 */
    interval?: Seconds;
    /** For the response head; less than `interval`. @default 2 */
    timeout?: Seconds;
    /** Passes in a row that make an unhealthy server healthy, 1-10. @default 2 */
    healthy?: number;
    /** Failures in a row that make a server unhealthy, 1-10. @default 3 */
    unhealthy?: number;
  }

  /**
   * Failed requests (connect and TLS failures, timeouts, malformed answers,
   * and the server's own 502, 503 and 504) that set a server aside for the
   * group's `downTime`, for every worker.
   */
  export interface PassiveHealth {
    /** Failures within `window` that set a server aside, 1-100. @default 3 */
    failures?: number;
    /** Counted from the first failure, 1-3600. @default 10 */
    window?: Seconds;
  }

  /**
   * A request that failed goes on to another server of the group, before
   * any of the answer went to the client: idempotent methods only (GET,
   * HEAD, OPTIONS, TRACE, PUT, DELETE), with a body only when the route's
   * `buffer.request` kept it whole.
   */
  export interface Retries {
    /** More servers to try, 1-2. @default 1 */
    tries?: number;
    /**
     * What fails a request: no response head within `responseTimeout`, the
     * server's 502 (or a malformed answer, or none), 503 or 504.
     * @default all four
     */
    on?: Array<'timeout' | 502 | 503 | 504>;
    /** Retries stay within this percent of the group's requests in 10 s (3 at least), 1-100. @default 20 */
    budget?: number;
  }

  /** Files are relative to the config file. */
  export interface UpstreamTls {
    /** Sent as SNI and checked against the certificate. @default each name; required with addresses */
    serverName?: string;
    /** The CAs to trust: a file or up to 16, PEM or DER. */
    ca: string | string[];
    /** Revocation lists from those CAs. */
    crl?: string | string[];
    /** xenia's own certificate chain, for servers that ask; with `key`. */
    cert?: string;
    /** The key for `cert`. */
    key?: string;
    /** @default '1.2' */
    minVersion?: '1.2' | '1.3';
  }

  /** Certificates from files, from ACME, or both: one of the two is needed. */
  export interface Tls {
    /** 1-64 certificates; the first is the default. */
    certificates?: Certificate[];
    /**
     * Certificates from an ACME CA, for every route host no certificate from a file serves
     * (wildcards aside), by HTTP-01 on the plain listeners. Needs `--state-dir`.
     */
    acme?: Acme;
    /** @default '1.2' */
    minVersion?: '1.2' | '1.3';
    /** Session resumption by ticket. @default true */
    sessionTickets?: boolean;
    /**
     * 0-RTT: a client resuming a session may send its first requests before the handshake is
     * done, over TCP and QUIC. Such early data can be replayed, so only `GET` and `HEAD` without a
     * body are answered from it; anything else gets 425, which a client sends again once the
     * handshake is done. Upstreams see `Early-Data: 1` on requests that came early. Never with
     * client certificates. Needs `sessionTickets`. @default false
     */
    earlyData?: boolean;
    /**
     * Kernel TLS: a file that goes by sendfile goes so over TLS too, the kernel taking over
     * encrypting what an HTTP/1.x connection sends (Linux's `tls` module, FreeBSD's KTLS), for
     * AES-GCM and ChaCha20-Poly1305. Everything else, and receiving, stays in AWS-LC, as it does
     * where the kernel can't. `false` keeps it there always.
     * @default true
     */
    kernel?: boolean;
    /**
     * A file of session ticket keys, one a line (`xenia ticket-keygen` makes one): the first
     * seals tickets, up to three more open older ones. The same file on every host lets a
     * client resume on any of them; rotate by putting a new key first and reloading. Without
     * it, xenia makes its own and replaces them daily, kept in `--state-dir` if there is one.
     */
    ticketKeys?: string;
    /**
     * ECH (Encrypted Client Hello): 1-8 key files, each made by `xenia ech-keygen` (or OpenSSL 4's
     * `openssl ech`), whose configs clients get from the sites' DNS HTTPS records. The first file's
     * configs are sent to clients whose config is gone; each public name needs a certificate here
     * or from `acme`.
     */
    ech?: string | string[];
    /** Plain HTTP requests get `308` to HTTPS. @default false */
    redirect?: boolean;
    /**
     * The port redirects send clients to, when it isn't the first `--listen-tls` port: in a
     * container behind `-p 443:8443`, 443. Left out of the URL when it is 443; needs `redirect`.
     * @default the first `--listen-tls` port
     */
    redirectPort?: number;
    /** `Strict-Transport-Security` on TLS responses: `true` is a year. @default false */
    hsts?: boolean | Hsts;
  }

  /** Setting it agrees to the CA's terms of service. */
  export interface Acme {
    /** The account's contact, for the CA's notices. */
    email?: string;
    /** The CA's directory URL. @default 'https://acme-v02.api.letsencrypt.org/directory' */
    directory?: string;
    /** The CAs the directory's certificate is checked against: a file or up to 16. @default the system's */
    ca?: string | string[];
    /**
     * External Account Binding, which some CAs require (ZeroSSL, Google
     * Trust Services, Sectigo): the key ID and HMAC key they give you.
     */
    eab?: AcmeEab;
    /**
     * The challenges xenia answers, in the order it takes them when the CA
     * offers more than one; each once. Default `['http-01', 'tls-alpn-01']`,
     * then `'dns-01'` with `dns`. TLS-ALPN-01 is answered on TCP TLS
     * listeners (port 443), never HTTP/3. `'dns-01'` needs `dns`.
     */
    challenges?: AcmeChallenge[];
    /**
     * DNS-01, by RFC 2136 dynamic updates signed with a TSIG key: what gets
     * wildcard hosts (`*.example.com`) their certificates.
     */
    dns?: AcmeDns;
    /**
     * Certificates got during the first handshake for a name that has none:
     * for names `allow` lists, or that `ask` agrees to. One of them is
     * required.
     */
    onDemand?: AcmeOnDemand;
  }

  export interface AcmeOnDemand {
    /**
     * A URL asked `GET ?domain=NAME` for names `allow` does not list: a 200
     * says yes (remembered an hour), anything else no (five minutes).
     */
    ask?: string;
    /** Names, or `*.example.com` for the names one label under it, got without asking; at most 256. */
    allow?: string[];
    /** Certificates got on demand held at most, 1 to 100000. @default 1000 */
    max?: number;
    /** Orders a minute at most, 1 to 1000. @default 10 */
    perMinute?: number;
  }

  export type AcmeChallenge = 'http-01' | 'tls-alpn-01' | 'dns-01';

  export interface AcmeDns {
    /** The DNS server that takes updates: an IP address, with a port or without (53). */
    server: string;
    key: AcmeDnsKey;
    /** The zone the names are in. @default the one the server's SOA names */
    zone?: string;
    /** Seconds to wait once the server has the record, for its secondaries. @default 0 */
    wait?: number;
  }

  export interface AcmeDnsKey {
    /** The TSIG key's name, as the server knows it. */
    name: string;
    /** @default 'hmac-sha256' */
    algorithm?: 'hmac-sha256' | 'hmac-sha512';
    /** The secret, base64 as `tsig-keygen` prints it: a secret, so `env('NAME')`. */
    secret: string;
  }

  export interface AcmeEab {
    /** The key ID, at most 256 characters. */
    kid: string;
    /** The HMAC key, base64url as the CA gives it: a secret, so `env('NAME')`. */
    hmacKey: string;
  }

  /** PEM files, relative to the config file. */
  export interface Certificate {
    /** The chain, leaf first; at most 64 KiB. */
    cert: string;
    /** Its private key; at most 16 KiB. */
    key: string;
    /** Ask clients for certificates, for the names this one serves. */
    clients?: ClientAuth;
  }

  export interface ClientAuth {
    /** The CAs whose certificates count: a file or up to 16, PEM or DER. */
    ca: string | string[];
    /** Revocation lists from those CAs. */
    crl?: string | string[];
    /** No handshake without a verified certificate; `false` records one that verifies. @default true */
    required?: boolean;
  }

  export interface Hsts {
    /** Seconds. */
    maxAge?: number;
    /** @default false */
    includeSubDomains?: boolean;
    /** @default false */
    preload?: boolean;
  }

  /** A limit per client: a rate, requests in flight, or both. */
  export type Limit = LimitBase &
    (
      | { rate: number; inFlight?: number }
      | { inFlight: number; rate?: never; burst?: never }
    );

  interface LimitBase {
    /** Requests a second, fractions allowed: one a day to a million a second. */
    rate?: number;
    /** How many may come at once, 1 to 1,000,000; with a rate. @default the rate rounded up, at least 1 */
    burst?: number;
    /**
     * Requests at once on proxy and file routes, 1 to 65,536; more get `429`.
     * A WebSocket counts until it closes.
     */
    inFlight?: number;
    /** Clients tracked at once, 1,024 to 4,194,304. @default 65536 */
    clients?: number;
  }

  export interface Cache {
    /** The budget in bytes, 16 MiB to 64 GiB. */
    size: number;
    /** The largest body kept, at most `size`/128. @default 1 MiB, or size/128 if less */
    maxEntry?: number;
    /**
     * The response field that gives an entry's tags, for purging by tag:
     * comma-separated, or space-separated for `Surrogate-Key`. It is
     * removed before responses reach clients. @default 'Cache-Tag'
     */
    tagHeader?: string;
    /**
     * A second tier on disk: what memory lets go of, and bodies over
     * `maxEntry`, kept in files under `path` and found again after a
     * restart or an upgrade.
     */
    disk?: CacheDisk;
  }

  export interface CacheDisk {
    /**
     * An absolute path to a directory of xenia's own, made 0700 if
     * missing; not a symbolic link, and not writable by others. One cache
     * to a directory.
     */
    path: string;
    /** The budget in bytes, 64 MiB to 16 TiB. */
    size: number;
    /** The largest body kept there, at most `size`/64. @default 1 GiB, or size/128 if less */
    maxEntry?: number;
  }

  /**
   * What of a request makes the key a proxy route's response is kept
   * under, past the scheme. At most 16 parameters, headers and cookies
   * named in all. The method is never in it.
   */
  export interface CacheKey {
    /**
     * `true`: the query as sent; `false`: none of it; `{ only }`: only the
     * parameters named; `{ except }`: all but those. With `only` and
     * `except` the parameters kept are sorted by name.
     * @default true
     */
    query?: boolean | { only: string[] } | { except: string[] };
    /** Header fields whose values join the key. */
    headers?: string[];
    /** Cookies whose values join the key. */
    cookies?: string[];
    /** `false`: every host the route serves shares its entries. @default true */
    host?: boolean;
  }
}
