# Grimório das Maldições

Módulo do mestre para Feiticeiros & Maldições 2.5, Grimório das Maldições, versão 1. Trabalho local, sem migração ou publicação. A versão de referência dos inimigos é independente da versão 2.5.2 das fichas de jogadores.

## Como usar

1. Entre no Escudo do Mestre e abra **Grimório das Maldições**. A página independente fica em `/mestre/maldicoes/`. A biblioteca pessoal funciona mesmo sem mesa.
2. Use **Nova ficha**. Selecione a classificação e a atitude separadamente. O NPC narrativo esconde os campos de combate. A troca de classificação conserva os campos. Os nomes de origem, grau e patamar aceitam texto personalizado.
3. Para criação assistida, escolha ND, patamar, perfil e atributos. Em **Valores recomendados e ajustes**, cada linha mostra referência, ajuste aditivo, substituição final e diferença. O botão ↺ limpa os dois ajustes. A criação livre usa valores fixados. Campos sem referência ficam vazios.
4. Cadastre ações, defesas, características e fases. Confirme cada item e salve a ficha. As fases seguem a ordem de inclusão. Uma ação, defesa ou característica pode valer em todas as fases ou em uma específica. A alteração automática só verifica a próxima fase habilitada a cada comando. O mestre também pode escolher uma fase diretamente.
5. Na biblioteca, use as abas, filtros e coleções. **Mais resumos** traz outra página do índice. A pesquisa considera os resumos já carregados. **Catálogo** permite consulta e favoritos locais. No editor ele também oferece **Adicionar**. **Tabelas** permite consultar a fonte. **Usar modelo** abre uma nova cópia. Excluir exige confirmação. Arquivar é reversível.
6. **Combate de teste** usa memória local e é descartado ao sair. **Adicionar ao encontro** cria cópias independentes no R2. Ajuste nome, referência de token, recursos iniciais, fase, iniciativa, visibilidade e liberação do mapa. A criação sequencial informa quantas cópias foram salvas em caso de erro parcial.
7. No Escudo, peça iniciativa. Em **Encontro**, use **Enviar à iniciativa**. Um grupo compartilhado entra uma vez pelo nome da instância enviada. A ordem utiliza o desempate do Escudo. O mestre pode abrir a criatura pela iniciativa. O avanço da rodada da criatura é manual em **Próxima rodada**. Retirar uma instância e remover uma entrada já enviada à iniciativa são operações separadas.
8. Em combate, a quantidade serve aos botões de recursos e à definição dos contadores de ações. Dano bruto pelo botão − consome os PV temporários primeiro. **Aplicar dano com defesas** usa o tipo escolhido. **Acerto** consome a ação e o custo. Dano e crítico são rolagens separadas. Cura consome o custo ao rolar. **Guardar estado como cópia** cria outro registro, sem alterar o modelo inicial.
9. No Owlbear Rodeo, em **Vida no mapa**, marque **Criaturas visíveis da mesa**, selecione o token de personagem e vincule a instância. Isso exige os dois consentimentos de visibilidade ao criar a cópia. O campo de referência do token é uma anotação do mestre. O vínculo real é feito no mapa. Não são enviados segredos, ações, habilidades ou condições ao token.
10. **Avaliar encontro** consulta apenas a campanha selecionada. Ajuste os lados, as hipóteses de ataque, cura, proteção e economia de ações. A atitude neutra começa fora da conta, com seleção manual. Os campos locais não reescrevem fichas. Atualizar o encontro descarta a simulação.

## Dados e arquitetura

