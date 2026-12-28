# Estabilização do Grimório

## Etapa 1 — Segurança e validação

Antes das mudanças, foi criada a pasta local `backup-estabilizacao-20261205-004112`. Ela contém os arquivos originais de `public/` e `worker/`, os manifestos npm e o guia de instalação. Os 53 arquivos foram conferidos por SHA-256. O backup fica fora da pasta de assets e exclui a configuração local, o cache e as dependências. A configuração local foi mantida.

- `worker/sheet-validation.mjs` valida os formatos conhecidos de fichas, incluindo tipos de atributos, históricos, habilidades, técnicas legadas e atuais, inventário, buffs e invocações. Campos opcionais e extensões desconhecidas são preservados. O validador aceita números representados como texto em campos numéricos legados, sem reescrever a ficha. Nomes e descrições continuam armazenados como texto original.
- `worker/index.mjs` aplica a validação às gravações de jogadores e do mestre. O leitor verifica o tipo de mídia e limita o corpo a 4.000.000 de bytes durante a leitura. As respostas JSON incluem `nosniff`. A escrita de mesas também exige um objeto de associações.
- `public/app.js`, `public/mesa.js`, `public/gm.js`, `public/martial.js` e `public/summons.js` escapam valores exibidos em HTML em pontos que antes esperavam dados numéricos ou de catálogo. A proteção na renderização também cobre os pontos corrigidos quando a origem é uma ficha gravada antes desta etapa.
- `public/portrait.js` e `public/gm.js` restringem retratos e miniaturas vindos de registros a data URLs de imagens raster nos formatos aceitos pela API. O retrato estático do exemplo foi preservado.
- `public/_headers` configura CSP para a página principal, incluindo o hash do script de tema inicial. A política permite os clientes de terceiros já usados pela ficha, a leitura de PDF e os estilos em linha da interface. As páginas da extensão têm política própria de acesso, mantida nesta etapa.

Não há migração de dados. Fichas já armazenadas continuam passando pelo fluxo de leitura existente. Escritas com estruturas inválidas são rejeitadas antes do acesso de gravação ao bucket.

### Regressão local

Execute `node --test worker/stage1.test.mjs`. A suíte usa Requests locais, Supabase e R2 simulados, e executa as funções de renderização em memória com uma interface DOM mínima. Cobre gravação e leitura por jogador e mestre, ficha atual e técnica legada, rejeição de estruturas inválidas, autorização, limite em bytes UTF-8, texto e retratos recebidos de registros antigos, a configuração da CSP e a renderização das páginas da ficha.

A suíte não exercita um navegador real nem a entrega de headers pela Cloudflare. Supabase, R2 e a sala do Owlbear não foram acessados. Nenhum deploy foi executado.

## Etapa 2 — Salvamento concorrente e retorno ao Escudo

- `public/gm.js` mantém uma gravação por vez na edição pelo mestre. Cada envio congela a ficha e o retrato antes da espera pela miniatura. O resumo é calculado a partir da mesma versão. Mudanças feitas durante o envio são agrupadas e gravadas usando a revisão devolvida pelo envio anterior.
- Voltar ao Escudo aguarda o envio em curso e as alterações pendentes. Se houver falha, o editor permanece aberto ao cancelar a confirmação e mantém o reenvio agendado. Uma ficha removida durante a edição fecha o editor uma única vez.
- Em conflito de revisão, a política existente de carregar a versão remota foi preservada. Se a leitura falha, a edição local permanece aberta e só há aviso de versão atualizada após a leitura bem-sucedida. Respostas atrasadas da abertura de ficha são descartadas quando a visão mudou ou outra edição já começou.
- `public/app.js` passa a usar `rollHistory()` para renderizar o histórico de rolagens. A saída de edição usa explicitamente `window.history.replaceState()` ao voltar de uma subpágina.

### Regressão local

Execute `node --test worker/stage1.test.mjs worker/stage2.test.mjs`. A etapa 2 adiciona seis testes com respostas e temporizadores controlados. Eles cobrem edições durante um PUT, miniatura atrasada, saída da subpágina com gravações pendentes, falha e reenvio, conflito seguido de falha de leitura e remoção durante a saída. O teste de renderização do histórico da etapa 1 acompanha a renomeação da função. Os serviços reais e a navegação em navegador real não foram exercitados. Nenhum deploy foi executado.

## Etapa 3 — Revisões das mesas e paginação

- `worker/mesas.mjs` e `worker/index.mjs` passam a devolver o ETag do R2 como revisão das mesas. A atualização exige a revisão lida pelo cliente e usa escrita condicional, inclusive na criação inicial. Mesas existentes continuam legíveis sem migração. A escrita rejeita IDs duplicados e novas associações a fichas ausentes ou excluídas.
- Quando uma ficha é apagada, o marcador de exclusão é gravado antes da remoção da associação. A limpeza repete a escrita condicional se a revisão mudar. A revisão avança mesmo quando a ficha ainda não estava associada, invalidando uma atribuição concorrente baseada na versão anterior. Como ficha e mesas ocupam objetos distintos, uma falha persistente na limpeza permite uma nova tentativa em segundo plano e é sinalizada ao mestre. A ficha excluída já fica oculta pelo marcador.
- `public/gm.js` envia a revisão e, em caso de conflito, carrega as mesas atuais e pede que o mestre revise e repita a ação. Uma leitura periódica iniciada antes de uma alteração local não pode substituir o resultado mais recente.
- `public/account.js` percorre os cursores do índice de personagens. Continua protegendo rascunhos locais e verifica novamente as condições de pausa depois de cada consulta. Alterações já recebidas continuam disponíveis se uma página posterior falhar.

### Regressão local

Execute `node --test worker/stage1.test.mjs worker/stage2.test.mjs worker/stage3.test.mjs`. Os nove testes da etapa 3 cobrem leitura legada, escritas concorrentes, validação de referências, atribuição em lote paginada, exclusão concorrente, sincronização em múltiplas páginas e o tratamento de revisões no Escudo. Os testes utilizam R2 e autenticação simulados e executam a lógica de interface em memória. Nenhum dado real foi acessado e nenhum deploy foi executado.

## Etapa 4 — Owlbear Rodeo

