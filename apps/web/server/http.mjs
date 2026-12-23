export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(response, body, status = 200) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(JSON.stringify(body));
}

export async function readJson(request) {
  let size = 0;
  let input = "";
  request.setEncoding("utf8");
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += Buffer.byteLength(chunk);
    if (size > 16384) throw new HttpError(413, "Request is too large.");
    input += chunk;
  }
  try {
    const body = JSON.parse(input);
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error();
    return body;
  } catch {
    throw new HttpError(400, "Send a JSON object.");
  }
}

export function string(value, max, min = 1) {
  if (
    typeof value !== "string" ||
    value.length > max ||
    /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value) ||
    !value.isWellFormed() ||
    value.trim().length < min
  )
    throw new HttpError(400, "Check the submitted fields.");
  return value.trim();
}

// Non-browser clients may omit Origin. Browsers must use this service's host.
export function allowedOrigin(headers) {
  const origin = headers.origin;
  if (
    headers["sec-fetch-site"] &&
    !["same-origin", "none"].includes(headers["sec-fetch-site"])
  )
    return false;
  if (origin === undefined) return true;
  try {
    const url = new URL(origin);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      url.origin === origin &&
      url.host === headers.host?.toLowerCase()
    );
  } catch {
    return false;
  }
}

export function securityHeaders(response) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "same-origin");
  response.setHeader(
    "Permissions-Policy",
    "camera=(), geolocation=(), microphone=(self)",
  );
  response.setHeader(
    "Content-Security-Policy",
    "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
  );
}
