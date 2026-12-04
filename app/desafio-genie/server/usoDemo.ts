/**
 * Demonstration mode of the "Uso do Genie" tab (only for the Databricks demo installs, GENIE_USO_DEMO=1).
 * Builds fictitious people whose monthly active counts follow the account's real numbers (uso_demo in the company file),
 * so the ambassadors' tab can be shown without any customer data. Deterministic per company.
 */

export interface PessoaDemo {
  email: string; nome: string; area: string; noPrograma: boolean;
  /** first active day per month (yyyy-mm -> day 1..28); absent = not active that month */
  inicio: Record<string, number>;
  dias: Record<string, number>;
  perguntasPorDia: number;
  onde: string[];
}

const NOMES = ['Ana', 'Bruno', 'Carla', 'Daniel', 'Eduarda', 'Felipe', 'Gabriela', 'Henrique', 'Isabela', 'João', 'Karina', 'Lucas', 'Mariana', 'Nicolas', 'Olívia',
  'Paulo', 'Rafaela', 'Rodrigo', 'Sabrina', 'Thiago', 'Vanessa', 'Wagner', 'Yasmin', 'André', 'Beatriz', 'Caio', 'Débora', 'Elias', 'Fernanda', 'Gustavo', 'Helena',
  'Igor', 'Juliana', 'Leonardo', 'Larissa', 'Marcelo', 'Natália', 'Otávio', 'Patrícia', 'Renato', 'Simone', 'Tiago', 'Valéria', 'Vítor', 'Aline', 'Diego', 'Priscila', 'Fábio'];
const SOBRENOMES = ['Almeida', 'Barbosa', 'Cardoso', 'Costa', 'Dias', 'Ferreira', 'Gomes', 'Lima', 'Martins', 'Melo', 'Moreira', 'Nascimento', 'Oliveira', 'Pereira',
  'Ribeiro', 'Rocha', 'Santos', 'Silva', 'Souza', 'Teixeira', 'Vieira', 'Araújo', 'Batista', 'Campos', 'Freitas', 'Lopes', 'Mendes', 'Monteiro', 'Pinto', 'Ramos'];

function prng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Monthly totals: the past months come from the company file; December grows to 1.8x November (at least 215, above the minimum) and January to 1.05x December
 * (a program that works), so the demo shows the climb towards the minimum.
 */
export function gerarDemo(empresa: string, areas: string[], base: Record<string, number>, meses: string[]): { pessoas: PessoaDemo[]; totais: Record<string, number> } {
  const r = prng(hash(empresa));
  const totais: Record<string, number> = {};
  for (const m of meses) {
    if (base[m] !== undefined) totais[m] = base[m];
    else if (m.endsWith('-12')) totais[m] = Math.max(215, Math.round((base[m.slice(0, 4) + '-11'] ?? 30) * 1.8)); // the demo shows the minimum being reached
    else if (m.endsWith('-01')) totais[m] = Math.round((totais[`${Number(m.slice(0, 4)) - 1}-12`] ?? 50) * 1.05);
    else totais[m] = 0;
  }
  const n = Math.max(...Object.values(totais), 20) + 45;
  const usadas = new Set<string>();
  const dominio = `${sem(empresa).replace(/\(.*?\)/g, '').replace(/[^a-z]+/g, '')}.exemplo`;
  const areasPeso = areas.filter((a) => a !== 'Outra');
  const pessoas: PessoaDemo[] = Array.from({ length: n }, () => {
    let nome = '';
    for (let i = 0; i < 50 && (!nome || usadas.has(nome)); i++) nome = `${NOMES[Math.floor(r() * NOMES.length)]} ${SOBRENOMES[Math.floor(r() * SOBRENOMES.length)]}`;
    usadas.add(nome);
    const noPrograma = r() < 0.5;
    const onde = ['Genie One', 'Genie Agents', ...(noPrograma ? ['Genie Agents (app ou API)'] : [])].filter((_, i) => i === 0 || r() < 0.65);
    return { email: `${sem(nome).replace(/ /g, '.')}@${dominio}`, nome, area: areasPeso[Math.floor(r() * areasPeso.length)] ?? 'Outra', noPrograma,
      inicio: {}, dias: {}, perguntasPorDia: 1 + Math.floor(r() * 4), onde };
  });
  // Each person has a steady "affinity": the same people tend to stay active from month to month.
  const afinidade = pessoas.map(() => r());
  for (const m of meses) {
    const ordem = pessoas.map((p, i) => ({ p, k: afinidade[i] * 0.75 + r() * 0.25 })).sort((a, b) => b.k - a.k).slice(0, Math.min(totais[m], n));
    for (const { p } of ordem) {
      p.inicio[m] = 1 + Math.floor(Math.pow(r(), 1.4) * 27); // more people start early in the month
      p.dias[m] = 1 + Math.floor(r() * Math.min(12, 29 - p.inicio[m]));
    }
  }
  return { pessoas, totais };
}