- `public/owlbear/core.js`, `panel.js` e `sync.js` usam a chave completa da ficha no R2 como referência do token. Fichas importadas com o mesmo ID em contas diferentes continuam disponíveis para escolha. Um vínculo legado por ID é migrado quando aponta para uma única ficha. Vínculos ambíguos ficam sem métricas até o mestre escolher a ficha correta no painel.
- `worker/index.mjs` e `worker/owlbear.mjs` oferecem um diretório paginado e consultas em lotes de até 16 chaves, restritos ao mestre. O sincronizador consulta apenas as chaves vinculadas à cena. Depois da consulta, confere se os vínculos continuam atuais antes de atualizar os anexos. A resolução de referências antigas consulta chaves sem ler as fichas e limita novas buscas de IDs ainda sem resolução.
- Em novos salvamentos, PV, temporários, Defesa e nome entram nos metadados do objeto R2. Consultas pontuais usam os metadados e preservam a leitura do registro completo para fichas antigas, sem migração em lote. A resposta da extensão contém apenas a chave e o resumo reduzido.
- `public/owlbear/bars.js` contém a fonte da barra gráfica existente, incluindo segmentos listrados de temporários e selo de Defesa. Mantém geometria, cores, camada e comportamento visual dos anexos e acompanha a visibilidade do token. O HTML e o CSS existentes foram preservados.
- Com tokens vinculados, o intervalo entre consultas caiu de **5 s para 1,4 s**. Ao mudar um vínculo, o sincronizador acorda sem esperar a próxima consulta. Cenas sem vínculos ficam sem consultas à API de fichas. Lotes e atualizações de tokens executam em paralelo com concorrência limitada.
- A confirmação de um **Kokusen** na ficha grava um sinal curto nos próprios metadados do R2. O mestre transmite o sinal pela extensão aos clientes da sala. Cada cliente desenha um estouro escuro com raios vermelhos centrado no token vinculado e o remove após **1 segundo**. Itens locais seguem a visibilidade do token e a preferência de movimento reduzido. O sincronizador ignora sinais vencidos ou repetidos.
- `package.json`, `package-lock.json` e `scripts/build-owlbear.mjs` fixam as dependências da extensão e geram `panel.local.js` e `sync.local.js`, as entradas carregadas pelo manifesto. Use `npm ci` e `npm run build:owlbear`. `npm run build:owlbear -- --check` recompila em memória e compara os bytes com os arquivos no projeto. No PowerShell com execução de scripts desabilitada, use `npm.cmd`.

Se os bundles antigos forem restaurados depois de migrar vínculos em uma sala, eles voltam a esperar IDs simples. Os tokens já migrados precisam ser vinculados novamente pelo painel antigo.

### Regressão local

Execute `node --test worker/stage1.test.mjs worker/stage2.test.mjs worker/stage3.test.mjs worker/stage4.test.mjs`. A etapa adicionou sete testes, abrangendo autorização e acesso seletivo no R2, fichas duplicadas, vinculação e desvinculação, barras e visibilidade, migração legada, mudanças de vínculo durante consultas e inicialização dos bundles reais contra a ponte simulada do Owlbear. O build foi reproduzido byte a byte. A instalação reportou dois avisos de severidade baixa e dois moderados na árvore npm, sem aplicar correções automáticas ou trocar as versões dos SDKs usadas pela extensão. A integração não foi executada em sala real e nenhum deploy foi feito.

A revisão da latência e do Kokusen foi verificada localmente com a ponte da sala simulada. O teste roda o bundle real e verifica envio, encaixe no token, remoção do efeito e manutenção das barras na cena.

## Etapa 5 — Condições e cálculos

- `public/effects.js`, `mesa.js`, `app.js`, `gear.js` e `buffs.js` usam a RD efetiva nos painéis da ficha. Fragilizado zera escudo, buffs e ajustes sem apagar suas configurações, que voltam a valer quando a condição termina. Ficha e Escudo compartilham os critérios para vida e alma, inclusive quando os PV máximos chegam a zero. Sobrevivente é sinalizado abaixo da metade dos PV, com indicação de que a cura varia conforme o nível.
- Em exatamente 75% de integridade, foi mantido o comportamento anterior de marcar a alma como Danificada enquanto a divergência entre o código e o comentário local aguarda confirmação.
- `public/effects.js`, `choices.js` e `mesa.js` calculam o deslocamento a partir de 9 m. O cálculo soma os bônus permanentes explícitos de origem, especialização, habilidades elegíveis, escolhas e uniforme equipado, e aplica −4,5 m por sobrecarga. O valor aparece no texto do painel existente de capacidade de carga. Efeitos que dependem de uma ação, rodada ou situação de combate continuam descritos nas habilidades.
- `public/techniques.js` aplica O Honrado, Economia e Marca Registrada do maior desconto para o menor, medidos sobre o custo-base. Em empate, O Honrado precede Economia e Marca Registrada. Divisões arredondam para cima, o mínimo após descontos é 1 PE para níveis 1 a 5 e o custo-base do nível 0 permanece zero. O adicional por dano à alma continua exibido separadamente. A troca de Marca Registrada recalcula o custo armazenado do feitiço anterior.
- A ficha aceita os números em texto presentes no formato legado ao somar dano, recursos e níveis, e o resumo usa os valores padrão de jogo quando dano e gasto estão ausentes. A exibição de buffs também escapa os rótulos e valores de texto vindos de registros antigos.
- `worker/index.mjs` e `worker/owlbear.mjs` preservam nos resumos os temporários acima do máximo normal quando a ficha os recebeu de um efeito explicitamente cumulativo. Os PV e PE normais continuam limitados aos seus máximos.

### Regressão local

Execute `node --test worker/stage*.test.mjs`. A etapa adicionou nove testes de regras, renderização, resumos e leitura de fichas legadas, além da regressão de armazenamento de temporários na suíte do Owlbear. A suíte foi executada sem consultar contas, fichas reais ou serviços externos. Nenhum deploy foi feito.

## Edição de feitiços, críticos e início de conta

