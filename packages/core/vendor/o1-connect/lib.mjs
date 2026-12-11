// o1-connect-lib 14.26.0 - Copyright (c) 2026 Silvio Chagas. All rights reserved. Proprietary: see LICENSE

// src/shared/tunnel-protocol.ts
import { createHash, createPublicKey, sign, verify } from "node:crypto";
var TUNNEL_PATH = "/tunnel";
var TUNNEL_PINS_PATH = "/tunnel/pins";
var TUNNEL_PROTOCOL = "o1gw-tunnel.v2";
var TUNNEL_ENROLL_PATH = "/tunnel/enroll";
var TUNNEL_HELLO_PATH = "/tunnel/hello";
var TUNNEL_SERVERNAME = "o1gw-tunnel";
var CODE_PREFIX = "o1gw2.";
var OLD_CODE_PREFIX = "o1gw1.";
var PIN = /^sha256\/[A-Za-z0-9+/]{43}=$/;
var SECRET = /^[0-9a-f]{64}$/;
var DEVICE = /^[a-z0-9][a-z0-9_-]{0,31}$/i;
var MAX_PINS = 4;
var MAX_HOSTS = 4;
var ConnectionCodeError = class extends Error {
};
function pinOfSpki(spkiDer) {
  return `sha256/${createHash("sha256").update(spkiDer).digest("base64")}`;
}
function isPin(s) {
  return PIN.test(s);
}
function fingerprint(pin) {
  if (!isPin(pin)) throw new ConnectionCodeError("not a pin");
  const hex = Buffer.from(pin.slice("sha256/".length), "base64").toString("hex").toUpperCase();
  return (hex.match(/.{4}/g) ?? []).join("-");
}
function sniOfPin(pin) {
  if (!isPin(pin)) throw new ConnectionCodeError("not a pin");
  return `k-${Buffer.from(pin.slice("sha256/".length), "base64").toString("hex").slice(0, 20)}.o1gw.invalid`;
}
function isLoopbackHost(hostname) {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]";
}
function originOf(value, what) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new ConnectionCodeError(`the proxy ${what} is not a URL`);
  }
  if (!(url.protocol === "https:" || url.protocol === "http:" && isLoopbackHost(url.hostname))) {
    throw new ConnectionCodeError(`the proxy ${what} must be https`);
  }
  if (url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
    throw new ConnectionCodeError(`the proxy ${what} must be the proxy's base URL`);
  }
  return url.origin;
}
function validateTarget(c) {
  if (!c || typeof c !== "object") throw new ConnectionCodeError("the code does not hold a connection");
  const o = c;
  const url = originOf(String(o.url), "URL");
  if (typeof o.device !== "string" || !DEVICE.test(o.device)) throw new ConnectionCodeError("the device name is not valid");
  if (!Array.isArray(o.pins) || o.pins.length === 0 || o.pins.length > MAX_PINS || !o.pins.every((p) => typeof p === "string" && isPin(p))) {
    throw new ConnectionCodeError("the pin list is not valid");
  }
  let urls;
  if (o.urls !== void 0) {
    if (!Array.isArray(o.urls) || o.urls.length === 0 || o.urls.some((u) => typeof u !== "string")) throw new ConnectionCodeError("the failover host list is not valid");
    urls = o.urls.map((u, i) => originOf(u, `failover host ${i + 1}`));
    const all = [url, ...urls];
    if (new Set(all).size !== all.length) throw new ConnectionCodeError("the failover host list repeats a host");
    if (all.length > MAX_HOSTS) throw new ConnectionCodeError(`the code names more than ${MAX_HOSTS} hosts`);
  }
  return { url, ...urls === void 0 ? {} : { urls }, device: o.device, pins: [...o.pins] };
}
function validateCode(c) {
  const target = validateTarget(c);
  const o = c;
  if (typeof o.enroll !== "string" || !SECRET.test(o.enroll)) throw new ConnectionCodeError("the enrolment secret is not valid");
  if (typeof o.expires !== "string" || o.expires.length > 40 || !Number.isFinite(Date.parse(o.expires))) throw new ConnectionCodeError("the code's expiry is not valid");
  return { ...target, enroll: o.enroll, expires: new Date(Date.parse(o.expires)).toISOString() };
}
function decodeConnectionCode(s) {
  const text = s.trim();
  if (text.startsWith(OLD_CODE_PREFIX)) throw new ConnectionCodeError("this code is from before one-use codes (it starts with o1gw1.): make a new one in the console");
  if (!text.startsWith(CODE_PREFIX)) throw new ConnectionCodeError("this is not an o1-connect code (it starts with o1gw2.)");
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(text.slice(CODE_PREFIX.length), "base64url").toString("utf8"));
  } catch {
    throw new ConnectionCodeError("the code is damaged: copy it again from the console");
  }
  return validateCode(parsed);
}
var EXPORTER_LABEL = "EXPORTER-o1gw-tunnel-device";
function proofBytes(socket, purpose) {
  return Buffer.concat([Buffer.from(`${TUNNEL_PROTOCOL} ${purpose}
`, "utf8"), socket.exportKeyingMaterial(32, EXPORTER_LABEL, Buffer.alloc(0))]);
}
function signProof(privateKey, bytes) {
  return sign("sha256", bytes, privateKey).toString("base64");
}

// src/client/device-key.ts
import { createPrivateKey, createPublicKey as createPublicKey2, generateKeyPairSync } from "node:crypto";
var SAVED_KEY = /^[A-Za-z0-9+/]{100,400}={0,2}$/;
function isSavedKey(s) {
  return typeof s === "string" && SAVED_KEY.test(s);
}
function keyOf(privateKey) {
  const der = createPublicKey2(privateKey).export({ type: "spki", format: "der" });
  return { privateKey, spki: der.toString("base64"), pin: pinOfSpki(der) };
}
function newDeviceKey() {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  return { key: keyOf(privateKey), saved: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64") };
}
function loadDeviceKey(saved) {
  if (!isSavedKey(saved)) throw new Error("the device key is not valid");
  const privateKey = createPrivateKey({ key: Buffer.from(saved, "base64"), format: "der", type: "pkcs8" });
  if (privateKey.asymmetricKeyType !== "ec" || privateKey.asymmetricKeyDetails?.namedCurve !== "prime256v1") throw new Error("the device key is not valid");
  return keyOf(privateKey);
}
var DeviceRefusedError = class extends Error {
  constructor(code, status, message) {
    super(message);
    this.code = code;
    this.status = status;
  }
  code;
  status;
};
var MAX_ANSWER = 16 * 1024;
function exchange(socket, host, path, body, timeoutMs = 15e3) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    let settled = false;
    const finish = (err, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
      if (err) reject(err);
      else resolve(value);
    };
    const onError = (err) => finish(err);
    const onClose = () => finish(new Error("tunnel closed before the proxy answered"));
    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (buf.length > MAX_ANSWER) return finish(new Error("the proxy's answer is too large"));
      const end = buf.indexOf("\r\n\r\n");
      if (end < 0) return;
      const head = buf.subarray(0, end).toString("latin1");
      const status = /^HTTP\/1\.[01] (\d{3})/.exec(head);
      const length = /\r\ncontent-length:\s*(\d+)/i.exec(head);
      if (!status || !length) return finish(new Error("the proxy's answer is not one this client reads"));
      const size = Number(length[1]);
      if (buf.length < end + 4 + size) return;
      let parsed = null;
      try {
        parsed = JSON.parse(buf.subarray(end + 4, end + 4 + size).toString("utf8"));
      } catch {
      }
      finish(null, { status: Number(status[1]), body: parsed });
    };
    const timer = setTimeout(() => finish(new Error("the proxy did not answer in time")), timeoutMs);
    timer.unref();
    socket.on("data", onData);
    socket.on("error", onError);
    socket.on("close", onClose);
    const payload = Buffer.from(JSON.stringify(body), "utf8");
    socket.write(Buffer.concat([
      Buffer.from(`POST ${path} HTTP/1.1\r
Host: ${host}\r
Content-Type: application/json\r
Content-Length: ${payload.length}\r
\r
`, "latin1"),
      payload
    ]));
  });
}
function refusal(answer, fallback) {
  const e = answer.body?.error;
  return new DeviceRefusedError(typeof e?.code === "string" ? e.code : fallback, answer.status, typeof e?.message === "string" ? e.message : `the proxy answered ${answer.status}`);
}
async function proveDevice(socket, host, key) {
  const answer = await exchange(socket, host, TUNNEL_HELLO_PATH, { key: key.pin, proof: signProof(key.privateKey, proofBytes(socket, "hello")) });
  if (answer.status !== 200) throw refusal(answer, "device_key");
}
async function enrollDevice(socket, host, key, secret) {
  const answer = await exchange(socket, host, TUNNEL_ENROLL_PATH, { secret, key: key.spki, proof: signProof(key.privateKey, proofBytes(socket, "enroll")) });
  if (answer.status !== 200) throw refusal(answer, "code_invalid");
}

// src/client/inner.ts
import tls3 from "node:tls";

// src/client/peer-cert.ts
var seen = /* @__PURE__ */ new WeakMap();
function peerCertificate(socket) {
  const kept = seen.get(socket);
  if (kept) return kept;
  const cert = socket.getPeerX509Certificate();
  if (cert) seen.set(socket, cert);
  return cert;
}

// src/client/poll-client.ts
import { randomBytes as randomBytes2 } from "node:crypto";
import http3 from "node:http";
import https2 from "node:https";
import { isIP as isIP2 } from "node:net";
import { Duplex as Duplex2 } from "node:stream";
import tls2 from "node:tls";

