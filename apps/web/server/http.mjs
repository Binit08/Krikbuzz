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
    value.trim().length < min
  )
    throw new HttpError(400, "Check the submitted fields.");
  return value.trim();
}