- A aplicação atual usa scripts de navegador, Supabase Auth, um Worker e R2. O portal usa `auth.js`, `theme.js`, ícones, fontes, tokens CSS e a verificação de sessão da aplicação. Os módulos específicos ficam em `public/mestre/maldicoes/`. O Escudo carrega os links. Os dados privados vêm da API autenticada.
- `worker/index.mjs` mantém a verificação do usuário no Supabase e a comparação com `GM_USER_ID`. As escritas exigem a mesma origem e conta. `worker/maldicoes.mjs` valida dados, tamanho, IDs e referências e usa ETags e gravação condicional. Em conflito 409, exporte o rascunho da biblioteca, reabra a revisão atual e confira as alterações. Uma instância em conflito precisa ser reaberta. Não há mesclagem automática nem fila offline.
- `/api/master/maldicoes` usa `mestre/maldicoes/v1/<mestre>/library/<id>`. Cada registro tem versão, modalidade, atitude, dados narrativos, referências, ajustes, regras, ações, dotes, defesas e fases. O resumo nos metadados do objeto permite listar 48 por consulta e apresentar 12 por página. Há exclusão lógica e revisão condicional. Imagens usam o serviço autenticado de imagens do projeto, endereçamento por conteúdo, WebP e leitura por visibilidade. O JSON exportado inclui notas privadas e referências de imagens. Não compartilhe o arquivo sem revisar esses campos. Os binários não são incorporados no JSON.
- `worker/maldicoes-encontros.mjs` atende `/api/master/maldicoes/encontro` e grava `instances/<uuid>` no mesmo espaço privado. A criação copia a revisão do modelo no servidor. Os comandos seguintes enviam o estado da instância, sem reenviar o modelo. O Worker revalida mesa e revisão. Não há transação conjunta entre a instância e a iniciativa. Os NPCs sociais de `mesas.json` permanecem separados.
- O estado compartilhado de iniciativa permanece em `worker/combat.mjs`. A resposta de jogador exclui entradas ocultas dos totais e omite a identidade do turno oculto. O Owlbear usa a mesma fila, o mesmo canal privado de mestre e lotes de até 16 vínculos. O identificador de token é opaco. A projeção libera apenas identidade visível, PV, PV temporários, Defesa e o sinal transitório de Kokusen. O aviso só sai depois da escrita e quando os dados do mapa mudam. A validação de vínculos de criaturas consulta as mesas uma vez por lote com criaturas. Os lotes contendo apenas jogadores mantêm o caminho anterior.
- A biblioteca não usa polling. O frontend conserva as tabelas e o catálogo na página após a primeira leitura autorizada. Não há consulta por habilidade. A análise de campanha usa grupos de até 16 fichas e recebe uma projeção de combate. O módulo não cria tabelas SQL, usuários, regras RLS, canais de jogador, segredos ou variáveis adicionais. O código do Worker inclui os dois JSONs de referência. A seleção e a simulação rodam localmente.

## Fonte e critérios mecânicos

PDF de 80 páginas, SHA-256 `B9B7799E6101E702E5A1514C8AC4651B6B14319CAD4004AB6C63DA33C7567952`. Os dados versionados ficam em `worker/maldicoes-tabelas-v1.json` e `worker/maldicoes-catalogo-v1.json`. Há 54 tabelas com 701 linhas. Os 192 registros incluem 22 dotes gerais, 29 aptidões, 7 artimanhas, 47 características gerais ou especiais, 21 regras de origem, 9 subcategorias, 14 treinamentos, 31 condições, 7 opções de ritual e 5 reações. Descrições, pré-requisitos explícitos, efeitos, custos e usos permanecem consultáveis no texto. O catálogo não interpreta prosa como código executável.

| Patamar | ND | Páginas | Pontos de atributo na p. 16 | Limite | Grupo recomendado |
|---|---|---|---|---|---|
| Lacaio | 1–10 | 23–24 | 20 + ND | 20 | 1 |
| Capanga | 1–20 | 25–28 | 20 + ND | 24 | 1 |
| Comum | 1–20 | 29–36 | 20 + ND + BT | 26 | 2 |
| Desafio | 3–20 | 37–44 | 25 + 2 ND + 2 BT | 30 | 4 |
| Calamidade | 5–30 | 45–52 | 25 + 2 ND + 2 BT | 32 | 6 |

