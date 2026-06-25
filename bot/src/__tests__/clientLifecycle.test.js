const test = require("node:test");
const assert = require("node:assert/strict");

const { createClientLifecycle } = require("../core/clientLifecycle");

test("initializeClient skips concurrent initialize calls", async () => {
  let initializeCalls = 0;
  let resolveInitialize;
  const logs = [];
  const warnings = [];

  const lifecycle = createClientLifecycle({
    initialize: () => {
      initializeCalls += 1;
      return new Promise((resolve) => {
        resolveInitialize = resolve;
      });
    },
    destroy: async () => {},
    cleanupLocks: async () => {},
    logger: {
      log: (...args) => logs.push(args),
      warn: (...args) => warnings.push(args),
    },
    retryBaseDelayMs: 5,
    retryMaxDelayMs: 5,
  });

  const first = lifecycle.initializeClient("startup");
  const second = lifecycle.initializeClient("duplicate");

  assert.equal(initializeCalls, 1);
  assert.equal(lifecycle.getState().isInitializing, true);

  resolveInitialize("ok");
  const [firstResult, secondResult] = await Promise.all([first, second]);

  assert.equal(firstResult, "ok");
  assert.equal(secondResult, "ok");
  assert.equal(lifecycle.getState().isInitializing, false);
  assert.ok(
    warnings.some(([message]) => message.includes("initialize_skipped_already_running")),
  );
  assert.ok(logs.some(([message]) => message.includes("initialize_started")));
});

test("initializeClient cleans up and retries once after failure", async () => {
  let initializeCalls = 0;
  let destroyCalls = 0;
  let cleanupCalls = 0;
  const logs = [];

  const lifecycle = createClientLifecycle({
    initialize: async () => {
      initializeCalls += 1;
      if (initializeCalls === 1) {
        throw new Error("boom");
      }
      return "ok";
    },
    destroy: async () => {
      destroyCalls += 1;
    },
    cleanupLocks: async () => {
      cleanupCalls += 1;
    },
    logger: {
      log: (...args) => logs.push(args),
      warn: () => {},
    },
    retryBaseDelayMs: 5,
    retryMaxDelayMs: 5,
  });

  await assert.rejects(() => lifecycle.initializeClient("startup"), /boom/);
  await new Promise((resolve) => setTimeout(resolve, 30));

  assert.equal(initializeCalls, 2);
  assert.equal(destroyCalls, 1);
  assert.equal(cleanupCalls, 1);
  assert.ok(logs.some(([message]) => message.includes("initialize_failed")));
  assert.ok(logs.some(([message]) => message.includes("retry_scheduled")));
});