// src/shared/tunnel-poll.ts
var POLL_PATH = "/tunnel/poll";
var POLL_VERSION = 1;
var SESSION_BYTES = 32;
var MAX_UP = 256 * 1024;
var MAX_DOWN = 1024 * 1024;
var POLL_WAIT_MS = 2e4;
var TUNNEL_BUSY = "tunnel_busy";
var REQUEST_HEAD = 1 + SESSION_BYTES + 8 + 8 + 1;
var RESPONSE_HEAD = 1 + SESSION_BYTES + 8 + 1;
var FLAG_CLOSE = 1;
var FLAG_POLL = 2;
var FLAG_OPEN = 4;
var FLAG_CLOSED = 1;
var PollFormatError = class extends Error {
};
var ZERO_SESSION = Buffer.alloc(SESSION_BYTES);
function sessionOf(id) {
  if (id.length !== SESSION_BYTES) throw new PollFormatError("the session id must be 32 bytes");
  return id;
}
function requestSession(id) {
  if (sessionOf(id).equals(ZERO_SESSION)) throw new PollFormatError("the session id must not be all zero");
  return id;
}
function toU64(n, what) {
  if (!Number.isSafeInteger(n) || n < 0) throw new PollFormatError(`${what} is out of range`);
  return BigInt(n);
}
function fromU64(b, at, what) {
  const v = b.readBigUInt64BE(at);
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new PollFormatError(`${what} is out of range`);
  return Number(v);
}
function encodeRequest(r) {
  if (r.data.length > MAX_UP) throw new PollFormatError("the request carries too much data");
  const head = Buffer.alloc(REQUEST_HEAD);
  head[0] = POLL_VERSION;
  requestSession(r.session).copy(head, 1);
  head.writeBigUInt64BE(toU64(r.upOffset, "upOffset"), 33);
  head.writeBigUInt64BE(toU64(r.ack, "ack"), 41);
  head[49] = (r.close ? FLAG_CLOSE : 0) | (r.poll ? FLAG_POLL : 0) | (r.open ? FLAG_OPEN : 0);
  return Buffer.concat([head, r.data]);
}
function decodeResponse(b) {
  if (b.length < RESPONSE_HEAD) throw new PollFormatError("the answer is too short");
  if (b[0] !== POLL_VERSION) throw new PollFormatError("the answer is not a tunnel's");
  if (b.length - RESPONSE_HEAD > MAX_DOWN) throw new PollFormatError("the answer carries too much data");
  return {
    session: Buffer.from(b.subarray(1, 33)),
    downOffset: fromU64(b, 33, "downOffset"),
    closed: (b[41] & FLAG_CLOSED) !== 0,
    data: Buffer.from(b.subarray(RESPONSE_HEAD))
  };
}

// src/client/proxy-route.ts
import http from "node:http";
var LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|::1)$/i;
function bypassed(host, list) {
  return list.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).some((entry) => entry === "*" || entry === host || entry.startsWith(".") && host.endsWith(entry));
}
function proxyFor(target, env = process.env) {
  const host = target.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (LOOPBACK.test(host)) return null;
  const raw = (env.HTTPS_PROXY || env.https_proxy || "").trim();
  if (!raw) return null;
  if (bypassed(host, env.NO_PROXY || env.no_proxy || "")) return null;
  let url;
  try {
    url = new URL(raw.includes("://") ? raw : `http://${raw}`);
  } catch {
    throw new Error("HTTPS_PROXY is not a valid URL");
  }
  if (url.protocol !== "http:") throw new Error("HTTPS_PROXY must be an http:// proxy URL");
  const user = decodeURIComponent(url.username);
  const pass = decodeURIComponent(url.password);
  return {
    host: url.hostname.replace(/^\[|\]$/g, ""),
    port: Number(url.port || 80),
    ...user || pass ? { authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}` } : {}
  };
}
var ProxyRefusedError = class extends Error {
  constructor(status) {
    super(status === 407 ? "the network's proxy needs credentials (HTTP 407): put them in HTTPS_PROXY as http://user:password@host:port" : `the network's proxy refused the connection (HTTP ${status})`);
    this.status = status;
  }
  status;
};
function connectVia(route, host, port) {
  const authority = host.includes(":") ? `[${host}]:${port}` : `${host}:${port}`;
  const req = http.request({
    host: route.host,
    port: route.port,
    method: "CONNECT",
    path: authority,
    agent: false,
    headers: { Host: authority, ...route.authorization ? { "Proxy-Authorization": route.authorization } : {} }
  });
  const socket = new Promise((resolve, reject) => {
    req.on("connect", (res, sock, head) => {
      if (res.statusCode !== 200) {
        sock.destroy();
        reject(new ProxyRefusedError(res.statusCode ?? 0));
        return;
      }
      if (head.length) sock.unshift(head);
      resolve(sock);
    });
    req.on("response", (res) => {
      res.resume();
      reject(new ProxyRefusedError(res.statusCode ?? 0));
    });
    req.on("error", reject);
  });
  req.end();
  return { socket, abort: () => req.destroy() };
}

// src/client/ws-client.ts
import { createHash as createHash2, randomBytes } from "node:crypto";
import http2 from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { Duplex } from "node:stream";
import tls from "node:tls";

// src/client/ws-frame.ts
var OP = { cont: 0, text: 1, binary: 2, close: 8, ping: 9, pong: 10 };
var WsProtocolError = class extends Error {
};
function encodeFrame(opcode, payload, mask, fin = true) {
  const n = payload.length;
  const b0 = (fin ? 128 : 0) | opcode;
  const m = mask ? 128 : 0;
  let head;
  if (n < 126) head = Buffer.from([b0, m | n]);
  else if (n < 65536) head = Buffer.from([b0, m | 126, n >> 8, n & 255]);
  else {
    head = Buffer.alloc(10);
    head[0] = b0;
    head[1] = m | 127;
    head.writeBigUInt64BE(BigInt(n), 2);
  }
  if (!mask) return Buffer.concat([head, payload]);
  const body = Buffer.from(payload);
  for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
  return Buffer.concat([head, mask, body]);
}
var FrameParser = class {
  constructor(maxPayload = 16 * 1024 * 1024) {
    this.maxPayload = maxPayload;
  }
  maxPayload;
  buf = Buffer.alloc(0);
  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    const out = [];
    for (; ; ) {
      if (this.buf.length < 2) return out;
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      if (b0 & 112) throw new WsProtocolError("reserved bits set");
      if (b1 & 128) throw new WsProtocolError("a server frame must not be masked");
      const opcode = b0 & 15;
      const fin = (b0 & 128) !== 0;
      let n = b1 & 127;
      let off = 2;
      if (n === 126) {
        if (this.buf.length < 4) return out;
        n = this.buf.readUInt16BE(2);
        off = 4;
      } else if (n === 127) {
        if (this.buf.length < 10) return out;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(this.maxPayload)) throw new WsProtocolError("frame too large");
        n = Number(big);
        off = 10;
      }
      if (n > this.maxPayload) throw new WsProtocolError("frame too large");
      if (opcode >= 8 && (n > 125 || !fin)) throw new WsProtocolError("bad control frame");
      if (this.buf.length < off + n) return out;
      out.push({ fin, opcode, payload: this.buf.subarray(off, off + n) });
      this.buf = this.buf.subarray(off + n);
    }
  }
};

// src/client/ws-client.ts
var TunnelBlockedError = class extends Error {
  constructor(status, detail) {
    super(detail ? `tunnel blocked: ${detail}` : `tunnel blocked (HTTP ${status})`);
    this.status = status;
  }
  status;
};
var GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
function defaultCa() {
  const get = tls.getCACertificates;
  if (!get) return void 0;
  try {
    return [...get("default"), ...get("system")];
  } catch {
    return void 0;
  }
}
function openWebSocket(url, opts) {
  const secure = url.protocol === "https:";
  const key = randomBytes(16).toString("base64");
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const port = Number(url.port || (secure ? 443 : 80));
  return new Promise((resolve, reject) => {
    let done = false;
    let req;
    const connecting = {};
    const settle = (err, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(value);
    };
    const timer = setTimeout(() => {
      connecting.abort?.();
      req?.destroy();
      settle(new Error("tunnel connect timeout"));
    }, opts.timeoutMs ?? 15e3);
    timer.unref();
    const common = {
      host: hostname,
      port,
      path: url.pathname,
      method: "GET",
      headers: {
        Host: url.host,
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": key,
        "Sec-WebSocket-Protocol": opts.protocol,
        ...opts.userAgent ? { "User-Agent": opts.userAgent } : {}
      }
    };
    const outerTls = { ...isIP(hostname) ? {} : { servername: hostname }, rejectUnauthorized: false, ca: opts.ca ?? defaultCa() };
    const upgrade = (tunnelled) => {
      if (done) {
        tunnelled?.destroy();
        return;
      }
      const r = tunnelled ? http2.request({ ...common, createConnection: () => secure ? tls.connect({ ...outerTls, socket: tunnelled }) : tunnelled }) : secure ? https.request({ ...common, ...outerTls, agent: false }) : http2.request({ ...common, agent: false });
      req = r;
      r.on("response", (res) => {
        res.resume();
        settle(new TunnelBlockedError(res.statusCode ?? 0));
      });
      r.on("error", (err) => settle(err));
      r.on("upgrade", (res, sock, head) => {
        const accept = createHash2("sha1").update(key + GUID).digest("base64");
        if (done || res.headers["sec-websocket-accept"] !== accept || res.headers["sec-websocket-protocol"] !== opts.protocol) {
          sock.destroy();
          settle(new TunnelBlockedError(101));
          return;
        }
        const tlsSock = sock;
        const outer = !secure ? "plain" : tlsSock.authorized ? "verified" : "intercepted";
        const outerError = secure && !tlsSock.authorized && tlsSock.authorizationError ? String(tlsSock.authorizationError) : void 0;
        settle(null, { stream: wrap(sock, head, opts.pingMs ?? 3e4), outer, ...outerError ? { outerError } : {} });
      });
      r.end();
    };
    let route;
    try {
      route = proxyFor(url, opts.env ?? process.env);
    } catch (err) {
      settle(err);
      return;
    }
    if (!route) {
      upgrade();
      return;
    }
    const via = connectVia(route, hostname, port);
    connecting.abort = via.abort;
    via.socket.then(upgrade, (err) => settle(err instanceof ProxyRefusedError ? new TunnelBlockedError(err.status, err.message) : err));
  });
}
function wrap(sock, head, pingMs) {
  const parser = new FrameParser();
  let closeSent = false;
  const send2 = (opcode, payload, cb) => {
    sock.write(encodeFrame(opcode, payload, randomBytes(4)), cb);
  };
  const duplex = new Duplex({
    read() {
      sock.resume();
    },
    write(chunk, _enc, cb) {
      send2(OP.binary, chunk, cb);
    },
    final(cb) {
      if (!closeSent) {
        closeSent = true;
        send2(OP.close, Buffer.from([3, 232]));
      }
      sock.end();
      cb();
    },
    destroy(err, cb) {
      clearInterval(pinger);
      sock.destroy();
      cb(err);
    }
  });
  const failFrame = (err) => {
    setImmediate(() => duplex.destroy(err));
  };
  const onData = (chunk) => {
    let frames;
    try {
      frames = parser.push(chunk);
    } catch (err) {
      failFrame(err instanceof WsProtocolError ? err : new WsProtocolError(String(err)));
      return;
    }
    for (const f of frames) {
      if (f.opcode === OP.binary || f.opcode === OP.cont) {
        if (!duplex.push(Buffer.from(f.payload))) sock.pause();
      } else if (f.opcode === OP.ping) {
        send2(OP.pong, Buffer.from(f.payload));
      } else if (f.opcode === OP.close) {
        if (!closeSent) {
          closeSent = true;
          send2(OP.close, Buffer.from(f.payload.subarray(0, 2)));
        }
        duplex.push(null);
        sock.end();
      } else if (f.opcode === OP.text) {
        failFrame(new WsProtocolError("text frame on a binary tunnel"));
      }
    }
  };
  sock.on("data", onData);
  sock.on("end", () => duplex.push(null));
  sock.on("error", (err) => duplex.destroy(err));
  sock.on("close", () => {
    clearInterval(pinger);
    if (!duplex.destroyed) duplex.destroy();
  });
  const pinger = setInterval(() => send2(OP.ping, Buffer.alloc(0)), pingMs);
  pinger.unref();
  if (head.length) onData(head);
  return duplex;
}

