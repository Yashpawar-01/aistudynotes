// Vercel serverless function: POST /api/materials
// Finds the subjects and study material for a course/year/semester using Gemini + Google Search grounding.
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 5;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY is not set on the server.' });
  if (limited(req.headers['x-forwarded-for'] || 'anon')) return res.status(429).json({ error: 'Too many requests. Wait a minute.' });

  const b = req.body || {};
  const course = String(b.course || '').trim().slice(0, 120);
  const year = Math.min(6, Math.max(1, parseInt(b.year) || 1));
  const sem = Math.min(12, Math.max(1, parseInt(b.sem) || 1));
  const uni = String(b.university || '').trim().slice(0, 120);
  if (!course) return res.status(400).json({ error: 'Course is required.' });

  const prompt = `Use Google Search to find the usual syllabus for: ${course}, Year ${year}, Semester ${sem}${uni ? `, ${uni}` : ''}.
List the subjects of that semester. For each subject give 4-6 main topics and 1-3 well-known free resources or textbooks (for example an NPTEL course or a standard textbook with its author).
If the syllabus differs between universities, say so in "note". Do not invent resources; leave "books" empty if unsure.
Reply with ONLY a JSON object, no markdown fences, in this shape:
{"note":"","subjects":[{"name":"","topics":[""],"books":[""]}]}`;

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    tools: [{ google_search: {} }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 4096 }
  });

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body });
      if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 800)); continue; }
      const j = await r.json();
      if (!r.ok) return res.status(502).json({ error: j.error?.message || 'Gemini request failed.' });
      const cand = j.candidates?.[0];
      const raw = (cand?.content?.parts || []).map(p => p.text || '').join('');
      const m = raw.match(/\{[\s\S]*\}/);
      let data; try { data = JSON.parse(m ? m[0] : ''); } catch { continue; }
      const subjects = (Array.isArray(data.subjects) ? data.subjects : []).slice(0, 12).map(s => ({
        name: String(s.name || '').slice(0, 120),
        topics: (Array.isArray(s.topics) ? s.topics : []).slice(0, 8).map(t => String(t).slice(0, 100)),
        books: (Array.isArray(s.books) ? s.books : []).slice(0, 3).map(t => String(t).slice(0, 150))
      })).filter(s => s.name);
      if (!subjects.length) continue;
      const seen = new Set();
      const sources = (cand?.groundingMetadata?.groundingChunks || []).map(c => c.web).filter(w => w && w.uri && !seen.has(w.uri) && seen.add(w.uri))
        .slice(0, 8).map(w => ({ title: String(w.title || w.uri).slice(0, 100), uri: w.uri }));
      return res.status(200).json({ note: String(data.note || '').slice(0, 400), subjects, sources });
    } catch (e) { /* retry */ }
  }
  return res.status(502).json({ error: 'Could not get a usable result from Gemini. Try again.' });
}