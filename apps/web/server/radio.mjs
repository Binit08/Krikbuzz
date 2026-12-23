import { reserveAttempt } from "./budget.mjs";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { HttpError, json } from "./http.mjs";
import { getMatch, cursor } from "./matches.mjs";
import { modelConfigured } from "./model.mjs";

const languages = { en: "Indian English", hi: "Hindi", hinglish: "Hinglish" };
const maxClipBytes = 1_200_000;

export const radioSchema = `
  CREATE TABLE IF NOT EXISTS radio_clips (
    match_id text NOT NULL, seq integer NOT NULL, lang text NOT NULL,
    audio bytea, lease_until timestamptz NOT NULL, attempts integer NOT NULL DEFAULT 1,
    PRIMARY KEY(match_id, seq, lang),
    FOREIGN KEY(match_id,seq) REFERENCES balls(match_id,seq) ON DELETE CASCADE
  );
`;

function transcript(ball, language) {
  if (language === "en") return ball.commentary;
  const event = ball.wicket
    ? "विकेट।"
    : ball.runs
      ? ball.runs + " रन।"
      : "कोई रन नहीं।";
  if (language === "hi")
    return ball.bowler + " की गेंद, " + ball.batsman + " के लिए। " + event;
  return (
    ball.bowler +
    " ki ball, " +
    ball.batsman +
    " ke liye. " +
    (ball.wicket ? "Wicket." : ball.runs ? ball.runs + " runs." : "Dot ball.")
  );
}

export async function synthesize(ball, language) {
  const model = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";
  const voice = process.env.GEMINI_TTS_VOICE || "Kore";
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/interactions",
    {
      method: "POST",
      headers: {
        "x-goog-api-key": process.env.GEMINI_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        input: [
          {
            type: "user_input",
            content: [
              {
                type: "text",
                text: transcript(ball, language),
                annotations: [
                  {
                    type: "speech_metadata",
                    style:
                      "Speak exactly the transcript, as a clear cricket commentator in " +
                      languages[language],
                  },
                ],
              },
            ],
          },
        ],
        response_format: {
          type: "audio",
          mime_type: "audio/wav",
          sample_rate: 24000,
        },
        generation_config: { speech_config: [{ voice }] },
        store: false,
      }),
      signal: AbortSignal.timeout(9000),
    },
  );
  if (!response.ok)
    throw new Error("Gemini audio request returned " + response.status);
  const result = await response.json();
  const audio = result.steps
    ?.filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .findLast((part) => part.type === "audio");
  if (
    typeof audio?.data !== "string" ||
    audio.data.length > Math.ceil((maxClipBytes * 4) / 3)
  )
    throw new Error("Gemini returned an invalid audio clip");
  const bytes = Buffer.from(audio.data, "base64");
  if (
    bytes.length < 44 ||
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.toString("ascii", 8, 12) !== "WAVE"
  )
    throw new Error("Gemini returned audio in an unsupported format");
  return bytes;
}