// src/client/poll-client.ts
var SessionGoneError = class extends Error {
  constructor() {
    super("tunnel session gone");
  }
};
var EMPTY = Buffer.alloc(0);
var MAX_ANSWER2 = RESPONSE_HEAD + MAX_DOWN;
var FATAL_STATUS = /* @__PURE__ */ new Set([400, 403, 429]);
var delay = (ms) => new Promise((r) => setTimeout(r, ms));
function isBusy(r) {
  if (r.status !== 503 || r.body.length > 4096) return false;
  try {
    return JSON.parse(r.body.toString("utf8")).error?.type === TUNNEL_BUSY;
  } catch {
    return false;
  }
}
function settings(o) {
  return { timeoutMs: o.timeoutMs ?? 15e3, waitMs: o.waitMs ?? POLL_WAIT_MS, retryForMs: o.retryForMs ?? 3e4, busyForMs: o.busyForMs ?? 3e5, coalesceMs: o.coalesceMs ?? 5 };
}
function makeExchanger(base, o) {
  const secure = base.protocol === "https:";
  const hostname = base.hostname.replace(/^\[|\]$/g, "");
  const port = Number(base.port || (secure ? 443 : 80));
  const outerTls = { ...isIP2(hostname) ? {} : { servername: hostname }, rejectUnauthorized: false, ca: o.ca ?? defaultCa() };
  const route = proxyFor(base, o.env ?? process.env);
  const connectMs = o.timeoutMs ?? 15e3;
  const agent = secure ? new https2.Agent({ keepAlive: true, maxSockets: 2, ...outerTls }) : new http3.Agent({ keepAlive: true, maxSockets: 2 });
  if (route) {
    agent.createConnection = (_opts, cb) => {
      const via = connectVia(route, hostname, port);
      let settled = false;
      const once = (err, sock) => {
        if (settled) {
          sock?.destroy();
          return;
        }
        settled = true;
        clearTimeout(timer);
        cb(err, sock);
      };
      const timer = setTimeout(() => {
        once(new Error("tunnel connect timeout"));
        via.abort();
      }, connectMs);
      via.socket.then(
        (sock) => once(null, secure ? tls2.connect({ ...outerTls, socket: sock }) : sock),
        (err) => once(err instanceof ProxyRefusedError ? new TunnelBlockedError(err.status, err.message) : err)
      );
      return void 0;
    };
  }
  const post = (body, timeoutMs) => new Promise((resolve, reject) => {
    const req = (secure ? https2 : http3).request({
      host: hostname,
      port,
      path: POLL_PATH,
      method: "POST",
      agent,
      ...secure ? outerTls : {},
      headers: {
        Host: base.host,
        "Content-Type": "application/octet-stream",
        "Content-Length": String(body.length),
        ...o.userAgent ? { "User-Agent": o.userAgent } : {}
      }
    }, (res) => {
      const sock = res.socket;
      const outer = !secure ? "plain" : sock?.authorized ? "verified" : "intercepted";
      const outerError = secure && !sock?.authorized && sock?.authorizationError ? String(sock.authorizationError) : void 0;
      const chunks = [];
      let size = 0;
      res.on("data", (c) => {
        size += c.length;
        if (size > MAX_ANSWER2) {
          req.destroy(new Error("tunnel answer too large"));
          return;
        }
        chunks.push(c);
      });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks), outer, ...outerError ? { outerError } : {} }));
      res.on("error", reject);
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error("tunnel exchange timeout")));
    req.on("error", reject);
    req.end(body);
  });
  return { post, destroy: () => agent.destroy() };
}
var PollStream = class {
  constructor(ex, session, opts) {
    this.ex = ex;
    this.session = session;
    this.o = settings(opts);
    this.duplex = new Duplex2({
      read: () => void 0,
      write: (chunk, _enc, cb) => {
        this.pending.push(Buffer.from(chunk));
        this.pendingSize += chunk.length;
        if (this.pendingSize > MAX_UP) this.held.push(() => cb());
        else cb();
        this.kickUp();
      },
      final: (cb) => {
        this.finishing = true;
        this.kickUp();
        cb();
      },
      destroy: (err, cb) => {
        this.shutdown(true);
        cb(err);
      }
    });
    void this.downLoop();
  }
  ex;
  session;
  duplex;
  o;
  /** Upstream bytes the proxy has confirmed. */
  sent = 0;
  /** Downstream bytes received. */
  received = 0;
  pending = [];
  pendingSize = 0;
  held = [];
  upRunning = false;
  finishing = false;
  closed = false;
  kickUp() {
    if (!this.upRunning && !this.closed) void this.upLoop();
  }
  async upLoop() {
    this.upRunning = true;
    try {
      await delay(this.o.coalesceMs);
      while (!this.closed && this.pendingSize > 0) {
        const data = this.takePending();
        await this.exchange({ session: this.session, upOffset: this.sent, ack: this.received, close: false, poll: false, open: false, data }, this.o.timeoutMs);
        this.sent += data.length;
        while (this.held.length > 0 && this.pendingSize <= MAX_UP) this.held.shift()();
      }
      if (this.finishing && !this.closed && this.pendingSize === 0) this.shutdown(true);
    } catch (err) {
      this.fail(err);
    } finally {
      this.upRunning = false;
    }
    if (!this.closed && this.pendingSize > 0) this.kickUp();
  }
  takePending() {
    const all = Buffer.concat(this.pending);
    const data = all.subarray(0, MAX_UP);
    const rest = all.subarray(MAX_UP);
    this.pending = rest.length > 0 ? [rest] : [];
    this.pendingSize = rest.length;
    return data;
  }
  async downLoop() {
    try {
      while (!this.closed) {
        const r = await this.exchange({ session: this.session, upOffset: this.sent, ack: this.received, close: false, poll: true, open: false, data: EMPTY }, this.o.waitMs + this.o.timeoutMs);
        if (this.closed) return;
        if (r.downOffset > this.received) throw new Error("tunnel stream out of order");
        const skip = this.received - r.downOffset;
        if (skip < r.data.length) {
          const fresh = Buffer.from(r.data.subarray(skip));
          this.received += fresh.length;
          this.duplex.push(fresh);
        }
        if (r.closed) {
          this.duplex.push(null);
          this.shutdown(true);
          return;
        }
      }
    } catch (err) {
      this.fail(err);
    }
  }
  async exchange(req, timeoutMs) {
    const body = encodeRequest(req);
    let firstFailure = 0;
    let firstBusy = 0;
    let wait = 250;
    for (; ; ) {
      if (this.closed) throw new Error("tunnel closed");
      let failure;
      let busy = false;
      try {
        const r = await this.ex.post(body, timeoutMs);
        if (r.status === 200) return decodeResponse(r.body);
        if (r.status === 404) throw new SessionGoneError();
        failure = new TunnelBlockedError(r.status);
        if (FATAL_STATUS.has(r.status)) throw failure;
        busy = isBusy(r);
      } catch (err) {
        if (err instanceof SessionGoneError || err instanceof PollFormatError) throw err;
        if (err instanceof TunnelBlockedError && FATAL_STATUS.has(err.status)) throw err;
        failure = err;
      }
      if (busy) {
        const t2 = Date.now();
        if (firstBusy === 0) firstBusy = t2;
        if (t2 - firstBusy >= this.o.busyForMs) throw failure;
        firstFailure = 0;
        await delay(Math.min(wait, 1e3));
        wait = Math.min(wait * 2, 4e3);
        continue;
      }
      const t = Date.now();
      if (firstFailure === 0) firstFailure = t;
      if (t - firstFailure >= this.o.retryForMs) throw failure;
      await delay(wait);
      wait = Math.min(wait * 2, 4e3);
    }
  }
  fail(err) {
    if (this.closed) return;
    this.closed = true;
    this.ex.destroy();
    this.duplex.destroy(err);
  }
  shutdown(sendClose) {
    if (this.closed) return;
    this.closed = true;
    if (sendClose) {
      const bye = encodeRequest({ session: this.session, upOffset: this.sent, ack: this.received, close: true, poll: false, open: false, data: EMPTY });
      this.ex.post(bye, 5e3).catch(() => void 0).finally(() => this.ex.destroy());
    } else {
      this.ex.destroy();
    }
    if (!this.duplex.destroyed) this.duplex.destroy();
  }
};
async function openPollStream(base, opts = {}) {
  const ex = makeExchanger(base, opts);
  const session = randomBytes2(SESSION_BYTES);
  const open2 = encodeRequest({ session, upOffset: 0, ack: 0, close: false, poll: false, open: true, data: EMPTY });
  const o = settings(opts);
  let first;
  let firstFailure = 0;
  let wait = 100;
  while (first === void 0) {
    try {
      first = await ex.post(open2, o.timeoutMs);
    } catch (err) {
      const t = Date.now();
      if (firstFailure === 0) firstFailure = t;
      if (err.code !== "ECONNRESET" || t - firstFailure >= o.retryForMs) {
        ex.destroy();
        throw err;
      }
      await delay(wait);
      wait = Math.min(wait * 2, 4e3);
    }
  }
  if (first.status !== 200) {
    ex.destroy();
    throw new TunnelBlockedError(first.status);
  }
  let answered;
  try {
    answered = decodeResponse(first.body).session;
  } catch {
  }
  if (!answered?.equals(session)) {
    ex.destroy();
    throw new TunnelBlockedError(200, "the answer is not the tunnel's (a filter's page?)");
  }
  const stream = new PollStream(ex, session, opts).duplex;
  return { stream, outer: first.outer, ...first.outerError ? { outerError: first.outerError } : {} };
}

