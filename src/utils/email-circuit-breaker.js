import connection from "../config/redis-bullmq.js";
import { randomUUID } from "node:crypto";

const FAILURE_THRESHOLD = 3;
const FAILURE_WINDOW_SECONDS = 60;
const OPEN_DURATION_SECONDS = 60;

const FAILURE_COUNTER_KEY = "newsletter:smtp:failure-count";
const CIRCUIT_BREAKER_KEY = "newsletter:smtp:circuit-breaker";

// Probe
const PROBE_NEEDED_KEY = "newsletter:smtp:probe-needed";
const PROBE_LOCK_KEY = "newsletter:smtp:probe-lock";
const PROBE_LOCK_SECONDS = 30;

// const RECOVERY_LOCK_KEY = "newsletter:smtp:recovery-lock";
// const RECOVERY_LOCK_SECONDS = 60;

const RELEASE_PROBE_SCRIPT = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    redis.call("DEL", KEYS[1])
    redis.call("DEL", KEYS[2])
    redis.call("DEL", KEYS[3])
    redis.call("DEL", KEYS[4])
    return 1
  end
  return 0
`;

const RELEASE_PROBE_LOCK_SCRIPT = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  end
  return 0
`;

export async function openCircuitBreaker(probeToken) {
  await connection.set(CIRCUIT_BREAKER_KEY, "OPEN", {
    EX: OPEN_DURATION_SECONDS,
  });

  await connection.set(PROBE_NEEDED_KEY, probeToken ?? randomUUID());
  await connection.del(PROBE_LOCK_KEY);
}

// Replaces isCircuitOpen()
export async function getSendPermission(probeToken) {
  if (await connection.exists(CIRCUIT_BREAKER_KEY)) return "BLOCK";

  if (!(await connection.exists(PROBE_NEEDED_KEY))) return "ALLOW";

  const gotLock = await connection.set(PROBE_LOCK_KEY, probeToken, {
    NX: true,
    EX: PROBE_LOCK_SECONDS,
  });

  return gotLock ? "PROBE" : "BLOCK";
}

// export async function isCircuitOpen() {
//   const state = await connection.get(CIRCUIT_BREAKER_KEY);
//   return state === "OPEN";
// }

export async function recordProviderFailure() {
  const count = await connection.incr(FAILURE_COUNTER_KEY);

  if (count === 1) {
    await connection.expire(FAILURE_COUNTER_KEY, FAILURE_WINDOW_SECONDS);
  }

  if (count >= FAILURE_THRESHOLD) {
    await openCircuitBreaker();
  }

  return count;
}

// Replaces resetProviderFailureCount()
// This will be used by normal email delivery
export async function recordProviderSuccess() {
  await connection.del([FAILURE_COUNTER_KEY]);
}

// This will be used by worker which has probe KEYS
export async function recordProbeSuccess(probeToken) {
  return connection.eval(RELEASE_PROBE_SCRIPT, {
    keys: [
      PROBE_LOCK_KEY,
      PROBE_NEEDED_KEY,
      FAILURE_COUNTER_KEY,
      CIRCUIT_BREAKER_KEY,
    ],
    arguments: [probeToken],
  });
}

export async function releaseProbeLock(probeToken) {
  return connection.eval(RELEASE_PROBE_LOCK_SCRIPT, {
    keys: [PROBE_LOCK_KEY],
    arguments: [probeToken],
  });
}

// export async function getCircuitBreakerState() {
//   const state = await connection.get(CIRCUIT_BREAKER_KEY);

//   return state || "CLOSED";
// }

// export async function openCircuitBreaker() {
//   await connection.set(CIRCUIT_BREAKER_KEY, "OPEN");
// }

// export async function closeCircuitBreaker() {
//   await connection.set(CIRCUIT_BREAKER_KEY, "CLOSED");
// }

// export async function recordProviderFailure() {
//   const count = await connection.eval(
//     `local count = redis.call('INCR', KEYS[1])
//         if count == 1 then
//           redis.call('EXPIRE', KEYS[1], ARGV[1])
//         end
//         return count`,
//     1,
//     FAILURE_COUNTER_KEY,
//     FAILURE_WINDOW_SECONDS,
//   );

//   if (count >= FAILURE_THRESHOLD) {
//     await openCircuitBreaker();
//   }

//   return count;
// }

// export async function resetProviderFailureCount() {
//   await connection.del(FAILURE_COUNTER_KEY);
// }

// export async function beginRecoveryCheck() {
//   const lockToken = `${Date.now()}-${Math.random()}`;

//   const lockAcquired = await connection.set(
//     RECOVERY_LOCK_KEY,
//     lockToken,
//     "EX",
//     RECOVERY_LOCK_SECONDS,
//     "NX",
//   );

//   if (lockAcquired !== "OK") {
//     return null;
//   }

//   const state = await getCircuitBreakerState();

//   if (state !== "OPEN" && state !== "HALF_OPEN") {
//     await connection.del(RECOVERY_LOCK_KEY);
//     return null;
//   }

//   await connection.set(CIRCUIT_BREAKER_KEY, "HALF_OPEN");

//   return lockToken;
// }

// export async function finishRecoveryCheck(lockToken, healthy) {
//   const result = await connection.eval(
//     `
//       if redis.call('GET', KEYS[1]) == ARGV[1] then
//         redis.call('SET', KEYS[2], ARGV[2])

//         if ARGV[2] == "CLOSED" then
//           redis.call('DEL', KEYS[3])
//         end

//         redis.call('DEL', KEYS[1])
//         return 1
//       end

//       return 0
//     `,
//     3,
//     RECOVERY_LOCK_KEY,
//     CIRCUIT_BREAKER_KEY,
//     FAILURE_COUNTER_KEY,
//     lockToken,
//     healthy ? "CLOSED" : "OPEN",
//   );

//   return result === 1;
// }
