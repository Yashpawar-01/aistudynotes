// Vercel serverless function: POST /api/roadmap
// Env vars: GEMINI_API_KEY (required), GEMINI_MODEL (optional, default gemini-2.5-flash)
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 60000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 6;
}

const schema = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING' },
    tasks: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          day: { type: 'INTEGER' },
          type: { type: 'STRING', enum: ['learn', 'practice', 'revise'] },
          minutes: { type: 'INTEGER' }
        },
        required: ['title', 'day', 'type', 'minutes']
      }
    }
  },
  required: ['summary', 'tasks']
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY is not set on the server.' });
  if (limited(req.headers['x-forwarded-for'] || 'anon')) return res.status(429).json({ error: 'Too many requests. Wait a minute.' });

  const b = req.body || {};
  const subject = String(b.subject || '').trim().slice(0, 120);
  const topics = String(b.topics || '').trim().slice(0, 3000);
  const level = LEVELS.includes(b.level) ? b.level : 'Beginner';
  const hours = Math.min(12, Math.max(1, Number(b.hours) || 2));
  const today = /^\d{4}-\d{2}-\d{2}$/.test(b.today) ? b.today : new Date().toISOString().slice(0, 10);
  const target = /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : '';
  if (!subject || !topics || !target) return res.status(400).json({ error: 'Subject, topics and target date are required.' });

  const days = Math.round((Date.parse(target) - Date.parse(today)) / 864e5);
  if (days < 1) return res.status(400).json({ error: 'Target date must be after today.' });
  if (days > 365) return res.status(400).json({ error: 'Target date must be within a year.' });

  const prompt = `You are a study planner for a student${b.course ? ` of ${String(b.course).slice(0, 100)}` : ''}.
Subject: ${subject}
Topics (from the student): ${topics}
Knowledge level: ${level}
Days available: ${days} (day 0 = today, last study day = ${days - 1}, day ${days} = exam day)
Daily study time: ${hours} hours.

Create a day-by-day plan. Rules:
- Order topics so prerequisites come first; split large topics into learn tasks and add a practice task after each.
- Spend the final ~15% of days on revision and mock questions.
- Keep each day's total minutes at or below ${hours * 60}.
- "day" is an integer from 0 to ${days}. Titles are short, specific and start with a verb.
- Include only topics the student listed, plus necessary prerequisites.
- "summary" is two sentences explaining the strategy.`;

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 8192, responseMimeType: 'application/json', responseSchema: schema }
  });

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body });
      if (r.status === 429 || r.status >= 500) { await new Promise(s => setTimeout(s, 800)); continue; }
      const j = await r.json();
      if (!r.ok) return res.status(502).json({ error: j.error?.message || 'Gemini request failed.' });
      const raw = j.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || '';
      let plan; try { plan = JSON.parse(raw); } catch { continue; }
      const base = Date.parse(today);
      const tasks = (plan.tasks || []).slice(0, 400).map(t => {
        const day = Math.min(days, Math.max(0, parseInt(t.day) || 0));
        return {
          t: String(t.title).slice(0, 160),
          type: ['learn', 'practice', 'revise'].includes(t.type) ? t.type : 'learn',
          min: Math.min(hours * 60, Math.max(10, parseInt(t.minutes) || 30)),
          due: new Date(base + day * 864e5).toISOString().slice(0, 10),
          done: false
        };
      }).sort((a, b) => a.due.localeCompare(b.due));
      if (!tasks.length) continue;
      return res.status(200).json({ summary: String(plan.summary || '').slice(0, 500), tasks });
    } catch (e) { /* retry */ }
  }
  return res.status(502).json({ error: 'Gemini did not return a valid roadmap. Try again.' });
}