// src/client/inner.ts
var IdentityMismatchError = class extends Error {
  constructor(received) {
    super("tunnel identity mismatch");
    this.received = received;
  }
  received;
};
async function connectInner(base, pins, opts = {}) {
  const outerOpts = { timeoutMs: opts.timeoutMs, ca: opts.ca, userAgent: opts.userAgent, env: opts.env };
  const ws = opts.transport === "post" ? await openPollStream(base, outerOpts) : await openWebSocket(new URL(TUNNEL_PATH, base), { protocol: TUNNEL_PROTOCOL, ...outerOpts });
  opts.onOuter?.({ outer: ws.outer, ...ws.outerError ? { outerError: ws.outerError } : {} });
  const preferred = pins.at(-1);
  const servername = preferred && isPin(preferred) ? sniOfPin(preferred) : TUNNEL_SERVERNAME;
  const socket = tls3.connect({ socket: ws.stream, servername, minVersion: "TLSv1.3", rejectUnauthorized: false, ALPNProtocols: ["http/1.1"] });
  ws.stream.on("close", () => socket.destroy());
  ws.stream.on("end", () => socket.destroy());
  ws.stream.on("error", () => socket.destroy());
  socket.on("close", () => ws.stream.destroy());
  try {
    await new Promise((resolve, reject) => {
      let settled = false;
      const finish = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.off("close", onClose);
        socket.off("secureConnect", onSecure);
        if (err === null) {
          socket.off("error", onError);
          resolve();
          return;
        }
        socket.once("close", () => socket.off("error", onError));
        reject(err);
      };
      const onError = (err) => finish(err);
      const onClose = () => finish(new Error("tunnel closed during handshake"));
      const onSecure = () => finish(null);
      const timer = setTimeout(() => finish(new Error("tunnel handshake timeout")), opts.timeoutMs ?? 15e3);
      timer.unref();
      socket.on("error", onError);
      socket.on("close", onClose);
      socket.on("secureConnect", onSecure);
    });
  } catch (err) {
    socket.destroy();
    throw err;
  }
  socket.on("error", () => socket.destroy());
  const peer = peerCertificate(socket);
  const received = peer ? pinOfSpki(peer.publicKey.export({ type: "spki", format: "der" })) : "none";
  if (!pins.includes(received)) {
    socket.destroy();
    throw new IdentityMismatchError(received);
  }
  return socket;
}

// src/client/enroll.ts
var EnrollError = class extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.code = code;
  }
  code;
};
var REFUSALS = /* @__PURE__ */ new Set(["code_used", "code_expired", "code_invalid", "tunnel_not_allowed"]);
var ENROLL_ADVICE = {
  code_used: "this connection code was already used. If it was not you, someone else has enrolled with it: make a new code in the console (that cuts them off) and tell an administrator.",
  code_expired: "this connection code lapsed (a code works for 30 minutes): make a new one in the console.",
  code_invalid: "the proxy does not know this connection code (a newer one replaced it, or the device was removed): make a new one in the console.",
  tunnel_not_allowed: "this device is not allowed to use the tunnel: switch its tunnel on in the console, then make a new code.",
  identity_mismatch: "the proxy presented a key that is not in the code: possible interception. Nothing was sent.",
  unavailable: "the proxy could not be reached through the tunnel."
};
async function enrollWithCode(code, opts) {
  const { key, saved } = newDeviceKey();
  await enrollKey(code, key, opts);
  return saved;
}
async function enrollKey(code, key, opts) {
  const connect = opts.connect ?? connectInner;
  const hosts = [code.url, ...code.urls ?? []].map((u) => new URL(u));
  const transports = opts.transport === "auto" ? ["ws", "post"] : [opts.transport === "post" ? "post" : "ws"];
  let first = null;
  for (const transport of transports) {
    for (const host of hosts) {
      let socket;
      try {
        socket = await connect(host, code.pins, { ca: opts.ca, userAgent: opts.userAgent, env: opts.env, transport });
      } catch (err) {
        if (err instanceof IdentityMismatchError) throw new EnrollError("identity_mismatch", ENROLL_ADVICE.identity_mismatch);
        if (err instanceof TunnelBlockedError && (err.status === 429 || err.status === 503)) {
          throw new EnrollError("unavailable", `the proxy refused the tunnel (HTTP ${err.status}): try again in a few minutes`, { cause: err });
        }
        first ??= err instanceof Error ? err : new Error(String(err));
        continue;
      }
      try {
        await enrollDevice(socket, host.host, key, code.enroll);
        return;
      } catch (err) {
        if (err instanceof DeviceRefusedError) {
          if (REFUSALS.has(err.code)) throw new EnrollError(err.code, ENROLL_ADVICE[err.code]);
          throw new EnrollError("unavailable", `the proxy refused the enrolment (HTTP ${err.status} ${err.code}): ${err.message}`);
        }
        first ??= err instanceof Error ? err : new Error(String(err));
      } finally {
        socket.destroy();
      }
    }
  }
  throw new EnrollError("unavailable", `${ENROLL_ADVICE.unavailable} ${first ? first.message : ""}`.trim(), { cause: first ?? void 0 });
}

// src/client/local-server.ts
import { createHash as createHash3, randomBytes as randomBytes3, timingSafeEqual } from "node:crypto";
import http5 from "node:http";

// src/client/tunnel-agent.ts
import http4 from "node:http";
var TUNNEL_AGENT_MAX_SOCKETS = 4;
function canSwitch(err) {
  if (err instanceof IdentityMismatchError || err instanceof BackoffError || err instanceof DeviceRefusedError) return false;
  if (err instanceof TunnelBlockedError && (err.status === 429 || err.status === 503)) return false;
  return true;
}
function reasonOf(err) {
  if (err instanceof TunnelBlockedError) return err.status === 101 || err.status === 200 ? err.message : `HTTP ${err.status}`;
  return err instanceof Error ? err.message : String(err);
}
var BackoffError = class extends Error {
  constructor(waitMs) {
    super("tunnel identity mismatch - waiting before retry");
    this.waitMs = waitMs;
  }
  waitMs;
};
var baseAddRequest = http4.Agent.prototype.addRequest;
var TunnelAgent = class extends http4.Agent {
  constructor(target, backoff, events = {}) {
    super({ keepAlive: true, maxSockets: TUNNEL_AGENT_MAX_SOCKETS, maxFreeSockets: TUNNEL_AGENT_MAX_SOCKETS });
    this.target = target;
    this.backoff = backoff;
    this.events = events;
    this.mode = target.transport ?? "auto";
    this.using = this.mode === "post" ? "post" : "ws";
    this.connect = target.connect ?? connectInner;
    this.pins = [...target.pins];
    this.targets = [target.url, ...target.urls ?? []];
    this.on("free", () => this.drain());
  }
  target;
  backoff;
  events;
  /** Tunnels being opened: not yet in `sockets`, where Node would count them. */
  opening = 0;
  /** Requests waiting for a tunnel, in arrival order. */
  waiting = [];
  using;
  mode;
  connect;
  pins;
  /** Every host the code names, first one first; `preferred` indexes it. */
  targets;
  preferred = 0;
  /** Destroyed: no tunnel is opened any more, and one still opening is closed when it arrives. */
  closed = false;
  /**
   * The pins new tunnels are checked against (and the newest one asked for),
   * from now on: what pin-sync learned through a pinned tunnel. Tunnels
   * already open keep going.
   */
  setPins(pins) {
    this.pins = [...pins];
  }
  get transport() {
    return this.using;
  }
  live() {
    let n = this.opening;
    for (const list of Object.values(this.sockets)) n += list?.length ?? 0;
    for (const list of Object.values(this.freeSockets)) n += list?.length ?? 0;
    return n;
  }
  hasFree() {
    return Object.values(this.freeSockets).some((list) => list?.some((s) => !s.destroyed));
  }
  canServe() {
    return this.hasFree() || this.live() < TUNNEL_AGENT_MAX_SOCKETS;
  }
  /** Called by http.ClientRequest for every request; not in @types/node. */
  addRequest(req, options) {
    if (!this.canServe()) {
      this.waiting.push({ req, options });
      req.once("close", () => {
        const i = this.waiting.findIndex((w) => w.req === req);
        if (i >= 0) this.waiting.splice(i, 1);
      });
      return;
    }
    baseAddRequest.call(this, req, options);
  }
  drain() {
    while (this.waiting.length > 0 && this.canServe()) {
      const next = this.waiting.shift();
      if (next.req.destroyed) continue;
      baseAddRequest.call(this, next.req, next.options);
    }
  }
  /** Whether destroy() ran: the agent opens nothing any more. */
  get destroyed() {
    return this.closed;
  }
  destroy() {
    this.closed = true;
    for (const { req } of this.waiting.splice(0)) {
      const err = new Error("tunnel agent closed");
      req.destroy(err);
      process.nextTick(() => req.emit("error", err));
    }
    super.destroy();
  }
  // Node calls this with a callback for asynchronous sockets; returning nothing
  // tells it to wait for the callback.
  createConnection(_options, callback) {
    const done = callback ?? (() => void 0);
    if (this.closed) {
      done(new Error("tunnel agent closed"), void 0);
      return void 0;
    }
    const wait = this.backoff.blockedMs();
    if (wait > 0) {
      done(new BackoffError(wait), void 0);
      return void 0;
    }
    this.opening += 1;
    const dial2 = async (host, transport) => {
      const socket = await this.connect(this.targets[host], this.pins, { ca: this.target.ca, userAgent: this.target.userAgent, env: this.target.env, transport, onOuter: (i) => this.events.onOuter?.(i) });
      if (!this.target.device) return socket;
      try {
        await proveDevice(socket, this.targets[host].host, this.target.device);
      } catch (err) {
        socket.destroy();
        throw err;
      }
      return socket;
    };
    const hosts = this.targets.map((_, i) => (this.preferred + i) % this.targets.length);
    const transports = this.mode === "auto" ? this.using === "ws" ? ["ws", "post"] : ["post"] : [this.using === "post" ? "post" : "ws"];
    const chain = transports.flatMap((transport) => hosts.map((host) => ({ host, transport })));
    let firstErr = null;
    const run = (i) => {
      const at = chain[i];
      return dial2(at.host, at.transport).then(
        (socket) => {
          if (this.preferred !== at.host) this.preferred = at.host;
          if (this.mode === "auto" && this.using !== "post" && at.transport === "post") {
            this.using = "post";
            this.events.onTransport?.("post", firstErr === null ? null : `websocket blocked: ${reasonOf(firstErr)}`);
          }
          return socket;
        },
        (err) => {
          if (!(err instanceof Error)) throw err;
          if (firstErr === null) firstErr = err;
          if (i + 1 < chain.length && canSwitch(err)) return run(i + 1);
          throw err instanceof IdentityMismatchError || err instanceof DeviceRefusedError ? err : firstErr;
        }
      );
    };
    run(0).then(
      (socket) => {
        this.opening -= 1;
        if (this.closed) {
          socket.destroy();
          done(new Error("tunnel agent closed"), void 0);
          return;
        }
        this.backoff.success();
        this.events.onConnected?.();
        socket.once("close", () => process.nextTick(() => this.drain()));
        done(null, socket);
      },
      (err) => {
        this.opening -= 1;
        if (err instanceof IdentityMismatchError) {
          this.backoff.failure();
          this.events.onMismatch?.(err.received);
        }
        if (err instanceof DeviceRefusedError) this.events.onRefused?.(err.code, err.message);
        done(err, void 0);
        this.drain();
      }
    );
    return void 0;
  }
};

