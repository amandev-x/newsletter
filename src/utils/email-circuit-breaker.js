import connection from "../config/redis-bullmq.js";

const FAILURE_THRESHOLD = 3;
const FAILURE_WINDOW_SECONDS = 30;

const FAILURE_COUNTER_KEY = "newsletter:smtp:failure-count";
const CIRCUIT_BREAKER_KEY = "newsletter:smtp:circuit-breaker";

const RECOVERY_LOCK_KEY = "newsletter:smtp:recovery-lock";
const RECOVERY_LOCK_SECONDS = 60;

export async function getCircuitBreakerState() {
  const state = await connection.get(CIRCUIT_BREAKER_KEY);

  return state || "CLOSED";
}

export async function openCircuitBreaker() {
  await connection.set(CIRCUIT_BREAKER_KEY, "OPEN");
}

export async function closeCircuitBreaker() {
  await connection.set(CIRCUIT_BREAKER_KEY, "CLOSED");
}

export async function recordProviderFailure() {
  const count = await connection.eval(
    `local count = redis.call('INCR', KEYS[1])
        if count == 1 then
          redis.call('EXPIRE', KEYS[1], ARGV[1])
        end
        return count`,
    1,
    FAILURE_COUNTER_KEY,
    FAILURE_WINDOW_SECONDS,
  );

  if (count >= FAILURE_THRESHOLD) {
    await openCircuitBreaker();
  }

  return count;
}

export async function resetProviderFailureCount() {
  await connection.del(FAILURE_COUNTER_KEY);
}

export async function beginRecoveryCheck() {
  const lockToken = `${Date.now()}-${Math.random()}`;

  const lockAcquired = await connection.set(
    RECOVERY_LOCK_KEY,
    lockToken,
    "EX",
    RECOVERY_LOCK_SECONDS,
    "NX",
  );

  if (lockAcquired !== "OK") {
    return null;
  }

  const state = await getCircuitBreakerState();

  if (state !== "OPEN" && state !== "HALF_OPEN") {
    await connection.del(RECOVERY_LOCK_KEY);
    return null;
  }

  await connection.set(CIRCUIT_BREAKER_KEY, "HALF_OPEN");

  return lockToken;
}

export async function finishRecoveryCheck(lockToken, healthy) {
  const result = await connection.eval(
    `
      if redis.call('GET', KEYS[1]) == ARGV[1] then
        redis.call('SET', KEYS[2], ARGV[2])

        if ARGV[2] == "CLOSED" then
          redis.call('DEL', KEYS[3])
        end

        redis.call('DEL', KEYS[1])
        return 1
      end

      return 0
    `,
    3,
    RECOVERY_LOCK_KEY,
    CIRCUIT_BREAKER_KEY,
    FAILURE_COUNTER_KEY,
    lockToken,
    healthy ? "CLOSED" : "OPEN",
  );

  return result === 1;
}
