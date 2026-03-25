export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { reference, greekText, isRef } = req.body;
  if (!reference) return res.status(400).json({ error: 'reference required' });

  const task = isRef
    ? `Analise o versículo ${reference} do Novo Testamento Grego (NA28).`
    : `Analise este texto grego do NT (referência: ${reference}): ${greekText}`;

  const prompt = `${task}

Responda APENAS com JSON puro. Nenhum texto fora do JSON. Comece com { e termine com }.

{
  "referencia": "...",
  "texto_grego": "...",
  "palavras": [
    { "palavra": "...", "transliteracao": "...", "parse": "...", "lexema": "...", "traducao": "...", "ln": "...", "bdag": "..." }
  ],
  "aspecto_verbal": "Analise cada verbo segundo Stanley E. Porter: aspecto (perfectivo=aoristo, imperfectivo=presente/imperfeito, estativo=perfeito), posição na escala de proeminência (imperativo > presente > perfeito > imperfeito > aoristo) e implicações discursivas.",
  "atos_de_fala": "Classifique segundo Austin/Searle: ato locucionário, ilocucionário (tipo e força) e perlocucionário esperado.",
  "proeminencia": "Elementos marcados para proeminência discursiva segundo Porter: ordem de palavras não-canônica, aspecto não-default, estruturas enfáticas.",
  "sintaxe": "Análise sintática: sujeito, predicado, objetos, subordinadas, participiais, infinitivos.",
  "sintese": "Parágrafo integrador com implicações teológico-hermenêuticas."
}`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-opus-4-5',
        max_tokens: 4000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      return res.status(500).json({ error: 'Anthropic API error: ' + err.slice(0, 200) });
    }

    const data = await response.json();
    const raw = (data.content || []).map(b => b.text || '').join('').trim();
    const clean = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
    const s = clean.indexOf('{');
    const e = clean.lastIndexOf('}');
    if (s < 0 || e < 0) return res.status(500).json({ error: 'JSON not found in response', raw: raw.slice(0, 300) });

    const parsed = JSON.parse(clean.slice(s, e + 1));
    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
