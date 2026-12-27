// Vercel Serverless Function (Node.js Fluid Compute): Optional proxy if GEMINI_API_KEY or GROQ_API_KEY is set in Vercel Env Vars
export async function POST(request) {
  try {
    const body = await request.json();
    const { message = '', history = [], context = {}, webSearch = true } = body;

    const sysPrompt = `You are Spark AI, a versatile, friendly AI assistant built inside LEXISPARK.
Answer ANY question clearly (English speaking, grammar, coding, general knowledge, or live news).
App context: tab="${context.tab || 'pulse'}", active word="${context.word || ''}" (${context.summary || ''}).
When recommending a word to look up or practice, optionally include [OPEN:word] or [ARENA:word] at the end.`;

    if (process.env.GEMINI_API_KEY) {
      const contents = [
        ...history.map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.text }] })),
        { role: 'user', parts: [{ text: message }] }
      ];
      const payload = { systemInstruction: { parts: [{ text: sysPrompt }] }, contents };
      if (webSearch) payload.tools = [{ google_search: {} }];

      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        return Response.json({ error: `Gemini HTTP ${res.status}` }, { status: res.status });
      }
      const data = await res.json();
      const cand = data?.candidates?.[0];
      const text = cand?.content?.parts?.map((p) => p.text).filter(Boolean).join('') || 'No response.';
      const sources = (cand?.groundingMetadata?.groundingChunks || []).map((c) => c.web).filter((w) => w && w.uri);
      return Response.json({ text, sources, provider: 'Gemini (Server)' });
    }

    if (process.env.GROQ_API_KEY) {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: sysPrompt },
            ...history.map((h) => ({ role: h.role, content: h.text })),
            { role: 'user', content: message }
          ]
        })
      });
      if (!res.ok) {
        return Response.json({ error: `Groq HTTP ${res.status}` }, { status: res.status });
      }
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content || 'No response.';
      return Response.json({ text, sources: [], provider: 'Meta Llama (Server)' });
    }

    if (process.env.FREEAI_API_KEY) {
      const freeAiBase = (process.env.FREEAI_BASE_URL || 'https://www.freeai.com/api/v1').replace(/\/+$/, '');
      const freeAiModel = process.env.FREEAI_MODEL || 'auto/coding:free';
      const res = await fetch(`${freeAiBase}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.FREEAI_API_KEY}` },
        body: JSON.stringify({
          model: freeAiModel,
          messages: [
            { role: 'system', content: sysPrompt },
            ...history.map((h) => ({ role: h.role, content: h.text })),
            { role: 'user', content: message }
          ]
        })
      });
      if (!res.ok) {
        return Response.json({ error: `FreeAI HTTP ${res.status}` }, { status: res.status });
      }
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content || 'No response.';
      return Response.json({ text, sources: [], provider: 'FreeAI (Server)' });
    }

    return Response.json(
      { error: 'No GEMINI_API_KEY, GROQ_API_KEY, or FREEAI_API_KEY configured in Vercel Environment Variables yet.' },
      { status: 503 }
    );
  } catch (err) {
    return Response.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}