// src/client/local-server.ts
var HEALTH_STATUS = { ok: 200, restarting: 503, unavailable: 503, reconnecting: 503, blocked: 502, failed: 502 };
var HEALTH_FRESH_MS = 2e4;
var HEALTH_CACHE_MS = 25e3;
var HEALTH_TIMEOUT_MS = 2500;
var RETRY_AFTER = { restarting: "30", unavailable: "30", reconnecting: "5" };
function blockedBy(err) {
  return err instanceof BackoffError || err instanceof IdentityMismatchError || err instanceof DeviceRefusedError || err instanceof TunnelBlockedError && (err.status === 401 || err.status === 403 || err.status === 429);
}
function stateOf(status, body) {
  if (status >= 200 && status < 300) return "ok";
  if (status === 401 || status === 402 || status === 403 || status === 429) return "blocked";
  if (status === 503) {
    let word;
    try {
      word = JSON.parse(body).status;
    } catch {
    }
    return word === "draining" ? "restarting" : "unavailable";
  }
  return "failed";
}
function newLocalKey() {
  return `o1gwl_${randomBytes3(32).toString("base64url")}`;
}
function hashLocalKey(key) {
  return createHash3("sha256").update(key, "utf8").digest("hex");
}
var HOP = /* @__PURE__ */ new Set(["connection", "keep-alive", "proxy-authorization", "proxy-connection", "te", "trailer", "transfer-encoding", "upgrade", "host", "authorization", "x-api-key"]);
var LOOPBACK2 = /* @__PURE__ */ new Set(["127.0.0.1", "localhost", "[::1]"]);
function send(res, status, message) {
  const body = JSON.stringify({ type: "error", error: { type: "tunnel_error", message } });
  res.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(body) }).end(body);
}
function keyOf2(req) {
  const bearer = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization ?? "").trim());
  if (bearer) return bearer[1].trim();
  const k = req.headers["x-api-key"];
  return typeof k === "string" && k.trim() ? k.trim() : void 0;
}
function sameHash(a, b) {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}
var REPLAY_MAX_BYTES = 10 * 1024 * 1024;
var DRAIN_REPLAY_MS = 6e4;
var DRAIN_REPLAY_DELAY_MS = 1e3;
function deadTunnel(err, reusedSocket) {
  if (err instanceof SessionGoneError) return true;
  const code = err?.code;
  return reusedSocket && (code === "ECONNRESET" || code === "EPIPE");
}
function describeError(err) {
  if (err instanceof BackoffError) return `tunnel identity mismatch - waiting before retry (${Math.ceil(err.waitMs / 6e4)} min)`;
  if (err instanceof IdentityMismatchError) return "tunnel identity mismatch";
  if (err instanceof TunnelBlockedError) return err.message;
  if (err instanceof DeviceRefusedError) return "the proxy does not accept this device's key - run setup again with a new connection code";
  return "tunnel unavailable";
}
function startLocalServer(o) {
  const now = o.now ?? Date.now;
  let lastAnswer = Number.NEGATIVE_INFINITY;
  let known = null;
  let probing = null;
  const remember = (state) => {
    known = { state, at: now() };
    if (state === "ok") lastAnswer = known.at;
    return state;
  };
  const probe = () => probing ??= new Promise((resolve) => {
    let done = false;
    const finish = (state) => {
      if (!done) {
        done = true;
        resolve(state);
      }
    };
    const req = http5.request({
      agent: o.agent,
      method: "GET",
      path: "/health",
      setHost: false,
      headers: { host: o.target.host, accept: "application/json" }
    }, (up) => {
      let body = "";
      up.setEncoding("utf8");
      up.on("data", (c) => {
        if (body.length < 4096) body += c;
      });
      up.on("end", () => finish(stateOf(up.statusCode ?? 0, body)));
      up.on("error", () => finish("reconnecting"));
    });
    req.setTimeout(o.healthTimeoutMs ?? HEALTH_TIMEOUT_MS, () => req.destroy(new Error("health check timeout")));
    req.on("error", (err) => finish(blockedBy(err) ? "blocked" : "reconnecting"));
    req.end();
  }).then((state) => {
    probing = null;
    return remember(state);
  });
  const health = async () => {
    const t = now();
    if (t - lastAnswer < HEALTH_FRESH_MS) return "ok";
    if (known && t - known.at < HEALTH_CACHE_MS) return known.state;
    return probe();
  };
  const answerHealth = (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.setHeader("allow", "GET, HEAD");
      return send(res, 405, "method not allowed");
    }
    req.resume();
    void health().then((state) => {
      const body = JSON.stringify({ status: state });
      const retry = RETRY_AFTER[state];
      res.writeHead(HEALTH_STATUS[state], { "content-type": "application/json", "content-length": Buffer.byteLength(body), "cache-control": "no-store", ...retry ? { "retry-after": retry } : {} });
      res.end(req.method === "HEAD" ? void 0 : body);
    }, () => send(res, 502, "health check failed"));
  };
  const server = http5.createServer((req, res) => {
    const started = Date.now();
    const route = (req.url ?? "/").split("?")[0].slice(0, 200);
    const hostname = String(req.headers.host ?? "").toLowerCase().replace(/:\d+$/, "");
    if (!LOOPBACK2.has(hostname)) return send(res, 403, "this endpoint answers on 127.0.0.1 only");
    if (req.headers.origin !== void 0) return send(res, 403, "browser requests are not accepted");
    if (route === "/health") {
      if (req.headers["sec-fetch-site"] !== void 0 || req.headers["sec-fetch-dest"] !== void 0) return send(res, 403, "browser requests are not accepted");
      return answerHealth(req, res);
    }
    const key = keyOf2(req);
    if (!key || !sameHash(hashLocalKey(key), o.localKeyHash)) return send(res, 401, "invalid or missing local key");
    const headers = {};
    for (const [name, value] of Object.entries(req.headers)) if (!HOP.has(name) && value !== void 0) headers[name] = value;
    headers.host = o.target.host;
    const once = req.headers["x-o1gw-conversation-id"] !== void 0 || req.headers["x-o1gw-conversation-transfer"] !== void 0;
    const drainUntil = now() + DRAIN_REPLAY_MS;
    let kept = [];
    let keptBytes = 0;
    req.on("data", (c) => {
      if (!kept) return;
      keptBytes += c.length;
      if (keptBytes > REPLAY_MAX_BYTES) kept = null;
      else kept.push(c);
    });
    let upstream;
    const forward = (replay) => {
      const via = replay ? { createConnection: (opts, cb) => o.agent.createConnection(opts, cb) } : { agent: o.agent };
      const current = http5.request({ ...via, method: req.method, path: req.url, headers, setHost: false }, (up) => {
        if (up.statusCode === 503 && up.headers["x-o1gw-refused"] === "draining" && kept && !res.headersSent && now() < drainUntil) {
          up.resume();
          for (const list of Object.values(o.agent.freeSockets)) for (const s of list ?? []) s.destroy();
          o.log?.(`${req.method} ${route} retry: the gateway is handing over to another instance`);
          remember("reconnecting");
          const again = () => {
            setTimeout(() => {
              if (kept && !res.destroyed) forward(true);
            }, DRAIN_REPLAY_DELAY_MS);
          };
          if (req.readableEnded) again();
          else {
            req.once("end", again);
            req.resume();
          }
          return;
        }
        const out = {};
        for (const [name, value] of Object.entries(up.headers)) if (!HOP.has(name) && value !== void 0) out[name] = value;
        if ((up.statusCode ?? 502) < 500) lastAnswer = now();
        res.writeHead(up.statusCode ?? 502, out);
        up.pipe(res);
        up.on("error", () => res.destroy());
        up.on("end", () => o.log?.(`${req.method} ${route} status=${up.statusCode} total=${Date.now() - started}ms`));
      });
      upstream = current;
      current.on("error", (err) => {
        if (!replay && !once && !res.headersSent && kept && deadTunnel(err, current.reusedSocket)) {
          o.log?.(`${req.method} ${route} retry: the tunnel was gone`);
          const again = () => {
            if (kept && !res.destroyed) forward(true);
            else if (!res.destroyed) send(res, 502, describeError(err));
          };
          if (req.readableEnded) again();
          else {
            req.once("end", again);
            req.resume();
          }
          return;
        }
        const unsent = once && !replay && !res.headersSent && deadTunnel(err, current.reusedSocket);
        const reason = unsent ? "tunnel connection lost - not sent again, the gateway may have received this conversation request" : describeError(err);
        o.log?.(`${req.method} ${route} failed: ${reason}`);
        lastAnswer = Number.NEGATIVE_INFINITY;
        remember(blockedBy(err) ? "blocked" : "reconnecting");
        if (res.headersSent) res.destroy();
        else if (err instanceof TunnelBlockedError && err.status === 429) send(res, 429, "Too many attempts");
        else send(res, 502, reason);
      });
      if (replay) current.end(Buffer.concat(kept ?? []));
      else req.pipe(current);
    };
    forward(false);
    res.on("close", () => {
      if (!res.writableFinished) upstream.destroy();
    });
    req.on("error", () => upstream.destroy());
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(o.port, "127.0.0.1", () => {
      server.off("error", reject);
      resolve(server);
    });
  });
}

// src/client/remote.ts
import { createHash as createHash4, randomBytes as randomBytes4 } from "node:crypto";
import http6 from "node:http";
import https3 from "node:https";
import { isIP as isIP3 } from "node:net";

// src/shared/remote-protocol.ts
var REMOTE_PROTOCOL = "o1gw-remote.v1";
var REMOTE_AGENT_PATH = "/remote/agent";
var LIMITS = {
  /** Any frame but a hello, as text. */
  frameBytes: 256 * 1024,
  /** A hello's `history`, as text; the hello itself may be frameBytes + historyBytes. */
  historyBytes: 512 * 1024,
  /** An `input.text`. */
  inputBytes: 64 * 1024,
  /** Outbound bytes queued for one viewer before it is closed with `bye busy`. */
  viewerQueueBytes: 512 * 1024,
  /** A peer-chosen name, id, model, version, mode or outcome (they reach the store, the audit log, an alert): characters. */
  nameChars: 128,
  /** A hello's `cwd_hint`: characters. */
  pathChars: 512,
  /** Decision requests open at once on one session; one more ends the session (`protocol`). */
  pendingMax: 64,
  /** The longest a decision request stays open, whatever `expires_at` says. */
  decisionMs: 36e5,
  /** Each side pings this often. */
  pingMs: 3e4,
  /** A peer silent this long is gone. */
  deadMs: 9e4,
  /** An agent gone this long ends the session (`idle`). */
  reconnectMs: 6e5,
  /** An ended session stays listed, and its `remote_id` re-opens for the same `session_id`, this long. */
  listedMs: 4 * 36e5,
  /** What a snapshot's `history` tail may hold: bytes of event text, and events, whichever runs out first. */
  snapshotHistoryBytes: 64 * 1024,
  snapshotEvents: 200,
  /** The events one page of the transcript API serves. */
  historyPage: 100
};

