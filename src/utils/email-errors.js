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
  "too many emails per second",
  "421 ",
  "450 ",
  "451 ",
  "452 ",
];

const PROVIDER_WIDE_ERROR_CODES = [
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EAI_AGAIN",
  "EAUTH",
];

const PROVIDER_WIDE_SMTP_CODES = [421, 454, 535];

// error.message — the human-readable error.
// error.code — Node.js or SMTP-related error code, such as ECONNRESET.
// error.responseCode — SMTP response code, when available.
// error.response — SMTP server response, when available.

export function isTransientFailure(error) {
  const haystack =
    `${error.message || ""} ${error.code || ""} ${error.responseCode || ""} ${error.response || ""}`.toLowerCase();

  return TRANSIENT_ERROR_PATTERNS.some((patterns) =>
    haystack.includes(patterns.toLowerCase()),
  );
}

export function isProviderWideFailure(error) {
  if (PROVIDER_WIDE_SMTP_CODES.includes(Number(error.responseCode))) {
    return true;
  }

  const errorDetails = [
    error.code,
    error.errno,
    error.cause?.code,
    error.message,
    error.response,
  ]
    .filter(Boolean)
    .join(" ")
    .toUpperCase();

  return PROVIDER_WIDE_ERROR_CODES.some((code) =>
    errorDetails.includes(code),
  );
}

export function isPermanentFailure(error) {
  return !isTransientFailure(error) && !isProviderWideFailure(error);
}
