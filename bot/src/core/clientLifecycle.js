function createClientLifecycle({
  initialize,
  destroy,
  cleanupLocks,
  logger = console,
  retryBaseDelayMs = 5000,
  retryMaxDelayMs = 30000,
  destroyTimeoutMs = 10000,
}) {
  let initializePromise = null;
  let cleanupPromise = null;
  let retryTimer = null;
  let retryAttempt = 0;

  function log(event, details = {}) {
    logger.log(`[WA LIFECYCLE] ${event}`, details);
  }

  function warn(event, details = {}) {
    logger.warn(`[WA LIFECYCLE] ${event}`, details);
  }

  function clearRetryTimer() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  async function withTimeout(promise, ms, label) {
    let timer = null;
    try {
      return await Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`${label}_timeout`));
          }, ms);
        }),
      ]);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }

  async function cleanupClientRuntime(reason, options = {}) {
    const { destroyClient = true } = options;

    if (cleanupPromise) {
      warn("cleanup_skipped_already_running", { reason });
      return cleanupPromise;
    }

    cleanupPromise = (async () => {
      log("cleanup_started", { reason, destroyClient });

      if (destroyClient && typeof destroy === "function") {
        try {
          await withTimeout(Promise.resolve(destroy()), destroyTimeoutMs, "destroy");
        } catch (error) {
          warn("cleanup_destroy_failed", { reason, error: error.message });
        }
      }

      if (typeof cleanupLocks === "function") {
        try {
          await cleanupLocks();
        } catch (error) {
          warn("cleanup_lock_removal_failed", { reason, error: error.message });
        }
      }

      log("cleanup_done", { reason });
    })();

    try {
      await cleanupPromise;
    } finally {
      cleanupPromise = null;
    }
  }

  function scheduleRetry(reason, error, options = {}) {
    const { cleanupBeforeStart = false } = options;

    if (retryTimer) {
      warn("retry_skipped_already_scheduled", { reason });
      return;
    }

    retryAttempt += 1;
    const delay = Math.min(
      retryBaseDelayMs * Math.max(1, 2 ** (retryAttempt - 1)),
      retryMaxDelayMs,
    );

    log("retry_scheduled", {
      reason,
      retryAttempt,
      delay,
      cleanupBeforeStart,
      error: error?.message || null,
    });

    retryTimer = setTimeout(() => {
      retryTimer = null;
      initializeClient(`retry:${reason}`, { cleanupBeforeStart }).catch(() => {
        // initializeClient already logs/schedules the next retry path.
      });
    }, delay);

    if (typeof retryTimer.unref === "function") {
      retryTimer.unref();
    }
  }

  async function initializeClient(reason = "manual", options = {}) {
    const { cleanupBeforeStart = false } = options;

    if (initializePromise) {
      warn("initialize_skipped_already_running", { reason });
      return initializePromise;
    }

    clearRetryTimer();

    initializePromise = (async () => {
      log("initialize_started", {
        reason,
        retryAttempt,
        cleanupBeforeStart,
      });

      if (cleanupBeforeStart) {
        await cleanupClientRuntime(`before_initialize:${reason}`);
      }

      try {
        const result = await initialize();
        retryAttempt = 0;
        return result;
      } catch (error) {
        log("initialize_failed", { reason, error: error.message });
        await cleanupClientRuntime(`initialize_failed:${reason}`);
        scheduleRetry(reason, error, { cleanupBeforeStart: false });
        throw error;
      } finally {
        initializePromise = null;
      }
    })();

    return initializePromise;
  }

  function markConnectionHealthy(event) {
    retryAttempt = 0;
    clearRetryTimer();
    log(event, { retryAttempt });
  }

  function getState() {
    return {
      isInitializing: Boolean(initializePromise),
      isCleaningUp: Boolean(cleanupPromise),
      hasScheduledRetry: Boolean(retryTimer),
      retryAttempt,
    };
  }

  return {
    cleanupClientRuntime,
    getState,
    initializeClient,
    markConnectionHealthy,
    scheduleRetry,
  };
}

module.exports = {
  createClientLifecycle,
};