- Feitiços sem configuração de ataque podem ser reabertos e editados. O formulário preserva a técnica de origem e pode ser aberto também pela aba Ataques para feitiços com rolagem configurada.
- Ataques comuns e técnicas marciais separam dados-base, modificadores fixos e dados adicionais. O crítico dobra somente os dados-base. Em ataques antigos, os dados positivos da fórmula anterior são tratados como base e os valores fixos permanecem fora da multiplicação. Armas aplicam encantamentos e efeitos adicionais de crítico uma vez. Feitiços conservam a rolagem existente.
- O modo manual usa as fórmulas do ataque sem somar automaticamente atributos, treinamento, buffs, efeitos marciais ou penalidades da ficha. Um acerto manual que começa em `1d20` ainda permite reconhecer o resultado natural.
- Kokusen é uma regra opcional da campanha. Em um ataque com dados-base, um 20 natural chama d12 até o nível 15 inclusive e d10 a partir do 16. Um resultado estritamente menor que o treinamento reserva dados extras para o dano do mesmo ataque. O dano é crítico e recebe os dados extras uma vez, usando o primeiro tamanho de dado-base original. A animação usa o cartão existente e respeita a preferência de movimento reduzido.
- Contas novas e contas que perderam a última ficha exibem o estado vazio, com criação de ficha e rolagem livre. Fichas já salvas são preservadas.

Use `node --test worker/*.test.mjs` para rodar também as regressões destes fluxos.

## Resumo dos ataques, aptidões opcionais e retratos de estado

- O resumo do ataque ajusta o sinal na junção de dados-base, modificadores e dados adicionais. A fórmula salva e a execução das rolagens ficam intactas.
- A regra da casa **Sem níveis de aptidão** remove as pendências exclusivas de aptidão e os avisos de aptidões acima do previsto. Aptidões do livro e da mesa continuam disponíveis. Escolhas flexíveis como talento ou aptidão ainda aceitam as duas categorias.
- A ficha aceita retratos opcionais de **Machucado** e **Alma crítica**. Se ambas as condições estiverem ativas, o retrato de Alma crítica tem prioridade. Sem retrato específico, a ficha usa o padrão. A imagem principal continua representando a ficha em listas e no Escudo.

## Estilos marciais, armadura, domínio e cura

- A página **Técnica marcial** reúne estilos em abas. Cada estilo tem fundamento e repertório próprios. O limite de técnicas e os efeitos passivos continuam calculados por personagem, somando os estilos. O estilo antigo aparece como primeira aba e muda de formato apenas quando o usuário edita os estilos.
- Na categoria **Armadura** dos equipamentos, **Uniforme (Defesa)** e **Armadura (RD)** compartilham revestimentos, custos, penalidades e progressão por grau. A armadura converte o bônus de Defesa em RD, incluindo Blindado. Ambas ocupam o mesmo espaço de equipamento vestido e concedem proteção apenas enquanto equipadas.
- O painel de **Expansão de domínio** aparece a partir do nível 8, com botão de cadastro e edição. Baixar o nível oculta o painel e conserva o registro.
- A aba **Ataques** inclui habilidades de cura com fórmula, atributo opcional, descrição e custo de energia. **Rolar cura** recupera os PV do personagem até o máximo e registra quanto foi recuperado. PV temporários são preservados.
- Ataques normais, armas e técnicas marciais com rolagem aceitam um custo opcional. O custo é debitado em **Rolar acerto**. A cura debita o custo ao rolar. A ficha usa PE ou estamina conforme o personagem e consome os temporários primeiro. Um saldo insuficiente bloqueia a rolagem, e configurações antigas sem custo continuam livres. Dano e crítico usam suas rolagens próprias.

## Expansões detalhadas, combate e núcleos mutantes

- A expansão exige nível 8 e uma técnica cadastrada na ficha ativa. O formulário separa a descrição do domínio, até quatro efeitos opcionais e o acerto garantido. Cada efeito pode receber nome e descrição. O antigo texto único de acerto garantido continua visível e passa para o novo formato ao editar.
- **Combate** exibe Atenção, com base em 10 + bônus de Percepção, e o deslocamento já calculado pela ficha. Bônus diretos de Atenção podem vir de habilidades, buffs ou ajustes externos.
- A origem **Restringido** limita o seletor à especialização homônima. Alterar para essa origem pelo cartão também troca a especialização e limpa a divisão multiclasse.
- No **Corpo Amaldiçoado Mutante**, clicar no nome abre o seletor dos três núcleos. Núcleos configurados têm especializações distintas, atributos editáveis, habilidades, técnicas e anotações próprias. Os recursos e o inventário são compartilhados e o núcleo primário determina os máximos. O registro mantém o mesmo ID no R2 e os vínculos existentes continuam apontando para o mesmo personagem.

### Layout da expansão de domínio

- **Adicionar expansão** aparece como botão vermelho ao lado de **Nova técnica** enquanto a ficha estiver apta. Ao salvar, a página abre a aba de expansão, que fica à direita das técnicas cadastradas.
- A aba mostra os números da última técnica selecionada na coluna do Funcionamento básico. A expansão ocupa a outra coluna, com destaque para o nome, os dados de uso, os efeitos e o acerto garantido. Em telas estreitas, a expansão aparece primeiro e os números ficam logo abaixo.

### Atributos na criação de fichas

- **Todos em 10** é a opção inicial. **Point buy** usa os 17 pontos e a tabela de custos do Livro de Regras v2.5.2 (p. 18), com valores-base de 8 a 15 e saldo exibido durante o preenchimento.
- **Rolagem** gera sete grupos de 5d6. Cada grupo soma os três dados maiores, e o menor dos sete totais é descartado. Os seis valores disponíveis ficam no painel lateral, que acompanha o formulário. Em telas estreitas, o painel fica acima do formulário. Cada resultado pode ocupar um atributo, inclusive quando duas rolagens têm o mesmo total.
- Clicar fora ou pressionar Esc mantém o formulário de criação aberto. O preenchimento fica na janela até criar a ficha ou fechá-la pelo botão ×. A edição de fichas existentes continua aceitando os valores-base já suportados.

### TR mestre em multiclasse e custo dos feitiços

- Na multiclasse, a maestria de classe e o segundo treinamento de **Teste de Resistência Mestre** vêm do 9º nível da especialização principal. Se uma ficha antiga tiver várias escolhas de maestria de classe, a ficha aplica a primeira válida para a especialização principal e trata as demais marcações como treinamento. As marcações armazenadas são preservadas. Benefícios de talentos e os dois TRs do Restringido seguem suas regras próprias.
- O custo-base dos feitiços de níveis 0 a 5 é **0, 2, 5, 8, 12 e 20 PE** (Livro de Regras v2.5.2, p. 199). A lista, o formulário e o salvamento usam o mesmo cálculo. Um feitiço legado sem nível registrado usa o nível 1 e seu custo correspondente. A ficha mostra o custo-base e as fontes de desconto quando aplicáveis, com o mínimo de 1 PE após descontos a partir do nível 1.

