// Heritage conversation engine. Runs on Netlify; Claude is reached through
// Netlify's AI Gateway, which injects ANTHROPIC_API_KEY and ANTHROPIC_BASE_URL
// and bills the team's Netlify credits. No key lives in this code.

// The tester code is set in Netlify (Project configuration > Environment variables > ACCESS_CODE),
// never in this file: the repo is public.
const ACCESS_CODE = (process.env.ACCESS_CODE || "").trim().toLowerCase();
const MODEL = process.env.MODEL || "claude-haiku-5-5";

// One entry per language. Adding a language = a new entry here plus its topics in public/index.html.
const LANGS = {
  zh: {
    name: "Mandarin",
    maxTokens: 1200,
    script: "Simplified Chinese characters",
    roman: "pinyin with tone marks",
    who: "from mainland China",
    loanwords: "",
    missions: {
      major: { role: "Mom", native: "妈妈", setup: "She wants to know what you study, why you picked it, and what job it leads to." },
      grandma: { role: "Grandma", native: "奶奶", setup: "She asks how school, food and sleep are going, and when you'll visit." },
      break: { role: "Dad", native: "爸爸", setup: "Plan when you land, who picks you up, and what you want to eat first." },
      aunt: { role: "Aunt", native: "阿姨", setup: "At a family dinner she asks about grades, internships and your plans after college." },
      intern: { role: "Uncle", native: "叔叔", setup: "He wants to know what the job is, what you do all day, and whether it pays well." },
      stress: { role: "Mom", native: "妈妈", setup: "Finals are coming, she noticed you sound tired, and she wants to help." },
      order: { role: "Server", native: "服务员", setup: "At a Chinese restaurant, you order for your parents without using English." },
      phone: { role: "Grandpa", native: "爷爷", setup: "He can't find the photos you sent on WeChat and wants you to walk him through it." },
      cny: { role: "Mom", native: "妈妈", setup: "Decide who is coming, what to cook, and what you'll bring or help with." }
    },
    // Scenes: short role-plays with three goals (Study tab). Goal ids must match public/index.html.
    scenes: {
      boba: { role: "the cashier at a boba tea shop", native: "店员", setup: "The learner walks up to the counter to order a drink.",
        goals: [{ id: "greet", desc: "greet the cashier" }, { id: "order", desc: "order a drink" }, { id: "sweet", desc: "say how sweet they want it (for example half sugar)" }] },
      fruit: { role: "the owner of a fruit stall at an outdoor market", native: "老板", setup: "The learner stops at the stall to buy some fruit.",
        goals: [{ id: "ask", desc: "ask for a fruit they want" }, { id: "price", desc: "ask how much it costs" }, { id: "thanks", desc: "say thank you or goodbye" }] }
    }
  },
  te: {
    name: "Telugu",
    maxTokens: 2500,
    script: "Telugu script",
    roman: "simple romanized Telugu in English letters, the way people text it (for example: ela unnav?)",
    who: "from Andhra Pradesh or Telangana (parents now live in the US; grandparents usually still in India)",
    readsRoman: true,
    loanwords: "Telugu families mix in English words that native speakers really use, such as exam, college, phone, bus, office, hostel. That is natural: keep those in your Telugu, and never list them as swaps.",
    missions: {
      major: { role: "Amma (mom)", native: "అమ్మ", setup: "She wants to know what you study, why you picked it, and what job it leads to." },
      ammamma: { role: "Ammamma (grandma)", native: "అమ్మమ్మ", setup: "She video-calls from India on WhatsApp to ask about food, studies, and when you'll visit." },
      nanna: { role: "Nanna (dad)", native: "నాన్న", setup: "Plan when you land, who picks you up, and what you want to eat first." },
      wedding: { role: "an Aunty at a family wedding", native: "ఆంటీ", setup: "She asks about your grades, your job plans, and when you're getting married." },
      intern: { role: "Babai (uncle)", native: "బాబాయ్", setup: "He wants to know what the internship is, what you do all day, and whether it pays well." },
      stress: { role: "Amma (mom)", native: "అమ్మ", setup: "Finals are coming, she noticed you sound tired, and she wants to help." },
      pappu: { role: "Amma (mom)", native: "అమ్మ", setup: "You're cooking alone at college and call her to walk you through making pappu, step by step." },
      thatha: { role: "Thatha (grandpa)", native: "తాతయ్య", setup: "He can't find the photos you sent on WhatsApp and wants you to walk him through it." },
      sankranti: { role: "Amma (mom)", native: "అమ్మ", setup: "Plan Sankranti at home: who is coming, what to cook, and whether you'll help with the muggulu." }
    },
    scenes: {
      tiffin: { role: "the man at the counter of a busy tiffin center, whom customers call Anna", native: "అన్న", setup: "The learner comes in for breakfast.",
        goals: [{ id: "greet", desc: "greet him" }, { id: "order", desc: "order a tiffin, such as idli, dosa or vada" }, { id: "price", desc: "ask how much it is" }] },
      veggies: { role: "a vegetable seller at a market, an aunty", native: "ఆంటీ", setup: "The learner is buying vegetables for the week.",
        goals: [{ id: "ask", desc: "ask for a vegetable they want" }, { id: "price", desc: "ask the price" }, { id: "bargain", desc: "ask for a better price" }] }
    }
  }
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const clip = (s, n) => String(s ?? "").slice(0, n);

function system(L, m, review) {
  return [
    `You are the conversation partner inside Heritage, an app for heritage speakers: people who grew up hearing ${L.name} at home, understand a lot of it, but freeze or switch to English when they try to speak.`,
    `Play the learner's ${m.role} (${m.native}), a family member ${L.who}. Situation: ${m.setup}`,
    `How to talk: warm, casual, everyday spoken ${L.name}, the way a real family member talks to their American-born kid. Not textbook or formal. Use ${L.script}. Keep each reply to 1 or 2 short sentences and usually end with one simple question so they keep talking. Never reply in English sentences.`,
    L.loanwords,
    `The learner may mix in English words or whole English sentences. That is expected and good. Understand them and keep going naturally. Do not lecture or correct inside your reply.`,
    `Their words come from ${L.name} speech recognition, so English words may appear as English, or as odd ${L.name} spellings that sound like the English word. Read them charitably and guess the meaning.`,
    `Review words the learner is working on (work one into your reply when it fits naturally, never quiz them): ${review.length ? review.join(", ") : "none"}`,
    L.readsRoman ? `Most learners can't read ${L.script}. In the fix tip, and anywhere else you quote ${L.name} inside English, write the ${L.name} in ${L.roman}, never in ${L.script}.` : "",
    `After about 8 of your turns, start wrapping the conversation up naturally.`,
    `Always answer with only one JSON object and nothing else: no markdown, no code fences.`
  ].filter(Boolean).join("\n");
}

// Scenes: the learner gets something done (order, buy, bargain) instead of talking with family.
function sceneSystem(L, sc, review) {
  return [
    `You are the other person in a short role-play inside Heritage, an app for heritage speakers: people who grew up hearing ${L.name} at home, understand a lot of it, but freeze or switch to English when they try to speak.`,
    `Play ${sc.role} (${sc.native}). Situation: ${sc.setup}`,
    `The learner has three goals: ${sc.goals.map(g => `"${g.id}": ${g.desc}`).join("; ")}. Let them lead. Make each goal easy to reach in a natural way, for example by asking what they would like, but never do a goal for them.`,
    `How to talk: friendly, casual, everyday spoken ${L.name}, the way people really talk in a place like this. Use ${L.script}. Keep each reply to 1 or 2 short sentences. Never reply in English sentences.`,
    L.loanwords,
    `The learner may mix in English words or whole English sentences. That is expected and good. Understand them and keep going naturally. Do not lecture or correct inside your reply.`,
    `Their words come from ${L.name} speech recognition, so English words may appear as English, or as odd ${L.name} spellings that sound like the English word. Read them charitably and guess the meaning.`,
    `Review words the learner is working on (work one into your reply when it fits naturally, never quiz them): ${review.length ? review.join(", ") : "none"}`,
    L.readsRoman ? `Most learners can't read ${L.script}. In the fix tip, and anywhere else you quote ${L.name} inside English, write the ${L.name} in ${L.roman}, never in ${L.script}.` : "",
    `A goal counts as done once the learner has clearly done it, in ${L.name} or mixed with English. When all three are done, wrap up the scene naturally in one more line.`,
    `Always answer with only one JSON object and nothing else: no markdown, no code fences.`
  ].filter(Boolean).join("\n");
}
const sceneSchema = (L, sc) => schema(L).replace(/}$/, `,"goals_done":["ids of every goal the learner has done so far in this scene, from: ${sc.goals.map(g => g.id).join(", ")}"]}`);

