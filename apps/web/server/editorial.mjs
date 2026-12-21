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
    'Fact-check each proposed cricket line against the corresponding source. Approve only if it communicates the event or highlight and every assertion is directly supported. Reject new names, figures, directions, techniques, milestones, emotions, predictions and unsupported descriptions. Reply with JSON {"approved":true} or {"approved":false}.',
    { facts, lines },
    { json: true, maxTokens: 100 },
  );
  if (JSON.parse(review ?? "null")?.approved !== true)
    throw new Error("Generated lines could not be verified");
  return lines.map((line) => line.trim());
}

export async function writeCommentary(ball, generate = model) {
  const facts = {
    battingPlayer: ball.batsman,
    bowlingPlayer: ball.bowler,
    batterRuns: ball.batRuns,
    totalDeliveryRuns: ball.runs,
    extraType: ball.extra,
    wicket: ball.wicket,
    delivery: ball.delivery,
    runsAfterBall: ball.score.runs,
    wicketsAfterBall: ball.score.wickets,
  };
  const [line] = await rewrite(
    [facts],
    "Write one original, short English line as a cricket commentator. Describe the outcome as a natural sentence with at most 22 words.",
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
