# o1-connect library (vendored)

The client library of o1-gateway (OrganizaOne AI Gateway), used by the "o1-gateway device code"
provider: the pinned tunnel of `o1-connect run` started inside o1-code, with a loopback endpoint
that speaks the proxy's API as this device.

- `lib.mjs`: the library, one dependency-free ES module (`node:` modules only). Since 9.9.0 it
  also exports `openRemote`, the terminal's side of a remote session (contract §5). Since
  12.18.0 its loopback endpoint answers `HEAD` and `GET /health` without the local key, with
  whether the gateway answers through the tunnel. Since 13.0.0 a connection code (`o1gw2.`)
  works once: `setup` is online, makes the device's key pair on the machine and enrols the
  public key; each tunnel proves that key, so no request carries a gateway credential. The
  store entry is the library's own and opaque to o1-code; an entry or a code from an earlier
  version is refused, not migrated. Since 14.26.0 `requestDecision` carries an `ask_user`
  request's `questions`, every question of the ask, and a request refused with
  `x-o1gw-refused: draining` is sent again while the gateway hands over to another instance.
- `lib.d.mts`: its types.

Both are copied, never loaded at run time: the library is what protects the session on a network
that intercepts TLS, so it must not come over one. Update them on purpose, like any vendored
dependency, and update `VENDOR.json` with the new version and hashes; the test
`packages/core/src/providers/o1-connect/vendor.test.ts` refuses a copy that does not match.

Prettier excludes the pinned runtime. The files are the gateway's own bytes, with no
local change: a fix the library needs is made in the gateway and vendored from there.
The vendor test verifies their byte identity and loads the relay for execution. It
also exercises the real loopback relay against a connection reset after the request
body is read: a request carrying `x-o1gw-conversation-id` or
`x-o1gw-conversation-transfer` is sent once and answered `502`, never replayed, because
a reused tunnel socket can fail after a native request has already been consumed.

|                             |                                                                                        |
| --------------------------- | -------------------------------------------------------------------------------------- |
| Version                     | 14.26.0 (`// o1-connect-lib 14.26.0`)                                                  |
| Source                      | `github.com/organizaone/o1-gateway`, commit `b9f8e0b832c7741c832de3d3fb5a9be735ec4e50` |
| `lib.mjs` SHA-256           | `d6b34e3f4d97685d0fad8b4e73db4a1888d4a2338e901abc5cc0adbeed7799e7`                     |
| `lib.d.mts` SHA-256         | `4b083972b4b83a31732c7c3e0c6fb6a0a2ab72b15a4649e362bee1f9e4227d24`                     |
| Checked against the gateway | 2026-12-11, built from tag `v14.26.0` with its `scripts/build-client.mjs`; the same    |
|                             | build of the 13.0.0 commit reproduced the previous copy byte for byte                  |

License: the one named in the banner of each file.

The library omits its identifying User-Agent in outer tunnel requests by default.
o1-code keeps that default: it does not set `identify: true` when setting up
or opening a connection. Optional `urls` in connection codes and setup
information continue to provide ordered host failover.
