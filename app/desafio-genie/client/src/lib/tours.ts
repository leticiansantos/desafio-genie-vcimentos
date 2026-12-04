import type { Me } from '../api';
import { passosDaMissao } from './jornada';

/** One stop of an on-screen tour: the element marked with data-tour="alvo" gets the spotlight. */
export interface TourPasso { alvo: string; titulo: string; texto: string }

const TEXTO_PASSO: Record<string, string> = {
  pergunta: 'Pergunte ao Genie do programa no chat. Vale quando ele responde.',
  quiz: 'A resposta está nos dados: o botão manda a dica para o chat; veja a resposta, volte e marque. Sem limite de tentativas.',
  tarefa: 'No Genie One do celular, peça um resumo semanal da sua área e confirme aqui.',
  ideia: 'Um problema real, a pergunta que você faria ao Genie e o resultado esperado.',
  treino: 'Na página Pitch, um treino de pelo menos 1 minuto. Sem nota, só feedback.',
  pitch: 'Na página Pitch, a avaliação da banca. Vale a maior nota.',
  genieone: 'Fora do app: pergunte no Genie da sua área e escreva aqui o que perguntou.',
};

/** Tours by key. "missao-M3" is built from the steps of that mission. */
export function tourDe(chave: string, me: Me): TourPasso[] {
  if (chave === 'app') return [
    { alvo: 'proximo-passo', titulo: 'Comece sempre por aqui', texto: 'Este painel diz o que fazer agora e o que mudou desde a sua última visita. O botão leva direto ao passo.' },
    { alvo: 'missao-da-vez', titulo: 'A missão da vez', texto: 'Os passos ficam em ordem, com quanto vale cada um. O passo atual fica em azul e os feitos em verde.' },
    { alvo: 'chat', titulo: 'Pergunte ao Genie', texto: 'O chat do Genie do programa. As perguntas valem nas missões e ensinam a perguntar aos dados.' },
    { alvo: 'kpis', titulo: 'Seus pontos', texto: 'Pontos, posição e missões feitas. Atualizam assim que você conclui um passo.' },
    { alvo: 'nav', titulo: 'As outras páginas', texto: 'Missões (o calendário completo), Genie Pitch (a final, em janeiro) e Ranking (placar e badges).' },
    { alvo: 'ajuda', titulo: 'Ajuda em cada página', texto: 'O "?" explica a página e pode mostrar este tour de novo, na tela.' },
    { alvo: 'menu-pessoa', titulo: 'Seu menu', texto: 'Adicione as missões ao calendário, abra o Genie One ou reveja os tours.' },
  ];
  if (chave.startsWith('missao-')) {
    const m = me.missoes.find((x) => `missao-${x.codigo}` === chave);
    if (!m) return [];
    return [
      { alvo: 'missao-da-vez', titulo: `${m.codigo} · ${m.titulo}`, texto: `Aberta até ${m.fecha.split('-').reverse().slice(0, 2).join('/')}. Faça os passos na ordem; cada um mostra quanto vale.` },
      ...passosDaMissao(me, m).filter((p) => !p.feito).map((p) => ({ alvo: `passo-${p.id}`, titulo: p.titulo, texto: TEXTO_PASSO[p.id] ?? '' })),
    ];
  }
  if (chave === 'missoes') return [
    { alvo: 'missoes-progresso', titulo: 'Bônus de sequência', texto: 'Fazer M1 e M2 em dezembro vale bônus; M4, M5 e M6 em janeiro, outro. A M3 é bônus do recesso e a M7 é o pitch.' },
    { alvo: 'missoes-lista', titulo: 'Toque numa missão', texto: 'Abre o passo a passo, mesmo antes de ela abrir. A aberta tem o botão "Fazer agora".' },
    { alvo: 'missoes-calendario', titulo: 'No seu calendário', texto: 'Baixe todas as missões e receba o lembrete no dia em que cada uma abre.' },
  ];
  if (chave === 'pitch') return [
    { alvo: 'pitch-modo', titulo: 'Treino ou Avaliação', texto: 'Treine quantas vezes quiser, sem nota. Na Avaliação vale a maior nota para o ranking.' },
    { alvo: 'pitch-preparar', titulo: 'Antes de iniciar', texto: 'Abra o Genie One, compartilhe a aba (obrigatório) e confirme o aviso de privacidade.' },
    { alvo: 'pitch-palco', titulo: 'O palco', texto: 'A banca se apresenta e depois só ouve. O cronômetro avisa no último minuto.' },
    { alvo: 'pitch-iniciar', titulo: 'Iniciar', texto: 'Libera quando a tela estiver compartilhada. No celular só dá para ler e se preparar.' },
    { alvo: 'pitch-rubrica', titulo: 'Como a banca avalia', texto: 'A rubrica com os pesos. Fale da dor, do caso e do resultado com número.' },
  ];
  if (chave === 'embaixador') return [
    { alvo: 'aba-hoje', titulo: 'Comece pela aba Hoje', texto: 'A lista do que fazer hoje: abrir missão, avisar no Teams, aprovar publicações, lembrar quem falta.' },
    { alvo: 'abas', titulo: 'As abas por rotina', texto: 'Acompanhar (quem entrou e quem usa o Genie), Conteúdo (moderação, ideias, pitch) e Configurar.' },
    { alvo: 'aba-uso', titulo: 'Uso do Genie', texto: 'Os ativos reais do mês, com filtros para convidar, lembrar e trazer de volta. É o número do mínimo de 200.' },
    { alvo: 'aba-perfis', titulo: 'Perfis e custo', texto: 'Quem usa por intensidade e por área, o custo de warehouse medido de cada perfil e a projeção para 2027.' },
    { alvo: 'aba-calendario', titulo: 'Calendário', texto: 'Mude as datas ou ponha uma missão no modo manual e abra no dia, com "Abrir agora".' },
    { alvo: 'aba-personalizacao', titulo: 'Personalização', texto: 'Logo, cor, recado na tela inicial e o canal do Teams.' },
  ];
  return [];
}

/** Tour shown by "Mostrar na tela" in the page guide. */
export function tourDaPagina(path: string, me: Me | null): string | null {
  if (path === '/') return me?.participante?.registrado ? 'app' : null;
  if (path === '/missoes') return 'missoes';
  if (path === '/pitch') return 'pitch';
  if (path === '/embaixadores') return me?.embaixador ? 'embaixador' : null;
  return null;
}
