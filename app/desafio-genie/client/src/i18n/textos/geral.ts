import { secao } from '../secao';

export const geral = secao({
  pt: {
    nav: { inicio: 'Início', missoes: 'Missões', pitch: 'Genie Pitch', ranking: 'Ranking', comunidade: 'Comunidade', aprenda: 'Aprenda', sobre: 'Sobre', faq: 'Perguntas frequentes', embaixadores: 'Embaixadores', meusDados: 'Meus dados', dados: 'Seus dados' },
    barra: { navegacao: 'Navegação', mais: 'Mais' },
    cabecalho: {
      guiaPagina: 'Guia desta página', passoPendente: 'passo pendente', aguardandoModeracao: 'Publicações aguardando aprovação',
      naoRegistrado: 'Ainda não registrado', conta: 'Conta de {{nome}}', pontos: '{{pontos}} pontos', lugar: '{{posicao}}º lugar',
    },
    menu: {
      abrirGenieOne: 'Abrir o Genie One', minhasPerguntas: 'Minhas perguntas', calendario: 'Missões no meu calendário',
      comoFunciona: 'Como funciona o programa', mostrarTela: 'Mostrar esta página na tela',
      confirmarSair: 'Sair do programa? Seu cadastro, pontos, perguntas, pitches e publicações no app serão apagados. Não dá para desfazer.',
      naoSaiu: 'Não foi possível sair agora.', sair: 'Sair do programa e apagar meus dados',
    },
    simulada: {
      chip: 'Data simulada', chipTitulo: 'Data simulada (só embaixadores)', foraTitulo: 'Data simulada fora do programa',
      foraChip: '· fora do programa', titulo: 'Ver o app numa data', campo: 'Data simulada', ver: 'Ver',
      fora: '{{data}} está fora do programa ({{inicio}} a {{fim}}): todas as missões aparecem bloqueadas ou encerradas. Confira o ano.',
      aviso: 'Só muda o que você vê (os pontos seguem a data real). Programa: {{inicio}} a {{fim}}.',
      voltar: 'Voltar para hoje (data real)',
    },
    rodape: 'Programa Embaixador Genie · iniciativa local Databricks Brasil · os dados do Genie do programa são sintéticos',
    rodapeJornada: 'Desafio Genie · {{empresa}} + Databricks · cada pessoa vê só os dados que pode ver no lake, com o próprio login',
    naoEncontrada: {
      titulo: 'Página não encontrada', texto: 'O endereço não existe no app Desafio Genie.',
      erroTitulo: 'Algo deu errado nesta página', erroTexto: 'Recarregue a página. Se continuar, avise os embaixadores.',
      voltar: 'Voltar ao início',
    },
    tentarNovamente: 'Tentar de novo',
    fechar: 'Fechar',
    emPreparacao: {
      titulo: 'O Desafio Genie está sendo preparado',
      texto: 'Os embaixadores estão terminando a configuração do programa. Volte em breve: o link continua o mesmo.',
    },
  },
  en: {
    nav: { inicio: 'Home', missoes: 'Missions', pitch: 'Genie Pitch', ranking: 'Leaderboard', comunidade: 'Community', aprenda: 'Learn', sobre: 'About', faq: 'FAQ', embaixadores: 'Ambassadors', meusDados: 'My data', dados: 'Your data' },
    barra: { navegacao: 'Navigation', mais: 'More' },
    cabecalho: {
      guiaPagina: 'Guide to this page', passoPendente: 'pending step', aguardandoModeracao: 'Posts waiting for approval',
      naoRegistrado: 'Not registered yet', conta: 'Account of {{nome}}', pontos: '{{pontos}} points', lugar: '#{{posicao}} place',
    },
    menu: {
      abrirGenieOne: 'Open Genie One', minhasPerguntas: 'My questions', calendario: 'Missions in my calendar',
      comoFunciona: 'How the program works', mostrarTela: 'Show this page on screen',
      confirmarSair: 'Leave the program? Your sign-up, points, questions, pitches and posts in the app will be deleted. This cannot be undone.',
      naoSaiu: 'We could not sign you out right now.', sair: 'Leave the program and delete my data',
    },
    simulada: {
      chip: 'Simulated date', chipTitulo: 'Simulated date (ambassadors only)', foraTitulo: 'Simulated date outside the program',
      foraChip: '· outside the program', titulo: 'See the app on a date', campo: 'Simulated date', ver: 'View',
      fora: '{{data}} is outside the program ({{inicio}} to {{fim}}): every mission shows as locked or closed. Check the year.',
      aviso: 'Only what you see changes (points still follow the real date). Program: {{inicio}} to {{fim}}.',
      voltar: 'Back to today (real date)',
    },
    rodape: 'Genie Ambassador Program · local initiative of Databricks Brasil · the Genie data in this program is synthetic',
    rodapeJornada: 'Genie Challenge · {{empresa}} + Databricks · each person sees only the data they may see in the lake, with their own login',
    naoEncontrada: {
      titulo: 'Page not found', texto: 'This address does not exist in the Desafio Genie app.',
      erroTitulo: 'Something went wrong on this page', erroTexto: 'Reload the page. If it keeps happening, let the ambassadors know.',
      voltar: 'Back to home',
    },
    tentarNovamente: 'Try again',
    fechar: 'Close',
    emPreparacao: {
      titulo: 'Desafio Genie is being prepared',
      texto: 'The ambassadors are finishing the program setup. Come back soon: the link stays the same.',
    },
  },
  es: {
    nav: { inicio: 'Inicio', missoes: 'Misiones', pitch: 'Genie Pitch', ranking: 'Ranking', comunidade: 'Comunidad', aprenda: 'Aprende', sobre: 'Acerca de', faq: 'Preguntas frecuentes', embaixadores: 'Embajadores', meusDados: 'Mis datos', dados: 'Tus datos' },
    barra: { navegacao: 'Navegación', mais: 'Más' },
    cabecalho: {
      guiaPagina: 'Guía de esta página', passoPendente: 'paso pendiente', aguardandoModeracao: 'Publicaciones esperando aprobación',
      naoRegistrado: 'Aún no registrado', conta: 'Cuenta de {{nome}}', pontos: '{{pontos}} puntos', lugar: '{{posicao}}.º lugar',
    },
    menu: {
      abrirGenieOne: 'Abrir Genie One', minhasPerguntas: 'Mis preguntas', calendario: 'Misiones en mi calendario',
      comoFunciona: 'Cómo funciona el programa', mostrarTela: 'Mostrar esta página en pantalla',
      confirmarSair: '¿Salir del programa? Tu registro, puntos, preguntas, pitches y publicaciones en la app se borrarán. No se puede deshacer.',
      naoSaiu: 'No fue posible salir ahora.', sair: 'Salir del programa y borrar mis datos',
    },
    simulada: {
      chip: 'Fecha simulada', chipTitulo: 'Fecha simulada (solo embajadores)', foraTitulo: 'Fecha simulada fuera del programa',
      foraChip: '· fuera del programa', titulo: 'Ver la app en una fecha', campo: 'Fecha simulada', ver: 'Ver',
      fora: '{{data}} está fuera del programa ({{inicio}} al {{fim}}): todas las misiones aparecen bloqueadas o cerradas. Revisa el año.',
      aviso: 'Solo cambia lo que ves (los puntos siguen la fecha real). Programa: {{inicio}} al {{fim}}.',
      voltar: 'Volver a hoy (fecha real)',
    },
    rodape: 'Programa Embajador Genie · iniciativa local de Databricks Brasil · los datos del Genie del programa son sintéticos',
    rodapeJornada: 'Desafío Genie · {{empresa}} + Databricks · cada persona ve solo los datos que puede ver en el lake, con su propio login',
    naoEncontrada: {
      titulo: 'Página no encontrada', texto: 'Esta dirección no existe en la app Desafio Genie.',
      erroTitulo: 'Algo salió mal en esta página', erroTexto: 'Recarga la página. Si sigue igual, avisa a los embajadores.',
      voltar: 'Volver al inicio',
    },
    tentarNovamente: 'Intentar de nuevo',
    fechar: 'Cerrar',
    emPreparacao: {
      titulo: 'El Desafio Genie se está preparando',
      texto: 'Los embajadores están terminando la configuración del programa. Vuelve pronto: el enlace sigue siendo el mismo.',
    },
  },
});