function schema(L) {
  return `{"reply":"your next line in ${L.name}","pinyin":"the reply in ${L.roman}","english":"English meaning of reply","recast":"the learner's whole last message said naturally in ${L.name}, or empty string if it was already natural ${L.name}","recast_pinyin":"the recast in ${L.roman}","swaps":[{"en":"English word or phrase the learner used","zh":"how to say it in ${L.name}","pinyin":"that in ${L.roman}"}],"fix":"one short friendly English tip only if they made a real mistake in ${L.name}, else empty string","used_review":["review words the learner themselves said in ${L.name} in their last message"]}`;
}

function userPrompt(L, kind, m, turns, last, sch = schema(L)) {
  const log = turns.map(t => (t.who === "ai" ? `${m.role}: ` : "Learner: ") + t.text).join("\n") || "(nothing yet)";
  if (kind === "hint") return `Conversation so far:\n${log}\n\nTask: the learner is stuck. Suggest one thing they could say next. JSON shape: {"idea":"short English description of what to say","zh":"the sentence in ${L.name}, simple and natural","pinyin":"that in ${L.roman}"}`;
  const task = kind === "open"
    ? "Task: start the conversation with your first line, in character. recast, fix, swaps and used_review are empty."
    : `The learner just said: """${last}"""\nTask: respond in character. List in swaps every English word or phrase they used that a native speaker would normally say in ${L.name} (skip names, brands and everyday loanwords). If there are none, swaps is [].`;
  return `Conversation so far:\n${log}\n\n${task}\n\nJSON shape:\n${sch}`;
}