### Tela da ficha durante a sessão

- A tela principal reúne retrato, nome e identificação, recursos e combate nas três colunas. Em telas estreitas, o retrato fica ao lado da identificação para que recursos, Defesa, Iniciativa e testes de resistência apareçam cedo. O nome usa Lil Grotesk Bold e os textos e rótulos usam Inter, escolhida como alternativa livre à CoFo Sans. As duas fontes são servidas localmente com suas licenças SIL OFL.
- **Editar ficha** reúne nível e retratos. A troca e a remoção de retratos salvam imediatamente e preservam o restante do formulário aberto. Na sessão, o painel de recursos reúne os ajustes de PV, energia, alma e temporários.
- Em **Perícias**, cada total serve de atalho de rolagem. **Distribuir treinos** revela treinamento, maestria, orientações e os bônus externos individuais de perícias e TRs. O rolador acompanha o tema claro ou escuro da ficha, e o cartão de resultado mostra personagem, teste, total e expressão.
- Em **Buffs**, a tabela **Bônus e ajustes** fica abaixo de **Criar buff** e reúne os modificadores fixos de combate, recursos, testes e atributos. O ajuste de Deslocamento aceita valores decimais em metros.
- Em **Habilidades**, o painel **Escolhas por nível** aparece apenas com pendências. O histórico **O que cada nível concedeu** fica no fim da aba.

### Controles pontilhados, variantes, passivos e Técnica Máxima

- Os controles que abrem seções usam uma borda pontilhada, com um quadrado de mais e menos nas linhas expansíveis. O comportamento de teclado do elemento `details` é mantido.
- Um feitiço ativo dos níveis 0 a 4 pode ter variantes de nível estritamente superior, até o nível 5. A variante mantém o vínculo com o feitiço-base, herda a Marca Registrada e tem seus próprios efeitos e rolagens. Variantes ficam fora do contador de feitiços, conforme a regra da mesa. A busca encontra tanto o nome da variante quanto o do feitiço-base.
- Feitiços passivos ocupam espaço e reduzem o máximo de PE em duas vezes seu nível (p. 235). A redução entra no cálculo da ficha. Os efeitos são registrados na descrição e podem ser configurados como buffs. No Corpo Amaldiçoado Mutante, o núcleo primário continua determinando os recursos compartilhados.
- Cada técnica tem um cartão próprio para sua Técnica Máxima, que fica fora do contador de feitiços comuns. A regra da mesa libera cadastro e rolagens a partir do nível 18, com maestria em Feitiçaria. Se o personagem perder acesso, o cadastro é preservado e volta a aparecer quando ele cumprir os requisitos. O cartão mostra custo-base de 25 PE e a recarga (p. 194).

### Atalhos de identidade e indicador de condição

- Clicar no retrato abre o mesmo seletor de imagens disponível em **Editar ficha**, com prévias e controles para **Principal**, **Machucado** e **Alma crítica**. O seletor permanece aberto ao trocar uma imagem.
- Clicar no nome permite renomear a ficha no lugar. No Corpo Amaldiçoado Mutante, o nome do núcleo tem um botão próprio para abrir o seletor de núcleos.
- Clicar no nível da ficha permite alterá-lo no cartão. Clicar na especialização abre a distribuição de níveis, com a opção de reunir todos na especialização principal.
- O indicador junto ao retrato mostra **Estável** em verde, uma caveira amarela em **Machucado** e uma caveira quebrada vermelha em **Perigo**. Os estados da alma mostram um coração progressivamente partido, com roxo vibrante em **Alma crítica**. Quando coexistem, os ícones da alma e do dano físico ficam lado a lado. Os limites continuam em metade dos PV para Machucado e 10% para Perigo.

### Regras da casa por campanha

- No **Escudo do mestre**, selecione a campanha e abra **Regras da casa**. O formulário reúne níveis de aptidão, técnica marcial para todos, Kokusen, níveis lendários, dobro de PE, alma com base fixa e Pontos de Estamina. As regras usam a revisão da mesa e chegam somente às fichas vinculadas. A primeira configuração substitui as preferências legadas daquela campanha. Níveis já conquistados são preservados ao desligar os níveis lendários.
- **Dobro de PE por nível** multiplica só a energia da progressão de especialização, desde o 1º nível. Estamina, bônus de atributo, bônus de origem e outros ajustes entram pelos cálculos próprios.
- **Alma com base fixa de 100 pontos** fixa o máximo inicial em 100 pontos, independente de nível, PV e ajustes de integridade. O jogador ajusta a alma atual pelos controles da ficha. A porcentagem e os estados acompanham o valor atual em relação ao máximo vigente. O mestre usa **Reduzir alma máxima** no Escudo. Uma redução de 10 leva 100/100 a 90/90 e 75/100 a 75/90. O painel calcula os valores a partir da própria ficha, inclusive quando o resumo salvo vem de uma versão antiga. Os ajustes de integridade guardados na ficha voltam a valer se a regra for desativada. O Worker protege a redução do máximo por permissão do mestre e revisão da ficha.
- **Pontos de Estamina** adiciona uma barra verde de Estamina à ficha, com ajustes rápidos e pontos temporários. Suporte e Especialista em Técnica recebem 3 por nível, Controlador recebe 4, e Lutador e Especialista em Combate recebem 5. A multiclasse usa a taxa de cada especialização. A progressão lendária segue os marcos de PV e PE, com crescimento nos níveis 22, 24, 26, 28 e 30. O Restringido usa uma única barra de Estamina e recebe 12 por nível de crescimento, aplicando o dobro à base de 6. Gastos e temporários anteriores do Restringido continuam na mesma reserva. As demais especializações têm saldos independentes de PE e Estamina. O Escudo acompanha os saldos sincronizados.
- Os testes cobrem isolamento entre campanhas, leitura das regras com a ficha na mesma revisão, PE, estamina, aptidões, níveis lendários e permissão de dano. O fluxo foi conferido em desktop e celular com fichas fictícias.
- Para a alma com base fixa, o Edge em desktop e a 390 px confirmou o dano pelo jogador, a redução exclusiva do máximo pelo mestre, a preservação da ferida de PV e a recuperação após a ficha receber a nova revisão. O teste usou o Worker local e R2 simulado.
- Para Estamina, `node --test worker/*.test.mjs` verifica também os ganhos por especialização, multiclasse, núcleos, pontos temporários e sincronização do saldo. No Edge com Worker e R2 simulados, o fluxo passou em desktop e a 390 px, incluindo a ativação da regra, os temas claro e escuro, gasto manual e automático e leitura no Escudo após salvar.

