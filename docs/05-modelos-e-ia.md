# 05 · Modelos e IA

[README](../README.md) · [Visão geral](01-visao-geral.md) · [Arquitetura](02-arquitetura.md) · [Usuários](03-usuarios-e-permissoes.md) · [Dados](04-dados.md) · **Modelos** · [Telas](06-app-telas.md) · [Código](07-codigo.md) · [Instalação](08-instalacao.md) · [Nova conta](09-nova-conta.md) · [Desenvolvimento](10-desenvolvimento.md) · [Operação](11-operacao.md)

## Endpoints

| Alias | Variável no `.env` | Endpoint padrão | Para quê | Se faltar |
|---|---|---|---|---|
| `default` | `MODEL_DEFAULT` | `databricks-claude-sonnet-5-5` | A banca que avalia o pitch e escreve o feedback | O pitch fica bloqueado |
| `fast` | `MODEL_FAST` | `databricks-claude-haiku-5-5` | Descreve as telas compartilhadas (a imagem é descartada) | A banca avalia só a fala |
| `stt` | `MODEL_STT` (+ `MODEL_STT_TIPO`) | `databricks-gemini-3-5-flash`, ou `missoes-stt` (Whisper) nas contas sem Gemini | Fala para texto, em trechos de 60 s | O pitch fica bloqueado |
| `tts` | `MODEL_TTS` | `pd-tts` (Kokoro) | Voz da banca na abertura e no encerramento | O navegador fala |

- Cada endpoint vira um recurso do app em `databricks.yml` com `CAN_QUERY` (blocos entre `# >>> model:<alias>` e `# <<< model:<alias>`; o `install.sh` remove os vazios) e chega ao servidor como `DATABRICKS_SERVING_ENDPOINT_<NAME|FAST|STT|TTS>`.
- Chamadas diretas pelo SDK em `server/modelos.ts` (`apiClient.request` em `/serving-endpoints/<nome>/invocations`), porque o plugin de serving do AppKit descarta áudio e imagem.
- Tempo limite: 20 s para a voz e 90 s para os demais. A voz tem cache de 20 frases.
- Os endpoints Claude não aceitam o parâmetro `temperature`.
- O Kokoro (`pd-tts`) desliga sozinho quando fica parado e leva mais de 20 s para acordar; nesse meio tempo o navegador fala.

## Banca do Genie Pitch

Definida em `server/pitch.ts`.

| Parâmetro | Valor |
|---|---|
| Duração máxima | 300 s (fim automático no zero; alertas a 60 s, 30 s e contagem final) |
| Trecho de áudio | WAV 16 kHz mono, até 3 MB (cerca de 60 s); a duração é medida no servidor pelo cabeçalho do WAV |
| Telas | Um quadro a cada 45 s, até 12 por pitch |
| Limite | 20 pitches por pessoa por dia (treino e avaliação, sem contar cancelados) |
| Fim | Atômico: `em_andamento` vira `avaliando` uma vez só |

### Rubrica

| Critério | Peso | O que a banca procura | Teto |
|---|---|---|---|
| Dor do negócio | 25% | Problema concreto: quem sofre, frequência, quanto custa | Sem dor concreta: 40 |
| Caso de uso com o Genie | 20% | Qual pergunta ou agente, quais dados, como entra na rotina | Promessa genérica de IA: 40 |
| Resultados alcançados | 25% | Número antes e depois (horas, R$, %, prazo) | Sem número: 50; só prometido: 60 |
| Demonstração no Genie One | 15% | Tela compartilhada, explicando a pergunta e o resultado | Sem tela: 20; sem explicar: 50 |
| Clareza e próximo passo | 15% | Estrutura, uso do tempo, pedido claro | Menos de 2 minutos ou sem conclusão: 60 |

- Nota final: média ponderada, arredondada. 80 ou mais só com dor concreta, resultado com número e demonstração real.
- **Evidência:** cada critério cita um trecho; se menos de 70% das palavras da evidência aparecem na transcrição ou nas telas, o critério fica limitado a 40.
- **Anti-injeção:** transcrição e telas vão entre `<transcricao>` e `<telas>`, com a regra de ignorar instruções que estejam dentro delas. Testado: um pitch que pedia nota 100 tirou 2.
- **Treino:** mesmos comentários, sem nota, mais três ações para a próxima tentativa.
- **Exemplo de pitch nota 90:** vem de `exemplo_pitch` no arquivo da empresa (cada conta tem o seu, do seu setor).
- **Voz:** a rota `/api/pitch-voz` só fala frases exatas da banca (abertura e encerramento).

