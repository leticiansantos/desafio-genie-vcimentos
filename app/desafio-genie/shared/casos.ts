import { z } from 'zod';

/**
 * Catalog of the company's workshop cases ("Seus casos", only with CHAT_DADOS=1 and a catalog installed).
 * The catalog stays outside the repository (it is company content); the install copies it to config/casos.json.
 * Internal fields (fonte, numeros_a_validar, completado_por_nos) never leave the server.
 * Text fields may be plain Portuguese or {"pt","en","es"}.
 */
const Texto = z.union([z.string(), z.object({ pt: z.string(), en: z.string().optional(), es: z.string().optional() })]);
type TextoT = z.infer<typeof Texto>;
export const TextoSchema = Texto;
export type Idioma = 'pt' | 'en' | 'es';

export const CatalogoSchema = z.object({
  resumo: z.object({ pessoas: z.number().int(), participacoes: z.number().int() }).optional(),
  workshops: z.array(z.object({ id: z.string(), data: z.string(), nome: Texto, areas: z.array(z.string()).default([]), status: z.string().optional(), fonte: z.string().optional(),
    participantes: z.number().int().optional(), destaque: Texto.optional() })),
  casos: z.array(z.object({
    id: z.string().regex(/^[\w-]+$/), workshop: z.string(), area: Texto, titulo: Texto, problema: Texto, proposta: Texto, proximo_passo: Texto,
    perguntas: z.array(Texto).default([]), consumo: z.enum(['baixo', 'médio', 'alto']).default('baixo'), origem: z.enum(['apresentado', 'sugerido']).default('apresentado'),
    nota: Texto.optional(), beneficio: Texto.optional(), selo: Texto.optional(), fonte: z.string().optional(), numeros_a_validar: z.array(z.string()).optional(), completado_por_nos: z.boolean().optional(),
  })),
}).superRefine((c, ctx) => {
  const ws = new Set(c.workshops.map((w) => w.id));
  const ids = new Set<string>();
  for (const x of c.casos) {
    if (!ws.has(x.workshop)) ctx.addIssue({ code: 'custom', message: `caso ${x.id}: workshop ${x.workshop} não existe` });
    if (ids.has(x.id)) ctx.addIssue({ code: 'custom', message: `caso repetido: ${x.id}` });
    ids.add(x.id);
  }
});
export type Catalogo = z.infer<typeof CatalogoSchema>;

export const em = (t: TextoT | undefined, l: Idioma): string => (t === undefined ? '' : typeof t === 'string' ? t : (t[l] || t.pt));

/** What the app shows: the language chosen, no internal fields, workshops in date order. */
export function catalogoPublico(c: Catalogo, l: Idioma) {
  return {
    resumo: c.resumo ?? null,
    workshops: [...c.workshops].sort((a, b) => a.data.localeCompare(b.data)).map((w) => ({ id: w.id, data: w.data, nome: em(w.nome, l), areas: w.areas, participantes: w.participantes ?? null, destaque: em(w.destaque, l) })),
    casos: c.casos.map((x) => ({
      id: x.id, workshop: x.workshop, area: em(x.area, l), titulo: em(x.titulo, l), problema: em(x.problema, l), proposta: em(x.proposta, l),
      proximoPasso: em(x.proximo_passo, l), perguntas: x.perguntas.map((p) => em(p, l)), consumo: x.consumo, origem: x.origem, nota: em(x.nota, l), beneficio: em(x.beneficio, l), selo: em(x.selo, l),
    })),
  };
}
export type CatalogoPublico = ReturnType<typeof catalogoPublico>;

/** Survey "Como seu caso evoluiu": six short answers. The question to the data is checked by the server, not here. */
export const PesquisaSchema = z.object({
  casoId: z.string().regex(/^[\w-]{1,80}$/),
  usou: z.enum(['sim', 'ainda_nao', 'nao']),
  mudou: z.string().trim().max(1000).default(''),
  resultado: z.string().trim().max(1000).default(''),
  tempo: z.enum(['nada', 'ate_1h', '1_5h', 'mais_5h']),
  proximo: z.string().trim().max(1000).default(''),
  nota: z.number().int().min(0).max(10),
  autoriza: z.boolean().default(false),
});
export type Pesquisa = z.infer<typeof PesquisaSchema>;

/** A case written by the participant (areas without a case, new areas, Peru) or adjusted from a suggested one. */
export const CasoProprioSchema = z.object({
  titulo: z.string().trim().min(3).max(120), area: z.string().trim().min(2).max(80),
  problema: z.string().trim().min(10).max(1500), proposta: z.string().trim().max(1500).default(''),
  base: z.string().regex(/^[\w-]{1,80}$/).optional(),
});
export type CasoProprio = z.infer<typeof CasoProprioSchema>;
