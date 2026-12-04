export interface Guide {
  title: string;
  intro: string;
  steps: string[];
}

/** Short how-to of each page, opened from the "?" button in the header. */
export const GUIDES: Record<string, Guide> = {
  '/': {
    title: 'Início',
    intro: 'Aqui você vê o seu próximo passo, a missão da semana e conversa com o Genie do programa.',
    steps: [
      'Comece pelo painel "Seu próximo passo": ele diz o que fazer agora, e o botão leva direto ao passo.',
      'Faça uma pergunta ao Genie no chat. A primeira pergunta respondida conclui o seu registro.',
      'Na missão da vez, siga os passos na ordem: pergunta, quiz e o passo no Genie One da sua área.',
      'Adicione as missões ao calendário (menu do seu nome ou página Missões) para lembrar de voltar.',
      'Os pontos e a posição se atualizam assim que você conclui cada passo.',
    ],
  },
  '/missoes': {
    title: 'Missões',
    intro: 'A linha do tempo das sete missões do programa, com o passo a passo de cada uma.',
    steps: [
      'Toque numa missão para abrir o guia visual: o que fazer em cada passo e quanto vale.',
      'A missão aberta tem o botão "Fazer agora", que leva à tela inicial com o chat do Genie.',
      'As missões futuras mostram uma prévia; os passos liberam na data de abertura.',
      'Adicione todas ao calendário para receber o lembrete às 9h do dia em que cada uma abre.',
    ],
  },
  '/comunidade': {
    title: 'Comunidade',
    intro: 'O mural do programa: descobertas e ideias de quem está usando o Genie, e o Hall da Fama.',
    steps: [
      'Compartilhe uma descoberta (o que perguntou e o que aprendeu) ou uma ideia de uso.',
      'A publicação aparece no mural depois que um embaixador aprova. Não coloque dados confidenciais.',
      'Marque como "Útil" o que ajudou você. Não dá pontos, mas mostra o que funciona.',
      'Toda semana os embaixadores escolhem um destaque, que vale pontos e um badge.',
    ],
  },
  '/conquistas': {
    title: 'Conquistas',
    intro: 'Os badges do programa: os que você já ganhou e o que falta para os outros.',
    steps: [
      'Cada badge mostra o critério. Os de contagem, como o Quiz certeiro, mostram o progresso.',
      'Os badges saem das missões, do quiz, da ideia, do Genie Pitch e da comunidade.',
      'Baixe os que você ganhou em imagem para postar no LinkedIn ou no Teams.',
    ],
  },
  '/pitch': {
    title: 'Pitch',
    intro: 'O Genie Pitch acontece aqui: você apresenta seu caso de uso do Genie em até 5 minutos para a banca de IA.',
    steps: [
      'Escolha Treino (sem nota, só feedback) ou Avaliação (vale para o ranking; conta a maior nota).',
      'Clique em Iniciar: a banca se apresenta e pergunta qual é o caso. Depois ela só ouve, sem interromper.',
      'Compartilhe a tela do Genie One (obrigatório), mostre a pergunta que você fez e explique o resultado. Fale da dor, do caso e do resultado com número.',
      'O cronômetro avisa no último minuto e aos 30 segundos; no zero o pitch encerra sozinho.',
      'O áudio e a tela não são gravados. Fica só o texto transcrito e a avaliação.',
      'As 10 maiores notas ganham prêmios: veja as fotos na página Sobre ou nesta sala.',
    ],
  },
  '/aprenda': {
    title: 'Aprenda',
    intro: 'Vídeos curtos da Databricks sobre o Genie One e cursos gratuitos da Databricks Academy.',
    steps: [
      'Comece pelos vídeos marcados como Começar. Eles estão em inglês, com legendas automáticas.',
      'Se o vídeo não carregar dentro do app (algumas redes bloqueiam), use o link Abrir no YouTube.',
      'Marque como assistido: com 3 vídeos você ganha o badge Aprendiz Genie. Não vale pontos no placar.',
      'Os cursos abrem na Databricks Academy e pedem um cadastro gratuito com o e-mail da empresa.',
    ],
  },
  '/sobre': {
    title: 'Sobre o programa',
    intro: 'Objetivo, calendário, pontos, prêmios, embaixadores e o regulamento.',
    steps: [
      'A tabela de pontos é a mesma que o placar usa.',
      'O regulamento completo fica no fim da página.',
      'Dúvidas: veja as perguntas frequentes ou pergunte ao Genie do programa.',
    ],
  },
  '/faq': {
    title: 'Perguntas frequentes',
    intro: 'Respostas curtas sobre o programa e o app.',
    steps: [
      'Use a busca: quiz, celular, pontos, pitch.',
      'O Genie do programa conhece as mesmas respostas; pergunte do seu jeito no chat.',
    ],
  },
  '/placar': {
    title: 'Ranking',
    intro: 'O placar do programa e os badges que você ganhou, em duas abas.',
    steps: [
      'Placar: as pessoas e as áreas com mais pontos. A sua linha aparece destacada.',
      'Os pontos vêm das missões, do uso do Genie One e do Genie Pitch, onde vale a maior nota.',
      'Minhas conquistas: os badges, o critério de cada um e quando dá para ganhar. Baixe os que ganhou para postar.',
    ],
  },
  '/embaixadores': {
    title: 'Área dos embaixadores',
    intro: 'Visível só para os embaixadores do programa. As abas seguem a rotina: acompanhar, conteúdo e configurar.',
    steps: [
      'Hoje lista o que fazer agora: abrir missão no modo manual, avisar no Teams (texto pronto), aprovar publicações, lembrar quem falta e a revisão de sexta.',
      'Uso do Genie mostra os ativos reais do mês, que valem para o mínimo de 200, com filtros para convidar, lembrar e trazer de volta.',
      'Calendário muda as datas das missões e permite abrir uma missão manualmente.',
      'Perfis e custo agrupa quem usa o Genie por intensidade (ocasional, regular, intenso) e por área, com o custo de warehouse medido de cada perfil e uma projeção para 2027.',
      'Participantes mostra quem se registrou e quais missões concluiu.',
      'Lembretes baixa a lista de quem ainda não fez a missão, para mandar e-mail ou mensagem.',
      'Moderação aprova ou recusa as publicações da Comunidade e escolhe o destaque da semana.',
      'Ideias e Perguntas mostram o que as pessoas estão enviando.',
      'Pitch mostra o ranking das maiores notas, a transcrição e a avaliação de cada pitch, e permite anular um pitch com motivo.',
      'Vídeos permite ocultar vídeos do programa e acrescentar outros do YouTube na área Aprenda.',
      'Equipe inclui ou remove embaixadores. Os fixos da instalação só mudam no arquivo de instalação.',
    ],
  },
};

export const guiaDe = (path: string): Guide => GUIDES[path === '/conquistas' ? '/placar' : path] ?? GUIDES['/'];
