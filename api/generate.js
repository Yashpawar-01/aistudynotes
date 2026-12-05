// Vercel serverless function: POST /api/generate
// Env vars: GEMINI_API_KEY (required), GEMINI_MODEL (optional, default gemini-2.5-flash)
const MODES = ['Concise', 'Detailed', 'Exam-oriented'];
const MARKS = ['2', '4', '6', '10'];
const hits = new Map(); // naive per-instance rate limit; use Upstash/Redis in production

function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 8;
}

function buildPrompt({ topic, text, mode, marks, language, course }) {
  const base = `You are an expert university tutor writing study notes${course ? ` for a student of ${course}` : ''}.
Write in ${language}. Use clear Markdown: headings, short bullets, tables where useful. Be accurate; do not invent facts or citations.`;
  const src = text
    ? `Base the notes ONLY on this source material:\n"""\n${text}\n"""`
    : `No source was provided; use well-established knowledge of the topic.`;
  const format = {
    Concise: 'Format: a one-page revision sheet with key definitions, formulas and 6-10 bullet points.',
    Detailed: 'Format: Introduction, Definitions, Detailed explanation, Examples, Formulas (if relevant), Advantages and disadvantages (if relevant), Summary, 5 likely exam questions.',
    'Exam-oriented': `Format: a ${marks}-mark exam answer. ${{
      '2': 'Two precise sentences or 2 points.',
      '4': 'Definition plus 3-4 key points.',
      '6': 'Definition, 5-6 points with brief explanation, one example.',
      '10': 'Introduction, structured explanation with sub-headings, example, diagram description, conclusion.'
    }[marks]} End with 3 related questions.`
  }[mode];
  return `${base}\n\nTopic: ${topic}\n${src}\n\n${format}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY is not set on the server.' });
  const ip = req.headers['x-forwarded-for'] || 'anon';
  if (limited(ip)) return res.status(429).json({ error: 'Too many requests. Wait a minute.' });

  const b = req.body || {};
  const topic = String(b.topic || '').trim().slice(0, 200);
  const text = String(b.text || '').slice(0, 30000);
  const mode = MODES.includes(b.mode) ? b.mode : 'Detailed';
  const marks = MARKS.includes(String(b.marks)) ? String(b.marks) : '6';
  if (!topic) return res.status(400).json({ error: 'Topic is required.' });

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: buildPrompt({ topic, text, mode, marks, language: String(b.language || 'English').slice(0, 30), course: String(b.course || '').slice(0, 100) }) }] }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 4096 }
  });

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body });
      if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 800)); continue; }
      const j = await r.json();
      if (!r.ok) return res.status(502).json({ error: j.error?.message || 'Gemini request failed.' });
      const notes = j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
      if (!notes) return res.status(502).json({ error: 'Gemini returned no text (possibly blocked by safety filters).' });
      return res.status(200).json({ notes, usage: j.usageMetadata || null });
    } catch (e) { /* retry */ }
  }
  return res.status(502).json({ error: 'Could not reach Gemini.' });
}
