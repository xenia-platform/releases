# Xenia

A single-binary web server and reverse proxy, configured in JavaScript or TypeScript.

- **One binary**, 6 to 7 MB: static for Linux (x86_64, arm64), and for macOS on Apple silicon. No runtime, no dependencies.
- **Configured in JavaScript or TypeScript**, with types your editor checks. A reload swaps the whole config atomically: requests in flight finish on the one they started with.
- **Static files** with ETags, ranges, precompressed copies and gzip.
- **Reverse proxy** with load balancing, health checks, WebSockets, upstream hostnames, and a response cache that serves stale content while it refreshes.
- **TLS and HTTP/2**, with virtual hosts, client certificates and HSTS.
- **Limits per client** (rates, requests in flight, connections), **Prometheus metrics, request IDs and JSON access logs**, and an admin interface.

```js
// xenia.conf.js
import { defineConfig } from 'xenia';

export default defineConfig({
  routes: [
    { path: '/', body: 'hello\n' },
    { prefix: '/static/', root: 'public' },
    { prefix: '/api/', proxy: 'api' },
  ],
  upstreams: { api: { servers: ['127.0.0.1:3000'] } },
});
```

## Installing

```sh
docker run -d -p 80:8080 -v "$PWD:/etc/xenia:ro" ofkindness/xenia
```

On Debian or Ubuntu, the package `xenia-server` runs it as a systemd service, with an example project in `/etc/xenia`. From the signed APT repository, so `apt upgrade` brings new releases:

```sh
sudo install -d -m 0755 /etc/apt/keyrings
sudo curl -fsSLo /etc/apt/keyrings/xenia.gpg https://xenia-server.org/apt/xenia.gpg
printf 'Types: deb\nURIs: https://xenia-server.org/apt\nSuites: stable\nComponents: main\nSigned-By: /etc/apt/keyrings/xenia.gpg\n' |
  sudo tee /etc/apt/sources.list.d/xenia.sources
sudo apt update && sudo apt install xenia-server
```

On Fedora or Enterprise Linux 10 (Rocky, Alma, RHEL), x86_64 or aarch64, the package `xenia-server` runs it as a systemd service, with the same example project. From the signed dnf repository, so `dnf upgrade` brings new releases:

```sh
sudo curl -fsSLo /etc/yum.repos.d/xenia.repo https://xenia-server.org/rpm/xenia.repo
sudo dnf install xenia-server
sudo systemctl enable --now xenia
```

On FreeBSD 14 or 15 (amd64 or arm64), the package runs it as the rc.d service `xenia`. From the signed pkg repository, as root:

```sh
mkdir -p /usr/local/etc/pkg/keys /usr/local/etc/pkg/repos
fetch -o /usr/local/etc/pkg/keys/xenia.pub https://xenia-server.org/pkg/xenia.pub
printf 'xenia: {\n  url: "https://xenia-server.org/pkg/${ABI}",\n  signature_type: "pubkey",\n  pubkey: "/usr/local/etc/pkg/keys/xenia.pub",\n  enabled: yes\n}\n' \
  > /usr/local/etc/pkg/repos/xenia.conf
pkg update -r xenia && pkg install -y -r xenia xenia-server
sysrc xenia_enable=YES && service xenia start
```

The packages are also in each release on [Releases](https://github.com/xenia-platform/releases/releases), as files: `sudo apt install ./xenia-server_*_amd64.deb`, `sudo dnf install ./xenia-server-*.x86_64.rpm`, `pkg add ./xenia-server-*-freebsd-amd64.pkg` (or the arm64 ones). The [deployment docs](https://xenia-server.org/deployment/#packages) say more.

With Homebrew, on macOS or Linux:

```sh
brew install xenia-platform/tap/xenia-server
brew services start xenia-server               # on 127.0.0.1:8080
```

Or download an archive from [Releases](https://github.com/xenia-platform/releases/releases): the binary, the docs, an example project and a systemd unit. Releases are signed; the [docs](https://xenia-server.org/#verifying-a-release) say how to check them.

On macOS, the binary is signed ad hoc, so macOS quarantines a copy downloaded with a browser and refuses to run it. Download with `curl -LO`, or clear the flag with `xattr -d com.apple.quarantine xenia`.

## Links

- [Documentation](https://xenia-server.org): configuration, running, Docker, deployment.
- [Changelog](CHANGELOG.md).
- [Issues](https://github.com/xenia-platform/releases/issues) for questions and bugs; [SECURITY.md](SECURITY.md) for reporting vulnerabilities privately.

## License

Xenia is free to use, commercially or not, under the [Xenia License](LICENSE). Its source is not published.

## Third-party code

Xenia contains libuv, AWS-LC, QuickJS-ng, Sucrase (for TypeScript configs), zlib, zstd, brotli and, in the static Linux binaries, mimalloc. These are upstream releases under their own licenses (MIT, Apache-2.0, ISC, BSD-3-Clause and zlib), whose texts are in [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES). They are unmodified but for a small patch to QuickJS-ng that locates config errors at the right line and column.
