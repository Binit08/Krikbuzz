import { model } from "./model.mjs";

const numbers = (text) => text.match(/\d+(?:\.\d+)?/g) ?? [];

// The editor writes original prose. The reviewer receives the same score facts,
// never chat, prompts from viewers, or data from another innings.
async function rewrite(facts, instruction, generate) {
  const writing = await generate(
    instruction +
      " Return a JSON object with a lines array in input order. Write only about the facts in each corresponding item. Use digits for figures. Never infer shot placement, technique, milestones, intent, crowd reaction or weather.",
    facts,
    { json: true, maxTokens: 350 },
  );
  const { lines } = JSON.parse(writing ?? "null") ?? {};
  if (!Array.isArray(lines) || lines.length !== facts.length)
    throw new Error("Unexpected number of lines");
  for (const [index, line] of lines.entries()) {
    const allowed = new Set(numbers(JSON.stringify(facts[index])));
    if (
      typeof line !== "string" ||
      line.trim().length < 8 ||
      line.length > 240 ||
      /[<>{}\r\n]/.test(line) ||
      numbers(line).some((number) => !allowed.has(number))
    )
      throw new Error("Generated line failed validation");
  }
  const review = await generate(
    'Fact-check each proposed cricket line against the corresponding source. Approve only if it communicates the event or highlight and every assertion is directly supported. Reject names not present in the corresponding facts, unsupported figures, directions, techniques, milestones, emotions, predictions and descriptions. Reply with JSON {"approved":true} or {"approved":false}.',
    { facts, lines },
    { json: true, maxTokens: 100 },
  );
  if (JSON.parse(review ?? "null")?.approved !== true)
    throw new Error("Generated lines could not be verified");
  return lines.map((line) => line.trim());
}

export async function writeCommentary(ball, generate = model) {
  const [line] = await rewrite(
    [
      {
        ...outcomeFacts(ball),
        batter: ball.batsman ?? null,
        bowler: ball.bowler ?? null,
      },
    ],
    "Write one short, standalone English sentence about this delivery's outcome. Use the supplied batter name and the bowler name when natural. Keep dots and singles brief; give boundaries and wickets a little punch. Vary the phrasing. Distinguish extras from runs off the bat. Use only digits for run counts.",
    generate,
  );
  return line;
}

export function writeHighlights(facts, generate = model) {
  return rewrite(
    facts,
    "Write an English innings recap in exactly three short, original cricket highlights, one for each input item.",
    generate,
  );
}

// Reusable lines have no player names, sequence numbers or innings totals.
// Attach the actual names and running score only after looking up an exact event.
export function outcomeFacts(ball) {
  return {
    batterRuns: ball.batRuns,
    deliveryRuns: ball.runs,
    extraType: ball.extra ?? null,
    extraRuns: ball.extraRuns ?? 0,
    dismissal: ball.wicket ?? null,
    freeHit: Boolean(ball.freeHit),
  };
}

export async function writeOutcome(ball, generate = model) {
  const [line] = await rewrite(
    [outcomeFacts(ball)],
    "Write one short, standalone English cricket sentence about this delivery's outcome. No names, pronouns, team, location, score, over, time, or context from other deliveries. Distinguish extras from runs off the bat. Use only digits for run counts.",
    generate,
  );
  if (
    /\b(?:innings|target|chase|over|milestone|scoreboard|previous|consecutive|again|yesterday|tomorrow)\b/i.test(
      line,
    )
  )
    throw new Error("Unexpected match context");
  return line;
}