### Relações

- A partir desta atualização, fichas vinculadas à campanha usam Relações quando o mestre marca **Relações** nas **Regras da casa**. Sem a opção, a aba, o painel de edição, o catálogo de NPCs e os pontos ficam indisponíveis nessa campanha. Vínculos e saldos são preservados para reativação. Fichas avulsas continuam com os próprios NPCs.
- Cada vínculo começa **neutro** e pode ter três níveis positivos ou três negativos. O guia mostra o número e a descrição de cada nível. O cartão mostra o nível, as três bolinhas de pontos individuais e o nome que o jogador der ao vínculo. **Nome da relação** é opcional, fica na própria ficha e acompanha o vínculo quando ele evolui. As bolinhas antigas preenchidas preservam seu total.
- Nas bolinhas, o jogador alterna entre neutro, verde e vermelho diretamente no cartão. Os pedidos coloridos têm contorno pontilhado e mostram **Esperando aprovação do mestre**. O mestre decide cada pedido com **Aprovar** ou **Recusar**. Só os pontos aprovados contam para gastos ou evolução. Os pontos anteriores à aprovação manual continuam válidos.
- Entre personagens da mesma mesa, o nível e a proposta são compartilhados. Ao editar a relação, o jogador usa o seletor **Nível da relação** para escolher e propor a próxima etapa. Uma evolução começa no nível 1 do tipo escolhido e avança um nível por vez. Ao aceitar a proposta, cada ficha precisa ter 3 pontos. O Worker atualiza o nível, desconta os dois saldos e bloqueia novos ganhos na sessão em uma única gravação por revisão no R2.
- A ficha permite gastar 1 ou 3 pontos depois de sair do neutro. O guia revisado detalha os benefícios, inclusive o **20 natural** ao gastar 3 pontos, e os usos por sessão. A ficha registra o gasto e a mesa aplica o efeito à ação correspondente. Em **Escudo do mestre → mesa → Nova sessão de relações**, o mestre libera o ganho de pontos para a próxima sessão sem apagar os saldos. O mestre define o nível dos NPCs em cada ficha.
- Clicar no nome permite editar um apelido de até 40 caracteres e uma anotação de até 240. O cartão mostra a anotação e mantém o nome original abaixo do apelido. O retrato circular usa a miniatura da ficha do jogador e mostra as iniciais quando ela está indisponível.
- A aba separa **Jogadores** e **NPCs**. Ao abrir a aba, a ficha mostra automaticamente os demais personagens da mesa com pontos neutros. As personalizações são salvas quando alguém altera a relação. Um jogador removido fica oculto até ser restaurado em **+ Jogador**, com os pontos e as notas anteriores.
- No **Escudo do mestre**, escolha a mesa e abra **NPCs da mesa** para adicionar NPCs com retrato ou editar um cadastro existente. O botão **Relações** em cada cartão abre um painel no próprio Escudo. Ali o mestre pode editar, remover ou adicionar vínculos e decidir sobre pontos pendentes.
- Os jogadores podem vincular um **NPC da mesa** ou cadastrar um **NPC avulso** na própria ficha. Podem enviar um retrato para qualquer NPC da lista. Um retrato personalizado de NPC da mesa fica só no vínculo e pode ser removido para voltar à imagem da campanha.
- O catálogo de NPCs segue a revisão das mesas. A consulta paginada devolve nomes, referências e miniaturas opcionais. Retratos de catálogo ficam na mesa e retratos personalizados ficam na ficha. Os vínculos são compartilhados pelos núcleos e seguem a sincronização por revisão. Nas cópias de recuperação criadas pelo jogador após conflito, os NPCs avulsos são copiados e os NPCs atribuídos pelo mestre ou vinculados ao catálogo ficam na ficha original.
- Os estados dos pontos são armazenados por revisão no R2. A regressão verifica aprovação exclusiva do mestre, contagem de pontos aprovados, aceites concorrentes, bloqueio após gasto e compatibilidade com vínculos antigos. No Edge, duas fichas fictícias usam o Worker com R2 simulado para verificar pedidos pelas bolinhas, edição e aprovação no Escudo, recusa de NPC e gasto em desktop e celular.

### Descansos e consumíveis

- Os botões **Descanso curto** e **Descanso longo** ficam no cabeçalho da ficha. O curto gasta a quantidade escolhida de dados de vida por tamanho. A ficha usa a especialização de cada nível e soma Constituição por dado. A origem Restringido acrescenta metade do treinamento por dado. O descanso curto recupera metade do máximo de PE e Estamina, arredondada para baixo, inclusive se o jogador escolher zero dados. Os dados gastos ficam salvos na ficha e usam o núcleo primário para o Corpo Amaldiçoado Mutante.
- O descanso longo exige confirmação. Recupera PV, dados de vida e as reservas de PE e Estamina da ficha. Também recupera metade dos PV máximos perdidos por ferida na alma. As regras de referência são o Livro de Regras v2.5.2, p. 20, 33, 49, 63, 78, 90, 102, 114, 311, 335 e 365.
- Em **Equipamentos → Adicionar item → Consumível**, o jogador pode configurar recuperação fixa ou com dados, bônus e duração. **Usar 1** pede confirmação e atualiza a quantidade e os recursos juntos. Os bônus aparecem ativos em **Buffs**, onde o jogador pode encerrá-los. Reutilizar o mesmo item atualiza o buff dele. Um consumível esgotado permanece na lista com zero unidades para poder ser reabastecido. O espaço padrão é 0,5 por unidade.
- Os 99 testes de `node --test worker/*.test.mjs` passaram. O Edge em desktop e a 390 px confirmou os descansos, a edição e o uso de um consumível com bônus de CA e RD, a sincronização da ficha e a ativação de Relações pelo Escudo. O teste usou o Worker local e R2 simulado. `wrangler deploy --dry-run` validou o pacote antes da publicação.

### Registro do personagem