// src/client/remote.ts
var GUID2 = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
var DIAL_MS = 15e3;
var HELLO_MS = 1e4;
var UNACKED_MAX_BYTES = 4 * 1024 * 1024;
var BACKOFF_MIN_MS = 1e3;
var BACKOFF_MAX_MS = 3e4;
var FATAL = /* @__PURE__ */ new Set(["taken_over", "revoked", "plan", "limit", "protocol", "unauthenticated"]);
var tunnels = /* @__PURE__ */ new WeakMap();
function bindTunnel(connection, tunnel) {
  tunnels.set(connection, tunnel);
}
function dial(via, apiKey) {
  const key = randomBytes4(16).toString("base64");
  const hostname = via.url.hostname.replace(/^\[|\]$/g, "");
  const secure = via.url.protocol === "https:";
  const port = Number(via.url.port || (secure ? 443 : 80));
  const headers = {
    Host: via.url.host,
    Connection: "Upgrade",
    Upgrade: "websocket",
    "Sec-WebSocket-Version": "13",
    "Sec-WebSocket-Key": key,
    "Sec-WebSocket-Protocol": REMOTE_PROTOCOL,
    // Through the tunnel the device is the one whose key the tunnel proved: no token goes on.
    ...apiKey === null ? {} : { Authorization: `Bearer ${apiKey}` }
  };
  return new Promise((resolve, reject) => {
    let done = false;
    const settle = (err, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(value);
    };
    const req = via.agent ? http6.request({ agent: via.agent, method: "GET", path: REMOTE_AGENT_PATH, headers, setHost: false }) : secure ? https3.request({ host: hostname, port, method: "GET", path: REMOTE_AGENT_PATH, headers, agent: false, ...isIP3(hostname) ? {} : { servername: hostname } }) : http6.request({ host: hostname, port, method: "GET", path: REMOTE_AGENT_PATH, headers, agent: false });
    const timer = setTimeout(() => {
      req.destroy();
      settle(new O1ConnectError("tunnel_unavailable", "the remote session's connection timed out"));
    }, DIAL_MS);
    timer.unref();
    req.on("response", (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (c) => {
        if (body.length < 64e3) body += c;
      });
      res.on("end", () => {
        const status = res.statusCode ?? 0;
        let code = "refused";
        let message = `HTTP ${status}`;
        try {
          const j = JSON.parse(body);
          code = j.error?.code ?? code;
          message = j.error?.message ?? message;
        } catch {
        }
        settle(new O1ConnectError("remote_refused", `the remote session was refused (HTTP ${status} ${code}): ${message}`, { cause: { status, code } }));
      });
    });
    req.on("error", (err) => settle(new O1ConnectError("tunnel_unavailable", `the remote session's connection failed: ${err.message}`, { cause: err })));
    req.on("upgrade", (res, sock, head) => {
      const accept = createHash4("sha1").update(key + GUID2).digest("base64");
      if (res.headers["sec-websocket-accept"] !== accept || res.headers["sec-websocket-protocol"] !== REMOTE_PROTOCOL) {
        sock.destroy();
        settle(new O1ConnectError("remote_protocol", "the upgrade was answered by something that is not a remote session's gateway"));
        return;
      }
      settle(null, { sock, head });
    });
    req.end();
  });
}
var Wire = class {
  constructor(sock, head, on) {
    this.sock = sock;
    this.on = on;
    sock.on("data", (c) => this.onData(c));
    sock.on("error", () => {
    });
    sock.on("close", () => {
      if (this.gone) return;
      this.gone = true;
      on.close(this.closeCode ?? 1006);
    });
    if (head.length) this.onData(head);
  }
  sock;
  on;
  parser = new FrameParser(LIMITS.frameBytes + LIMITS.historyBytes);
  partial = null;
  closeSent = false;
  closeCode = null;
  gone = false;
  send(text) {
    if (this.gone || this.sock.destroyed) return false;
    this.sock.write(encodeFrame(OP.text, Buffer.from(text, "utf8"), randomBytes4(4)));
    return true;
  }
  /** A close handshake (code 1000 by default); the socket is cut 2 s later whatever the other side does. */
  close(code = 1e3, reason = "") {
    if (!this.closeSent && !this.sock.destroyed) {
      this.closeSent = true;
      this.closeCode ??= code;
      const r = Buffer.from(reason, "utf8").subarray(0, 100);
      this.sock.write(encodeFrame(OP.close, Buffer.concat([Buffer.from([code >> 8, code & 255]), r]), randomBytes4(4)));
      this.sock.end();
    }
    setTimeout(() => this.sock.destroy(), 2e3).unref();
  }
  destroy() {
    this.sock.destroy();
  }
  onData(chunk) {
    let frames;
    try {
      frames = this.parser.push(chunk);
    } catch (err) {
      void (err instanceof WsProtocolError);
      this.sock.destroy();
      return;
    }
    for (const f of frames) {
      if (f.opcode === OP.text || f.opcode === OP.cont && this.partial) {
        (this.partial ??= []).push(Buffer.from(f.payload));
        if (!f.fin) continue;
        const text = Buffer.concat(this.partial).toString("utf8");
        this.partial = null;
        this.on.message(text);
      } else if (f.opcode === OP.ping) {
        if (!this.sock.destroyed) this.sock.write(encodeFrame(OP.pong, Buffer.from(f.payload), randomBytes4(4)));
      } else if (f.opcode === OP.close) {
        this.closeCode ??= f.payload.length >= 2 ? f.payload.readUInt16BE(0) : 1005;
        if (!this.closeSent) {
          this.closeSent = true;
          if (!this.sock.destroyed) this.sock.write(encodeFrame(OP.close, Buffer.from(f.payload.subarray(0, 2)), randomBytes4(4)));
        }
        this.sock.end();
      } else if (f.opcode === OP.binary) {
        this.sock.destroy();
      }
    }
  }
};
function trimHistory(items) {
  let out = items;
  while (out.length > 0 && Buffer.byteLength(JSON.stringify(out), "utf8") > LIMITS.historyBytes) out = out.slice(Math.max(1, Math.floor(out.length / 4)));
  return out;
}
var Agent = class {
  constructor(o) {
    this.o = o;
    this.model = o.session.model;
    this.approvalMode = o.session.approvalMode;
  }
  o;
  remoteId = "";
  url = "";
  state = "online";
  seq = 0;
  unacked = [];
  unackedBytes = 0;
  lastGatewaySeq = 0;
  wire = null;
  closed = false;
  attempt = 0;
  reconnectTimer = null;
  pinger = null;
  lastSeen = Date.now();
  model;
  approvalMode;
  listeners = /* @__PURE__ */ new Map();
  pending = /* @__PURE__ */ new Map();
  closedWire = null;
  log(line) {
    try {
      this.o.log?.(`remote: ${line}`);
    } catch {
    }
  }
  emit(event, e) {
    for (const fn of this.listeners.get(event) ?? []) {
      try {
        fn(e);
      } catch {
      }
    }
  }
  on(event, fn) {
    let set = this.listeners.get(event);
    if (!set) {
      set = /* @__PURE__ */ new Set();
      this.listeners.set(event, set);
    }
    set.add(fn);
    return () => {
      set.delete(fn);
    };
  }
  hello(resumeSeq) {
    const s = this.o.session;
    return {
      v: 1,
      type: "hello",
      session_id: s.id,
      name: s.name,
      cwd_hint: s.cwd ?? "",
      o1code_version: s.version,
      approval_mode: this.approvalMode,
      model: this.model,
      history: trimHistory(this.o.history()),
      ...resumeSeq !== void 0 ? { resume_seq: resumeSeq } : {}
    };
  }
  /** Dials, says hello, waits for the ready (or a bye): the first time from openRemote, then at every reconnection. */
  connect(first) {
    return dial(this.o.via, this.o.apiKey).then((d) => new Promise((resolve, reject) => {
      let ready = false;
      const timer = setTimeout(() => {
        if (!ready) wire.destroy();
      }, HELLO_MS);
      timer.unref();
      const wire = new Wire(d.sock, d.head, {
        message: (text) => {
          let frame;
          try {
            frame = JSON.parse(text);
          } catch {
            wire.destroy();
            return;
          }
          this.lastSeen = Date.now();
          if (ready) {
            this.onFrame(wire, frame);
            return;
          }
          if (frame.type === "ready") {
            ready = true;
            clearTimeout(timer);
            this.onReady(wire, frame);
            resolve();
          } else if (frame.type === "bye") {
            reject(new O1ConnectError("remote_refused", `the remote session was refused (${frame.reason})`, { cause: { status: 0, code: frame.reason, ...frame.sessions ? { sessions: frame.sessions } : {} } }));
          }
        },
        close: (code) => {
          if (!ready) {
            clearTimeout(timer);
            reject(new O1ConnectError("tunnel_unavailable", `the remote session's connection closed before it was ready (${code})`));
            return;
          }
          if (this.wire === wire) this.onClose(code);
        }
      });
      this.wire = wire;
      wire.send(JSON.stringify(this.hello(first ? void 0 : this.lastGatewaySeq)));
    }));
  }
  onReady(wire, frame) {
    this.remoteId = frame.remote_id;
    this.url = frame.url;
    this.attempt = 0;
    for (const k of this.unacked) if (k.seq > frame.ack_seq) wire.send(k.text);
    if (this.state !== "online") {
      this.state = "online";
      this.emit("state", { state: "online" });
    }
    this.lastSeen = Date.now();
    if (!this.pinger) {
      this.pinger = setInterval(() => {
        if (!this.wire) return;
        if (Date.now() - this.lastSeen > LIMITS.deadMs) {
          this.log("the gateway went silent");
          this.wire.destroy();
          return;
        }
        this.wire.send(JSON.stringify({ v: 1, type: "ping" }));
      }, LIMITS.pingMs);
      this.pinger.unref();
    }
    this.log(`${frame.resumed ? "back on" : "open:"} ${this.remoteId} (${frame.viewers} viewer${frame.viewers === 1 ? "" : "s"})`);
  }
  onFrame(wire, frame) {
    switch (frame.type) {
      case "ack": {
        let i = 0;
        while (i < this.unacked.length && this.unacked[i].seq <= frame.seq) i++;
        for (const k of this.unacked.splice(0, i)) this.unackedBytes -= k.bytes;
        return;
      }
      case "input":
      case "command":
      case "decision": {
        if (frame.seq !== void 0) {
          this.lastGatewaySeq = Math.max(this.lastGatewaySeq, frame.seq);
          wire.send(JSON.stringify({ v: 1, type: "ack", seq: frame.seq }));
        }
        if (frame.type === "input") this.emit("input", { id: frame.id, text: frame.text });
        else if (frame.type === "command") this.emit("command", { id: frame.id, name: frame.name, args: frame.args });
        else {
          const p = this.pending.get(frame.id);
          this.pending.delete(frame.id);
          p?.resolve({ outcome: frame.outcome, payload: frame.payload, by: "remote" });
          this.emit("decision", { id: frame.id, outcome: frame.outcome, payload: frame.payload });
        }
        return;
      }
      case "viewer":
        this.emit("viewer", { op: frame.op, count: frame.count });
        return;
      case "resync":
        this.log("resync asked: the history goes again");
        wire.send(JSON.stringify(this.hello(this.lastGatewaySeq)));
        return;
      case "bye":
        if (FATAL.has(frame.reason)) this.end(frame.reason);
        else {
          this.log(`bye ${frame.reason}: reconnecting`);
          wire.destroy();
        }
        return;
      case "error":
        this.emit("error", { code: frame.code, ...frame.id !== void 0 ? { id: frame.id } : {} });
        return;
      case "ready":
        wire.destroy();
        return;
      case "pong":
        return;
    }
  }
  onClose(code) {
    this.wire = null;
    if (this.closed || this.state === "ended") return;
    if (this.state !== "reconnecting") {
      this.state = "reconnecting";
      this.emit("state", { state: "reconnecting" });
      this.log(`connection closed (${code}): reconnecting`);
    }
    this.scheduleReconnect();
  }
  scheduleReconnect() {
    if (this.closed || this.reconnectTimer) return;
    const delay2 = Math.min(BACKOFF_MIN_MS * 2 ** this.attempt, BACKOFF_MAX_MS);
    this.attempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.closed || this.state === "ended") return;
      this.connect(false).catch((err) => {
        if (this.closed || this.state === "ended") return;
        const cause = err instanceof O1ConnectError && err.code === "remote_refused" ? err.cause : null;
        if (cause && cause.status !== 429 && cause.status !== 503) {
          this.end(cause.status === 401 ? "revoked" : cause.status === 402 || cause.status === 403 ? "plan" : cause.status === 0 ? cause.code : "protocol");
          return;
        }
        this.log(`reconnection failed: ${err instanceof Error ? err.message : String(err)}`);
        this.scheduleReconnect();
      });
    }, delay2);
    this.reconnectTimer.unref();
  }
  stopTimers() {
    if (this.pinger) clearInterval(this.pinger);
    this.pinger = null;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }
  failPending() {
    for (const [id, p] of [...this.pending]) {
      this.pending.delete(id);
      p.reject(new O1ConnectError("decision_closed", `the decision ${id} was not answered: the remote session ended`));
    }
  }
  end(reason) {
    if (this.state === "ended") return;
    this.state = "ended";
    this.stopTimers();
    this.failPending();
    const w = this.wire;
    this.wire = null;
    w?.destroy();
    this.log(`ended: ${reason}`);
    this.emit("state", { state: "ended", reason });
  }
  keep(frame) {
    const text = JSON.stringify(frame);
    const bytes = Buffer.byteLength(text, "utf8");
    this.unacked.push({ seq: frame.seq, text, bytes });
    this.unackedBytes += bytes;
    while (this.unackedBytes > UNACKED_MAX_BYTES && this.unacked.length > 1) this.unackedBytes -= this.unacked.shift().bytes;
    this.wire?.send(text);
  }
  send(ev) {
    if (this.state === "ended") return;
    this.keep({ v: 1, type: "event", seq: ++this.seq, at: (/* @__PURE__ */ new Date()).toISOString(), ev });
  }
  status(s) {
    if (s.model !== void 0) this.model = s.model;
    if (s.approvalMode !== void 0) this.approvalMode = s.approvalMode;
    if (this.state === "ended") return;
    this.wire?.send(JSON.stringify({ v: 1, type: "status", state: s.state, model: this.model, approval_mode: this.approvalMode }));
  }
  requestDecision(req) {
    if (this.state === "ended") return Promise.reject(new O1ConnectError("decision_closed", "the remote session has ended"));
    return new Promise((resolve, reject) => {
      this.pending.set(req.id, { resolve, reject });
      this.keep({ v: 1, type: "decision_request", seq: ++this.seq, id: req.id, kind: req.kind, expires_at: req.expiresAt, title: req.title, summary: req.summary, options: req.options, ...req.questions ? { questions: req.questions } : {} });
    });
  }
  closeDecision(id, by, outcome) {
    const p = this.pending.get(id);
    this.pending.delete(id);
    p?.reject(new O1ConnectError("decision_closed", `the decision ${id} was closed ${by === "local" ? "in the terminal" : by === "expired" ? "by its expiry" : "by the viewer's answer"}`));
    if (this.state === "ended") return;
    this.wire?.send(JSON.stringify({ v: 1, type: "decision_closed", id, outcome: outcome ?? null, by }));
  }
  close() {
    if (this.closedWire) return this.closedWire;
    this.closed = true;
    this.stopTimers();
    this.failPending();
    const w = this.wire;
    this.wire = null;
    const was = this.state;
    this.state = "ended";
    this.closedWire = new Promise((resolve) => {
      if (!w) {
        resolve();
        return;
      }
      const done = setTimeout(resolve, 2500);
      done.unref();
      w.close(1e3, "closed");
      setTimeout(() => {
        clearTimeout(done);
        resolve();
      }, 300).unref();
    });
    if (was !== "ended") this.emit("state", { state: "ended", reason: "closed" });
    this.log("closed");
    return this.closedWire;
  }
};
async function openRemoteImpl(opts) {
  const s = opts.session;
  if (!s || typeof s !== "object") throw new TypeError("session is required: { id, name, version, approvalMode, model, cwd? }");
  for (const k of ["id", "name", "version", "approvalMode", "model"]) {
    if (typeof s[k] !== "string" || k !== "model" && s[k] === "") throw new TypeError(`session.${k} must be a string`);
  }
  if (s.cwd !== void 0 && typeof s.cwd !== "string") throw new TypeError("session.cwd must be a string");
  const history = typeof opts.history === "function" ? opts.history : Array.isArray(opts.history) ? () => opts.history : () => [];
  let via;
  let apiKey;
  if (opts.connection) {
    const t = tunnels.get(opts.connection);
    if (!t) throw new TypeError("connection must be one this library opened (open())");
    via = { url: t.target, agent: t.agent };
    apiKey = null;
  } else {
    if (typeof opts.baseUrl !== "string") throw new TypeError("baseUrl (or connection) is required");
    let url;
    try {
      url = new URL(opts.baseUrl);
    } catch {
      throw new TypeError("baseUrl must be a URL");
    }
    const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "[::1]";
    if (!(url.protocol === "https:" || url.protocol === "http:" && loopback)) throw new TypeError("baseUrl must be https (http only for a loopback host)");
    if (typeof opts.apiKey !== "string" || opts.apiKey === "") throw new TypeError("apiKey (the device key) is required with baseUrl");
    via = { url };
    apiKey = opts.apiKey;
  }
  const log = opts.log ? (line) => {
    try {
      opts.log(line);
    } catch {
    }
  } : void 0;
  const agent = new Agent({ via, apiKey, session: { ...s }, history, log });
  await agent.connect(true);
  return agent;
}

