"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const { normalizeBackendUrl, runDeviceLogin } = require("../out/deviceFlow.js");

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const DEVICE = {
  device_code: "device-1234567890",
  user_code: "ABCD-1234",
  verification_uri: "https://github.com/login/device",
  expires_in: 900,
  interval: 5,
};

const SESSION = {
  status: "ok",
  access_token: "codle-session-token",
  token_type: "bearer",
  user: { id: "github:1", email: "dev@example.invalid", name: "Dev", plan: "free", github_login: "dev" },
};

test("normalizes backend URLs and refuses unsafe ones", () => {
  assert.equal(normalizeBackendUrl("https://codle-snowy.vercel.app/"), "https://codle-snowy.vercel.app");
  assert.equal(normalizeBackendUrl("http://127.0.0.1:8000/"), "http://127.0.0.1:8000");
  assert.throws(() => normalizeBackendUrl(""), /backend URL/i);
  assert.throws(() => normalizeBackendUrl("http://codle.example.com"), /https/i);
  assert.throws(() => normalizeBackendUrl("https://user:pass@codle.example.com"), /password/i);
  assert.throws(() => normalizeBackendUrl("not a url"), /not valid/i);
});

test("runs the device flow and returns the Codle session", async () => {
  const calls = [];
  const waits = [];
  const shown = [];
  let polls = 0;
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith("/api/v1/github/device/start")) {
      return json(200, DEVICE);
    }
    polls += 1;
    return json(200, polls < 3 ? { status: "pending" } : SESSION);
  };
  const session = await runDeviceLogin({
    backendUrl: "https://codle-snowy.vercel.app/",
    fetchImpl,
    sleep: async (ms) => {
      waits.push(ms);
    },
    onCode: (info) => {
      shown.push(info);
    },
  });
  assert.equal(session.access_token, "codle-session-token");
  assert.equal(session.user.github_login, "dev");
  assert.equal(calls[0].url, "https://codle-snowy.vercel.app/api/v1/github/device/start");
  assert.ok(calls[1].url.includes("/api/v1/github/device/poll?device_code=device-1234567890"));
  assert.equal(polls, 3);
  assert.deepEqual(waits, [5000, 5000, 5000]);
  assert.deepEqual(shown, [
    {
      userCode: "ABCD-1234",
      verificationUri: "https://github.com/login/device",
      expiresInSeconds: 900,
    },
  ]);
});

test("honours the server interval and never polls faster than 5 seconds", async () => {
  const waits = [];
  let polls = 0;
  await runDeviceLogin({
    backendUrl: "https://codle.example.com",
    fetchImpl: async (url) => {
      if (String(url).endsWith("/device/start")) return json(200, { ...DEVICE, interval: 1 });
      polls += 1;
      return json(200, polls === 1 ? SESSION : { status: "pending" });
    },
    sleep: async (ms) => {
      waits.push(ms);
    },
    onCode: () => undefined,
  });
  assert.deepEqual(waits, [5000]);
});

test("reports a denied approval with the backend detail", async () => {
  let polls = 0;
  await assert.rejects(
    runDeviceLogin({
      backendUrl: "https://codle.example.com",
      fetchImpl: async (url) => {
        if (String(url).endsWith("/device/start")) return json(200, DEVICE);
        polls += 1;
        return json(400, { detail: "GitHub sign-in failed: access_denied" });
      },
      sleep: async () => undefined,
      onCode: () => undefined,
    }),
    /access_denied/
  );
  assert.equal(polls, 1);
});

test("treats a dropped poll request as pending and keeps waiting", async () => {
  let polls = 0;
  const session = await runDeviceLogin({
    backendUrl: "https://codle.example.com",
    fetchImpl: async (url) => {
      if (String(url).endsWith("/device/start")) return json(200, DEVICE);
      polls += 1;
      if (polls === 1) throw new TypeError("network down");
      return json(200, SESSION);
    },
    sleep: async () => undefined,
    onCode: () => undefined,
  });
  assert.equal(session.access_token, "codle-session-token");
  assert.equal(polls, 2);
});

test("stops polling when the code expires", async () => {
  let clock = 0;
  let polls = 0;
  await assert.rejects(
    runDeviceLogin({
      backendUrl: "https://codle.example.com",
      fetchImpl: async (url) => {
        if (String(url).endsWith("/device/start")) {
          return json(200, { ...DEVICE, expires_in: 12, interval: 5 });
        }
        polls += 1;
        return json(200, { status: "pending" });
      },
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
      onCode: () => undefined,
    }),
    /expired/
  );
  assert.equal(polls, 2);
});

test("stops when the user cancels and reports a missing backend clearly", async () => {
  const controller = new AbortController();
  await assert.rejects(
    runDeviceLogin({
      backendUrl: "https://codle.example.com",
      fetchImpl: async (url) => {
        if (String(url).endsWith("/device/start")) return json(200, DEVICE);
        return json(200, { status: "pending" });
      },
      sleep: async () => {
        controller.abort();
      },
      onCode: () => undefined,
      signal: controller.signal,
    }),
    /cancelled/i
  );

  await assert.rejects(
    runDeviceLogin({
      backendUrl: "https://codle.example.com",
      fetchImpl: async () => {
        throw new TypeError("fetch failed");
      },
      onCode: () => undefined,
    }),
    /could not reach https:\/\/codle\.example\.com/
  );

  await assert.rejects(
    runDeviceLogin({
      backendUrl: "https://codle.example.com",
      fetchImpl: async () => json(503, { detail: "GitHub OAuth is not configured." }),
      onCode: () => undefined,
    }),
    /not configured/
  );
});
