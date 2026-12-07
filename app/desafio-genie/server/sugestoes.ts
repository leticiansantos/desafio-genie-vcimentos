import express, { type Application, type Request, type Response } from 'express';
import { host, tokenDe } from './genieOne';

/**
 * Follow-up questions under an answer of Genie One or of the agent mode (they return none): a small model on the AI Gateway,
 * with the PERSON's token, writes 3 short questions about the same data, in her language. Best effort: any failure returns [].
 * The Genie Chat mode already returns its own suggestions and does not call this.
 */
// Default without ADI (hosted by Databricks): the install can point to another model with MODELO_SUGESTOES.
const MODELO = process.env.MODELO_SUGESTOES || 'system.ai.llama-4-maverick';
const WS = (process.env.GENIE_ONE_WORKSPACE_ID ?? '').replace(/\D/g, '');
const IDIOMA: Record<string, string> = { pt: 'português do Brasil', en: 'English', es: 'español' };

/** The 3 questions from the model text: a JSON array, or one question per line as a fallback. */
export function lerSugestoes(texto: string): string[] {
  const m = /\[[\s\S]*\]/.exec(texto);
  let lista: unknown = null;
  if (m) { try { lista = JSON.parse(m[0]); } catch { lista = null; } }
  const itens = Array.isArray(lista) ? lista.map(String) : texto.split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, ''));
  return [...new Set(itens.map((x) => x.trim().replace(/^"|"$/g, '')).filter((x) => x.length >= 8 && x.length <= 160 && x.endsWith('?')))].slice(0, 3);
}

export function rotasSugestoes(app: Application): void {
  app.post('/api/sugestoes', express.json({ limit: '64kb' }), async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    let tok: string;
    try { tok = tokenDe(req); } catch { res.json({ sugestoes: [] }); return; }
    const b = (req.body ?? {}) as Record<string, unknown>;
    const txt = (v: unknown) => (typeof v === 'string' ? v : '');
    const pergunta = txt(b.pergunta).slice(0, 500);
    const resposta = txt(b.resposta).replace(/<[^>]+>/g, ' ').slice(0, 3000);
    const tabelas = Array.isArray(b.tabelas) ? b.tabelas.filter((x): x is string => typeof x === 'string').slice(0, 8) : [];
    const idioma = IDIOMA[txt(b.idioma)] ?? IDIOMA.pt;
    if (pergunta.length < 3 || resposta.length < 20) { res.json({ sugestoes: [] }); return; }
    const prompt = `Uma pessoa perguntou a um assistente de dados: "${pergunta}".\nResumo da resposta:\n${resposta}\n${tabelas.length ? `Tabelas usadas: ${tabelas.join(', ')}\n` : ''}
Escreva 3 perguntas de continuação curtas (até 15 palavras cada), em ${idioma}, que aprofundem a análise com os MESMOS dados: comparar, detalhar por uma dimensão, achar o maior ou o menor, ver ao longo do tempo. Não repita a pergunta original. Responda só com um array JSON de 3 strings.`;
    try {
      const r = await fetch(`${host()}/ai-gateway/mlflow/v1/chat/completions${WS ? `?o=${WS}` : ''}`, {
        method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({ model: MODELO, max_tokens: 300, messages: [{ role: 'user', content: prompt }] }),
      });
      if (!r.ok) { console.error('[sugestoes]', r.status, (await r.text().catch(() => '')).slice(0, 200)); res.json({ sugestoes: [] }); return; }
      const j = (await r.json()) as { choices?: { message?: { content?: unknown } }[] };
      const c = j.choices?.[0]?.message?.content;
      const texto = typeof c === 'string' ? c : Array.isArray(c) ? c.map((x: { text?: string }) => x.text ?? '').join('') : '';
      res.json({ sugestoes: lerSugestoes(texto) });
    } catch (e) { console.error('[sugestoes]', (e as Error).message); res.json({ sugestoes: [] }); }
  });
}