async function audioFor(pool, id, seq, lang, generate) {
  const args = [id, seq, lang];
  const match = await getMatch(pool, id);
  if (seq > match.seq || seq <= match.seq - 90)
    throw new HttpError(404, "This delivery is outside the radio window.");
  const {
    rows: [existing],
  } = await pool.query(
    "SELECT audio FROM radio_clips WHERE (match_id,seq,lang)=($1,$2,$3)",
    args,
  );
  if (existing?.audio) return existing.audio;
  if (seq < match.seq - 7)
    throw new HttpError(404, "Audio expired for this delivery.");
  const {
    rows: [ball],
  } = await pool.query(
    "SELECT data FROM balls WHERE (match_id,seq)=($1,$2)",
    args.slice(0, 2),
  );
  if (!ball) throw new HttpError(404, "Delivery not found.");
  const { rowCount } = await pool.query(
    `
    INSERT INTO radio_clips(match_id,seq,lang,lease_until)
    VALUES ($1,$2,$3,now()+interval '15 seconds')
    ON CONFLICT(match_id,seq,lang) DO UPDATE SET lease_until=excluded.lease_until, attempts=radio_clips.attempts+1
    WHERE radio_clips.audio IS NULL AND radio_clips.lease_until <= now() AND radio_clips.attempts < 2
  `,
    args,
  );
  if (rowCount) {
    try {
      if (!(await reserveAttempt(pool, "radio")))
        throw new Error("Daily audio limit");
      const audio = await generate(ball.data, lang);
      await pool.query(
        "UPDATE radio_clips SET audio=$4 WHERE (match_id,seq,lang)=($1,$2,$3)",
        [...args, audio],
      );
      void pool
        .query("DELETE FROM radio_clips WHERE match_id=$1 AND seq < $2", [
          id,
          match.seq - 90,
        ])
        .catch(() => {});
      return audio;
    } catch {
      await pool.query(
        "UPDATE radio_clips SET lease_until=now()+interval '8 seconds' WHERE (match_id,seq,lang)=($1,$2,$3)",
        args,
      );
      throw new HttpError(503, "Radio audio is temporarily unavailable.");
    }
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    await delay(250);
    const {
      rows: [clip],
    } = await pool.query(
      "SELECT audio FROM radio_clips WHERE (match_id,seq,lang)=($1,$2,$3)",
      args,
    );
    if (clip?.audio) return clip.audio;
  }
  throw new HttpError(503, "Radio audio is temporarily unavailable.");
}

export function audioRange(header, size) {
  if (!header) return { start: 0, end: size - 1 };
  const range = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!range || (!range[1] && !range[2])) return null;
  const start = range[1]
    ? Number(range[1])
    : Math.max(0, size - Number(range[2]));
  const end =
    range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
  return Number.isSafeInteger(start) && start <= end && start < size
    ? { start, end }
    : null;
}

export async function radioRoute(
  pool,
  request,
  response,
  url,
  generate = synthesize,
) {
  const route = url.pathname.match(
    /^\/api\/matches\/([^/]+)\/radio(?:\/(\d+))?$/,
  );
  if (!route || request.method !== "GET") return false;
  const [, id, value] = route;
  if (!value) {
    await getMatch(pool, id);
    json(response, { streaming: modelConfigured() });
    return true;
  }
  if (!modelConfigured())
    throw new HttpError(503, "Streamed audio is unavailable.");
  const lang = url.searchParams.get("lang") ?? "en";
  if (!Object.hasOwn(languages, lang))
    throw new HttpError(400, "Choose a supported radio language.");
  const seq = cursor(value);
  const audio = await audioFor(pool, id, seq, lang, generate);
  if (response.destroyed) return true;
  const range = audioRange(request.headers.range, audio.length);
  if (!range) {
    response
      .writeHead(416, { "Content-Range": "bytes */" + audio.length })
      .end();
    return true;
  }
  const { start, end } = range;
  const headers = {
    "Content-Type": "audio/wav",
    "Content-Length": end - start + 1,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=120",
    "X-Content-Type-Options": "nosniff",
  };
  if (request.headers.range)
    headers["Content-Range"] =
      "bytes " + start + "-" + end + "/" + audio.length;
  response.writeHead(request.headers.range ? 206 : 200, headers);
  for (
    let offset = start;
    offset <= end && !response.destroyed;
    offset += 16384
  ) {
    if (
      !response.write(audio.subarray(offset, Math.min(offset + 16384, end + 1)))
    ) {
      // Racing the socket close avoids waiting on drain after an abandoned clip.
      const controller = new AbortController();
      try {
        await Promise.race([
          once(response, "drain", { signal: controller.signal }),
          once(response, "close", { signal: controller.signal }),
        ]);
      } finally {
        controller.abort();
      }
    }
  }
  if (!response.destroyed) response.end();
  return true;
}
