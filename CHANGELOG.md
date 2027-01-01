# Changelog

What changed for people who run xenia, newest first. Each release's notes, with the details, are its tag message and its page on [the releases repo](https://github.com/xenia-platform/releases/releases).

## 1.12.0

Everything since 1.0.0 in one release: TLS on AWS-LC, with post-quantum key exchange, ECH and 0-RTT; HTTP/3; PHP over FastCGI and gRPC; upstreams that retry, buffer, weigh their servers and survive a failing one, with routes that pick requests by headers, cookies and path patterns; upgrades that drop no connection; Bot Spotter; ACME by TLS-ALPN-01 and DNS-01, wildcard and on-demand certificates; files by `sendfile` and kernel TLS; logs to syslog, trace context and OpenTelemetry export; and, new in 1.12, a cache that clients can steer, purge by tag, answer ranges from, and keep on disk.

1.1.0 to 1.11.0 were finished but never published, so that the move to AWS-LC and all that came after it ship together. Everything in them ships here, and their notes below apply when you upgrade from 1.0.0. What [Compatibility](https://xenia-server.org/compatibility/) covers holds: a config 1.0.0's `xenia check` accepted still works, JSON and access log lines only gained keys, and metrics only gained series.

1.12's own part, caching:

- **What clients ask of the cache:** a request's `Cache-Control` `max-age=N` (no older than N), `min-fresh=N` (fresh N seconds more), `max-stale[=N]` (a stale entry will do, as it is, up to N seconds past its lifetime), `only-if-cached` (from the cache or `504`, never upstream) and `stale-if-error=N` (widens the response's window up to the route's `staleIfError`). An entry too old for the client is revalidated before it is answered. `max-stale` never serves a response with `no-cache`, `must-revalidate`, `proxy-revalidate` or `s-maxage`. See [Caching](https://xenia-server.org/configuration/#caching).
- **`x-cache: stale-client`** for an answer served stale because the client's `max-stale` let it be; the access log's `cache` says so too.
- **Caches in `/status`:** `caches`, by name, with `entries`, `bytes`, `hits` and `misses`.
- **Cache keys of your own:** a proxy route's `cacheKey: { query, headers, cookies, host }` says what of a request makes the key its response is kept under. `query` is `true` (as sent, the default), `false`, `{ only: [...] }` or `{ except: [...] }`, and the last two sort the parameters they keep by name, so `?b=1&a=2` and `?a=2&b=1` share an entry; `headers` and `cookies` add their values; `host: false` shares a route's entries across its hosts. At most 16 names in all; the method stays out, so `HEAD` still reads what `GET` kept, and what goes upstream is unchanged. Purges by path and prefix match the key's target, sorted as it keeps it. See [Cache keys](https://xenia-server.org/configuration/#cache-keys).
- **Purging by tag:** an upstream tags responses with `Cache-Tag: a, b`, or the field a cache's new `tagHeader` names (`Surrogate-Key` separates tags with spaces), and `POST /cache/purge?cache=NAME&tag=a,b` (`xenia ctl cache purge NAME tag=a,b`) drops every entry that carries one of them, through an index of tags in each of the cache's stripes rather than a scan. At most 32 tags of 128 bytes a response; one past that is not kept. The field is removed from every response of a route with the cache unless the route sets `exposeTags: true`. See [Purging](https://xenia-server.org/configuration/#purging).
- **Soft purges:** `soft=true` (`soft` to `xenia ctl`), with a tag, a path, a prefix or a host, makes entries stale from that moment instead of dropping them: the next request revalidates, and `stale-while-revalidate` and `stale-if-error` count from the purge. `/status` caches have `purged: { hard, soft }`, `/snapshot` `softPurged`, and `/metrics` `xenia_cache_purged_total{cache,how}`.
- **Ranges from the cache:** a request with `Range` no longer goes round the cache. A hit, or a stale entry served, answers it from what was kept: a `206`, a multipart `206` for several ranges, or a `416`, with `If-Range` checked against the entry's `ETag` or `Last-Modified`. A miss goes upstream without `Range`, so the whole body is kept and the client gets its part of it; a response that cannot be kept is cut as it streams. A `206` from the upstream is never kept. See [Caching](https://xenia-server.org/configuration/#caching).
- **Several ranges in one response:** file routes and cache hits answer `Range: bytes=0-99,500-599` with `multipart/byteranges`, up to 16 ranges, sorted, with those that overlap or touch merged, each part with its own `content-range`, between boundaries random for each response. Big files send each part by `sendfile(2)` where a single range would go so. More than 16 ranges, or ranges that add up to more than the body, still get the whole body. See [Ranges](https://xenia-server.org/configuration/#files).
- **Caches on disk:** a cache's `disk: { path, size, maxEntry }` adds a second tier in a directory, kept across reloads, restarts and upgrades. What memory evicts, and responses over the cache's `maxEntry` (up to `disk.maxEntry`, 1 GiB or `disk.size`/128 by default), are written there by a thread of the tier's own, each file whole or not at all; at start the tier reads the files' heads back into its index, dropping damaged and expired ones. A hit there is read on the threadpool: small bodies go back into memory, bigger ones are sent from their file, by `sendfile(2)` where files are, with ranges and multipart ranges. Purges, by tag too, reach the files. The access log's `cache` says `hit-disk`; `/status` caches have `disk`, and `/metrics` nine `xenia_cache_disk_*` series. The packaged systemd unit and FreeBSD's rc.d script make `/var/cache/xenia` for it. See [Caching on disk](https://xenia-server.org/configuration/#caching-on-disk).
- **Fix:** on a proxy route with `cache`, `staleWhileRevalidate` (or a response's `stale-while-revalidate`) and `headers`, the first answer served stale while a refresh ran crashed the server, which freed the route's header lines twice. 1.0.0 does not have this.
- **Fix:** on a pattern route whose redirect has a part of the path in the URL's host or port, as `https://{region}.example.com/`, a part with `@`, `#` or `:` in it could make another host of it. Such a part takes letters, digits, `-`, `.` and `_` now, and any other request there gets `400`. 1.0.0 has no patterns.
- **Fix:** a `limit` on a route with `basicAuth` did not count requests with a wrong password, though the docs said it would: they got their `401` before the limit was asked, so a client could guess without end. Each password's check counts now, before it is made, and over the limit every password from that address gets `429`. See [Passwords](https://xenia-server.org/configuration/#passwords). 1.0.0 has no `basicAuth`.
- **Fix:** over HTTP/2 and HTTP/3, a reload that changed a user's hash while a password was being checked could drop the part of the request's body that had come by then, so the upstream got the rest as if it were all. The body waits for the second check now. 1.0.0 has no `basicAuth`.
- **Fix:** on a proxy route with `cache`, a client could crash the server over HTTP/2 or HTTP/3 with a request that had trailers but no body: the trailers were freed twice. It took a reset while another request waited for the same cache fill or, with `disk`, just a stale answer that is refreshed as it is served. 1.0.0 does not have this.
- **Fix:** on a proxy route with `cache` and a `limit` with `inFlight`, a client that left while others waited for the response it had asked for gave its place back twice: the limit let more through than it should, and after a few of these the server could crash. 1.0.0 does not have this.
- **Fix:** a `304` that renewed a cache entry dropped its zstd copy, so zstd clients had their answer compressed again as it went. Every copy is kept now, in the answer and in the renewed entry.
- **Fix:** over HTTP/3, a proxied request whose upstream answered before the request body was in, and whose client then sent no more for the body timeout, stopped xenia reading the whole connection, so every later request on it hung. Only that stream's body is dropped now, untimed, and the connection reads on. 1.0.0 fixed the same over HTTP/2.
- **Fix:** `xenia ctl upgrade` answered up to 250 ms before the old process stopped accepting, so a connection made just after the answer could still be served by the old process, whose disk caches are read-only by then and whose counters `/status` no longer shows. The old process now stops accepting, in control, in every worker and on the admin interface's sockets, before it answers.
- **Fix:** at start, xenia finds out what kernel TLS takes by connecting to itself over loopback, and that connection had no time limit: on a host that drops it, say with a full conntrack table, the start, or an upgrade's new process, waited for over a minute. It now gives up after 500 ms, says so in the log, and serves TLS from AWS-LC.
- **Fix:** that connection to itself took any free port and left it unusable for a minute. When it was the port of a listener, which can be only one in the system's range for such ports (from 32768 on Linux, 10000 on FreeBSD), the server did not start: "Address already in use". It leaves nothing behind now.

### Upgrading

- **Coming from 1.0.0, the notes of 1.1.0 to 1.11.0 below apply too.** Among them: the TLS library is AWS-LC, Bot Spotter and kernel TLS are on by default, upstreams' `103` and trailers reach clients, a trusted proxy's `X-Forwarded-Proto: https` counts, flags and drains outlast a restart with `--state-dir`, the packaged systemd unit has new lines, and the admin interface answers with new keys.
- **The package upgrade from 1.0.0 restarts the server,** as 1.0.0 has no `xenia ctl upgrade` to hand its sockets over with; upgrades after it drop nothing. To go back to 1.0.0, restart into it likewise.
- **The binary is twice as large,** 8.5 MB on Linux x86_64 where 1.0.0's is 4.2 MB: about 3.2 MB of it AWS-LC (1.1), the rest what came in 1.2 to 1.12, HTTP/3's ngtcp2 and nghttp3 among it. The Linux x86_64 release archive is 4.0 MB, from 2.1 MB.
- **AES-GCM is offered first again** on every CPU, as in 0.21.0: 1.0.0 put ChaCha20-Poly1305 first on x86_64, and on arm64 without the AES instructions, because Mbed TLS's AES-GCM was the slower there. With AWS-LC, a client's own order picks the suite over TLS 1.2, and over TLS 1.3 a server without the AES instructions still prefers ChaCha20-Poly1305.
- **Clients' `Cache-Control` now counts.** A request with `max-age`, `min-fresh` or `max-stale` may now be revalidated, or answered stale, where it used to get a plain hit or go upstream; `only-if-cached` gets `504` when nothing is kept. To keep clients from steering the cache, drop or set the field in front of xenia.
- **`Cache-Tag` no longer reaches clients** on routes with a cache, nor the field a cache's `tagHeader` names: the cache takes it for its tags. A route that needs to pass it on sets `exposeTags: true`. A response with more than 32 tags, or a tag over 128 bytes, is no longer kept.
- **`Range` and `If-Range` no longer go round a route's cache.** The upstream sees fewer ranged requests: a miss asks it for the whole body, which is kept, and a hit asks it nothing. A request whose ranges all start past the cache's `maxEntry` still goes upstream as it was. A miss for several ranges of a response that turns out not to be kept gets the whole body, where the upstream used to answer the ranges; the pass marker it sets sends the next 10 seconds' requests upstream as they came.
- **Several ranges now get a multipart `206`** from file routes and cache hits, where they got the whole body with `200`. A client that sends them, and handled only the whole body, should handle `multipart/byteranges`, as HTTP requires of it.
- **A cache's disk directory must be the server user's.** `disk.path` is refused, and the config with it, when it is a symbolic link, belongs to another user, or others can write to it, or when another server uses it. Under systemd's `ProtectSystem=strict` it must be in a directory the unit lets xenia write: the packaged unit now has `CacheDirectory=xenia` for `/var/cache/xenia`, and a unit of your own needs the same, or a `ReadWritePaths=`.
- **New keys and values.** `GET /snapshot` routes have `cacheKey` (`null` without one) and `exposeTags`, and caches `tagHeader`, `softPurged` and, for a cache with one, `disk`; `/status` has `caches`, each with `purged` and, likewise, `disk`; the access log's `cache` may say `hit-disk`; `x-cache` and the access log's `cache` may say `stale-client`, which `/snapshot`'s `stale` and the `stale` result of `xenia_cache_requests_total` count. A script that reads them should expect them.

## 1.11.0 (not published: in 1.12.0)

Running it.

- **Logs in the config:** a top-level `log: { access: { to, format, fields }, errors: { to, level } }`. `to` is a file (an absolute path), `'-'`, `'stderr'`, `'syslog'` (the local daemon's socket), `'udp://host:port'` or `'tcp://host:port'` (RFC 5424, TCP framed by RFC 6587 octet counting), with `facility` and `tag` beside a syslog one. `--access-log` and `--access-log-format` still win. See [Access logs](https://xenia-server.org/running/#access-logs).
- **Access log fields of your own:** `log.access.fields` adds up to 32 keys to JSON lines, each from a request or response header, a query parameter, a cookie, the route's new `name`, the upstream's connect or first-byte time, the TLS version or cipher, or the SNI. Values are cut at 256 bytes; one not known is `null`.
- **Syslog:** lines of at most 8 KiB, cut with `[cut]`. The local socket and UDP never wait; TCP reconnects in the background with a backoff from 0.5 s to 30 s and drops lines while it is down. `/status` counts what was dropped as `access_log.syslog_dropped`.
- **The error log:** `log.errors.to` sends xenia's own messages to a file, each line stamped with its time (RFC 3339, UTC) and reopened with the access log, or to syslog with each line's severity. `level: 'error'` leaves out what is only information, and a reload changes it. On standard error, the default, lines are as before.
- **Route names:** a route's `name`, unique in the config, shown by `xenia check` and in `GET /snapshot`.
- **Trace context:** a top-level `tracing: { sample, trust }` gives each request a W3C `traceparent` (Level 1). A client's is continued when `trust` admits it (`'always'`, the default, `'never'`, or a list of addresses and CIDRs), and a new trace is started otherwise, `sample` of them (0 to 1, default 0) marked sampled. Each request gets a span-id of its own, over HTTP/1.x, HTTP/2 and HTTP/3. Upstreams get `traceparent` with a new child span-id for each try (retries and mirrors share the trace) and the client's `tracestate` (up to 512 bytes); FastCGI gets them as `HTTP_TRACEPARENT` and `HTTP_TRACESTATE`. JSON access log lines gain `trace_id` and `span_id`. Without `tracing` nothing changes. See [Tracing](https://xenia-server.org/running/#tracing).
- **Two more timings:** access log fields from `response.first_byte` (until the response's head is written) and `upstream.tls` (the upstream's TLS handshake, HTTP/1.x upstreams).
- **Spans to OpenTelemetry:** `tracing.export: { endpoint, headers, service, resource, timeout, ca }` sends a `SERVER` span for each sampled request and a `CLIENT` span for each try upstream (with its connect, TLS handshake and retry events) to a collector, as OTLP/HTTP JSON. Spans go through a ring per worker to one exporter thread, which sends batches of 512 or every 5 s over one kept connection, retries 3 times with backoff (honoring `Retry-After`), holds up to 4 MiB, and flushes for up to 2 s at stop; a full ring or queue drops spans and counts them, never holds a request. `/status` `tracing` and four `xenia_tracing_*` metrics count them. See [Exporting spans](https://xenia-server.org/configuration/#exporting-spans).
- **Live edits of servers and routes:** `PUT /upstreams/GROUP/servers?server=ADDR&weight=N&backup=true` adds a server to a group or changes one, and `DELETE` drains it, then takes it out (never the group's last one); `POST /routes/NAME?enabled=false` turns a named route off and `?upstream=GROUP` sends a proxy route to another group of the same kind. `xenia ctl servers set|remove`, `xenia ctl route NAME off|on|upstream GROUP`. Reloads keep them, as flags and drains, and drop with a log line the ones whose target is gone. `/status` `overrides` lists them with when each was made. See [Live edits](https://xenia-server.org/running/#live-edits).
- **Live changes outlast a restart:** with `--state-dir`, flags, drains and edits are kept in `live/overrides.json` there and applied again at start, and across `xenia ctl upgrade`. A file that does not parse is refused with a log line, and xenia starts from the config. `xenia ctl live reset` (`POST /live/reset`) reloads the config without them.

### Upgrading

- **New keys.** `/status` `access_log` has `to` and `syslog_dropped`, and a new `error_log` has `to` and `syslog_dropped`; `POST /logs/reopen` answers with `error_log` too, and `reopened` is `null` without an access log; `GET /snapshot` has a top-level `log`, and routes have `name`. A script that reads them should expect the new keys.
- **The access log is now 64 KiB a line at most** (it was 32 KiB), so 32 fields of 256 bytes fit.
- **With `tracing`, `traceparent` and `tracestate` are xenia's:** a route's `upstreamHeaders` can't set them, and a client's are replaced or dropped as [Tracing](https://xenia-server.org/running/#tracing) says. `GET /snapshot` has a top-level `tracing` (`null` without it).
- **`tracing.sample` is 1 when `export` is set** and `sample` is not. A config that sets `export` without `sample` exports every request; set `sample` to send fewer.
- **More new keys:** `/status` has `tracing` (`null` without `export`), and `GET /snapshot` `tracing` has `export` (`null` without it; header names only, never their values).
- **Flags and drains now outlast a restart when `--state-dir` is set,** as do the new live edits; the packaged services pass it. To start from the config alone, run `xenia ctl live reset` before stopping, or remove `live/overrides.json` from the state directory. `/status` `overrides` has `servers` and `routes`.

## 1.10.0 (not published: in 1.12.0)

Files at the kernel's speed.

- **Faster files.** Measured on Linux x86_64 against 1.9 (`tools/bench/compare.sh`, 12 workers, 6 rounds): 1 MiB files 3.8 times as many a second (17,054 to 65,265), 16 MiB files 4.7 times (1,088 to 5,082), 1 MiB files over TLS 1.9 times (9,983 to 18,826); the other 51 scenarios, HTTP/2, the proxy and the cache among them, within noise of 1.9.
- **sendfile:** a file over 64 KiB, whole or a range, sent as it is on plain HTTP/1.x goes by `sendfile(2)` on Linux, FreeBSD and macOS: no reads on the threadpool and no copies through the server. On Linux, each 1 MiB is checked to be in memory first, and from a part that is not the file is read as before, so the disk never holds up a worker. A route's `sendfile: false` turns it off, for file systems where it misbehaves. Counters `sendfile_bytes` and `sendfile_cold`. See [sendfile](https://xenia-server.org/configuration/#files).

- **Kernel TLS for sending:** a file that goes by `sendfile(2)` (over 64 KiB, as it is) goes so over TLS too: before its body, the kernel takes over encrypting what xenia sends on that HTTP/1.x connection (Linux's `tls` module, FreeBSD's KTLS), for AES-GCM and ChaCha20-Poly1305 in TLS 1.2 and 1.3. In xenia's benchmark, a 1 MiB file over TLS went from 9,640 to 17,021 requests a second. Everything else stays in AWS-LC, which encrypts bytes it is handed faster than the kernel does (in-memory 64 KiB bodies ran 24% slower through the kernel, HTTP/2 files 13 to 16%), and so does receiving. On by default where the kernel has it; `tls.kernel: false` turns it off. `xenia check` and `GET /status` say what the kernel takes, or why not. Counters `tls_kernel_connections`, `tls_kernel_user_space` and `tls_kernel_closed`. See [Kernel TLS](https://xenia-server.org/configuration/#kernel-tls).

- **Precompressed `.zst`:** with `precompressed: true`, `name.zst` joins `name.br` and `name.gz`, and the copy is chosen by the client's `q` values among the copies there are, ties going to zstd, then br, then gzip, as on the fly. A precompressed copy goes by `sendfile` like any other file. See [Precompressed files](https://xenia-server.org/configuration/#files).

- **Accepting in each worker, if asked:** with `server.acceptInWorkers: true`, on Linux and FreeBSD, each worker accepts connections on a socket of its own, in a group the kernel spreads them over by a hash (`SO_REUSEPORT`, `SO_REUSEPORT_LB`), instead of one thread accepting them all and handing each to the least busy worker. In xenia's benchmark against the handoff, a new connection for each request went from 324,808 to 370,824 requests a second (+14%), but the hash spreads a few long-lived connections unevenly: HTTP/2 over 12 connections lost 16 to 32%, and 64 kept-open HTTP/1.1 connections 6%. So the handoff stays the default; turn it on where most requests come on new connections. macOS, Unix sockets and systemd's sockets always have the handoff. `maxConnections` and `maxConnectionsPerClient` count over all the workers as before, and an upgrade hands the whole group to the new process. See [Who accepts](https://xenia-server.org/configuration/#who-accepts).

- **Upgrades no longer stall the old process:** while `xenia ctl upgrade` started the new process, the listening sockets it was handed turned blocking in the old one too (libuv clears the flag on what it passes to a child, and the flag is shared), so the old process's accept could wait for the next connection with everything else on its thread. It is patched to leave them alone.

- **Compression settings:** a top-level `compression: { types, minSize, levels: { gzip, br, zstd } }` sets which content types are compressed (`'text/*'` and `'+json'` forms allowed; the default list is documented), the smallest body (`'1KiB'`) and the levels for what is compressed per request; a route's `compress` takes the same object, over the top-level one. Static bodies and cached copies keep their higher levels. `xenia check` warns above gzip 6, br 6 and zstd 12. See [Compression](https://xenia-server.org/configuration/#compression).

### Upgrading

- **New key and counters.** File routes in `GET /snapshot` have `sendfile`, and `/stats` and the metrics count `sendfile_bytes` and `sendfile_cold`. A script that reads them should expect the new keys.
- **Kernel TLS is on by default.** On Linux with the `tls` module loaded (`modprobe tls`) and on FreeBSD 15 (14 with `kern.ipc.tls.enable=1`), an HTTP/1.x connection that is sent a file by `sendfile` sends through the kernel from then on; `tls.kernel: false` keeps the old way. Without the module nothing changes. `GET /snapshot`'s `tls` has `kernel`, `GET /status` has `tls` (`null` without TLS), and `/stats` and the metrics count `tls_kernel_connections`, `tls_kernel_user_space` and `tls_kernel_closed`.
- **Precompressed copies follow the client's `q` values.** A file route with `precompressed: true` used to serve `name.br` to any client that took br, and `name.gz` otherwise. Now a client that weighs gzip above br (`gzip;q=1, br;q=0.5`) gets `name.gz`, and a client that takes zstd gets `name.zst` once there is one beside `name`. For equal weights, as browsers send them, br still comes before gzip.
- **New key.** Routes in `GET /snapshot` have `compression`, with the `types`, `minSize` and `levels` that apply to them. A script that reads routes should expect it.
- **Listening sockets are bound with `SO_REUSEPORT`** (`SO_REUSEPORT_LB` on FreeBSD), so that a reload can turn `server.acceptInWorkers` on; who accepts does not change unless it is. xenia still checks first that the address is free, so a second server at a taken address fails to start as before. `GET /snapshot`'s `server` has `acceptInWorkers`, and each listener in `GET /status` has `accept` (`"workers"` or `"control"`).
- **With `acceptInWorkers: true` after `xenia ctl upgrade` from 1.9 or before,** the listeners the new process takes over have no group, so control keeps accepting on them, and the log says so, until the next restart.
- **Going back to 1.9 or before with `xenia ctl upgrade`** from a process whose workers accept: the older binary takes only the first socket of each group, and connections the kernel puts on the others wait there and are reset when the old process exits. Restart into the older version instead, or turn `acceptInWorkers` off and restart first.

## 1.9.0 (not published: in 1.12.0)

Certificates that run themselves.

- **RSA and ECDSA for one host:** `tls.certificates` may name a host in two certificates when one has an RSA key and the other an ECDSA key. Each client gets the one it can take, ECDSA when it takes both, so older clients keep working beside a modern certificate. The two must name the same hosts and ask for client certificates alike. See [RSA and ECDSA](https://xenia-server.org/configuration/#tls).
- **TLS-ALPN-01:** ACME proves a name on port 443 too (RFC 8737), so a site with port 80 closed still gets its certificates. `tls.acme.challenges` names the challenges xenia answers, in the order it takes them: `['http-01', 'tls-alpn-01']` by default, so HTTP-01 stays first where the CA offers both, and after a failure the next try starts with the next one. During a validation, a client that offers only `acme-tls/1` for that name gets a certificate made for it and the connection closes after the handshake; HTTP/3 never answers it. `/status` shows which challenge proved each name last. See [ACME](https://xenia-server.org/configuration/#acme).
- **DNS-01 and wildcard certificates:** with `tls.acme.dns`, ACME proves names by a TXT record that xenia adds to your zone by an RFC 2136 update, signed with a TSIG key (HMAC-SHA256 or -SHA512, its secret from `env()`), and deletes once the CA has looked, whether it passed or not. Wildcard hosts get certificates now, ordered together with their apex when it is a host too. Updates go over TCP to the server you name; the zone comes from its SOA unless `zone` says, and `wait` gives slow secondaries time. Any server that takes signed updates will do: BIND, Knot, PowerDNS. See [DNS-01 and wildcards](https://xenia-server.org/configuration/#dns-01-and-wildcards).
- **On-demand certificates:** with `tls.acme.onDemand`, a name no route lists gets its certificate during its first handshake, which waits up to 30 seconds while xenia orders it, on TCP and HTTP/3 alike. `allow` lists names and `*.` patterns ordered at once; for others, `ask` is a URL xenia asks `?domain=NAME`, and a 200 says yes. One of the two is required. A yes is remembered for an hour, a no or a failed order for 5 minutes; `max` (1000) bounds the certificates held and `perMinute` (10) the orders. They are kept apart in the state directory and served at once after a restart, and renewal stops for names no client asked for in 30 days. `/status` and `xenia top` count what waits, what was issued, what was refused and asks that went unanswered. See [On-demand certificates](https://xenia-server.org/configuration/#on-demand-certificates).

### Upgrading

- **Two certificates for one host** were refused; an RSA and an ECDSA one are taken now. Two with the same kind of key are refused as before, and a third for a name, a pair that names different hosts or asks for client certificates differently are refused with messages of their own.
- **ACME may answer TLS-ALPN-01.** Where the CA offers only that challenge, a name that failed before gets its certificate now; `challenges: ['http-01']` keeps the old behavior. A connection that offers only `acme-tls/1` for a name being validated is no longer refused: it gets the validation's certificate and is closed.
- **New keys.** `tls.acme` in `GET /snapshot` has `challenges`, `dns` and `onDemand` (`null` without), `GET /status`'s `acme` has `on_demand` (`null` without), and each of its names a `challenge` (`null` until one proves it); `xenia top --json` has `on_demand`. A script that reads them should expect the new keys.
- **A wildcard host under `tls.acme`** was left out without a word; `xenia check` now warns that it gets no certificate unless `tls.acme.dns` is set, and the log says so at each start and reload. The config is still taken. With `dns`, it is ordered, and `tls.acme`'s `names` in `GET /snapshot` lists it with its apex.
- **Messages about `tls.acme.challenges`** name `'dns-01'` among the challenges: a script that matched the old wording should match the new.

## 1.8.0 (not published: in 1.12.0)

Routing and upstreams: routes that pick requests by more than their path, and upstreams that hold on to their clients.

- **Route conditions:** a route's `when` takes only requests with a header field, a query parameter or a cookie of some value (or there, or not), or from some clients' addresses: `when: { header: { 'X-Canary': '1' } }` beside the route without one sends whoever asks to a canary. On a path, the routes that name the request's method come before those for any, and the first in the config whose conditions hold takes it; a route after one without conditions that takes the same methods is refused, as it would never be reached. Answers on such a path vary on the fields tested (`Vary`), and xenia's cache keeps each route with conditions apart. `method` takes a list too (`['GET', 'POST']`). See [Conditions](https://xenia-server.org/configuration/#conditions).
- **Path patterns:** a route's `pattern`, `/users/:id/posts/*rest`, matches paths of that shape, `:name` taking one segment and `*name` the rest, and a proxy route's `rewrite` or a redirect's target takes the parts: `rewrite: '/v2/users/{id}/{rest}'`. An exact path comes first, then the first pattern in the config that matches, then the longest prefix. No regular expressions: patterns are matched segment by segment, and a request only tries those that start as it does. See [Patterns](https://xenia-server.org/configuration/#patterns).
- **Affinity:** a group's `affinity` keeps each client on one server: by its address (`'client'`), the path and query (`'uri'`), a request field (`{ header }`), the app's cookie (`{ cookie }`), or a cookie xenia sets itself (`{ setCookie }`), which names the server by a hash, never its address. Servers are ranked by a hash of the key and their address (rendezvous hashing, with weights), so every worker, restart and host agrees, and a server that comes or goes moves only its own clients. A request without the key is balanced. Counters `affinity_hits` and `affinity_fallbacks`. See [Affinity](https://xenia-server.org/configuration/#affinity).
- **Slow start:** with a group's `slowStart`, a server that comes back (healthy again, its time set aside over, or undrained) takes 10% of its share at first, and all of it after that many seconds. `/upstreams` and `xenia top` show the share. See [Slow start](https://xenia-server.org/configuration/#slow-start).
- **Mirroring:** a proxy route's `mirror: 'shadow'` sends a copy of its requests to another group, whose answers are dropped; `{ upstream, percent, maxBody }` copies a share of them, with bodies up to `maxBody` (1 MiB by default), copied as they go to the route's own group, which never waits. A copy never retries and never touches the client's answer. Requests the cache answers, WebSockets and gRPC are not copied. Counters `mirrors`, `mirror_failures` and `mirrors_skipped_body`, `_budget` and `_busy`. See [Mirroring](https://xenia-server.org/configuration/#mirroring).
- **SRV records:** a server `srv:_http._tcp.app.internal` (or `{ srv: '_http._tcp.app.internal' }`) stands for the targets of that name's SRV records, each address with its record's port. The lowest priority's targets are the group's servers and every higher priority's its backups; the records' weights, scaled within each priority to 1–100, are the servers'. The targets' addresses come from the answer's additional section, else from queries of their own, and the lowest TTL says when it is looked up again. Drains take the SRV name, and `/snapshot` shows each address's record. See [SRV records](https://xenia-server.org/configuration/#srv-records).

### Upgrading

- **New keys.** Each route in `GET /snapshot` has `when` (`null` without conditions), and each in `GET /stats` and `xenia top --json` a `when` true or false. A script that reads them should expect the new keys.
- **A route's `method` may be a list.** `xenia check`, `GET /snapshot`, `GET /stats` and the metrics show it joined: `GET,POST`.
- **A route for any method beside routes that name some** was refused on one path; it is taken now when either has conditions.
- **A route may match by `pattern`.** In `GET /snapshot`, `GET /stats` and `xenia top --json`, such a route has a `pattern` key where others have `path` or `prefix`.
- **New keys and counters.** Each group in `GET /snapshot` has `affinity` and `slowStart` (`null` without), each server in `GET /upstreams` and `xenia top --json` a `slow_start` share (`null` without), and `/stats` and the metrics count `affinity_hits` and `affinity_fallbacks`.
- **Proxy routes and fallbacks in `GET /snapshot` have `mirror`** (`null` without), and `/stats` and the metrics count `mirrors`, `mirror_failures`, `mirrors_skipped_body`, `mirrors_skipped_budget` and `mirrors_skipped_busy`.
- **A route without `path` or `prefix`** is refused with `missing "path", "prefix" or "pattern"`, and one with more than one with `has more than one of "path", "prefix" and "pattern"`: a script that matched the old wording should match the new.
- **An upstream server may be an SRV name,** `srv:...`. In `GET /snapshot`, such a name's entry in `names` has `records`, and its `addresses` have ports. Messages that list the forms a server takes name `srv:name` among them now: a server object without `address` is refused with `missing "address" or "srv"`, a server of no form with `is neither an IP:port address, a host:port nor an srv:name`, and `POST /drain` and `/undrain` say so too. A script that matched the old wording should match the new.

## 1.7.0 (not published: in 1.12.0)

HTTP/3 faster, and the follow-ups 1.6 left.

- **HTTP/3 with fewer system calls:** on Linux a connection's packets go out up to 64 KB at a time in one call, which the kernel cuts into datagrams (GSO); where the system refuses GSO, and on FreeBSD, a burst goes out with `sendmmsg`. On Linux and FreeBSD up to 32 datagrams come in at a call (`recvmmsg`). Bursts are paced as QUIC's congestion control asks, and datagrams handed from one worker to another keep their order. Measured on Linux at a network's MTU (1500), a 64 KiB file over HTTP/3 went from 30k to 87k requests/s on 12 workers, as fast as nginx with its `quic_gso`. Each UDP socket asks for 4 MiB of buffers each way, and the log says so when the system gives less. See [HTTP/3](https://xenia-server.org/configuration/#http3).
- **WebSockets over HTTP/3** (RFC 9220): xenia's HTTP/3 `SETTINGS` say it takes extended `CONNECT`, and a WebSocket on a stream of the QUIC connection goes through a proxy route as over HTTP/2, to the upstream as an HTTP/1.1 upgrade. A client's reset of its stream ends the tunnel both ways; an upstream that fails resets the stream with `H3_CONNECT_ERROR`. While a tunnel is open, PINGs keep a quiet connection from QUIC's idle timeout, so it lasts until `tunnelIdleTimeout`. See [WebSockets](https://xenia-server.org/configuration/#websockets).
- **0-RTT (early data), opt in:** `tls.earlyData: true` lets a client resuming a session send its first requests with its handshake, a round trip sooner, over TCP (HTTP/1.1 and HTTP/2) and QUIC (HTTP/3). Early data can be replayed, so only `GET` and `HEAD` without a body are answered from it; anything else gets `425 Too Early`, which clients send again once the handshake is done (RFC 8470). Proxied requests that came early carry `Early-Data: 1`. Off by default, and never where client certificates are asked for. Counters `tls_early`, `tls_early_rejected`, `h3_0rtt` and `status_425`; access log lines say `"early": true`. h3spec's 0-RTT cases and the interop runner's `zerortt` run now. See [Early data](https://xenia-server.org/configuration/#early-data-0-rtt).
- **Counters of datagrams:** `h3_datagrams_in` and `h3_recvs`, `h3_datagrams_out` and `h3_sends`, so how many datagrams each system call carries shows, and `h3_send_dropped` for those the system had no room for.

### Upgrading

- **New keys.** `GET /stats` and `GET /metrics` have the new `h3_*` counters, and `tls_early`, `tls_early_rejected` and `status_425`. `GET /snapshot`'s `tls` has `earlyData`. JSON access log lines of early requests have `"early": true`. A script that reads them should expect the new keys.
- **`425` is a status `errorPages` takes,** for early requests turned away.
- **WebSockets may come over HTTP/3** on listeners with `http3`, from browsers that do it: upstreams see the same HTTP/1.1 upgrade as from HTTP/2, and the access log's protocol is `HTTP/3.0`.

## 1.6.0 (not published: in 1.12.0)

HTTP/3 and ECH, with the keys they share.

- **Session ticket keys of your own:** `tls.ticketKeys` names a file of keys, one a line, which `xenia ticket-keygen` makes: the first seals tickets, up to three more open older ones. The same file on every host behind a name lets a client resume on any of them; rotate by putting a new key first and reloading. See [Session tickets](https://xenia-server.org/configuration/#session-tickets).
- **Tickets outlive a restart** with `--state-dir`: xenia keeps its own keys in `tls/ticket.keys` there and takes them up again, so clients resume after a restart or an upgrade as after a reload.
- **ECH (Encrypted Client Hello):** `tls.ech` takes key files, which `xenia ech-keygen` makes (or OpenSSL 4's `openssl ech`), so that clients that find the key in DNS hide the name they ask for behind one public name. The first file's configs are sent to clients whose config is gone; each public name needs a certificate, from a file or from `acme`. Access log lines say `"ech": true`, and `tls_ech` counts the handshakes. See [ECH](https://xenia-server.org/configuration/#ech).
- **HTTP/3:** a TLS listener's `http3: true` serves HTTP/3 over QUIC on UDP at its address, with [ngtcp2](https://github.com/ngtcp2/ngtcp2) and [nghttp3](https://github.com/ngtcp2/nghttp3), now in the binary. Requests over it are answered as over HTTP/2: routes, files, upstreams, uploads, trailers, `103 Early Hints`, pages and the access log (`HTTP/3.0`). Answers over TLS on such a listener carry `Alt-Svc`, so browsers move to it. A drain sends `GOAWAY` and lets the requests open finish, as does a reload that drops a listener's `http3`; `xenia ctl upgrade` keeps HTTP/3 connections as it keeps TCP ones, and systemd's socket activation hands over UDP sockets too (`ListenDatagram=` in `xenia.socket`). QUIC v1 and v2 (RFC 9369): a client that starts in v1 and says it speaks v2 goes on in v2. On Linux and FreeBSD each worker has a socket of its own; the connection IDs xenia hands out bring a client that moves back to its connection's worker. Under load, new clients get a Retry first, and a token once they are in that spares them the next one; tokens and Stateless Resets are sealed with the session ticket keys, so they hold across restarts and, with `tls.ticketKeys`, across hosts. `maxConnections` and `maxConnectionsPerClient` count QUIC connections too. See [HTTP/3](https://xenia-server.org/configuration/#http3).

### Upgrading

- **New keys.** Each listener in `GET /snapshot`'s `listen` and `GET /status`'s `listeners` has `http3`. `GET /stats` has the `h3_*` counters and `connection_states.http3`, `GET /metrics` `xenia_http3_connections` and the counters, and `xenia top --json` `connections.http3`. `GET /snapshot`'s `tls` has `ticketKeys`: where the keys come from (`file`, `state` or `memory`), the file, and the keys' ids, `null` with `sessionTickets: false`; and `ech`, its configs, `null` without it. `GET /stats` has `tls_ech`, and `GET /metrics` `xenia_tls_ech_total`; JSON access log lines of requests on connections that used ECH have `"ech": true` after `"tls"`. A script or log pipeline that reads them should expect the new keys.
- **With `--state-dir`, xenia writes `tls/ticket.keys` there** (mode 0600, replaced daily). Back it up with the rest of the directory, or not: without it, clients just make full handshakes once.
- **`Alt-Svc` on listeners with `http3`:** answers over TLS there carry `alt-svc: h3=":port"; ma=86400`, replacing an upstream's own. Clients that see it try HTTP/3 over UDP: open the port in the firewall before turning `http3` on, or they fall back to TCP after a wait. The `xenia top` view's connection line says how many are on HTTP/3.

## 1.5.0 (not published: in 1.12.0)

PHP and gRPC: the setups xenia could not front before.

- **PHP over FastCGI:** a file route's `php` runs its `.php` files on PHP-FPM, over a Unix socket or TCP, and serves the rest of its folder from the disk: a script the path names runs, with the rest of the path as `PATH_INFO`; a directory's `index.php` runs; any other file is served as it is; what has no file runs the front script, `index.php` by default, as WordPress's permalinks and Laravel's routes need. A `.php` file is never sent as it is. Scripts get the CGI variables PHP-FPM expects; what a FastCGI server sends as `STDERR` goes to the log. See [PHP](https://xenia-server.org/configuration/#php), and the [WordPress](https://xenia-server.org/recipes/#wordpress-on-php-fpm) and [Laravel](https://xenia-server.org/recipes/#laravel-on-php-fpm) recipes.
- **FastCGI groups:** an upstream group's `protocol: 'fastcgi'` speaks FastCGI, a connection for each request unless `keepalive` is set (an idle one holds a PHP-FPM worker); its health check asks `FCGI_GET_VALUES`, which runs no script. `protocol` is also `'http1'` or `'http2'`, as `http2` says.
- **103 Early Hints** from upstreams, HTTP/1.1 and HTTP/2, go on to HTTP/1.1 and HTTP/2 clients before the response, up to four each, so a browser can fetch what a page's `Link` fields name while the app works on it. They were dropped before. See [Early Hints](https://xenia-server.org/configuration/#upstreams-and-proxying).
- **Trailers** go on both ways, from chunked HTTP/1.1 bodies and HTTP/2's last `HEADERS` to either: the fields a trailer may carry, at most 8 KiB. `TE: trailers` goes upstream as `te: trailers`. A response with trailers is never cached. See [Trailers](https://xenia-server.org/configuration/#upstreams-and-proxying).
- **Full duplex with HTTP/2 upstreams:** for an HTTP/2 client, a response that comes before the request body is through no longer ends the upload; both go on, as streaming RPCs need, idle for `tunnelIdleTimeout` at most from the response head on.
- **gRPC:** an HTTP/2 call with `content-type: application/grpc` goes through a route to an `http2` group with its messages, its metadata and its status: unary calls, server, client and bidirectional streams, trailers both ways. Its `grpc-timeout` is its deadline, and goes upstream less the time spent in xenia; past it the call ends with `DEADLINE_EXCEEDED`. What xenia answers itself is a gRPC status in `HEADERS` alone, not an error page: no route is `UNIMPLEMENTED`, an upstream down `UNAVAILABLE`, too large `RESOURCE_EXHAUSTED`, a refused client `PERMISSION_DENIED` or `UNAUTHENTICATED`. An upstream's reset reaches the client with its code. Compression and the cache leave gRPC alone. Tested with grpc-go's interop client and server, over h2c and TLS. See [gRPC](https://xenia-server.org/configuration/#grpc), and the [recipe](https://xenia-server.org/recipes/#grpc-services).
- **The access log's `grpc_status`:** JSON lines of gRPC calls have the call's status, from the upstream's trailers or xenia's own answer.

### Upgrading

- **New keys.** `GET /snapshot` has each group's `protocol` and each file route's `php`. A script that reads it should expect them.
- **`healthCheck.path`** is still required of HTTP groups; a FastCGI group's check has none.
- **An upstream's `103 Early Hints` reach clients now,** before the response, where they were dropped. HTTP/1.1 and HTTP/2 clients must take a `1xx` before the response, and browsers and common clients do; a client of your own that reads one response per request as the first status line it sees should skip `1xx` heads, or the upstream should stop sending them.
- **Trailers reach the other side now,** where they were dropped: an upstream's in the last chunk to HTTP/1.1 clients (when the response goes chunked) and in `HEADERS` to HTTP/2 ones; a client's to the upstream. `Trailer` and `te: trailers` go on too. A client or upstream that took the empty last chunk for granted should read trailer lines, as RFC 9112 has every chunked reader do.
- **HTTP/2 to HTTP/2, an early response no longer drops the rest of the request body:** it goes on (full duplex), and from the response head on the exchange is limited by the group's `tunnelIdleTimeout` rather than `responseTimeout` and the upload rate. A long stream counts against `maxRequestBody`.
- **gRPC calls get gRPC statuses from xenia, not error pages.** An HTTP/2 request with `content-type: application/grpc` that xenia answers itself, with no route, a group down, a body too large or a client refused, gets `200` with `grpc-status` and `grpc-message` and no body, as gRPC clients expect; `errorPages` and default pages don't apply to it. A gRPC call no route takes is `UNIMPLEMENTED` (12) whether or not it has a body, where it got `413`. Responses to gRPC calls are never compressed on the fly.
- **JSON access log lines of gRPC calls have `grpc_status`** after `cache`. Combined lines and other JSON lines are as they were; a log pipeline that reads them should expect the new key.

## 1.4.0 (not published: in 1.12.0)

Bot Spotter: the requests that probe a site for secrets, repositories, backups, source, admin panels and known exploits, and what each one got.

- **Probes and their outcomes:** 44 built-in rules in nine categories (`secrets`, `vcs`, `backups`, `source`, `admin`, `exploits`, `fingerprint`, `traversal`, `methods`) recognize probes, on the decoded path, without case, in about 100 ns. Where its response ends, xenia decides what each one got from how it answered, not from the status alone: `exposed` (the bytes of the file asked for, or a listing), `possible` (an upstream's `2xx`, a file there that sent nothing), `errored`, `canned` (the config's own answer), `missed` or `refused`. A route that names the path exactly, `/.well-known/` and a route with `probes: false` are no probes. It only observes. See [Bot Spotter](https://xenia-server.org/probes/).
- **`xenia probes`:** the report of the last 24 hours (or `--since`): what was exposed, what to look at, counts by outcome and category, the top targets and sources, and with `--events` the events. It exits 3 when something was exposed, for cron.
- **`GET /probes`** on the admin interface: counts by the minute for an hour and by the hour for 48, the recent events (`server.probes.events`, 4096 by default), and each hour's top sources and targets and distinct sources; `xenia ctl probes`.
- **The warning `probe_exposed`:** `degraded` for 24 hours after an exposure, or until `xenia ctl probes ack`.
- **Everywhere else:** `GET /stats` and `/metrics` count probes by category and outcome, and exposures by rule; JSON access log lines of probes say which rule and what it got; `xenia top` has a Probes view (key `6`).
- **Configuration:** `server.probes: false` turns it off; `{ events, ignore }` sets how many events are kept and which rules and categories never count. A route's `probes: false` leaves out what it answers, as for the proxy in front of a real WordPress site.

### Upgrading

- **Bot Spotter is on by default.** A config without `server.probes` gets it; `probes: false` there turns it off, and a route's `probes: false` leaves out what that route answers. It never changes a response, and it costs a request about 100 ns when nothing matches. Each worker keeps a 256 KiB ring for probes' records, and control about 4 MB once probes come.
- **New keys and series.** `GET /stats` has `probes` per worker and in the total, and the `probe_events_dropped` counter; `GET /snapshot` has `server.probes` and each route's `probes`; JSON access log lines of probes have `probe` after `cache` (Combined lines and other JSON lines are as they were); `GET /metrics` has `xenia_probes_total`, `xenia_probe_exposures_total` and `xenia_probe_events_dropped_total`; `xenia top --json` has `probes`. A script or log pipeline that reads them should expect the new keys.
- **A new warning rule, `probe_exposed`** (`degraded`), in `GET /status`, `xenia_warnings` and `xenia top`'s exit status 3. A monitor that pages on any `degraded` pages on an exposure too, which is meant; `xenia ctl probes ack` clears it.
- **The admin interface has `GET /probes` and `POST /probes/ack`;** the status socket answers both with `404`.

## 1.3.0 (not published: in 1.12.0)

Upstreams that survive trouble: what keeps an app reachable when a server is slow or failing, and what lets an upgrade drop nothing.

- **Upgrades that drop nothing:** `xenia ctl upgrade` (`POST /upgrade`) starts the binary again on the same sockets, the command line's, the config's, and the admin, status and metrics ones, so ports below 1024 need no root and socket files keep their place. Once the new process serves, the old one drains and exits; if it fails to start, say on a config that no longer compiles, the old one serves on and the command says why. Under systemd the new process takes over as the service's main one (the unit gains `NotifyAccess=all`). The Debian and Fedora packages upgrade this way; FreeBSD, Homebrew and the image restart as before. Sockets from systemd's socket activation (`LISTEN_FDS`) are taken too, and the packages ship an optional `xenia.socket` that holds port 80 through restarts. See [Upgrades](https://xenia-server.org/running/#upgrades).
- **Retries:** a group's `retries: { tries, on, budget }` sends a request that failed on to another of its servers, before any of the answer reached the client: after a timeout, the server's `502`, `503` or `504`, or no proper answer at all, as `on` says. Only idempotent methods go again, a body only when read whole by `buffer.request` (or kept by an HTTP/2 upstream's stream, up to 64 KiB). Each worker keeps retries within `budget` percent of a group's requests over 10 s (20 by default, 3 at least), so a group failing everywhere is not hit twice as hard. The access log has `tries`; `/upstreams` and `xenia_upstream_retries_total` count them by server and reason, and `/stats` has `retry_budget_spent`. Off unless a config sets it. See [Retries](https://xenia-server.org/configuration/#upstreams-and-proxying).
- **A body limit per route:** a proxy route's `maxRequestBody` replaces `server.maxRequestBody` for it, higher or lower, so one upload endpoint can take more than the rest; `0` takes no body. File routes' fallbacks take it too.
- **Buffering in memory:** a proxy route's `buffer: { response, request }`, up to 64 MiB each. `response` holds what a slow client has yet to take, so the upstream's connection goes back to the pool as soon as it has answered (and an HTTP/2 upstream's stream window keeps opening); `request` reads a body whole before connecting, so a slow upload holds no upstream connection. Each worker's buffers hold 64 MiB in all; what does not fit streams as before, counted as `buffer_full`. Off unless a route sets it. See [Buffering](https://xenia-server.org/configuration/#upstreams-and-proxying).
- **Passive health:** a group's `passiveHealth: { failures: 3, window: 10 }` sets a server aside for `downTime`, for every worker, once that many requests to it fail within the window: failed connects and handshakes, timeouts, malformed answers, and the server's own `502`, `503` and `504`, but not `500`. The workers count into shared cells, so a struggling server is out after a few failures, not a few per worker. Off unless a config sets it. See [Passive health](https://xenia-server.org/configuration/#balancing-and-health-checks).
- **Weights and backup servers:** a server given as `{ address, weight, backup }` takes its weight's share of the requests (1–100, default 1), spread evenly by both `round-robin` and `least-connections`, which compares requests in flight for each unit of weight. A `backup: true` server takes requests only while no other server of the group is up, and right away in place of one that refuses a connect. Plain strings are as before. See [Weights and backups](https://xenia-server.org/configuration/#balancing-and-health-checks), and the new [canary recipe](https://xenia-server.org/recipes/#a-canary).

### Upgrading

- **Upstream servers in `GET /snapshot` and `GET /upstreams` have `weight` and `backup`,** `1` and `false` unless the config gives them, and `xenia top --json`'s servers have `backup`. A script that reads them should expect the new keys.
- **`GET /snapshot`'s proxy routes and fallbacks have `maxRequestBody` and `buffer`,** `null` without them; `GET /stats` has `buffered_bytes` per worker and in the total, and the `buffer_full` counter; `GET /metrics` has `xenia_buffered_bytes` and `xenia_buffer_full_total`. A script that reads them should expect the new keys.
- **`GET /snapshot`'s upstream groups have `passiveHealth`, and `GET /upstreams`'s servers `passive`,** both `null` without it; `GET /metrics` has `xenia_upstream_passively_down` for groups with it. `xenia top` shows a server it sets aside as `down`.
- **`contrib/systemd/xenia.service` has `NotifyAccess=all`,** for `xenia ctl upgrade`. A unit of your own needs the line added, or systemd stops the service when the old process exits after an upgrade. The packages' unit has it, and their first upgrade to 1.3 restarts the server as before, since the old one has no `xenia ctl upgrade` to take. The admin interface has `POST /upgrade`.
- **JSON access log lines have `tries`** after `retried`, the upstream servers a request went to (`0` for one that did not go upstream), and `retried` is also true for a request `retries` sent on. **`GET /snapshot`'s upstream groups have `retries`,** `null` without it, `GET /upstreams`'s servers `retried`, `GET /stats` the `retry_budget_spent` counter, and `GET /metrics` `xenia_upstream_retries_total` and `xenia_retry_budget_spent_total`. A script or log pipeline that reads them should expect the new keys.

## 1.2.0 (not published: in 1.12.0)

The app front: what an app or a site moving from nginx or Caddy misses first.

- **Post-quantum key exchange:** X25519MLKEM768, the hybrid of X25519 and ML-KEM that Chrome, Firefox and Safari offer, goes first over TLS 1.3, to clients and to upstreams alike. A peer without it gets X25519 or the curve it offers, as before.
- **Environment variables in configs:** `import { env } from 'xenia'`, then `env('NAME')` or `env('NAME', 'fallback')`. An unset variable without a fallback is an error that names it. `xenia check` and `GET /snapshot` (`server.env`) list the names a config read, never their values. See [Configuration](https://xenia-server.org/configuration/).
- **ACME External Account Binding** for the CAs that require it (ZeroSSL, Google Trust Services, Sectigo): `tls.acme.eab: { kid, hmacKey }`, the key best read with `env()`. See [ACME](https://xenia-server.org/configuration/#acme).
- **Header fields on proxy routes:** `headers` sets fields on the responses a proxy route forwards, from the upstream or the cache, and `null` leaves the upstream's out (`server: null`); `upstreamHeaders` does the same to the requests it sends, `host` included (`:authority` over HTTP/2). xenia's own fields stay its own. See [Header fields on proxy routes](https://xenia-server.org/configuration/#header-fields-on-proxy-routes).
- **Redirect routes:** `{ prefix: '/old/', redirect: '/new/' }` sends `/old/a?b` to `/new/a?b` with `308`, or the `status` given (301, 302, 303, 307); `keepQuery: false` drops the query. `www.` to the apex is one route: `{ host: 'www.example.com', prefix: '/', redirect: 'https://example.com' }`. See [Redirects](https://xenia-server.org/configuration/#redirects).
- **Files, then the app:** a file route's `fallback: { proxy: 'app' }` sends what it has no file for to the app, as `try_files $uri $uri/ @app` does, and with it every method but `GET` and `HEAD` and any request with a body. The fallback takes a proxy route's `headers`, `upstreamHeaders`, `rewrite`, cache and `errorPages`. See [Fallbacks](https://xenia-server.org/configuration/#fallbacks), and the new [recipe](https://xenia-server.org/recipes/#a-web-app-behind-its-public-folder) for Rails, Laravel, Django or Phoenix.
- **Access by address:** a route's `allow: ['10.0.0.0/8', '2001:db8::/32']` takes only those clients, and `deny` never takes its own; any other gets `403`, before a limit counts it. The client is the one `trustedProxies` make out. See [Access control](https://xenia-server.org/configuration/#access-control).
- **Passwords:** a route's `basicAuth: { file: 'admin.htpasswd', realm: 'Staff' }` asks for a user's name and password from an htpasswd file of bcrypt hashes (`htpasswd -B`), with a `401` without them. Passwords are checked on the threadpool, one at a time per worker, and one that passed is remembered for five minutes. bcrypt is Openwall's crypt_blowfish, now in `THIRD_PARTY_LICENSES`. See [Passwords](https://xenia-server.org/configuration/#passwords).
- **Upstreams on Unix sockets:** `servers: ['unix:/run/app.sock']`, beside addresses and names, each socket a server with its own pool, down marks and health checks. See [Upstreams on Unix sockets](https://xenia-server.org/configuration/#upstreams-on-unix-sockets).
- **Listeners on Unix sockets:** `--listen unix:/run/xenia/web.sock`, and `server.listen: ['unix:…']` or `{ address: 'unix:…', mode: 0o666 }`, for a proxy in front on the same host. The socket is made as the user xenia serves as, mode 0660 by default, and removed when its listener goes. Its clients have no address unless `trustedProxies` has `'unix'`, which trusts every socket peer's `X-Forwarded-For`. See [Listeners on Unix sockets](https://xenia-server.org/configuration/#listeners-on-unix-sockets).
- **Behind a proxy that terminates TLS:** a trusted proxy's `X-Forwarded-Proto: https` makes a plain request count as https: no `tls.redirect` loop, `tls.hsts` on its responses, and `https` upstream. See [Behind a proxy that terminates TLS](https://xenia-server.org/configuration/#behind-a-proxy-that-terminates-tls).
- **PROXY protocol to upstreams:** a group's `proxyProtocol: 1` or `2` begins each connection with a header naming the client, health checks included (as `LOCAL`), and reuses an idle connection only for the client it named. Not with `http2`. See [PROXY protocol to upstreams](https://xenia-server.org/configuration/#proxy-protocol-to-upstreams).
- **PROXY protocol on listeners:** `{ address: '0.0.0.0:443', tls: true, proxyProtocol: true }` takes the header a load balancer that passes TCP through sends first (versions 1 and 2), from trusted proxies only, and serves the connection as the client's it names: for limits, `allow` and `deny`, `X-Forwarded-For` and the access log. See [PROXY protocol](https://xenia-server.org/configuration/#proxy-protocol).
- **Combined access logs:** `--access-log-format combined` writes Apache's and nginx's Combined lines, for GoAccess and fail2ban: the client's address, the user, the time in UTC, the request line, the status (`499` for a client that left before any answer), the body's size, Referer and User-Agent, escaped so each line is printable ASCII. JSON stays the default. See [Combined lines](https://xenia-server.org/running/#combined-lines).
- **Routes without access log lines:** a route's `accessLog: false` leaves out the requests it serves, such as health checks; its `401`, `403` and `429` keep their lines, and metrics count everything. See [Routes without lines](https://xenia-server.org/running/#routes-without-lines).
- **The access log names the user** a `basicAuth` route let in: JSON lines have `user`, `null` without one.

### Upgrading

- **TLS 1.3 handshakes carry an ML-KEM key share,** about 1.2 KB more in each ClientHello xenia sends upstream and in its replies to clients that offer one. A middlebox that drops large ClientHellos (rare today, since browsers send them) would need the upstream group's traffic let through.
- **A reload compiles in the environment xenia started with,** which matters only to configs that use `env()`: set the variables where xenia runs (`Environment=` in a systemd unit, `-e` for a container), not in a shell. `xenia check` reads its own shell's.
- **`GET /snapshot`'s `server` has `env`,** the list of names, empty without `env()`. A script that reads it should expect the new key. Its proxy routes have `headers` and `upstreamHeaders` (a field left out has `"value": null`), and redirect routes `redirect`, `status` and `keepQuery`. File routes have `fallback`, `null` without one; `GET /stats` lists a fallback as a route of its own, at `routes[i].fallback`. Every route has `allow` and `deny`, lists of CIDR blocks, empty without them, and `basicAuth`, `null` without one.
- **An upstream server's `address` may be a socket,** `"unix:/run/app.sock"`, in `GET /upstreams` and `GET /snapshot`, and so may the access log's `upstream`; a script that reads them as `IP:port` should expect it. A server entry may now be as long as a `host:port` with the longest name, 259 bytes, where 64 was the limit.
- **A trusted proxy's `X-Forwarded-Proto: https` now counts.** Behind one, with `tls.redirect`, such a request was redirected to https (to itself, through the proxy); it is now served, with `tls.hsts` and `X-Forwarded-Proto: https` upstream. Requests from untrusted peers are as before.
- **`GET /snapshot`'s `server.listen`** entries for sockets have `mode` (`"0660"`), and every entry `proxyProtocol`; `trustedProxies` may hold `"unix"`. `GET /stats` and `/metrics` count `proxy_headers_refused`, and each upstream group in `/snapshot` has `proxyProtocol` (`null` without it).
- **JSON access log lines have `user`,** after `aborted` (and `cache`), `null` but on `basicAuth` routes. A reader that expects a fixed list of fields should take the new one; JSON lines only gain fields.
- **`GET /status`'s `access_log` has `format`,** `"json"` or `"combined"`; `GET /snapshot`'s routes have `accessLog`, `true` unless turned off.
- **`errorPages` takes `401`,** refused until now, since the server answers with it itself for `basicAuth`.
- **A proxy route's `headers`,** refused until now, is taken. A static route that sent a redirect with `status: 301, headers: { location: … }` still works; a `redirect` route does the same and keeps the path after a prefix.

## 1.1.0 (not published: in 1.12.0)

TLS on AWS-LC: many times as many handshakes, large responses over TLS about three times as fast, and nothing to change.

- **AWS-LC in place of Mbed TLS** for TLS and its cryptography. The same TLS 1.2 and 1.3, suites and groups; the same certificate, key, CA and CRL forms, accepted or refused as 0.21 did (`tests/compat/tls` holds every one); and the same texts: DNs in `x-client-cert-*` and `xenia check`, serials, key labels, and the sentences certificate failures are logged with.
- **Faster TLS.** Measured on macOS arm64 against 0.21's TLS (`tools/bench/compare.sh`): full handshakes 9.2 times as many per second (1,515 to 13,886), 64 KiB responses 2.9 times as many over TLS and 2.6 times over HTTP/2, files 2.8 times, small responses 12–15% more; plain HTTP as before.
- **Less memory per TLS connection:** an idle one holds about 25 KiB more than a plain one, where it held up to about 50 KiB.
- **Client certificates over TLS 1.3** are asked for with the list of acceptable CAs, as over TLS 1.2, so a browser offers only the certificates that count; and a client turned away sees why (`certificate_required`), not a decryption error.

### Upgrading

- **Nothing to change.** Every certificate, key, CA and CRL 0.21 took still loads and works, and what it refused is still refused.
- **The binary is larger,** all of it AWS-LC: 6.2 MB on Linux arm64 and 7.4 MB on x86_64, from 3.9 and 4.2 MB. The release archives are 3.2 and 3.4 MB.
- **Logs of failed handshakes** name AWS-LC's reasons ("no shared cipher", or the alert the peer sent) where they had Mbed TLS's ("SSL - ..."); certificate failures keep their sentences ("The certificate is not correctly signed by the trusted CA"). A log alert that matches Mbed TLS's words needs AWS-LC's.
- **`xenia --version`** names `AWS-LC 5.12.0` where it named Mbed TLS.
- **Building from source** takes a C++ compiler too, for AWS-LC; the binary still links no C++ runtime.

## 1.0.0

The promises begin: 0.21.0 with fixes only, still on Mbed TLS. From here, what [Compatibility](https://xenia-server.org/compatibility/) covers holds through 1.x: a config `xenia check` accepts keeps working, JSON and metrics only grow, and 0.21.0's forms of certificates and keys keep passing.

- **Fix: bulk TLS as fast as 0.20.0 again.** 0.21.0 listed AES-GCM before ChaCha20-Poly1305, so where xenia's order decides (TLS 1.2 to clients, and TLS 1.3 to upstreams) it took Mbed TLS's AES-GCM, the slower of the two on x86_64: transfers of 64 KiB over TLS fell 7 to 10%. ChaCha20-Poly1305 is first again on x86_64, as in 0.20.0, and on arm64 without the AES instructions. On arm64 with them, AES-GCM stays first, since there it is about twice as fast.
- **Fix: FreeBSD arm64 on a CPU without the AES instructions,** such as a Raspberry Pi 4, died with `SIGILL` at its first TLS handshake: Mbed TLS asked the CPU for them only on Linux. A patch makes it ask on FreeBSD too, and such a CPU gets ChaCha20-Poly1305 first.
- **Fix:** over HTTP/2, a proxied request whose upstream answered before the request body was in, and whose client then sent no more for the body timeout, stopped xenia reading the whole connection, so every later request on it hung. Only that stream's body is dropped now, untimed, and the connection reads on.

## 0.21.0

The release candidate: br on the fly, WebSockets over HTTP/2, the routes the server is busy with, and TLS as 1.x will keep it. From here to 1.0, nothing [Compatibility](https://xenia-server.org/compatibility/) covers changes.

The first release since 0.16.0. 0.17.0 to 0.20.0 were finished but never published: 0.17.0 to 0.19.0 because a build fault kept them from their Linux x86_64 release, and 0.20.0 so that it could ship with this one. Everything in them ships here, and their notes below apply when you upgrade from 0.16.0.

- **br on the fly,** beside zstd and gzip: from static and file routes, proxied responses and the cache, wherever gzip is made. The client's higher `q` wins; on a tie it gets zstd, then br, then gzip. A stream is made at quality 3 with a 64 KiB window, about 650 KiB each and at most 512 open at once (past that, a client gets the next coding it takes); static bodies at 11 (9 over 1 MiB), the cache's copies at 6. `/snapshot` has each static route's `brBytes`, and the counters `compressed_br`, `compress_br_in_bytes` and `compress_br_out_bytes`. Brotli 1.2.1 is in `THIRD_PARTY_LICENSES` and the SBOM. See [Compression](https://xenia-server.org/configuration/#compression).
- **WebSockets over HTTP/2** (RFC 8441): xenia's `SETTINGS` offer extended `CONNECT`, so a browser on an HTTP/2 connection opens a WebSocket as a stream on it, instead of a connection of its own. A proxy route forwards it to the upstream as an HTTP/1.1 upgrade, as it does any WebSocket, and the access log and the counters show it as the `GET` answered `200` the browser saw. See [WebSockets](https://xenia-server.org/configuration/#websockets).
- **The routes the server is busy with:** `/stats` has `routes`, in the config's order: each route's place, match and method, its requests in progress, and its requests and responses over the last minute, never by URL or client. `xenia top` shows them, the busiest first, in a fifth view (key 5), in `--once`'s report and in `--json`. See [xenia top](https://xenia-server.org/top/).
- **TLS as 1.x will keep it,** since 1.1 moves to another TLS library. Every certificate xenia reads has an EC P-256, P-384 or P-521 key, or RSA of 2048 bits or more, and `xenia check` says why it refuses one, naming the certificate. Every connection, to clients and to upstreams, offers TLS 1.3's AES-GCM and ChaCha20-Poly1305, TLS 1.2's ECDHE with those, and the groups X25519, P-256, P-384 and P-521. The forms of certificates, keys, CAs and CRLs that 0.21.0 accepts are kept as tests, which every later release must pass. See [Keys and suites](https://xenia-server.org/configuration/#keys-and-suites).
- **xenia beside nginx, Caddy and HAProxy:** a page with one run of the four through the same scenarios on one machine, where xenia leads and where it trails (large files most), with each server's config. See [Comparisons](https://xenia-server.org/comparisons/).
- **A new address:** the docs and the APT, dnf and FreeBSD pkg repositories are at [xenia-server.org](https://xenia-server.org), with the same paths.

### Upgrading

- **Clients that take br but not zstd get br.** Safari lists `gzip, deflate, br`, so where it got gzip on the fly, it now gets br, `content-encoding: br`, with an `etag` ending `-br"`. The cache keeps a br copy of an entry beside its others, from its first hit in that coding.
- **The binary is larger,** about 4.2 MB on Linux, 1.6 MB more than 0.16.0's: about 0.9 MB of it brotli's encoder and its dictionary, 0.4 MB zstd's compressor (0.20.0), and the rest what came in 0.17.0 to 0.21.0.
- **Certificates:** replace one whose key is brainpool, secp256k1, or RSA under 2048 bits before you upgrade: `xenia check` refuses it, and names it.
- **Peers:** clients and upstreams that offer only TLS 1.2's CBC, CCM, ARIA or Camellia suites, or only finite-field or X448 groups, no longer connect.
- **`GET /stats`, `/snapshot` and `/metrics`, and `xenia top --json`.** `/stats` has `routes`, each static route in `/snapshot` has `brBytes`, the counters have `compressed_br`, `compress_br_in_bytes` and `compress_br_out_bytes` (`/metrics` the same as `xenia_…_total`), and `xenia top --json` has `routes`. A script that reads them should expect the new keys.
- **The new address.** The docs and the package repositories moved to `https://xenia-server.org`, with the same paths. The old address redirects there for now, but not for good, so point your setup at the new one: `URIs: https://xenia-server.org/apt` in `/etc/apt/sources.list.d/xenia.sources`, and `url: "https://xenia-server.org/pkg/${ABI}"` in `/usr/local/etc/pkg/repos/xenia.conf`.

## 0.20.0 (not published: in 0.21.0)

The road to 1.0: HTTP/2 to upstreams, zstd on the fly, and the promises of 1.0 held by tests.

- **HTTP/2 to upstreams:** `http2: true` on a group sends its requests as streams on HTTP/2 connections, many at once on each: over TLS by ALPN `h2`, or in plain HTTP with prior knowledge (h2c). Each worker opens one connection to a server, and more, up to 4, only when the server's streams are all taken. A stream the server refuses, or one past its `GOAWAY`, was not processed, so it goes again whatever its method, with its body if that was no more than 64 KiB. A slow client holds back only its own stream. Health checks of such a group speak HTTP/2 too, and WebSocket upgrades keep going over HTTP/1.1. `/snapshot` shows each group's `http2`, and the counters `upstream_h2_streams` and `upstream_h2_refused` count streams and refusals. See [HTTP/2 to upstreams](https://xenia-server.org/configuration/#http2-to-upstreams).
- **zstd on the fly,** beside gzip: from static and file routes, proxied responses and the cache, wherever gzip is made, at levels that make it some 5–15% smaller than gzip and two to three times as fast. The client's higher `q` wins, and zstd a tie. At most 512 zstd streams are open at once, about 600 KiB each; past that, clients get gzip. `/snapshot` has each static route's `zstdBytes`, and the counters `compressed_zstd`, `compress_zstd_in_bytes` and `compress_zstd_out_bytes`. See [Compression](https://xenia-server.org/configuration/#compression).
- **Replaced keys warn.** A config key that still works but has given way to another is a warning that names its replacement: `xenia check` prints `warning: …` lines and passes, the server logs them at startup and at each reload, and the types mark the key `@deprecated`. No key is replaced yet.
- **What 1.0 promises is tested:** the configs each release ships, and every JSON key, metric, warning rule and access log field its server answers with, are kept by release, and every later build must accept and give them (see [Compatibility](https://xenia-server.org/compatibility/)).
- **Stopping a worker** while a cache fill was in flight could hand the fill's upstream connection to a refresh and then close it under it. The worker now ends its refreshes first.

### Upgrading

- **Browsers that take zstd get it.** Chrome and Firefox list `zstd` over HTTPS, so where they got gzip, they now get zstd, `content-encoding: zstd`, with an `etag` ending `-zstd"`; so do `Accept-Encoding: *` and `gzip;q=0, *`. A client that refuses it (`zstd;q=0`), or prefers gzip by `q`, still gets gzip. The cache keeps a zstd copy of an entry beside its gzip one, from its first hit in that coding.
- **The binary is larger,** about 3.1 MB on Linux, 0.4 MB more, nearly all of it zstd's compressor.
- **`GET /snapshot`, `/stats` and `/metrics`.** Each upstream group has `http2`, and each static route `zstdBytes`; the counters have `compressed_zstd`, `compress_zstd_in_bytes`, `compress_zstd_out_bytes`, `upstream_h2_streams` and `upstream_h2_refused`, and `/metrics` the same as `xenia_…_total`. A script that reads them should expect the new keys.

## 0.19.0 (not published: in 0.21.0)

Production edges: the admin interface over TLS, error pages per site and for an upstream's errors, upstream names that follow their DNS TTLs, warnings on rates, rpm packages and a dnf repository for Fedora and EL10, and what 1.0 will promise, written down.

- **What 1.0 promises,** written down: [Compatibility](https://xenia-server.org/compatibility/) says what stays the same within 1.x (configs, the admin interface's JSON, metrics, packages and paths), the supported platforms (macOS for development only), that security fixes go into the newest minor, and what has to be true before 1.0.
- **rpm packages, and a dnf repository:** `xenia-server` for Fedora and Enterprise Linux 10 (Rocky, Alma, RHEL), x86_64 and aarch64, from a signed dnf repository, `https://xenia-server.org/rpm`, so upgrades come with `dnf upgrade`, or as a file from each release. A systemd service with the example project in `/etc/xenia`, as the Debian package has, left disabled as Fedora's presets say. See [Packages](https://xenia-server.org/deployment/#packages).
- **DNS TTLs for upstream names:** a name's A and AAAA records come from DNS, and it is looked up again when their TTL runs out, at least a second and at most `resolveInterval` later, so an address that leaves DNS leaves rotation within its TTL. `/etc/resolv.conf`'s search list applies, as the C library applies it. Names `/etc/hosts` gives, and those DNS has no answer for, go to the system resolver as before. `/snapshot` says where each name's addresses came from and their TTL, and `/metrics` has `xenia_upstream_name_ttl_seconds`. See [Names](https://xenia-server.org/configuration/#names).
- **Error pages per site, and for an upstream's errors:** `sites: { 'shop.example.com': { errorPages: {...} } }` gives a host pages of its own, chosen as a route's host is, before the server's; every error of a request whose host is known uses them, over HTTP/1.1 and HTTP/2. A proxy route's `errorPages: true` (or a list of statuses) answers the upstream's 4xx and 5xx with the page instead, keeping the status and the fields it relies on, so a site's errors look the same wherever they come from; cached errors too. See [Sites](https://xenia-server.org/configuration/#sites) and [An upstream's errors](https://xenia-server.org/configuration/#an-upstreams-errors).
- **Warnings on rates:** `server.warn { status5xx, p99, minRequests }` sets thresholds for two new warnings, `status_5xx_high` and `latency_high`, on the last minute's responses, in `/status`, `/metrics` and `xenia top`. Off unless set. "The last minute" of every warning is now a whole minute. `/stats` has each worker's `slowest` response of the last minute, and `xenia top` shows it. See [Health](https://xenia-server.org/running/#health).
- **TLS on the admin listener:** `--admin-tls-cert` and `--admin-tls-key` serve `--admin-listen` over TLS, so its token no longer crosses the network as it is. `xenia ctl` and `xenia top` check the server against a CA (`--ca-file`) or the SHA-256 of its certificate (`--pin`) before they send anything. Without them it stays plain, and xenia now warns at startup when that address is not a loopback one. See [Running](https://xenia-server.org/running/#admin-interface).
- **The welcome pages say "Xenia is serving",** the built-in one and the example project's, not "Xenia is running".

### Upgrading

- **Upstream names are asked of DNS first,** with `/etc/resolv.conf`'s servers and search list, and the system resolver after: a name a DNS server answers no longer goes through other `nsswitch.conf` sources (LDAP, mDNS) first, though one in `/etc/hosts`, and one DNS has no answer for, still does. A name whose TTL is shorter than `resolveInterval` is looked up more often, down to once a second.
- **Plain `--admin-listen` off loopback warns at startup,** since its token crosses the network as it is: give it `--admin-tls-cert` and `--admin-tls-key` (see [Running](https://xenia-server.org/running/#admin-interface)), or keep it on a loopback address.
- **"The last minute" of a warning is a whole minute.** Warnings on counters that grew (`accept_failing`, `access_log_dropping`, `fail_open`, `limit_tables_full`) compared with a sample 50 to 60 s old; now it is the newest one a minute old or more, so such a warning may last up to 10 s longer.
- **`GET /snapshot` and `/stats`.** The server settings have `warn` (`status5xx` and `p99`, `null` unless set, and `minRequests`), and `/stats`' `latency` has `slowest`. `/snapshot` has `sites`, each with its `host` and `errorPages`, and each proxy route has `errorPages` (`true`, or the statuses); the counters have `pages_replaced`, and `/metrics` `xenia_pages_replaced_total`. Each of `/snapshot`'s `names` has `source` and `ttl`, and `/metrics` has `xenia_upstream_name_ttl_seconds`. A script that reads them should expect the new keys.

## 0.18.0 (not published: in 0.21.0)

The server's state at a glance: `xenia top`, from one command, with health and warnings the server decides itself, the figures behind them, and a status socket anyone on the host can read them through.

- **`xenia top`:** the server's state at a glance, from one command: health and warnings, requests per second and their classes, latency percentiles, traffic, connections by state, the process's CPU, memory and open files, each worker, and each upstream server with its requests, errors and p95. On a terminal it is a screen that refreshes until `q`; `--once` prints a report and `--json` a document. It reads the status socket, so it needs no privileges, and exits 0, 3 or 4 for healthy, degraded or critical. See [xenia top](https://xenia-server.org/top/).
- **`/upstreams`:** each server has its responses by class, its failed connects, bad responses and timeouts, and its latency, as the metrics have them.
- **The server's state, in more detail:** what `xenia top` shows, for anyone reading the admin interface too. `/status` has the process's memory, CPU time, open files and their limit, and the connection limit; `/stats` has connections by state (reading, writing, idle, waiting, and HTTP/2 and tunnels among them), every request's responses by class and latency, the bytes on clients' sockets, and each worker's CPU time and when its loop last ticked; `/metrics` has them as `xenia_connections{state}`, `xenia_http2_connections`, `xenia_tunnels`, `xenia_bytes_in_total`, `xenia_bytes_out_total`, `xenia_process_*` and `xenia_worker_cpu_seconds_total`. See [Running](https://xenia-server.org/running/#admin-interface).
- **Health and warnings:** `/status` has `health`, `healthy`, `degraded` or `critical`, and `warnings`, each with its rule, the metric, the value and the limit it reached, and why it matters: a worker whose loop stopped, accepting paused at the connection limit or out of descriptors, an upstream group with no server left, certificates expired or within 14 days of it, a failed reload, ACME failing, access log lines lost, and more, decided by the server on fixed rules. `/metrics` has `xenia_health` and `xenia_warnings{rule}`. See [Health](https://xenia-server.org/running/#health).
- **A status socket:** `--status PATH` serves `GET /status`, `/stats`, `/upstreams` and `/metrics`, and nothing else, on a Unix socket anyone on the host may use, so reading the server's state needs neither its user nor root. The packages and the image serve it.

### Upgrading

- **The packages' services open a status socket,** `/run/xenia/status.sock` (`/var/run/xenia/status.sock` on FreeBSD, whose `/var/run/xenia` is now 755, not 750), which every user on the host can read the server's state through: its listeners, upstreams, counters and metrics, never the config or anything that changes. To keep that to the service's user, remove `--status` from the unit (or `command_args` on FreeBSD); the admin socket stays the user's alone.

## 0.17.0 (not published: in 0.21.0)

Certificates of its own, and upgrades by package: HTTPS from ACME with nothing to bring, listeners in the config, signed APT and FreeBSD pkg repositories, FreeBSD on arm64 and 15, TypeScript configs, error pages and a welcome page, and config errors at the right line.

- **Error pages and a welcome page.** Every error xenia answers with itself is now a short HTML page under its status, `404 Not Found` and a sentence, in one design with no script, nothing fetched and no name of the server. `errorPages: { 404: 'errors/404.html', '5xx': 'errors/50x.html' }` gives them pages of your own, by status or by class, read when the config compiles; an upstream's own errors reach clients as they were. Without a config, `GET /` is a welcome page, and the example project the packages install has one of its own, naming its config, and error pages in `errors/`. See [Error pages](https://xenia-server.org/configuration/#error-pages).
- **HTTP/2:** CONNECT gets `405`, as meant, not `400`, and an error answering a `HEAD` has no body.
- **Package repositories:** `xenia-server` from a signed APT repository, `https://xenia-server.org/apt` (Debian and Ubuntu, amd64 and arm64), and a signed FreeBSD pkg repository, `https://xenia-server.org/pkg` (FreeBSD 14 and 15, amd64 and arm64), so upgrades come with `apt upgrade` and `pkg upgrade`. Each keeps the last three releases. See [Packages](https://xenia-server.org/deployment/#packages).
- **FreeBSD on arm64, and FreeBSD 15.** Each release has `xenia-VERSION-freebsd-arm64.tar.gz` and its package beside the amd64 ones, built and tested the same way. The packages, built on FreeBSD 14, install on 15 too, as files or from the repository. 0.16.0's package was stamped for FreeBSD 14 alone: pkg on 15 refuses it, though 0.16.0's docs said 14 or later.
- **TypeScript configs:** `xenia.conf.ts`, and `.ts` or `.mts` modules a config imports. Xenia strips the types, with [Sucrase](https://github.com/alangpierce/sucrase) built in, and runs the rest as JavaScript; `tsc` checks the types, against `xenia.d.ts`, and `xenia types` writes a `tsconfig.json` beside `xenia.conf.ts`. Errors name the `.ts` file and its line. A JavaScript config is unchanged and never loads the stripper. See [TypeScript](https://xenia-server.org/configuration/#typescript).
- **Certificates from ACME:** `tls: { acme: { email } }` gets certificates from Let's Encrypt, or any ACME CA by its `directory`, for every route host no certificate file serves, by HTTP-01 on the plain listeners, answered before routes and redirects. They go live without a reload, and are kept in the new `--state-dir` with the account, so a restart serves them at once. They renew when a third of their lifetime is left, or when the CA's renewal info (ARI) says, and a renewal that fails backs off, honours the CA's `Retry-After`, and leaves the certificate in use serving. `/status` shows where each name stands, `/snapshot` each certificate's source, and new metrics each certificate's expiry and ACME's orders and failures. See [ACME](https://xenia-server.org/configuration/#acme) and the [recipe](https://xenia-server.org/recipes/#https-with-lets-encrypt).
- **Config errors at the right line and column.** A failed property read, such as `TypeError: cannot read property 'x' of null`, named the call before it, the start of its function, or `1:1`, and columns on the first line were one short. Errors are now located where V8 locates them: at the property, the `[`, the function called, or the first name of an object pattern. The fix is a small patch to QuickJS-ng (`third_party/UPSTREAM.md`).
- **Listeners in the config:** `server.listen: ['0.0.0.0:80', { address: '0.0.0.0:443', tls: true }]` adds listeners to the command line's, and a reload binds new ones and closes those gone, their connections drained. A reload that cannot bind them changes nothing. See [Listeners](https://xenia-server.org/configuration/#listeners).

### Upgrading

- **The packages, from their repositories.** A `.deb` or `.pkg` installed from a release file upgrades from the repository once you add it, as [Packages](https://xenia-server.org/deployment/#packages) says: it is the same package. On FreeBSD, `pkg upgrade` stops the service, as `pkg add` of a new release did; start it again after.
- **A state directory.** The packaged systemd unit, FreeBSD's rc.d script, the Homebrew service and the image now pass `--state-dir`: `/var/lib/xenia` (made by systemd's `StateDirectory=`), `/var/db/xenia` on FreeBSD (made by the script), Homebrew's `var/lib/xenia`, and the image's `/var/lib/xenia`. Nothing is written there without `tls.acme`. A unit or a container command of your own that replaces the packaged one needs `--state-dir` only for ACME.
- **`GET /snapshot` and `/status`.** Each certificate under `tls` has `source`, `tls` has `acme`, and `/status` has `acme`; `null` without it. `/snapshot` has `errorPages`, empty without them.
- **Xenia's own error bodies are HTML.** A `404`, `502`, `429` and the rest xenia makes itself had one line of text, such as `not found`; they are now HTML pages, `text/html`, with the same statuses and fields. A script or a monitor that matched the old text should look at the status instead. Without a config, `GET /` is now a page, not `hello from xenia`.

## 0.16.0

Trust, packages for Debian, FreeBSD and Homebrew, and the gaps users hit first: what 0.15.1 got wrong in the open, conformance, single-file routes, limits on connections and requests in flight, and docs to start from.

- **Docs:** [Getting started](https://xenia-server.org/getting-started/), from an empty directory to a site over HTTPS with Docker Compose, run for real before each release; [Recipes](https://xenia-server.org/recipes/), whole configs for a single-page app, a precompressed static site, WebSockets, a load balancer in front and a rollout with feature flags, each served and checked by the tests; and [Upgrading](https://xenia-server.org/upgrading/), what each release changes for configs and operators, from the new "Upgrading" part of the release's notes here.
- **RSA keys in PKCS#8 form** (`-----BEGIN PRIVATE KEY-----`, what `openssl req -newkey rsa:2048` writes) now load, in `tls.certificates` and as an upstream's `tls.key`. Every release with TLS refused them as "the key does not match the certificate", because Mbed TLS cannot compare such a key with its certificate; xenia now compares the two public keys itself, and still refuses a key that is not the certificate's. The same key in PKCS#1 form (`BEGIN RSA PRIVATE KEY`) and EC keys always worked.
- **Single-file routes:** `{ path: '/robots.txt', file: 'public/robots.txt' }` serves one file, with everything a file route does: validators, ranges, precompressed copies, gzip and the small-file cache. With a `prefix`, it serves the file for every path under it, the fallback a single-page app needs: `{ prefix: '/', file: 'dist/index.html' }`, while longer prefixes keep their own routes. See [Single files](https://xenia-server.org/configuration/#single-files).
- **Requests in flight per client:** a limit can bound how many requests a client has open at once on its proxy and file routes, `inFlight`, with or without a `rate`; one more gets `429`. Behind `trustedProxies` the client is the one `X-Forwarded-For` names; a WebSocket counts until it closes. "Rate limits" in the docs is now [Limits](https://xenia-server.org/configuration/#limits).
- **A client that leaves while it waits for the upstream** has given up: when it closes its connection, or only its side of it, after its request is sent and before the response begins, xenia ends the exchange and closes the upstream connection, as nginx does, instead of keeping the upstream at work for nobody. Its access log line says `aborted`. Before, a client that closed only its side still got the response; it still does once the response has begun.
- **Connections per client:** `server.maxConnectionsPerClient` closes a client's connections past that many as soon as they are accepted. It counts the connection's own address, and leaves trusted proxies out. Off unless set.
- **FreeBSD**, 14 or later, amd64: an archive and a package, `xenia-server-VERSION-freebsd-amd64.pkg`, in each release, covered by `SHA256SUMS`. The package installs an rc.d script (`sysrc xenia_enable=YES`, `service xenia start`) that runs xenia on port 80 under `daemon(8)`, serving as the user `xenia`, and the example project in `/usr/local/etc/xenia`. `--user` sets no new privileges there too, as on Linux. See [Deployment](https://xenia-server.org/deployment/#packages).
- **Debian and Ubuntu packages.** Each release has `xenia-server_VERSION_amd64.deb` and `_arm64.deb`, covered by the signed `SHA256SUMS`. A package installs the static binary as `/usr/bin/xenia`, the systemd unit, the example project in `/etc/xenia` (conffiles, root:xenia), the user `xenia` and a logrotate entry, and enables and starts the service. `apt purge` removes the config and logs, and keeps the user. See [Deployment](https://xenia-server.org/deployment/#packages).
- **Homebrew**, on macOS and Linux: `brew install xenia-platform/tap/xenia-server`, then `brew services start xenia-server` to run it on 127.0.0.1:8080.
- **Stricter HTTP/1.1, against request smuggling.** Comparing xenia's parser with an independent one (llhttp, in a new fuzz target) found input xenia took that stricter parsers refuse, which a proxy in front could read differently:
  - a second `Content-Length`, even with the same value, is `400`;
  - `Transfer-Encoding` with empty list elements (`, chunked`) is `501`: only a lone `chunked` is chunked;
  - a tab in `Transfer-Encoding` (`chunked\t`) is `400`: whitespace to xenia, another coding to some;
  - a chunk size takes no whitespace after it, and chunk extensions must follow their grammar (`;name`, `;name=token` or `;name="quoted"`);
  - a trailer is `name: value`, and never `Content-Length`, `Transfer-Encoding` or `Connection`;
  - an absolute-form target with userinfo (`http://user@host/`) is `400`.

  The chunked rules hold for upstream responses too.
- **HTTP/2 conformance:** h2spec runs against every release and every change to the HTTP/2 code. All 146 cases pass over TLS; with prior knowledge, all but one, on purpose (see [HTTP/2](https://xenia-server.org/configuration/#http2)).
- **Cache:** when the client whose miss started a fill leaves while others wait for it, the fill goes on without it, and they get its answer; before, it was dropped, and one of them went upstream again. Counted as `xenia_cache_fills_continued_total`. `/snapshot` also counts the requests that waited for another's fill (`waited`).
- **`tls.redirectPort`:** the port HTTPS redirects send clients to, when it isn't the one xenia listens on: behind `-p 443:8443`, `redirectPort: 443`. Without it, as before, the first `--listen-tls` port. It changes with a reload; `xenia check` and `GET /snapshot` show it.
- **Docs:** the site's title is Xenia; verifying needs cosign 3 or later, which the docs now say; the README and the release notes say how to run a macOS binary downloaded with a browser.
- **Releases repo:** it carries `THIRD_PARTY_LICENSES`, which its README and security policy point to.
- **Docs:** every whole config is written with `defineConfig`, so editors check it as it is copied; a bare `export default { … }` still works.
- **Publishing:** the docs site is checked once it is live: every page, link and anchor, and the links into the releases repo.
- **Proxy, HTTP/2 uploads:** a worker could crash when a write to the client failed to start (out of memory, a TLS error) just as a request body went upstream: the window update for the body closed the connection, and the proxy went on with the exchange that closing had ended. Found by the HTTP/2 fuzz target.

### Upgrading

- **HTTP/1.1 is stricter, against request smuggling.** Requests 0.15 took are now refused: a second `Content-Length`, even with the same value (`400`); `Transfer-Encoding` with empty list elements (`501`) or a tab (`400`); whitespace after a chunk size, and chunk extensions outside their grammar; trailers that are not `name: value`, or that name `Content-Length`, `Transfer-Encoding` or `Connection`; and absolute-form targets with userinfo (`400`). Clients that follow the standard send none of these: if one of yours starts getting `400` or `501`, its framing is why. The chunked rules hold for upstream responses too.
- **A client that leaves while it waits for the upstream ends the exchange.** When a client closes its connection, or only its side of it, after its request and before the response begins, xenia now closes the upstream connection too. Upstreams see such requests cancelled, and each has an access log line with `"status": null` and `"aborted": true`. A client that half-closes on purpose after sending its request no longer gets an answer; once the answer has begun, it still does.
- **Redirects behind port mapping.** With `tls.redirect`, redirects name the port of the first `--listen-tls`, as before. Behind a mapping such as `-p 443:8443`, set the new `tls.redirectPort: 443` so they name the port clients reach.
- **`GET /snapshot`.** A limit's `rate` is `null` when it has only `inFlight`, and the JSON has new keys: `file` on file routes, `inFlight` and its counts on limits, `maxConnectionsPerClient` in the server settings. A script that reads it should expect them.
- **Docs.** "Rate limits" is now [Limits](https://xenia-server.org/configuration/#limits); links to `#rate-limits` still land there.
- **From a release archive to the Debian package.** The package puts the binary in `/usr/bin/xenia` and its unit in `/usr/lib/systemd/system`. The archive's install steps put them in `/usr/local/bin/xenia` and `/etc/systemd/system/xenia.service`, and a unit there wins over the package's, so it would keep starting the old binary. Before installing the package, stop the service and remove both, keeping any listener changes as a `systemctl edit xenia` override. `/etc/xenia` stays as it is: dpkg asks before it replaces a config file you already have, and keeps yours unless told otherwise.

## 0.15.1

The first public release; 0.15.0 was not published.

- **HTTP/2:** reading pauses at the request that would pile answers up, not at the end of the 4 KiB of input it was in. A client that sent more than 128 requests at once without reading could have some of them refused; now every one is answered.

## 0.15.0

Distribution: a Docker image, signed releases, and a license for the binaries.

- **Docker image** `ofkindness/xenia` for amd64 and arm64, from the same static binary as the archives: no shell, runs as uid 65532 on 8080/8443, config in `/etc/xenia`, a healthcheck through the admin socket, the access log on stdout. See [docs/docker.md](https://xenia-server.org/docker/).
- **`--access-log -`** writes the access log to standard output.
- **Signed releases:** the image and `SHA256SUMS` are signed with Sigstore (cosign, keyless), and each release has an SPDX SBOM of xenia and every library in it.
- **License:** the Xenia License: free to use, commercially or not; unmodified binaries and images may be passed on. The source is not published.
- **Where to find it:** releases, issues and the security policy at [xenia-platform/releases](https://github.com/xenia-platform/releases), the docs at [xenia-server.org](https://xenia-server.org).

## 0.14.0

Operability: running as a service.

- **`--user USER[:GROUP]`:** started as root, xenia binds its ports, then becomes that user for good, before anything else runs.
- **systemd:** readiness, reloads and stopping are reported on `NOTIFY_SOCKET` (`Type=notify-reload`), and `contrib/systemd/xenia.service` is a unit to start from.
- **Behind load balancers:** the client `server.trustedProxies` name is the `X-Forwarded-For` sent upstream and the access log's `client`, with the proxy in `peer`.
- **Responses:** `x-content-type-options: nosniff` on everything xenia makes itself; file ETags include the inode.
- **HTTP/2:** a second GOAWAY never names a later stream than the first.
- **Docs** split into configuration, running, deployment and design guides.

## 0.13.0

Hardening: every high and medium finding of a full review.

- **HTTP/2:** resets xenia sends count against the reset budget (CVE-2025-8671, "MadeYouReset"); reading pauses while output piles up; streams stalled on a shut window are reset; frames after a reset are ignored; even stream ids and control characters in values are refused.
- **Signals** never end the process during startup or a drain; reloads during name lookups wait their turn.
- **TLS:** a request without a host needs the default certificate.
- **Proxy:** a client's own `X-Forwarded-*`, `Forwarded` and `X-Real-IP` never go upstream; cache keys include the scheme; verified client certificates bypass the cache; strict chunk sizes.
- **Admin:** per-listener connection budgets, a stricter token file, escaped log lines, no symbolic links for the access log.

## 0.12.0

Project configs.

- The config lives in the project as `xenia.conf.js`, found where xenia starts, and imports the project's own `./` and `../` modules.
- `xenia types` writes `xenia.d.ts` for editors to check configs with; `xenia check` validates one.

## 0.11.0

Serving stale (RFC 5861).

- `stale-while-revalidate`: stale entries are served at once while one background refresh renews them.
- `stale-if-error`: a kept entry answers when the upstream fails.
- Route-level `staleWhileRevalidate` and `staleIfError` where responses say nothing.

## 0.10.0

Upstream hostnames.

- Servers can be `host:port`; every address a name resolves to is a server of its own, refreshed every `resolveInterval`.
- Names that don't resolve never fail a config; `xenia ctl resolve` and drains by name.

## 0.9.0

Response caching for proxy routes.

- Named in-memory caches (RFC 9111, as a shared cache), with `Vary`, revalidation, request coalescing across workers, gzip copies and purging (`xenia ctl cache purge`).

## 0.8.0

Rate limits.

- Named limits (`rate`, `burst`) per client, shared by routes that name them, exact across workers; `429` with `retry-after`; clients behind `server.trustedProxies` taken from `X-Forwarded-For`.

## 0.7.0

Compression.

- gzip on the fly for static, file and (opt-in) proxied responses, with weak tags and `vary: accept-encoding`.

## 0.6.0

HTTP/2 for clients.

- On TLS listeners by ALPN and on plain ones with prior knowledge, for every kind of route, with flow control and limits against floods.

## 0.5.0

Observability.

- Prometheus metrics (`--metrics`), request IDs (`x-request-id`), and the admin interface over TCP with a token.

## 0.4.0

HTTP caching for files.

- Strong ETags, `Last-Modified`, conditional requests (`304`, `412`) and single ranges (`206`, `416`).

## 0.3.0

Static files.

- File routes: `root`, `index`, `listing`, `precompressed`, `followSymlinks`, `contentTypes`, with safe paths and a small-file cache.

## 0.2.0

The first release.

- Static Linux binaries (musl, hardened) and a macOS build.
- Routes from immutable snapshots compiled from a JavaScript config and swapped atomically on `SIGHUP`.
- Reverse proxy with pooling, balancing, health checks, rewriting and WebSockets; TLS termination with virtual hosts, client certificates and revocation lists; TLS to upstreams; an admin interface and JSON access logs.