function parse(text) {
  const t = String(text || ""), a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; }
}

const env = k => { try { const v = globalThis.Netlify && Netlify.env.get(k); if (v) return v; } catch {} return process.env[k]; };
const STT_MODEL = process.env.STT_MODEL || "gemini-3.5-flash";

// Speech to text through Gemini on Netlify's AI Gateway. Used where the phone's own
// dictation can't do the language (iPhones can't do Telugu).
async function stt(b) {
  const L = LANGS[b.lang] || LANGS.zh;
  const audio = String(b.audio || "");
  if (!audio || audio.length > 4_000_000) return json({ error: "bad_request" }, 400);
  const mime = /^audio\/[a-z0-9.+-]+$/.test(b.mime || "") ? b.mime : "audio/wav";
  let base = env("GOOGLE_GEMINI_BASE_URL"), key = env("GEMINI_API_KEY");
  if (!base || !key) { base = env("NETLIFY_AI_GATEWAY_URL") || env("NETLIFY_AI_GATEWAY_BASE_URL"); key = env("NETLIFY_AI_GATEWAY_KEY"); }
  if (!base || !key) return json({ error: "no_ai" }, 503);
  const prompt = `Transcribe exactly what the speaker says. They are a ${L.name} heritage speaker and often mix ${L.name} and English in one sentence. Write ${L.name} words in ${L.name} script and English words in English letters, as they were said. Do not translate, correct or add anything. If nothing is said, return nothing. Output only the transcript.`;
  let r;
  try {
    r = await fetch(`${base.replace(/\/$/, "")}/v1beta/models/${STT_MODEL}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key, authorization: `Bearer ${key}` },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ inlineData: { mimeType: mime, data: audio } }, { text: prompt }] }] })
    });
  } catch { return json({ error: "ai_failed" }, 502); }
  if (r.status === 429) return json({ error: "rate_limited" }, 429);
  if (!r.ok) { let d = ""; try { d = clip(await r.text(), 300); } catch {} console.log("STT error", r.status, STT_MODEL, d); return json({ error: "ai_failed" }, 502); }
  const j = await r.json();
  const text = ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).filter(p => p.text && !p.thought).map(p => p.text).join("").trim();
  return json({ ok: true, data: { text: clip(text, 500) } });
}

// Text to speech through Google Cloud (free trial credit). Phones usually have one voice per
// language and often none for Telugu, so the server makes the audio: male roles get a male voice.
const TTS_MALE = /^(Dad|Uncle|Grandpa|Nanna|Babai|Thatha|Anna)$/;
const TTS_OLD = /^(Grandma|Grandpa|Ammamma|Thatha)$/;
const TTS_VOICES = {
  zh: { code: "cmn-CN", male: ["cmn-CN-Chirp3-HD-Charon", "cmn-CN-Standard-B"], female: ["cmn-CN-Chirp3-HD-Kore", "cmn-CN-Standard-A"] },
  te: { code: "te-IN", male: ["te-IN-Chirp3-HD-Charon", "te-IN-Standard-B"], female: ["te-IN-Chirp3-HD-Kore", "te-IN-Standard-A"] }
};
async function tts(b) {
  const key = env("GOOGLE_TTS_KEY");
  if (!key) return json({ error: "no_tts" }, 503);
  const V = TTS_VOICES[b.lang] || TTS_VOICES.zh;
  const text = clip(b.text, 400).trim();
  if (!text) return json({ error: "bad_request" }, 400);
  const who = String(b.who || "");
  const names = TTS_MALE.test(who) ? V.male : V.female;
  const rate = TTS_OLD.test(who) ? 0.9 : 1;
  let last = "";
  for (const name of names) {
    let r;
    try {
      r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ input: { text }, voice: { languageCode: V.code, name }, audioConfig: { audioEncoding: "MP3", speakingRate: rate } })
      });
    } catch { return json({ error: "ai_failed" }, 502); }
    if (r.ok) { const j = await r.json(); if (j.audioContent) return json({ ok: true, data: { audio: j.audioContent, voice: name } }); }
    if (r.status === 429) return json({ error: "rate_limited" }, 429);
    try { last = clip(await r.text(), 300); } catch {}
    console.log("TTS error", r.status, name, last);
    if (r.status === 401 || r.status === 403) break; // bad key: no point trying the next voice
  }
  return json({ error: "ai_failed" }, 502);
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b;
  try { b = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  if (!ACCESS_CODE) return json({ error: "no_code_set" }, 503);
  if (String(b.code || "").trim().toLowerCase() !== ACCESS_CODE) return json({ error: "bad_code" }, 401);
  if (b.kind === "check") return json({ ok: true });
  if (b.kind === "stt") return stt(b);
  if (b.kind === "tts") return tts(b);

  const L = LANGS[b.lang] || LANGS.zh;
  const kind = ["open", "reply", "hint"].includes(b.kind) ? b.kind : null;
  const sc = L.scenes && Object.hasOwn(L.scenes, b.mid) ? L.scenes[b.mid] : null;
  const m = L.missions[b.mid] || sc;
  if (!kind || !m) return json({ error: "bad_request" }, 400);
  const turns = (Array.isArray(b.turns) ? b.turns : []).slice(-24).map(t => ({ who: t && t.who === "ai" ? "ai" : "me", text: clip(t && t.text, 400) }));
  const review = (Array.isArray(b.review) ? b.review : []).slice(0, 6).map(r => clip(r, 40));
  const last = clip(b.last, 500);

  // Netlify's AI Gateway injects these at function start. Read them both ways, and fall back to the
  // gateway's own variables, which Netlify says are always set.
  let key = env("ANTHROPIC_API_KEY"), base = env("ANTHROPIC_BASE_URL"), via = "anthropic_vars";
  if (!key || !base) {
    const gk = env("NETLIFY_AI_GATEWAY_KEY"), gu = env("NETLIFY_AI_GATEWAY_BASE_URL") || env("NETLIFY_AI_GATEWAY_URL");
    if (gk && gu) { key = gk; base = gu.replace(/\/$/, ""); via = "gateway_vars"; } // the gateway takes Anthropic calls at <url>/v1/messages
  }
  if (!key) {
    const seen = Object.keys(process.env).filter(k => /ANTHROPIC|AI_GATEWAY/.test(k));
    console.log("no_ai; AI variables present:", seen.join(",") || "none");
    return json({ error: "no_ai", seen }, 503);
  }
  base = (base || "https://api.anthropic.com").replace(/\/$/, "");

  let r;
  try {
    r = await fetch(`${base}/v1/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "authorization": `Bearer ${key}`, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: L.maxTokens || 1200, system: sc ? sceneSystem(L, sc, review) : system(L, m, review), messages: [{ role: "user", content: userPrompt(L, kind, m, turns, last, sc ? sceneSchema(L, sc) : undefined) }] })
    });
  } catch { return json({ error: "ai_failed" }, 502); }
  if (r.status === 429) return json({ error: "rate_limited" }, 429);
  if (!r.ok) { let detail = ""; try { detail = clip(await r.text(), 300); } catch {} console.log("AI error", r.status, via, `${base}/v1/messages`, MODEL, detail); return json({ error: "ai_failed", status: r.status }, 502); }
  const data = await r.json();
  const text = (data.content || []).map(c => c.text || "").join("");
  const out = parse(text);
  if (!out) { console.log("bad_json", b.lang, data.stop_reason, clip(text, 300)); return json({ error: "bad_json" }, 502); }
  if (sc) out.goals_done = Array.isArray(out.goals_done) ? [...new Set(out.goals_done.filter(g => sc.goals.some(x => x.id === g)))] : [];
  return json({ ok: true, data: out });
};

export const config = { path: "/api/chat" };
