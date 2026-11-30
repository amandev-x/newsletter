const TRANSIENT_ERROR_PATTERNS = [
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EAI_AGAIN",
  "ESOCKET",
  "timeout",
  "socket hang up",
  "rate limit",
  "too many messages",
  "421 ",
  "450 ",
  "451 ",
  "452 ",
];

// error.message — the human-readable error.
// error.code — Node.js or SMTP-related error code, such as ECONNRESET.
// error.responseCode — SMTP response code, when available.
// error.response — SMTP server response, when available.

export function isTransientFailure(error) {
  const haystack = `${error.message || ""} ${error.code || ""} ${error.responseCode || ""} ${error.response || ""}`.toLowerCase();

  return TRANSIENT_ERROR_PATTERNS.some((patterns) => haystack.includes(patterns.toLowerCase()))
}