- O atalho **Registro** abre um documento independente com retrato principal, nome, idade, cicatrizes, medos, personalidade e história. A origem e as especializações aparecem como uma anotação, atualizada pelos dados da ficha. O jogador usa **Editar registro** para alterar a biografia e o nome da ficha. O texto preserva parágrafos e a biografia é compartilhada pelos núcleos do Corpo Amaldiçoado Mutante.
- O mestre define ou retira o nome em **Escudo do mestre → campanha → Assinatura do registro**. O nome segue a revisão das mesas, aparece apenas nos registros daquela campanha e atualiza as fichas abertas pela sincronização periódica. A assinatura usa os arquivos locais da família Allura e a licença incluída em `public/allura-OFL.txt`. [Licença e créditos da Allura](https://fontsource.org/fonts/allura/about)
- A folha do Registro é branca nos dois temas. O texto usa Courier Prime, com os arquivos e a licença no projeto. O retrato recebe escala de cinza na exibição do Registro e a assinatura usa Allura. [Licença e créditos da Courier Prime](https://quoteunquoteapps.com/courierprime/)
- Os 102 testes de `node --test worker/*.test.mjs` passaram. O Edge confirmou a edição e o recarregamento do Registro, o retrato, a assinatura por campanha, a troca de tema e a leitura em desktop e a 390 px. Os testes de interface usaram fichas fictícias e R2 simulado.

### Busca e atalhos da ficha

- A lupa ao lado das abas abre a busca por nome ou descrição de habilidades, feitiços, ataques, curas, equipamentos, buffs e perícias. No teclado, use **Ctrl+K** ou **⌘K**, navegue com as setas e abra o resultado com Enter. A ficha leva à seção correspondente e seleciona a técnica do feitiço quando necessário.
- A estrela fixa até oito atalhos. O painel aparece abaixo dos recursos no desktop e depois de Combate no celular. O dado ao lado de um atalho reutiliza a rolagem da ficha para acerto, cura ou perícia. O custo configurado aparece ao lado do dado. **Organizar** abre os itens fixados para remover atalhos, inclusive os que ficaram indisponíveis. Os atalhos seguem a gravação da ficha e cada núcleo tem a própria lista. No cabeçalho estreito, Registro, Equipamentos e os outros links ficam em uma linha própria.
- As barras compartilham os valores calculados na renderização, que também reutiliza a consulta ao texto integral de cada habilidade. A busca normaliza os nomes e as descrições quando abre a janela.
- Os 105 testes automatizados passaram. O Edge verificou busca sem acentos, teclado, navegação para a técnica correta, persistência dos atalhos, cura e gasto de PE, em desktop e a 390 px com fichas fictícias e R2 simulado.

### Contadores de sessão

- **Buffs** e **Consumíveis** aceitam duração opcional em rodadas. **Avançar rodada** em Combate ou Buffs desconta uma rodada dos efeitos ativos e desliga os que chegaram ao fim. Ligar novamente ou reutilizar um consumível reinicia a duração. PV e PE temporários concedidos como efeito instantâneo seguem os controles de recursos da ficha.
- Em uma habilidade, **Limitar usos** configura um máximo e a recarga manual, no descanso longo ou em ambos. No descanso curto, o jogador pode configurar recarga parcial. **Gastar 1 uso** e **Devolver 1** alteram o contador. O descanso também repõe os usos elegíveis dos núcleos inativos do mesmo personagem.
- **Recursos → Histórico** registra até 24 alterações recentes de PV, PE, Estamina e alma, inclusive temporários e mudanças de máximo. Gasto de energia, curas, descansos, consumíveis e efeitos registram os recursos que alteraram. **Desfazer último ajuste** restaura um ajuste manual quando ainda é a alteração mais recente e os saldos e limites coincidem com o estado registrado.
- Os 108 testes automatizados passaram. O Edge em desktop e a 390 px confirmou os contadores, as duas recargas, a expiração de buffs e consumíveis, o histórico e o desfazer após consumir PV temporários. O fluxo usou uma ficha fictícia com Worker local e R2 simulado.

### Iniciativa e rodadas no Escudo

- No **Escudo do mestre**, selecione a campanha e clique em **Pedir iniciativa**. A coleta convoca as fichas selecionadas ou todas as fichas vinculadas quando a seleção está vazia. Na ficha principal, a linha de Iniciativa do card **Combate** mostra o pedido em vermelho e o botão **Rolar iniciativa**. Depois do envio, a linha mostra o total registrado e o botão volta a exibir o modificador. Só entra uma rolagem por ficha e combate. O mestre pode definir a iniciativa manualmente e incluir NPCs antes de começar.
- A ordem usa o total e o modificador de Destreza, conforme o Livro de Regras v2.5.2, p. 291. Quando ambos empatam, o mestre registra as posições após a nova rolagem. **Começar rodada 1** inicia uma contagem de três segundos depois de concluir a coleta. **Próximo turno** avança a rodada ao percorrer a ordem. O jogador vê a rodada e o nome de quem está agindo.
- O Worker restringe a criação e o avanço ao mestre. A iniciativa do jogador fica vinculada à ficha convocada e ao combate vigente. As gravações usam a revisão do registro de combate da campanha no R2, permitindo a coleta concorrente sem sobrescrever as iniciativas dos outros jogadores.
- O card do Escudo mostra a campanha e **Abrir e editar** no topo, CA ao lado da identidade e os recursos em seguida. **Opções** reúne as ações secundárias e **Últimas rolagens** abre sob demanda. As áreas expandidas permanecem abertas durante o refresh.
- `node --test worker/*.test.mjs` passou com 111 testes. O Edge em desktop e a 390 px confirmou dois jogadores rolando pela ficha, NPC na ordem, contagem regressiva, mudança de rodada e encerramento. A verificação usou o Worker com R2 simulado e fichas fictícias.
- O card **Combate** também mostra a contagem regressiva e o turno na ficha principal. Em páginas como Equipamentos, o pedido pendente continua disponível no topo. Se o envio falhar, **Reenviar iniciativa** usa o resultado original.
- Após a mudança da linha de Iniciativa, passaram 112 testes. O Edge confirmou pedido, reenvio, registro, foco do botão e mudança de turno no tema claro em desktop e no escuro a 390 px, com uma ficha e uma API simuladas.

### Invocações

- Os cartões separam ações simples, ações complexas e características. O editor oferece modelos por grau, alvo, alcance, área, duração, dano, tipo de cura e custo por ação. As características calculam bônus de PV, Defesa, deslocamento e perícias e exibem RD por tipo de dano. Bônus repetidos do mesmo efeito usam o maior valor.
- **Invocar** desconta PE e registra o gasto no histórico de recursos. O painel de Controle mostra o saldo e o limite em campo. Dissipar voluntariamente permite voltar com os mesmos PV sem pagar novamente. Ao cair a 0 PV, a invocação volta com metade da vida após novo pagamento. Um descanso curto ou longo remove esse desgaste. Invocações perdidas permanecem registradas para consulta. A ficha usa a rodada do Escudo quando disponível e o momento de reinvocar após uma queda segue o turno na mesa.
- Os cálculos de PV, Defesa e testes acompanham o nível do usuário. A evolução de grau é uma escolha permanente do Controlador e segue o grau liberado. Ela atualiza os valores originais dos modelos usados e conserva ajustes personalizados e ações de fichas antigas. O livro v2.5.2 fundamenta essas regras nas p. 47, 90–94 e 256–273.
- A validação do Worker aceita as fichas antigas e verifica os campos novos. Passaram 115 testes automatizados. No Edge, o fluxo usou uma ficha fictícia para validar criação, edição, promoção, rolagens, despesas, PV, reinvocação, descanso e a persistência, em desktop claro e em tela escura de 390 px.

### Iniciativa nas subpáginas e fichas de Restringido

- O pedido pendente continua acessível nas subpáginas. Após o registro, o total aparece apenas em **Combate** na ficha principal. A contagem regressiva e o turno continuam disponíveis durante o combate.
- **Nome da técnica marcial** substitui o campo de técnica na criação e na edição do Restringido. O nome alimenta o primeiro estilo marcial e aparece no **Registro**. Links antigos de técnicas e domínio abrem a página marcial. Os feitiços, domínios e demais dados já salvos ficam guardados quando se troca a origem ou a especialização para Restringido.
- O Restringido usa sempre a barra verde única de Estamina, com 12 pontos por nível de crescimento e os marcos lendários existentes. As fichas usam o mesmo saldo salvo e o Escudo exibe a barra em verde. Para as outras especializações, a Estamina adicional segue a configuração da campanha.
- Passaram 116 testes. O Edge confirmou a confirmação restrita ao card Combate, a indicação de turno, a alternância de origem na criação a 390 px, o gasto de Estamina e o salvamento do nome da técnica marcial em uma ficha fictícia.

### Portas da Morte e PV negativos

- A ficha mantém PV abaixo de zero. Os PV negativos aparecem em Recursos, no histórico de ajustes, no Escudo e no Owlbear. A barra de vida fica vazia enquanto o saldo é negativo. A DT de Medicina é 15 + 1 a cada 5 PV negativos completos, conforme o Livro de Regras v2.5.2, p. 313.
- Em **Combate**, **Rolar teste de morte** usa o resultado natural de 1d20. As três bolinhas mostram sucessos em verde e falhas em vermelho. A bolinha usa as duas cores quando ambos os contadores ocupam a mesma posição. Três sucessos estabilizam com 1 PV e o resultado informa que o personagem pode se levantar na próxima rodada. Três falhas registram a morte. As falhas ficam salvas até o descanso longo ou uma correção dos PV de um personagem morto. A rodada sincronizada do Escudo impede repetir o teste.
- **Registrar socorro** recebe o total do teste de Medicina e restaura 1 PV ao atingir a DT. A cura primeiro cobre os PV negativos. Dano aos PV enquanto Morrendo marca uma falha. Um golpe que derrube o personagem e deixe os PV negativos abaixo de todo o máximo de vida causa morte por dano massivo. Se o máximo de PV estiver em zero, o card informa que é preciso recuperar o máximo para poder se estabilizar.
- Passaram 120 testes. O Edge confirmou o card em desktop e a 390 px com dados fictícios, incluindo rolagens naturais, recarga da ficha, socorro, estabilização e histórico. O Wrangler validou o pacote local em `--dry-run`.

### Caderno colaborativo, integridade das descrições e desbloqueios de técnica

Ponto de restauração local `checkpoint/caderno-00-antes` (`20e7cb0`).

- O importador do livro interrompia algumas descrições em subtítulos ou transições internas. Também aceitava correspondências próximas à página sem indicar integridade. A extração agora usa títulos normalizados exatos, identificadores estáveis, categoria e página, detecta correspondências ambíguas e verifica sinais de corte. A associação de melhorias repetidas do Guia usa referências explícitas. Textos legados, incompletos e ambíguos ficam disponíveis para consulta com o resumo como alternativa. Correções manuais têm prioridade e sobrevivem à reimportação.
- O PDF permanece no navegador. Os textos e as correções usam o armazenamento local existente. As linhas extraídas ficam em IndexedDB para reprocessamento individual ou integral. Importações antigas sem essas linhas precisam do PDF original para ser verificadas novamente.
- As notas pessoais migram de `sheet.notes` para `sheet.notebook` na primeira abertura do caderno, com o conteúdo integral em uma nota de ID estável. O caderno compartilhado e os comunicados usam um único objeto R2 por mesa em `mestre/cadernos/{id}.json`. A autenticação verifica a conta, o vínculo atual da ficha e, no Escudo, a identidade do mestre. O servidor controla autoria, permissões, bloqueio, edição e exclusão, além de validar revisões individuais e usar escrita condicional por ETag.
- O editor local usa texto estruturado com formatação leve e escapamento HTML. Rascunhos ficam no navegador, com debounce de 250 ms, e podem ser recuperados após falha de rede ou conflito. O compartilhamento pessoal exige confirmação e cria uma cópia independente. As atualizações do caderno coletivo ocorrem sob demanda, com cache de 15 segundos, ao retornar à janela ou por comando explícito. Não há polling de notas nem novas inscrições Realtime.
- Técnica Máxima, Domínio Incompleto, Completo e Sem Barreiras consultam a mesma função de elegibilidade. Com a regra opcional ativa, os níveis de acesso alternativo são 18, 8, 12 e 20, respectivamente. A aquisição oficial continua possível pelos requisitos da própria aptidão. O estágio é salvo na expansão existente, mantendo seus dados em caso de perda de acesso.
- Na auditoria das regras, tipos homebrew desabilitados ou de outra campanha deixam de participar da aplicação de dano, de defesas específicas e das automações. O acesso a habilidades lendárias respeita desativação explícita da campanha, sem reduzir o nível cadastrado. Explosão Encadeada e Máxima permanecem habilidades oficiais, dependentes da aquisição e elegibilidade. RD comum, Estamina do Restringido e demais regras oficiais são preservadas. Campanhas anteriores ainda sem configuração de regras mantêm a compatibilidade com os valores legados das fichas.
- Em repouso, nenhuma requisição periódica é acrescentada. Uma abertura sem cache do caderno do jogador faz um GET, com três leituras no R2. No Escudo, são duas leituras. Uma alteração coletiva efetiva acrescenta um POST, com as mesmas leituras e uma escrita condicional. Cada requisição usa a autenticação Supabase existente. Pesquisa, filtros, formatação, digitação e navegação entre espaços já carregados são locais.
- O PDF real v2.5.2 apresentou 595 referências extraídas. Destas, 576 passaram pelas verificações de integridade, 19 foram marcadas como possivelmente incompletas e 4 ficaram sem correspondência. Treinamento em Controle foi recuperado em 587 caracteres na página 90. O Guia do Narrador não foi testado com seu PDF real.
- Passaram 187 testes automatizados e a validação em Edge com Worker local, contas fictícias e R2 simulado. Foram verificados os temas claro e escuro, desktop e 390 px, importação e recarga do PDF, correção manual preservada, migração, compartilhamento, conflito de revisão, reconciliação, rascunho após recarga e falha de rede, fixação, arquivamento, permissões e categorias no Escudo. O Wrangler empacotou o Worker localmente em `--dry-run` (102,04 KiB comprimidos). Nenhum dado real foi alterado e a implantação segue dependente de autorização.

### Refinamento visual do Caderno da campanha

Ponto de restauração local `checkpoint/caderno-visual-antes` (`e978a60`), contendo inclusive as alterações pendentes da etapa anterior.

- O caderno apresenta o nome da mesa, seletores de espaços com ícones, busca integrada, filtros recolhíveis e cards editoriais com categoria, prévia, autoria, data e indicadores de fixação e bloqueio.
- A área de leitura utiliza tipografia serifada e superfícies do tema, concentra as ações em ícones e menu contextual, exibe a visibilidade e acompanha o estado de salvamento existente. O editor tem grupos de formatação, campos organizados e recuperação do rascunho. O mestre pode bloquear e desbloquear uma nota diretamente pelo menu, usando a operação de salvamento e as permissões já existentes.
- Em colunas com espaço suficiente, a lista e a leitura ocupam aproximadamente 32% e 68% da largura. Em espaços menores, é possível alternar entre a lista e a nota ou editor, preservando o rascunho. Categorias personalizadas recebem ícone neutro, sem alteração da estrutura de dados.
- A atualização não acrescenta endpoints, polling, dependências ou operações de sincronização. Busca e filtros continuam locais. As indicações de salvamento reaproveitam os estados de conta e edição do mestre.
- Passaram 188 testes automatizados. O Edge local com R2 simulado confirmou os três espaços do caderno, temas claro e escuro, notas longas, categorias, fixação, bloqueio, estado vazio, o editor, compartilhamento e duplicação, arquivamento, exclusão com confirmação, permissões do mestre, navegação e rascunhos em 390 px. Também foram verificados desktop de 1440 e 1366 px e a ausência de extravasamento do caderno em 320 e 768 px. A pesquisa e os filtros não realizaram requisições ao caderno.
## Vantagem por acerto — 22/12/2026

- O jogador pode marcar Vantagem junto de Rolar acerto em ataques, armas, feitiços e técnicas marciais. O Escudo também oferece o controle nos ataques do mestre. A seleção é local à ação e volta ao padrão do rolador após o acerto. Os atalhos sem caixa mantêm o comportamento anterior.
- O acerto automático usa o mesmo teste de d20 do rolador. A desvantagem anula a vantagem, inclusive por Alma crítica. Apenas a face mantida determina o resultado natural, a margem de crítico e o teste de Kokusen. Fórmulas manuais que começam com um único d20 aceitam a opção explícita só para esse dado, sem aplicar os ajustes automáticos da ficha.
- Marcar a caixa não gasta recursos, altera a ficha ou envia requisições. O registro da rolagem e o gasto de PE continuam no fluxo de acerto existente.
- Os 191 testes passaram. No Edge com ficha fictícia e R2 simulado, foram conferidos os temas escuro e claro em 1366, 390 e 320 px, o isolamento da seleção, os dados mantidos, o gasto único de PE e o retorno ao padrão. Cópia local dos arquivos anteriores em `.wrangler/antes-vantagem-20261222-191310`.

## Técnicas, vantagem nas perícias e cura temporária — 27/12/2026

- A ficha permite criar técnicas amaldiçoadas além da quarta. As abas passam a usar rolagem horizontal quando necessário e mantêm a técnica selecionada à vista. Permanecem as regras de acesso, os espaços de feitiços, a progressão marcial e os limites gerais de tamanho da ficha.
- Em Perícias, marque Vantagem e role a perícia. O controle usa o mesmo teste de d20 da ficha e volta ao modo geral do rolador depois da rolagem. Não habilita perícias bloqueadas. A busca, os filtros e os favoritos continuam disponíveis.
- Em Técnica, crie ou edite um feitiço ativo, uma variante ou uma Técnica Máxima liberada e marque Cura temporária. Escolha os dados e um atributo opcional. A ação Rolar PV temporários aparece no feitiço e em Ataques. O custo exibido considera os descontos e a condição da alma. A rolagem gasta esse custo uma vez. Quando o feitiço também tem ataque, os dois controles continuam independentes.
- Em Ataques, Adicionar cura também aceita o modo temporário com custo configurável. As curas comuns continuam disponíveis. O modo temporário usa a regra existente de PV temporários e não converte excedentes, recupera PV comuns ou estabiliza um personagem. O histórico registra o ganho efetivo e o saldo. As opções são validadas junto à ficha, sem novas consultas ou objetos.
- Cópia anterior dos arquivos em `.wrangler/antes-tecnicas-pericias-cura-20261227-025454`. Testes de regressão com dados fictícios, inclusive ficha com 12 técnicas, acesso a variantes, treinamento, Alma crítica, custo de PE, PV negativos e teto de temporários. Inspeção no Edge em 1366 e 390 px, nos dois temas, com persistência pelo Worker local e R2 simulado.