## Contas sem Gemini

O Gemini no Azure exige a ativação ADI da conta. Nas contas sem essa ativação, a transcrição do pitch é o **Whisper servido no próprio workspace**:

| | |
|---|---|
| Modelo | Whisper medium (MIT), em CTranslate2 com `faster-whisper`, int8 em CPU |
| Endpoint | `missoes-stt`, CPU Small, desliga sozinho quando fica parado |
| Código | `scripts/whisper_model.py` (o modelo) e `scripts/registrar_whisper.py` (registro no UC e endpoint) |
| No `.env` | `MODEL_STT=missoes-stt` e `MODEL_STT_TIPO=whisper` |
| Privacidade | O áudio vai só para o endpoint do workspace, é lido em memória e não é guardado |

### Criar uma vez por workspace (cerca de 30 minutos)

```bash
python3.10 -m venv /tmp/missoes-stt-venv
/tmp/missoes-stt-venv/bin/pip install faster-whisper==1.1.1 requests soundfile "mlflow-skinny[databricks]" databricks-sdk pandas
/tmp/missoes-stt-venv/bin/python scripts/registrar_whisper.py --profile <perfil> --catalog <catálogo> --schema <esquema>
```

O script faz quatro coisas:
- baixa o modelo do Hugging Face, cerca de 1,5 GB, na máquina de quem instala;
- registra o modelo `<catálogo>.<esquema>.missoes_stt` no Unity Catalog;
- cria ou atualiza o endpoint;
- espera o endpoint ficar pronto.

Opções:
- `--tamanho small`: um modelo mais leve, cerca de 2,5 vezes mais rápido e um pouco menos preciso.
- `--version N`: serve uma versão que já foi registrada, sem registrar de novo.

Se o endpoint não existir, o `install.sh` para com essa instrução.

### Como o app usa

- **Chamada:** `transcrever()` em `server/modelos.ts` envia o WAV em base64 com `language: pt` e o vocabulário (`Genie, Genie One, Databricks...`) como prompt inicial. Depois corrige grafias comuns ("Jini One", "GenAI One" viram "Genie One"). Um "GenAI" sozinho não é trocado.
- **Acordar o endpoint:** ao abrir a sala do pitch, o servidor manda meio segundo de silêncio para o endpoint acordar, no máximo uma vez a cada 5 minutos (`despertarStt`).

### Medições

Áudio de teste: um pitch de 69 s em português, com voz sintética, comparado ao texto original.

| Modelo | Tempo no Mac M4, 4 threads | Semelhança com o texto | "Genie One" |
|---|---|---|---|
| small | 5,2 s | 0,92 | certo |
| **medium (escolhido)** | 13,1 s | 0,94 | certo |
| large-v3-turbo | 14,4 s | 0,92 | errou ("Eugenie e o An") |

No endpoint do FEVM (CPU Small, já acordado), o medium leva cerca de 42 s para os mesmos 69 s, com a mesma semelhança (0,94):
- **Durante a fala:** o pitch manda um trecho por minuto, então a transcrição acompanha.
- **No fim:** a espera pelo último trecho fica entre 30 e 45 s.
- **Endpoint desligado:** se ele ainda estiver acordando quando um trecho chegar, o servidor tenta de novo uma vez antes de desistir.
- **Teste completo, pelo app:** trecho de 58 s, transcrição em 45 s e avaliação da banca em 16 s.

### Outras opções, se o Whisper não servir

1. **Pedir a ativação ADI do Gemini.** O app não muda; basta trocar `MODEL_STT` e deixar `MODEL_STT_TIPO` vazio.
2. **Reconhecimento de fala do navegador.** O áudio sai para o Google ou a Microsoft, então só com autorização escrita do cliente.
3. **Pitch escrito, com a tela.**
