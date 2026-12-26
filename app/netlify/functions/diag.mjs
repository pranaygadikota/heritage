// TEMPORARY preview-only check of Gemini speech through Netlify's AI Gateway. Never merge.
const clip = (s, n) => String(s || "").slice(0, n);
const env = k => { try { const v = globalThis.Netlify && Netlify.env.get(k); if (v) return v; } catch {} return process.env[k]; };
function wav(pcmB64, rate) {
  const pcm = Buffer.from(pcmB64, "base64"), h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]).toString("base64");
}
export default async (req) => {
  const u = new URL(req.url);
  if (u.searchParams.get("k") !== "hx-2612") return new Response("no", { status: 404 });
  const gw = (env("NETLIFY_AI_GATEWAY_URL") || env("NETLIFY_AI_GATEWAY_BASE_URL") || "").replace(/\/$/, "");
  const key = env("NETLIFY_AI_GATEWAY_KEY");
  const gb = env("GOOGLE_GEMINI_BASE_URL"), gkey = env("GEMINI_API_KEY");
  const out = { names: Object.keys(process.env).filter(k => /GEMINI|GOOGLE|OPENAI|AI_GATEWAY/.test(k)), tries: [] };
  const H = k => ({ "content-type": "application/json", "x-goog-api-key": k, authorization: `Bearer ${k}` });
  const bases = [[gb, gkey, "gemini_vars"], [gw, key, "gw"], [gw && gw + "/gemini", key, "gw/gemini"], [gw && gw + "/google", key, "gw/google"]].filter(x => x[0] && x[1]);
  const step = u.searchParams.get("step") || "tts";
  const model = u.searchParams.get("m");
  for (const [base, k, label] of bases) {
    if (step === "tts") {
      const m = model || "gemini-2.5-flash-preview-tts";
      const r = await fetch(`${base}/v1beta/models/${m}:generateContent`, { method: "POST", headers: H(k), body: JSON.stringify({
        contents: [{ parts: [{ text: "Say warmly, like a Telugu grandmother: ఒరేయ్ మనవడా! ఎలా ఉన్నావు? అన్నం తిన్నావా?" }] }],
        generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } } } }) });
      const t = await r.text(); let rec = { label, m, status: r.status };
      try { const j = JSON.parse(t); const p = j.candidates[0].content.parts[0].inlineData; rec.mime = p.mimeType; rec.bytes = p.data.length;
        // round trip: feed the audio back for transcription
        const sm = u.searchParams.get("sm") || "gemini-flash-latest";
        const r2 = await fetch(`${base}/v1beta/models/${sm}:generateContent`, { method: "POST", headers: H(k), body: JSON.stringify({
          contents: [{ parts: [{ inline_data: { mime_type: "audio/wav", data: wav(p.data, 24000) } }, { text: "Transcribe exactly what is said. Telugu words in Telugu script, English words in English. Output only the transcript." }] }] }) });
        const t2 = await r2.text(); rec.stt = { sm, status: r2.status, body: clip(t2, 400) };
      } catch { rec.body = clip(t, 300); }
      out.tries.push(rec);
      if (rec.mime) break;
    } else if (step === "stt") {
      const b = await req.json();
      for (const sm of (u.searchParams.get("sm") || "gemini-flash-latest").split(",")) {
        const r = await fetch(`${base}/v1beta/models/${sm}:generateContent`, { method: "POST", headers: H(k), body: JSON.stringify({
          contents: [{ role: "user", parts: [{ inlineData: { mimeType: b.mime, data: b.audio } }, { text: b.prompt || "Describe this audio in five words." }] }] }) });
        out.tries.push({ label, sm, status: r.status, body: clip(await r.text(), 300) });
      }
      // OpenAI-style audio endpoints
      const fd = new FormData(); fd.append("model", "gpt-4o-mini-transcribe"); fd.append("file", new Blob([Buffer.from(b.audio, "base64")], { type: b.mime }), "a.wav");
      let r = await fetch(`${base}/v1/audio/transcriptions`, { method: "POST", headers: { authorization: `Bearer ${k}` }, body: fd });
      out.tries.push({ label, ep: "openai transcribe", status: r.status, body: clip(await r.text(), 300) });
      r = await fetch(`${base}/v1/audio/speech`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${k}` }, body: JSON.stringify({ model: "gpt-4o-mini-tts", voice: "coral", input: "ఎలా ఉన్నావు?" }) });
      out.tries.push({ label, ep: "openai tts", status: r.status, type: r.headers.get("content-type"), body: clip(r.headers.get("content-type")?.includes("json") ? await r.text() : "(audio bytes)", 300) });
      break;
    } else {
      const r = await fetch(`${base}/v1beta/models`, { headers: H(k) }); out.tries.push({ label, status: r.status, body: clip(await r.text(), 1500) });
    }
  }
  return new Response(JSON.stringify(out), { headers: { "content-type": "application/json" } });
};
export const config = { path: "/api/diag" };
