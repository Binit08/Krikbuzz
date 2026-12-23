import { predictionRoute } from "./predictions.mjs";
import { matchRoute } from "./matches.mjs";
import { chatRoute } from "./chat.mjs";
import { matchToolsRoute } from "./intelligence.mjs";
import { notificationRoute } from "./notifications.mjs";
import { radioRoute } from "./radio.mjs";
import { adminRoute } from "./admin.mjs";
import { authRoute } from "./auth.mjs";
import { allowedOrigin, HttpError, json } from "./http.mjs";

export function api(pool, runtime) {
  return async (request, response, url) => {
    try {
      if (
        (request.method !== "GET" ||
          /\/(radio|summary)(?:\/|$)/.test(url.pathname)) &&
        !allowedOrigin(request.headers)
      )
        throw new HttpError(403, "Use the same site for this request.");
      if (request.method === "GET" && url.pathname === "/api/health") {
        await pool.query("SELECT 1");
        return json(response, { status: "ok" });
      }
      if (await adminRoute(pool, request, response, url, runtime)) return;
      if (await authRoute(pool, request, response, url.pathname)) return;
      if (
        url.pathname.includes("/chat") &&
        (await chatRoute(pool, request, response, url))
      )
        return;
      if (await predictionRoute(pool, request, response, url)) return;
      if (await notificationRoute(pool, request, response, url)) return;
      if (await radioRoute(pool, request, response, url)) return;
      if (await matchToolsRoute(pool, request, response, url)) return;
      if (await matchRoute(pool, request, response, url)) return;
      throw new HttpError(404, "Endpoint not found.");
    } catch (error) {
      if (!(error instanceof HttpError))
        console.error("API request failed", error.code ?? error.name);
      if (!response.headersSent)
        json(
          response,
          {
            error:
              error instanceof HttpError
                ? error.message
                : "Service unavailable. Try again.",
          },
          error instanceof HttpError ? error.status : 503,
        );
    }
  };
}