- Páginas 7–8 e 16. Grau narrativo, patamar, ND e perfil são campos diferentes. BT é +2, +3, +4, +5 e +6 nas faixas 1–4, 5–8, 9–12, 13–16 e 17 em diante dentro das tabelas cobertas. O perfil só seleciona as colunas que o livro diferencia. O tamanho do grupo indica um passo de dificuldade para mais ou menos. Os atributos partem de 10 e a redução a 8 é orientativa. Modificadores usam `Rules.mod`.
- Páginas 9–15. As características acompanham a origem e podem ser substituídas e desativadas. O motor reconhece perícias extras, estoque dobrado, reservas opcionais e as restrições de cura. As escolhas de Frutos da Experiência, perda de artimanhas ao mudar de origem, equipamento, opções de ND 10, fantoches e núcleos são controladas pelo mestre. Nenhuma troca apaga habilidades.
- Páginas 17–21 e 23–52. PV usam o valor de CON na expressão impressa. A extensão opcional dobra PV ou adiciona CON × 2 × BT × jogadores. Deslocamento usa a tabela de tamanho e o fator da linha. Atenção soma à Percepção 0, 5, 10, 15 ou, na Calamidade a partir de ND 20, 20. Lacaio usa modificador de DES na iniciativa. Demais usam ND mais metade desse modificador, com o componente ND limitado a 20 em Calamidade. Atributos dos TR seguem a ficha, incluindo Integridade. A coluna de CD iniciante com meia técnica divide só o modificador. Frações ficam visíveis para ajuste.
- Páginas 18–22. Guarda concede PV temporários no início da rodada. A proteção por ataque é acionada manualmente. O controle conserva o maior saldo em vez de somar e permite corrigir o valor. Resistência Parcial avança um grau. O piso de RD limita a penetração geral. Defesas tipadas usam `damageResolution` e as opções de combinação da mesa. Desafiando a Morte admite PV negativos, reserva metade das ações arredondada para cima, reduz a cura pela metade e testa Fortitude contra 25 + uma unidade por 50 PV negativos completos. Falha exibe a possibilidade de finalização. A execução fica com o mestre.
- Páginas 10 e 70. Regeneração e Energia Reversa têm tabelas diferentes por BT e patamar. O custo normal é 4 e 2 PE, respectivamente. Ferida interna e membro custam 8 e 10 PE. O registro desses procedimentos é manual quanto à lesão narrativa.
- Páginas 53–62. Ações comuns e rápidas usam a progressão própria de cada patamar. A ficha mostra o alcance e a área por BT. Redução de dados por ataque físico, trocas de alcance, rituais e o custo em ND ou PE de condições são orientações de edição. Dano na alma divide por três com arredondamento escolhido. Os estados abaixo de 75%, 50% e 25% indicam −3, −6 e −8 nos testes e acréscimos de 2, 3 e 5 PE. O crítico da alma dá desvantagem. Exposto e Fragilizado precisam de adjudicação dos demais efeitos.
- Páginas 64–80. O mestre escolhe entre o Raio Negro da p. 69, a opção da campanha habilitada e o modo desligado. O oficial exige ataque corpo a corpo, multiplica o dano por 1,5 e indica que ignora RD e resistência. A regra da casa usa a verificação d12/d10 e acrescenta dados do primeiro tipo. As explosões usam os dados e o encerramento de explosão de `attacks.js`. A seleção de aptidões, pré-requisitos, vantagens situacionais, condições, interações entre alvos, domínios, custos específicos e efeitos complexos permanece sob controle do mestre.

## Divergências e decisões abertas