// src/client/backoff.ts
var IdentityBackoff = class {
  constructor(now = Date.now, baseMs = 6e4, maxMs = 60 * 6e4) {
    this.now = now;
    this.baseMs = baseMs;
    this.maxMs = maxMs;
  }
  now;
  baseMs;
  maxMs;
  failures = 0;
  until = 0;
  count = 0;
  since = null;
  blockedMs() {
    return Math.max(0, this.until - this.now());
  }
  failure() {
    const t = this.now();
    this.count += 1;
    this.since ??= t;
    this.until = t + Math.min(this.baseMs * 2 ** this.failures, this.maxMs);
    this.failures += 1;
  }
  success() {
    this.failures = 0;
    this.until = 0;
    this.count = 0;
    this.since = null;
  }
  snapshot() {
    return { mismatches: this.count, since: this.since, waitMs: this.blockedMs() };
  }
};

// src/client/pin-sync.ts
import http7 from "node:http";
import tls4 from "node:tls";
function mergePins(own, listed, via) {
  const unchanged = { pins: [...own], added: [], dropped: [] };
  if (via === null || !own.includes(via)) return unchanged;
  if (!Array.isArray(listed) || listed.length === 0 || listed.length > MAX_PINS || !listed.every((p) => typeof p === "string" && isPin(p))) return unchanged;
  const list = [...new Set(listed)];
  const added = list.filter((p) => !own.includes(p));
  if (list.includes(via)) {
    return { pins: list, added, dropped: own.filter((p) => !list.includes(p)) };
  }
  const room = Math.max(0, MAX_PINS - own.length);
  const learned = room > 0 ? added.slice(-room) : [];
  return { pins: [...own, ...learned], added: learned, dropped: [] };
}
function pinOfSocket(socket) {
  if (!(socket instanceof tls4.TLSSocket)) return null;
  const peer = peerCertificate(socket);
  return peer ? pinOfSpki(peer.publicKey.export({ type: "spki", format: "der" })) : null;
}
var MAX_BODY = 16 * 1024;
var short = (pin) => fingerprint(pin).slice(0, 19);
var PinSync = class {
  constructor(o) {
    this.o = o;
    this.current = [...o.pins];
  }
  o;
  current;
  last = Number.NEGATIVE_INFINITY;
  running = null;
  /** The pins in memory are not on disk yet (a save failed). */
  unsaved = false;
  /** config.bin belongs to another configuration now: nothing more is saved by this run. */
  saveStopped = false;
  get pins() {
    return [...this.current];
  }
  /** Asks the proxy now; one request at a time. */
  syncNow() {
    this.running ??= this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  }
  /** Asks when the last try is older than the interval; failures are logged, never thrown. */
  maybeSync() {
    const now = (this.o.now ?? Date.now)();
    if (this.running || now - this.last < (this.o.intervalMs ?? 36e5)) return;
    this.last = now;
    this.syncNow().catch((err) => this.o.log?.(`pin check failed: ${err instanceof Error ? err.message : String(err)}`));
  }
  async run() {
    this.last = (this.o.now ?? Date.now)();
    const { listed, via } = await this.fetch();
    const merged = mergePins(this.current, listed, via);
    const changed = merged.pins.length !== this.current.length || merged.pins.some((p, i) => p !== this.current[i]);
    if (changed) {
      this.current = merged.pins;
      this.o.onChange?.(this.pins);
      this.o.log?.(`proxy keys updated through the pinned tunnel: ${merged.added.map((p) => `+${short(p)}`).concat(merged.dropped.map((p) => `-${short(p)}`)).join(" ")}`);
    }
    if ((changed || this.unsaved) && !this.saveStopped) {
      try {
        if (await this.o.save(this.pins) === false) {
          this.saveStopped = true;
          this.o.log?.(this.o.stoppedLine ?? "config.bin now holds another configuration (setup ran since): the proxy keys learned by this run are no longer saved");
        }
        this.unsaved = false;
      } catch (err) {
        this.unsaved = true;
        this.o.log?.(`could not save the proxy keys (tried again at the next check): ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return { ...merged, via };
  }
  fetch() {
    const { target } = this.o;
    return new Promise((resolve, reject) => {
      const req = http7.request({
        host: target.hostname,
        port: target.port,
        method: "GET",
        path: TUNNEL_PINS_PATH,
        agent: this.o.agent,
        setHost: false,
        headers: { host: target.host, accept: "application/json" }
      }, (res) => {
        const via = pinOfSocket(res.socket);
        const chunks = [];
        let size = 0;
        res.on("data", (c) => {
          size += c.length;
          if (size > MAX_BODY) req.destroy(new Error("pin list too large"));
          else chunks.push(c);
        });
        res.on("error", reject);
        res.on("end", () => {
          if (res.statusCode !== 200) return reject(new Error(`the proxy answered ${res.statusCode ?? 0} for its pins`));
          try {
            resolve({ listed: JSON.parse(Buffer.concat(chunks).toString("utf8")).pins, via });
          } catch {
            reject(new Error("the proxy's pin list is not JSON"));
          }
        });
      });
      req.setTimeout(this.o.timeoutMs ?? 3e4, () => req.destroy(new Error("pin check timeout")));
      req.on("error", reject);
      req.end();
    });
  }
};

// src/client/session.ts
async function startTunnelSession(o) {
  const target = new URL(o.url);
  const failover = (o.urls ?? []).map((u) => new URL(u));
  const backoff = o.backoff ?? new IdentityBackoff();
  const agent = new TunnelAgent({ url: target, urls: failover, pins: o.pins, device: o.device, userAgent: o.userAgent, transport: o.transport }, backoff, {
    onOuter: o.onOuter,
    onConnected: () => {
      setImmediate(() => {
        if (!agent.destroyed) pinSync.maybeSync();
      });
      o.onConnected?.();
    },
    onMismatch: o.onMismatch,
    onTransport: o.onTransport,
    onRefused: o.onRefused
  });
  const pinSync = new PinSync({
    agent,
    target,
    pins: o.pins,
    log: o.log,
    onChange: (pins) => agent.setPins(pins),
    save: o.savePins,
    stoppedLine: o.savePinsStoppedLine
  });
  let server;
  try {
    server = await startLocalServer({ port: o.port, localKeyHash: o.localKeyHash, target, agent, log: o.log });
  } catch (err) {
    agent.destroy();
    throw err;
  }
  let closing = null;
  const close = () => {
    closing ??= new Promise((resolve) => {
      agent.destroy();
      server.close(() => resolve());
      server.closeIdleConnections();
      setImmediate(() => server.closeAllConnections());
    });
    return closing;
  };
  return { agent, pinSync, server, target, port: server.address().port, close };
}

// src/client/version.ts
var VERSION = true ? "14.26.0" : "dev";

// src/client/lib.ts
var version = VERSION;
var O1ConnectError = class extends Error {
  code;
  constructor(code, message, options) {
    super(message, options);
    this.name = "O1ConnectError";
    this.code = code;
  }
};
async function openRemote(opts) {
  return openRemoteImpl(opts);
}
var DEFAULT_NAME = "aipp-connect";
var TRANSPORTS = ["auto", "websocket", "post"];
function entryName(name) {
  if (name === void 0) return DEFAULT_NAME;
  if (typeof name !== "string" || name.trim() === "") throw new TypeError("name must be a non-empty string");
  return name;
}
function checkStore(store) {
  const s = store;
  if (!s || typeof s.get !== "function" || typeof s.set !== "function" || typeof s.delete !== "function") {
    throw new TypeError("store must implement get, set and delete");
  }
  return s;
}
var entryLocks = /* @__PURE__ */ new WeakMap();
function withEntry(store, name, fn) {
  let byName = entryLocks.get(store);
  if (!byName) {
    byName = /* @__PURE__ */ new Map();
    entryLocks.set(store, byName);
  }
  const map = byName;
  const run = (map.get(name) ?? Promise.resolve()).then(fn);
  const tail = run.then(() => void 0, () => void 0);
  map.set(name, tail);
  void tail.then(() => {
    if (map.get(name) === tail) map.delete(name);
  });
  return run;
}
async function viaStore(what, call) {
  try {
    return await call();
  } catch (err) {
    throw new O1ConnectError("store_failed", `the secret store failed to ${what}`, { cause: err });
  }
}
function parseSaved(raw) {
  let o;
  try {
    o = JSON.parse(String(raw));
  } catch {
    throw new O1ConnectError("invalid_config", "the saved configuration is not JSON: run setup again");
  }
  if (!o || typeof o !== "object" || o.v !== 2) throw new O1ConnectError("invalid_config", "the saved configuration is not one this library knows: run setup again with a new connection code");
  let code;
  try {
    code = validateTarget(o);
    if (!isSavedKey(o.key)) throw new Error("the device key is not valid");
    loadDeviceKey(o.key);
  } catch (err) {
    throw new O1ConnectError("invalid_config", `the saved configuration is not valid (${err instanceof Error ? err.message : String(err)}): run setup again`);
  }
  const transport = o.transport ?? "auto";
  if (!TRANSPORTS.includes(transport)) throw new O1ConnectError("invalid_config", "the saved transport is not auto, websocket or post: run setup again");
  return { v: 2, ...code, key: o.key, transport };
}
async function setup(code, opts) {
  const store = checkStore(opts?.store);
  if (typeof opts.onFingerprint !== "function") throw new TypeError("onFingerprint is required: every key's fingerprint must be confirmed by the user");
  const name = entryName(opts.name);
  const transport = opts.transport ?? "auto";
  if (!TRANSPORTS.includes(transport)) throw new TypeError("transport must be auto, websocket or post");
  let decoded;
  try {
    decoded = decodeConnectionCode(String(code ?? ""));
  } catch (err) {
    throw new O1ConnectError("invalid_code", err instanceof ConnectionCodeError ? err.message : "the connection code is not valid");
  }
  const fingerprints = decoded.pins.map((p) => fingerprint(p));
  const info = { device: decoded.device, url: decoded.url, ...decoded.urls ? { urls: [...decoded.urls] } : {} };
  if (await opts.onFingerprint([...fingerprints], { ...info }) !== true) {
    throw new O1ConnectError("fingerprint_rejected", "the proxy keys were not confirmed: nothing was saved");
  }
  let key;
  try {
    key = await enrollWithCode(decoded, { transport, userAgent: opts.identify === true ? `o1-connect-lib/${VERSION}` : void 0 });
  } catch (err) {
    if (!(err instanceof EnrollError)) throw err;
    const code2 = err.code === "code_used" || err.code === "code_expired" || err.code === "identity_mismatch" ? err.code : err.code === "code_invalid" ? "invalid_code" : "tunnel_unavailable";
    throw new O1ConnectError(code2, err.message, { cause: err.cause });
  }
  const saved = { v: 2, url: decoded.url, ...decoded.urls ? { urls: decoded.urls } : {}, device: decoded.device, pins: decoded.pins, key, transport };
  await withEntry(store, name, () => viaStore("save the configuration", () => store.set(name, JSON.stringify(saved))));
  return { ...info, fingerprints };
}
async function open(opts) {
  const store = checkStore(opts?.store);
  const name = entryName(opts.name);
  const port = opts.port ?? 0;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new TypeError("port must be an integer from 0 to 65535");
  const raw = await viaStore("read the configuration", () => store.get(name));
  if (raw === null || raw === void 0) throw new O1ConnectError("not_set_up", "no o1-connect configuration in the store: run setup with a connection code");
  const cfg = parseSaved(raw);
  const log = opts.log ? (line) => {
    try {
      opts.log(line);
    } catch {
    }
  } : void 0;
  const apiKey = newLocalKey();
  let session;
  try {
    session = await startTunnelSession({
      url: cfg.url,
      urls: cfg.urls,
      pins: cfg.pins,
      device: loadDeviceKey(cfg.key),
      transport: cfg.transport,
      port,
      localKeyHash: hashLocalKey(apiKey),
      // Only when the app asks (like the CLI's identify): absent, nothing about the client goes on the wire.
      userAgent: opts.identify === true ? `o1-connect-lib/${VERSION}` : void 0,
      log,
      onMismatch: (received) => {
        log?.(`TUNNEL IDENTITY MISMATCH: received ${received}; possible interception`);
        try {
          opts.onMismatch?.(received);
        } catch {
        }
      },
      onTransport: (t, reason) => log?.(`${reason ?? "transport"}, using ${t}`),
      // Pins learned during a key rotation: saved only while the store still holds this
      // configuration (same proxy, device and device key), under the entry's lock; false (never
      // tried again by this connection) once setup replaced it or forget deleted it.
      savePinsStoppedLine: "the store now holds another configuration, or none (setup or forget ran since): the proxy keys learned by this connection are no longer saved",
      savePins: (pins) => withEntry(store, name, async () => {
        const raw2 = await viaStore("read the configuration", () => store.get(name));
        if (raw2 === null || raw2 === void 0) return false;
        let current;
        try {
          current = parseSaved(raw2);
        } catch {
          return false;
        }
        if (current.url !== cfg.url || current.device !== cfg.device || current.key !== cfg.key) return false;
        await viaStore("save the configuration", () => store.set(name, JSON.stringify({ ...current, pins })));
        return true;
      })
    });
  } catch (err) {
    const code = err.code;
    if (code === "EADDRINUSE") throw new O1ConnectError("port_in_use", `port ${port} is in use`);
    if (code === "EACCES" || code === "EADDRNOTAVAIL") throw new O1ConnectError("port_unavailable", `cannot listen on 127.0.0.1:${port} (${code})`, { cause: err });
    throw err;
  }
  if (opts.check !== false) {
    try {
      await session.pinSync.syncNow();
    } catch (err) {
      await session.close();
      if (err instanceof IdentityMismatchError || err instanceof BackoffError) {
        throw new O1ConnectError("identity_mismatch", "the proxy presented a key that is not pinned: possible interception (nothing was sent)");
      }
      if (err instanceof DeviceRefusedError) {
        throw new O1ConnectError("device_refused", `the proxy does not accept this device's key (${err.code}): run setup again with a new connection code`);
      }
      throw new O1ConnectError("tunnel_unavailable", `the tunnel did not answer: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const baseUrl = `http://127.0.0.1:${session.port}`;
  log?.(`o1-connect library ${VERSION} for ${cfg.device} listening on ${baseUrl} (transport ${cfg.transport})`);
  const connection = { baseUrl, openaiBaseUrl: `${baseUrl}/v1`, apiKey, port: session.port, device: cfg.device, close: session.close };
  bindTunnel(connection, { agent: session.agent, target: session.target });
  return connection;
}
async function forget(opts) {
  const store = checkStore(opts?.store);
  const name = entryName(opts.name);
  await withEntry(store, name, () => viaStore("delete the configuration", () => store.delete(name)));
}
var MemorySecretStore = class {
  #values = /* @__PURE__ */ new Map();
  async get(name) {
    return this.#values.get(name) ?? null;
  }
  async set(name, value) {
    this.#values.set(name, String(value));
  }
  async delete(name) {
    this.#values.delete(name);
  }
};
export {
  MemorySecretStore,
  O1ConnectError,
  forget,
  open,
  openRemote,
  setup,
  version
};
