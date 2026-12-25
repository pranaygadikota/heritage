// Heritage conversation engine. Runs on Netlify; Claude is reached through
// Netlify's AI Gateway, which injects ANTHROPIC_API_KEY and ANTHROPIC_BASE_URL
// and bills the team's Netlify credits. No key lives in this code.

// The tester code is set in Netlify (Project configuration > Environment variables > ACCESS_CODE),
// never in this file: the repo is public.
const ACCESS_CODE = (process.env.ACCESS_CODE || "").trim().toLowerCase();
const MODEL = process.env.MODEL || "claude-haiku-5-5";

const LANG = { name: "Mandarin", script: "Simplified Chinese characters" };

const MISSIONS = {
  major: { role: "Mom", roleZh: "妈妈", setup: "She wants to know what you study, why you picked it, and what job it leads to." },
  grandma: { role: "Grandma", roleZh: "奶奶", setup: "She asks how school, food and sleep are going, and when you'll visit." },
  break: { role: "Dad", roleZh: "爸爸", setup: "Plan when you land, who picks you up, and what you want to eat first." },
  aunt: { role: "Aunt", roleZh: "阿姨", setup: "At a family dinner she asks about grades, internships and your plans after college." },
  intern: { role: "Uncle", roleZh: "叔叔", setup: "He wants to know what the job is, what you do all day, and whether it pays well." },
  stress: { role: "Mom", roleZh: "妈妈", setup: "Finals are coming, she noticed you sound tired, and she wants to help." },
  order: { role: "Server", roleZh: "服务员", setup: "At a Chinese restaurant, you order for your parents without using English." },
  phone: { role: "Grandpa", roleZh: "爷爷", setup: "He can't find the photos you sent on WeChat and wants you to walk him through it." },
  cny: { role: "Mom", roleZh: "妈妈", setup: "Decide who is coming, what to cook, and what you'll bring or help with." }
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const clip = (s, n) => String(s ?? "").slice(0, n);

function system(m, review) {
  return [
    `You are the conversation partner inside Heritage, an app for heritage speakers: people who grew up hearing ${LANG.name} at home, understand a lot of it, but freeze or switch to English when they try to speak.`,
    `Play the learner's ${m.role} (${m.roleZh}) from mainland China. Situation: ${m.setup}`,
    `How to talk: warm, casual, everyday spoken ${LANG.name}, the way a real family member talks to their American-born kid. Not textbook. Use ${LANG.script}. Keep each reply to 1 or 2 short sentences (under about 30 characters) and usually end with one simple question so they keep talking. Never reply in English.`,
    `The learner may mix in English words or whole English sentences. That is expected and good. Understand them and keep going naturally. Do not lecture or correct inside your reply.`,
    `Their words come from ${LANG.name} speech recognition, so English words may appear as English, or as odd characters that sound like the English word. Read them charitably and guess the meaning.`,
    `Review words the learner is working on (work one into your reply when it fits naturally, never quiz them): ${review.length ? review.join(", ") : "none"}`,
    `After about 8 of your turns, start wrapping the conversation up naturally.`,
    `Always answer with only one JSON object and nothing else: no markdown, no code fences.`
  ].join("\n");
}

const SCHEMA = `{"reply":"your next line in ${LANG.name}","pinyin":"pinyin of reply with tone marks","english":"English meaning of reply","recast":"the learner's whole last message said naturally in ${LANG.name}, or empty string if it was already natural ${LANG.name}","recast_pinyin":"pinyin of recast","swaps":[{"en":"English word or phrase the learner used","zh":"how to say it in ${LANG.name}","pinyin":"pinyin"}],"fix":"one short friendly English tip only if they made a real mistake in ${LANG.name}, else empty string","used_review":["review words the learner themselves said in ${LANG.name} in their last message"]}`;

function userPrompt(kind, m, turns, last) {
  const log = turns.map(t => (t.who === "ai" ? `${m.role}: ` : "Learner: ") + t.text).join("\n") || "(nothing yet)";
  if (kind === "hint") return `Conversation so far:\n${log}\n\nTask: the learner is stuck. Suggest one thing they could say next. JSON shape: {"idea":"short English description of what to say","zh":"the sentence in ${LANG.name}, simple and natural","pinyin":"pinyin with tone marks"}`;
  const task = kind === "open"
    ? "Task: start the conversation with your first line, in character. recast, fix, swaps and used_review are empty."
    : `The learner just said: """${last}"""\nTask: respond in character. List in swaps every English word or phrase they used (skip names and brands). If they used no English, swaps is [].`;
  return `Conversation so far:\n${log}\n\n${task}\n\nJSON shape:\n${SCHEMA}`;
}

function parse(text) {
  const t = String(text || ""), a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; }
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b;
  try { b = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (!ACCESS_CODE) return json({ error: "no_code_set" }, 503);
  if (String(b.code || "").trim().toLowerCase() !== ACCESS_CODE) return json({ error: "bad_code" }, 401);
  if (b.kind === "check") return json({ ok: true });

  const kind = ["open", "reply", "hint"].includes(b.kind) ? b.kind : null;
  const m = MISSIONS[b.mid];
  if (!kind || !m) return json({ error: "bad_request" }, 400);
  const turns = (Array.isArray(b.turns) ? b.turns : []).slice(-24).map(t => ({ who: t && t.who === "ai" ? "ai" : "me", text: clip(t && t.text, 400) }));
  const review = (Array.isArray(b.review) ? b.review : []).slice(0, 6).map(r => clip(r, 40));
  const last = clip(b.last, 500);

  const key = process.env.ANTHROPIC_API_KEY, base = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "");
  if (!key) return json({ error: "no_ai" }, 503);

  let r;
  try {
    r = await fetch(`${base}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: 700, system: system(m, review), messages: [{ role: "user", content: userPrompt(kind, m, turns, last) }] })
    });
  } catch { return json({ error: "ai_failed" }, 502); }
  if (r.status === 429) return json({ error: "rate_limited" }, 429);
  if (!r.ok) { let detail = ""; try { detail = clip(await r.text(), 300); } catch {} console.log("AI error", r.status, detail); return json({ error: "ai_failed", status: r.status }, 502); }
  const data = await r.json();
  const text = (data.content || []).map(c => c.text || "").join("");
  const out = parse(text);
  if (!out) return json({ error: "bad_json" }, 502);
  return json({ ok: true, data: out });
};

export const config = { path: "/api/chat" };