| Fonte | Achado e tratamento |
|---|---|
| pp. 7, 18 | O formulário apresenta quatro TR e o texto inclui Integridade. Mantidos cinco testes. |
| pp. 16, 45 | Calamidade ND 25–29 traz 85 e ND 30 traz 90. A fórmula resulta em 87, 89, 91, 93, 95, 97. Preservadas as linhas impressas e o alerta. |
| p. 17 | A extensão de PE não esclarece se 1,5 vezes é o novo total ou o acréscimo. Ajuste manual. |
| pp. 18–19, 22 | O primeiro gatilho de proteção por ataque e o resultado exato da Resistência Total estão ambíguos. Ativação manual e quantidade de referência. |
| pp. 22, 31 | Comum tem 3 resistências desde ND 9 e 2 imunidades desde ND 12, acima dos limites 2 e 1. São 21 células. A tabela por ND permanece como referência. |
| p. 24 | Lacaio ND 4 indica 7 para 2d4+3, média matemática 8. Preservados os dois campos impressos. |
| pp. 32, 40, 48, 64 | Progressão de aptidões a cada dois níveis nas tabelas e a cada nível no texto. A interface mostra a divergência. |
| pp. 51, 53–54 | No exemplo de Jogo, 4d10+23 corresponde à Calamidade ND 10. O TR individual mostra 4d10+19, mas a linha ND 9 contém 4d8+24. O exemplo de área usa 2d10+11. A expressão fica editável. |
| pp. 54 e 59 | Não há linha +6 na tabela de custos de condição. Os limites exatos dos estados da alma não são uniformes no texto. O exemplo 70 ÷ 3 resulta em 23 na p. 59. O editor não inventa uma linha extra. |
| pp. 69, 73–75, 77 | Técnica Máxima admite Comum nos requisitos mas a tabela diz que não recebe. Há referências xx e xxx, intervalo ND 6–9 pouco claro em Alterar Tamanho e uma seção prometida de dotes de Restritos ausente. Mantido o conteúdo efetivamente disponível. |
| pp. 20, 64–80 | Dotes Amaldiçoados são relacionados às aptidões. A galeria os apresenta como aptidões e termina no Voto Malevolente. O PDF não contém uma ficha pronta do Verme do Gelo. |

## Validação e limites

O simulador da Arena usa outra escala de poder. A avaliação deste módulo estima a fração de resultados de d20 que atingem a Defesa, multiplica pelos ataques previstos e pelo dano médio após RD e distribui os alvos uniformemente. A sobrevivência divide PV e temporários pelo dano líquido por rodada. Ações extras, cura, defesa efetiva, quantidade de ataques e lados são hipóteses editáveis. Ataques de jogadores usam atributos básicos e a configuração escolhida. Não inclui crítico, decisões táticas, duração de efeitos, recursos finitos ou fases ainda não ativadas. O resultado é uma projeção, sem gravação nas fichas.

A edição de técnicas, equipamentos, anotações privadas e relações narrativas usa texto livre. Não há inventário automatizado de inimigos, controle compartilhado de vários fantoches, sincronização de condições e iniciativa no mapa ou execução automática do texto integral dos dotes. Atributos de alma e ajustes específicos são configuráveis. A progressão de PE e estamina de classes de jogador não é imposta a criaturas. A biblioteca não substitui o Escudo para controle de turnos.

Testes locais com `npm.cmd test` e `npm.cmd run build:owlbear -- --check`. O navegador foi verificado com Edge headless, Supabase de teste simulado e R2 em memória. Não houve acesso a contas reais nem validação ao vivo no Owlbear. A pasta local ignorada `exports/maldicoes-analise-v1/` guarda a extração, as conferências de tabelas, o roteiro de teste visual e capturas. O material bruto não faz parte da página pública.

Checkpoint inicial `checkpoint/maldicoes-00-antes` em `fca77cb2bea83a6e9c8de2770847e8c7f3774e9f`. Pontos intermediários locais `01-biblioteca`, `02-tabelas`, `03-ficha`, `04-regras`, `05-instancias` e `06-encontros` com o mesmo prefixo. A branch de trabalho e o índice normal foram preservados.

## Créditos

Feiticeiros & Maldições, projeto gratuito de fãs. Conforme a página 3, desenvolvimento de Setsugiri, Parker, Jou, Justoneblock, Camelo, Kamisori, Bianco, A1rtur Butler e Afty. Diagramação e edição de Setsugiri. Obra original Jujutsu Kaisen e artes do mangá de Gege Akutami.
