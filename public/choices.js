/* Escolhas dentro das habilidades (Livro de Regras v2.5.2): estilos de combate, posturas, artes do combate, manobras,
   mudanças de fundamento, focos, apogeu, melhorias de controlador, apoios avançados, dádivas do céu, anatomia e outras.
   A ficha mostra o que foi escolhido e, abaixo, o que ainda dá para escolher. Os resumos foram escritos para a ficha;
   com o PDF do livro carregado, cada opção escolhida mostra o texto completo. */
const st=(L,list)=>list.filter(n=>L>=n).length;
// Nível que vale para a habilidade: na multiclasse, o da especialização dela + metade dos outros (p. 47).
function ruleLevel(a,key){const x=abilityById(key);return x?.className?Rules.effLevel(a,x.className):(Number(a.level)||1)}
const OptionSets={
  estilos:{title:'Estilos de combate',page:63,opts:[
    ['Estilo Defensivo','Defesa +2, e mais 1 nos níveis 4, 8, 12 e 16.',63,{fx:(a,L)=>[{t:'defense',v:2+st(L,[4,8,12,16])}]}],
    ['Estilo do Arremessador','Saque uma arma de arremesso como parte do ataque. Com elas, +2 de dano, e mais 1 nos níveis 4, 8, 12 e 16.',63],
    ['Estilo do Duelista','Com uma arma em uma mão e a outra livre: +1 no acerto e +2 no dano. O dano sobe 1 nos níveis 4, 8, 12 e 16; o acerto, nos níveis 8 e 16.',63],
    ['Estilo do Interceptador','Com a reação, reduza em 1d10 + Força, Destreza ou Sabedoria o dano de um ataque contra um aliado no seu alcance. Mais um dado nos níveis 4, 8, 12 e 16.',63],
    ['Estilo do Protetor','Com a reação, imponha desvantagem a um ataque contra outro alvo a até 1,5 m. Também pode dar vantagem no TR de um aliado a até 1,5 m.',64],
    ['Estilo Distante','Com armas a distância: +1 no acerto e +2 no dano. O dano sobe 1 nos níveis 4, 8, 12 e 16; o acerto, nos níveis 8 e 16.',64],
    ['Estilo Duplo','Lutando com duas armas, some o modificador de atributo no dano da segunda e ganhe +1 de dano, mais 1 nos níveis 4, 8, 12 e 16.',64],
    ['Estilo Massivo','Com arma pesada ou de duas mãos, role de novo os dados de dano que derem 1 ou 2. +1 de dano, e mais 1 nos níveis 4, 8, 12 e 16.',64]]},
  artes:{title:'Artes do combate',page:64,opts:[
    ['Arremesso Ágil','1 ponto de preparo: ao atacar corpo a corpo, faça com ação livre outro ataque, com arma de arremesso, contra um segundo alvo.',64],
    ['Distração Letal','1 ponto de preparo: se o ataque acertar, a Defesa do alvo cai metade do seu modificador de Sabedoria por uma rodada.',64],
    ['Execução Silenciosa','1 ponto de preparo: +1d6 de dano contra criatura desprevenida, e mais 1d6 a cada +2 no modificador de Sabedoria.',64],
    ['Golpe Descendente','1 ponto de preparo: acertando o golpe corpo a corpo, some metade do modificador de Sabedoria à Defesa até seu próximo turno.',64],
    ['Investida Imediata','2 pontos de preparo: antes do ataque, avance até o alvo uma distância de modificador de Sabedoria × 1,5 m, sem provocar ataques de oportunidade.',64],
    ['Avanço Bumerangue','3 pontos de preparo na ação Atacar: salte até um inimigo a até 6 m e volte ao ponto de partida sem provocar ataques de oportunidade. Na volta, 1 ponto a mais permite um ataque a distância ou de arremesso.',77],
    ['Sombra Descendente','Ação comum e 3 pontos de preparo: avance contra um inimigo a até 6 m e ataque; use-o de apoio para cair sobre outro inimigo a até 6 m e atacar de novo.',77],
    ['Nuvens Espirais','Ação completa: até três ataques no mesmo alvo, 2 pontos de preparo cada. Cada golpe empurra 3 m (você acompanha) e causa +2d6 de dano energético.',77],
    ['Onda do Dragão','5 pontos de preparo na ação Atacar: vantagem no ataque. Acertando, empurra 6 m, causa +3d12 de dano energético e ignora metade da RD.',77],
    ['Saque Devastador','2 pontos de preparo no fim do turno deixam o saque pronto. Se for atacado, 4 pontos e a reação para um ataque oposto: vencendo, anula o golpe e causa +4d10 ignorando RD.',77],
    ['Saque Trovão','Ação completa e 6 pontos de preparo: mova-se até seu deslocamento sem provocar ataques de oportunidade e ataque cada inimigo que ficar a até 3 m.',77]]},
  golpe:{title:'Propriedades do golpe especial',page:65,opts:[
    ['Amplo','+2 PE · Atinge uma criatura a mais.',65],['Atroz','+1 PE · Acertando, causa um dado de dano a mais.',65],
    ['Impactante','+1 PE · Empurra 1,5 m a cada 15 de dano. Fortitude reduz à metade.',65],['Letal','+2 PE · Margem de crítico 1 menor.',65],
    ['Longo','+1 PE · Alcance +1,5 m corpo a corpo ou +9 m a distância.',65],['Penetrante','+2 PE · Ignora RD igual à metade do nível.',65],
    ['Preciso','+1 PE (+2 após o primeiro uso na rodada) · Vantagem no ataque.',65],['Sanguinário','+2 PE · Sangramento leve (CD de especialização); pego duas vezes, sangramento médio.',65],
    ['Lento','−2 PE · O ataque passa a ser ação completa.',65],['Sacrifício','−1 PE · Você sofre 15 de dano ao atacar.',65],['Desfocado','−1 PE · −4 no acerto, acumulando até três vezes.',65]]},
  manobras:{title:'Manobras de empolgação',page:50,opts:[
    ['Ajuste','Uma vez por rodada, some o dado de empolgação no acerto e no dano de um ataque, antes ou depois de ver o acerto.',50],
    ['Comando','Ao atacar, um aliado a até 1,5 m ataca o mesmo alvo com a reação dele; você ou ele paga 1 PE. Usando, você não faz ataque extra.',50],
    ['Desarme','Ao acertar, some o dado de empolgação ao dano; o alvo faz um ataque corpo a corpo contra o seu resultado ou larga um item à sua escolha.',50],
    ['Esquiva','Com a reação, ao ser acertado corpo a corpo, reduza o dano em uma rolagem do dado de empolgação + Destreza.',50],
    ['Trabalho de Pés','Com ação bônus, some o dado de empolgação à Defesa até o início do seu próximo turno.',50]]},
  finalizadoras:{title:'Manobras finalizadoras',page:62,opts:[
    ['Ataque Circular','Alcance corpo a corpo +3 m: ataque todos os inimigos no alcance, com +5 de dano por inimigo atingido.',62],
    ['Golpe Certeiro','Declarada antes da jogada: o próximo ataque conta como 10 acima do resultado.',62],
    ['Quebra Crânio','O próximo ataque causa +2d10; o alvo testa Fortitude com CD +5 ou fica Atordoado até o início do seu próximo turno.',62]]},
  posturas:{title:'Posturas',page:76,opts:[
    ['Postura do Sol','Ataques com +2 no acerto e um dado de dano a mais; Defesa −4.',76,{buff:()=>[{t:'hit',v:2},{t:'defense',v:-4}]}],
    ['Postura da Lua','+3 de Defesa; Andar ou Desengajar como ação livre; com a reação, reduza um dano pelo seu nível. Ataques com −4 no acerto e sem o atributo no dano.',76,{buff:()=>[{t:'defense',v:3},{t:'hit',v:-4}]}],
    ['Postura da Terra','Ninguém move você à força; some o treinamento em Fortitude e ganhe PV temporários iguais ao nível no início de cada turno.',76,{buff:a=>[{t:'save',k:'Fortitude',v:Rules.training(a.level)}]}],
    ['Postura do Dragão','Ao atacar, inimigos a até 1,5 m do alvo testam Fortitude ou sofrem metade do dano que o alvo sofreu.',76],
    ['Postura da Fortuna','Um d20 igual ou menor que seu treinamento pode ser rolado de novo (fica o maior), até metade do treinamento por rodada.',76],
    ['Postura da Devastação','Cada acerto no mesmo alvo dá +1 no acerto e ignora 2 de RD, até o treinamento e o dobro dele. Trocar de alvo zera.',76,{lv:6}],
    ['Postura da Tempestade','Ao acertar, o alvo testa Fortitude ou cai; se já estiver caído e falhar de novo, fica imóvel até o início do seu turno.',76,{lv:10}],
    ['Postura do Céu','Alcance dos ataques dobrado, 2 pontos de preparo temporários a cada turno e +2 em todas as perícias.',76,{lv:12,buff:()=>[{t:'skills',v:2}]}]]},
  fundamentos:{title:'Mudanças de fundamento',page:78,opts:[
    ['Feitiço Cruel','Em feitiço que pede TR, 1 PE dá +2 na CD; 2 PE dão +4.',78],
    ['Feitiço Distante','2 PE dobram o alcance de um feitiço a distância; um feitiço corpo a corpo passa a alcançar 9 m.',78],
    ['Feitiço Duplicado','Uma vez por rodada, um feitiço de dano de alvo único ganha um segundo alvo. Custa o dobro do nível do feitiço (1 no nível 0).',78],
    ['Feitiço Expansivo','3 PE aumentam a área de um feitiço em metade da área padrão.',78],
    ['Feitiço Potente','2 PE: role de novo dados de dano em número igual ao modificador de Inteligência ou Sabedoria e fique com os melhores.',79],
    ['Feitiço Preciso','Em feitiço com teste de ataque, 1 PE dá +2 no acerto; 2 PE dão +4.',79],
    ['Feitiço Rápido','Uma vez por rodada, baixe a ação de um feitiço de completa para comum ou de comum para bônus. Custa o dobro do nível do feitiço (1 no nível 0).',79,{lv:6}]]},
  focos:{title:'Focos amaldiçoados',page:80,opts:[
    ['Destruição','Feitiços causam +1 por dado rolado; dano de feitiços e aptidões soma o bônus de treinamento.',80],
    ['Economia','Feitiços custam 2 PE a menos, respeitando o mínimo de 1 PE para níveis 1 a 5. A energia máxima soma o bônus de treinamento.',80,{fx:a=>[{t:'pemax',v:Rules.training(a.level)}]}],
    ['Refino','Ganhe uma aptidão ou feitiço extra e some metade do treinamento às CDs e aos ataques amaldiçoados.',80]]},
  apogeu:{title:'Estilos de controle',page:91,opts:[
    ['Controle Concentrado','Em vez de invocar duas com ação bônus, invoque uma como ação livre.',91],
    ['Controle Disperso','+1 invocação em campo e por ação, e acesso a Criar Horda (p. 259). No nível 12, mais 1 em ambos e duas hordas por ação.',91],
    ['Controle Sintonizado','Uma vez por rodada, pague 2 PE para atacar com ação livre o alvo de uma invocação no seu alcance; +1 em acerto e dano por invocação em campo.',91]]},
  melhorias:{title:'Melhorias de controlador',page:100,opts:[
    ['Agressividade','Ataques da invocação +1d6 de dano; +3 de dano no nível 4; dado 1d8 no 8; +6 no 12; 1d10 no 16 e 1d12 no 18.',100],
    ['Resistência','Defesa da invocação +2; 2 de RD no nível 4; +1 de Defesa no 8; mais 3 de RD no 12; +1 de Defesa no 16 e +2 no 18.',100],
    ['Mobilidade','Deslocamento da invocação +1,5 m, e mais 1,5 m nos níveis 4, 8, 12, 16 e 18.',100],
    ['Precisão','+2 em ataques ou CD da invocação, com aumentos nos níveis 4, 8, 16 e 18. No 8, rola de novo um ataque ou força nova rolagem de TR uma vez por cena (por rodada no 12).',100]]},
  apoios:{title:'Apoios avançados',page:113,opts:[
    ['Apoio Curativo','Ao apoiar, gaste uma carga de Suporte em Combate para curar o aliado na mesma ação.',113],
    ['Apoio Defensivo','Ao apoiar, a Defesa do aliado sobe metade do seu treinamento até o próximo turno.',113],
    ['Apoio Focado','Além da vantagem, o aliado soma metade do seu modificador de Presença ou Sabedoria ao teste.',113],
    ['Apoio Ofensivo','Ao apoiar, gaste 2 PE para fazer um ataque na mesma ação.',113],
    ['Apoio Estratégico','Ao apoiar, a próxima CD de TR do aliado sobe metade do seu treinamento.',113,{lv:6}]]},
  dadivas:{title:'Dádivas do céu',page:126,opts:[
    ['Agilidade Exímia','+2 em perícias e TRs de Destreza, +3 m de deslocamento e terreno difícil ignorado.',126,{fx:()=>[{t:'attrtests',k:'DES',v:2},{t:'movement',v:3}]}],
    ['Físico Robusto','RD contra todo dano igual à metade do nível e +2 em perícias e TRs de Constituição.',126,{fx:a=>[{t:'rd',v:Math.floor((Number(a.level)||1)/2)},{t:'attrtests',k:'CON',v:2}]}],
    ['Força Devastadora','Saltos 3 m mais longos, Empurrar 4,5 m mais longe e +2 em perícias de Força.',126,{fx:()=>[{t:'attrtests',k:'FOR',v:2}]}],
    ['Indulgente a Feitiçaria','RD contra técnicas e aptidões igual à metade do nível; +1 em Vontade contra elas (+2 no nível 10; vale também para Fortitude e Reflexos no 15).',126],
    ['Mente Afiada','Treinamento em duas perícias a mais, maestria em uma e +2 em perícias e TRs de Inteligência.',126,{fx:()=>[{t:'trainslots',v:2},{t:'masteryslots',v:1},{t:'attrtests',k:'INT',v:2}]}],
    ['Percepção Aguçada','Atenção + metade do nível, +3 em Percepção e +2 em perícias e TRs de Sabedoria.',126,{fx:a=>[{t:'skill',k:'Percepção',v:3},{t:'attrtests',k:'SAB',v:2},{t:'attention',v:Math.floor(Number(a.level)/2)}]}],
    ['Reposição Sanguinária','Quando morre um inimigo que você feriu, recupere 3 de estamina (sem passar do que tinha no início do combate).',126],
    ['Semblante Cativante','Em testes de Presença, resultado abaixo da metade do seu valor de Presença vira essa metade. Maestria em uma perícia de Presença e +2 nelas.',126,{fx:()=>[{t:'masteryslots',v:1},{t:'attrtests',k:'PRE',v:2}]}],
    ['Vigor Infindável','PV máximos + nível e 1 de estamina máxima a cada 2 níveis.',126,{fx:a=>[{t:'pvmax',v:Number(a.level)||1},{t:'pemax',v:Math.floor((Number(a.level)||1)/2)}]}]]},
  fisico:{title:'Físico aperfeiçoado',page:169,book:false,opts:[
    ['Deslocamento +4,5 m','Seu deslocamento aumenta em 4,5 m.',169,{fx:a=>Rules.eligible(a,abilityById('fisico-aperfeicoado'))?[{t:'movement',v:4.5}]:[]}],
    ['+2 em Acrobacia','+2 nos testes de Acrobacia.',169,{fx:()=>[{t:'skill',k:'Acrobacia',v:2}]}],
    ['+2 em Atletismo','+2 nos testes de Atletismo.',169,{fx:()=>[{t:'skill',k:'Atletismo',v:2}]}],
    ['Empurrar e arremessar +3 m','Empurrões e arremessos (Desarmar ou Empurrar) vão 3 m mais longe.',169],
    ['Saltos mais longos','Todo salto vai metade da distância a mais.',169]]},
  anatomia:{title:'Características de anatomia',page:35,opts:[
    ['Alma Maldita','Dano na alma cai à metade antes do teste de Integridade (anulado a partir do nível 15). Usos por dia: 2, 3 no nível 6, 4 no 12 e 5 no 18.',35],
    ['Anatomia Incompreensível','25% de chance (1 em 1d4) de ignorar o dano extra de crítico ou ataque furtivo; 50% no nível 15.',35],
    ['Arma Natural','Garras, presas ou cauda: ataque natural de 1d8 (cortante, perfurante ou impacto) com Fineza e Enérgica, contando como desarmado.',35],
    ['Articulações Extensas','Alcance corpo a corpo +1,5 m.',35],
    ['Braços Extras','Um par de braços extra: +2 em Prestidigitação (e em Atletismo com duas mãos livres) e mais mãos para equipar ou agarrar.',35],
    ['Capacidade de Voo','Ação livre e 1 PE: o deslocamento de caminhada vira voo por uma rodada.',35],
    ['Carapaça Mutante','RD contra danos físicos igual ao treinamento; no nível 10, resistência a um tipo físico à escolha.',35],
    ['Corpo Especializado','Escolha uma perícia: +1d4 nela.',35],
    ['Desenvolvimento Exagerado','Uma categoria de tamanho acima e 1 PV a mais por nível.',35,{fx:a=>[{t:'pvmax',v:Number(a.level)||1}]}],
    ['Devorador de Energia','Passar num TR contra feitiço dá 1 ponto de energia temporário, cumulativo.',35],
    ['Instinto Sanguinário','Some o treinamento à Iniciativa e, em combate, à Atenção.',35,{fx:a=>[{t:'initiative',v:Rules.training(a.level)}]}],
    ['Olhos Sombrios','Visão no escuro, treinamento em Percepção e +2 nas rolagens dela; no nível 12, ignora escuridão leve e total.',36],
    ['Pernas Extras','Deslocamento +4,5 m e terreno difícil no solo ignorado.',36],
    ['Presença Nefasta','Criaturas hostis que o veem pela primeira vez testam Vontade contra sua CD amaldiçoada: falha, amedrontadas; sucesso, abaladas por uma rodada.',36],
    ['Sangue Tóxico','Quem o fere corpo a corpo perde vida igual ao seu modificador de Constituição.',36]]},
  trs:{title:'Testes de resistência',page:280,book:false,opts:saveList.map(s=>[s.name,'Teste de resistência de '+Rules.attrs[s.attr]+'.',280])}
};
// Regras de escolha por habilidade (id da habilidade, ou "origem:Nome" para características de origem).
const slotRule=(title,label,count)=>({mode:'slots',title,label,count});
const ChoiceRules={
  'especialista-em-combate-repertorio-do-especialista':{set:'estilos',count:(a,L)=>1+st(L,[6,12]),title:'Estilos de combate',hint:'Um no 1º nível, outro no 6º e outro no 12º.'},
  'adepto-de-combate':{set:'estilos',count:()=>1,title:'Estilo de combate',hint:'Os efeitos usam o nível de personagem.'},
  'especialista-em-combate-artes-do-combate':{set:'artes',mode:'granted',names:['Arremesso Ágil','Distração Letal','Execução Silenciosa','Golpe Descendente','Investida Imediata'],title:'Artes do combate conhecidas',hint:'Pontos de preparo = nível + modificador de Sabedoria. Eliminar um inimigo devolve 1; analisar o campo com ação comum, 2; descanso curto, metade; longo, todos.'},
  'especialista-em-combate-golpe-especial':{set:'golpe',mode:'ref',title:'Propriedades para montar o golpe',hint:'Some os custos das propriedades escolhidas; o golpe custa no mínimo 1 PE.'},
  'especialista-em-combate-assumir-postura':{set:'posturas',count:(a,L)=>1+st(L,[8,16]),title:'Posturas',hint:'Uma ao pegar a habilidade e outra nos níveis 8 e 16. Entrar em postura é ação bônus e dura 1 minuto; usos iguais ao treinamento.'},
  'especialista-em-combate-aprender-postura':{set:'posturas',count:(a,L)=>1+st(L,[10]),title:'Posturas extras',hint:'Uma agora e outra no 10º nível.'},
  'especialista-em-combate-tecnicas-de-avanco':{set:'artes',mode:'granted',names:['Avanço Bumerangue','Sombra Descendente'],title:'Artes de avanço'},
  'especialista-em-combate-tecnicas-da-forca':{set:'artes',mode:'granted',names:['Nuvens Espirais','Onda do Dragão'],title:'Artes da força'},
  'especialista-em-combate-tecnicas-de-saque':{set:'artes',mode:'granted',names:['Saque Devastador','Saque Trovão'],title:'Artes de saque'},
  'especialista-em-combate-guarda-estudada':{set:'trs',count:()=>1,title:'Teste de resistência com +2',fx:n=>[{t:'save',k:n,v:2}]},
  'lutador-empolgacao':{set:'manobras',count:(a,L)=>2+st(L,[6,12,18]),title:'Manobras de empolgação',hint:'Duas no 1º nível e outra nos níveis 6, 12 e 18. Cada manobra, uma vez por rodada.'},
  'lutador-manobras-finalizadoras':{set:'finalizadoras',mode:'granted',names:['Ataque Circular','Golpe Certeiro','Quebra Crânio'],title:'Manobras finalizadoras',hint:'Exigem Empolgação 5 e a devolvem ao nível 1.'},
  'lutador-dedicacao-em-arma':slotRule('Armas dedicadas','Arma',()=>3),
  'especialista-em-tecnica-dominio-dos-fundamentos':{set:'fundamentos',count:(a,L)=>2+st(L,[12]),title:'Mudanças de fundamento',hint:'Duas no 1º nível e mais uma no 12º.'},
  'especialista-em-tecnica-expansao-dos-fundamentos':{set:'fundamentos',count:(a,L)=>1+st(L,[12]),title:'Mudanças de fundamento extras',hint:'Uma agora e outra no 12º nível.'},
  'adepto-de-feiticaria':{set:'fundamentos',count:()=>1,exclude:['Feitiço Rápido'],title:'Mudança de fundamento',hint:'Qualquer uma, menos Feitiço Rápido. Reduza o custo dela em 1, vezes por cena iguais ao treinamento.'},
  'especialista-em-tecnica-foco-amaldicoado':{set:'focos',count:()=>1,title:'Foco amaldiçoado'},
  'especialista-em-tecnica-tecnicas-de-combate':slotRule('Armas escolhidas','Arma',()=>2),
  'controlador-tecnicas-de-combate':slotRule('Armas escolhidas','Arma',()=>2),
  'suporte-tecnicas-de-combate':slotRule('Armas escolhidas','Arma',()=>2),
  'controlador-apogeu':{set:'apogeu',count:()=>1,title:'Estilo de controle'},
  'controlador-invocacoes-economicas':slotRule('Invocações econômicas','Invocação',(a,L)=>2+st(L,[12,18])),
  'suporte-apoio-avancado':{set:'apoios',count:(a,L)=>1+st(L,[6,12]),title:'Apoios avançados',hint:'Um ao pegar a habilidade e outro nos níveis 6 e 12.'},
  'restringido-dadiva-do-ceu':{set:'dadivas',count:(a,L)=>Math.floor(Math.min(20,L)/4),title:'Dádivas do céu',hint:'Uma no 4º nível e outra a cada quatro níveis.'},
  'restringido-forca-imparavel':{set:'trs',count:()=>2,title:'Testes de resistência',hint:'Um TR para treinar e outro, já treinado, para virar mestre: cada escolha sobe um grau.',fx:n=>[{t:'savetrain',k:n,v:1}]},
  'resiliencia-melhorada':{set:'trs',count:()=>1,exclude:['Integridade'],title:'Teste de resistência',hint:'Fica treinado nele ou, se já for, mestre. O +1 no atributo desse TR fica por sua conta, na edição de atributos.',fx:n=>[{t:'savetrain',k:n,v:1}]},
  'fisico-aperfeicoado':{set:'fisico',count:()=>1,title:'Efeito escolhido'},
  'origem:Físico Amaldiçoado':{set:'anatomia',count:(a,L)=>1+Math.floor(Math.min(20,L)/5),title:'Características de anatomia',hint:'Uma inicial e outra a cada cinco níveis.'}
};
// Melhoria de Controlador pode ser pega até quatro vezes, uma por melhoria (p. 94).
(()=>{const base=Rules.abilities.find(x=>x.id==='controlador-melhoria-de-controlador');if(!base)return;let prev=base.id;
  for(const [n,w] of [[2,'segunda'],[3,'terceira'],[4,'quarta']]){const id=base.id+'-'+n;
    Rules.abilities.push({...base,id,name:base.name+' ('+w+' vez)',needs:[prev],pre:base.name,textId:base.id});ChoiceRules[id]=ChoiceRules[base.id]={set:'melhorias',count:()=>1,title:'Melhoria escolhida',hint:'Vale para invocações em número igual ao seu treinamento.'};prev=id}})();
// Efeitos fixos de talentos ligados aos testes de resistência.
const AbilityFx={'alma-inquebravel':[{t:'savetrain',k:'Integridade',v:1}],'robustez-aprimorada':[{t:'save',k:'Fortitude',v:2}]};
const choiceKey=x=>x.id||('origem:'+x.name);
const optKey=(set,name)=>'opcao:'+set+':'+name;
function optionOf(set,name){const o=(OptionSets[set]?.opts||[]).find(x=>x[0]===name);return o?{name:o[0],summary:o[1],page:o[2],...(o[3]||{})}:null}
function choiceList(a,key){const v=a.choices?.[key];return Array.isArray(v)?v.filter(x=>typeof x==='string'):[]}
// A habilidade que traz a escolha está na ficha?
function choiceParentKnown(a,key){
  if(key.startsWith('origem:'))return traits(a).some(t=>t.name===key.slice(7));
  const x=abilityById(key);if(!x)return false;
  if(x.category==='Base')return Rules.classLevel(a,x.className)>=(x.level||1);
  return (a.abilities||[]).includes(key);
}
function choiceEffects(a){
  const out=[];
  for(const key of Object.keys(a.choices||{})){
    const rule=ChoiceRules[key];if(!rule||rule.mode&&rule.mode!=='pick'||!choiceParentKnown(a,key))continue;
    const L=ruleLevel(a,key);
    for(const name of choiceList(a,key).slice(0,rule.count(a,L))){
      const o=optionOf(rule.set,name);if(!o)continue;
      const fx=rule.fx?rule.fx(name):o.fx?o.fx(a,L):[],src=rule.fx?(abilityById(key)?.name||key.replace(/^origem:/,'')):name;
      for(const e of fx)out.push({...e,src});
    }
  }
  return out;
}
// Opções já escolhidas em outra habilidade do mesmo conjunto (posturas, estilos, fundamentos, melhorias…).
function takenElsewhere(a,key,set){
  const m=new Map();
  for(const [k,rule] of Object.entries(ChoiceRules))if(k!==key&&rule.set===set&&(!rule.mode||rule.mode==='pick')&&choiceParentKnown(a,k))for(const n of choiceList(a,k))m.set(n,abilityById(k)?.name||k.replace(/^origem:/,''));
  return m;
}
function choiceStatus(a){
  let need=0,have=0,first=null;
  for(const x of known(a)){
    const key=choiceKey(x),rule=ChoiceRules[key];if(!rule||rule.mode&&rule.mode!=='pick')continue;
    const n=rule.count(a,ruleLevel(a,key)),h=Math.min(n,choiceList(a,key).length);need+=n;have+=h;if(h<n&&!first)first=key;
  }
  return {need,have,first};
}
function optionText(set,o){
  const key=optKey(set,o.name),entry=bookEntry(key),full=['manual','complete'].includes(entry.status)?entry.text:'';
  return full?'<div class="booktext">'+esc(full)+' <small class="bookref">p. '+o.page+'</small></div>':
    '<p>'+esc(o.summary)+' <small class="bookref">p. '+o.page+'</small></p>'+
    (entry.text||bookData().books.regras?'<p class="sectionhint">'+esc(bookStatusLabels[entry.status])+'</p>'+button('bookreview','Consultar descrição','skill-book-quiet',key):'');
}
function optionCard(a,key,set,o,acts=''){
  return '<div class="opt chosen"><div class="opthead"><strong>'+esc(o.name)+'</strong>'+acts+'</div>'+optionText(set,o)+'</div>';
}
function choiceBlock(a,x,suffix=''){
  const key=choiceKey(x),rule=ChoiceRules[key];if(!rule)return '';
  const set=OptionSets[rule.set],head=(t,extra='')=>'<div class="choicehead"><b>'+esc(t)+'</b>'+extra+'</div>'+(rule.hint?'<p class="choicehint">'+esc(rule.hint)+'</p>':'');
  if(rule.mode==='granted')return '<section class="choices granted">'+head(rule.title,'<span class="choicetag">Concedidas</span>')+rule.names.map(n=>optionCard(a,key,rule.set,optionOf(rule.set,n))).join('')+'</section>';
  if(rule.mode==='ref')return '<section class="choices ref"><details><summary>'+esc(rule.title)+' <span>'+set.opts.length+'</span></summary>'+(rule.hint?'<p class="choicehint">'+esc(rule.hint)+'</p>':'')+'<ul class="reflist">'+set.opts.map(([n,s])=>'<li><b>'+esc(n)+'</b> '+esc(s)+'</li>').join('')+'</ul></details></section>';
  const n=rule.count(a,ruleLevel(a,key));
  if(rule.mode==='slots'){
    const listId=key==='controlador-invocacoes-economicas'?'summonnames'+suffix:'';
    const vals=choiceList(a,key),inputs=Array.from({length:n},(_,i)=>'<input name="slot" value="'+esc(vals[i]||'')+'" maxlength="60" placeholder="'+esc(rule.label+' '+(i+1))+'" aria-label="'+esc(rule.label+' '+(i+1))+'"'+(listId?' list="'+listId+'"':'')+'>').join('');
    const datalist=listId?'<datalist id="'+listId+'">'+(a.summons||[]).map(s=>'<option value="'+esc(s.name)+'">').join('')+'</datalist>':'';
    return '<section class="choices slots">'+head(rule.title)+'<form class="choiceslots" data-key="'+esc(key)+'">'+inputs+datalist+'<button class="btn small">Salvar</button></form></section>';
  }
  const chosen=choiceList(a,key),shown=chosen.slice(0,Math.max(n,chosen.length)),left=n-chosen.length,taken=takenElsewhere(a,key,rule.set),px=abilityById(key),L=px?.className?Rules.classLevel(a,px.className):(Number(a.level)||1);
  const count='<span class="choicecount'+(left>0?' left':'')+'">'+pips(Math.min(chosen.length,n),n)+'<b>'+Math.min(chosen.length,n)+'</b>/'+n+'</span>';
  const cards=shown.map((name,i)=>{const o=optionOf(rule.set,name)||{name,summary:'',page:set.page};const extra=i>=n;
    return '<div class="opt chosen'+(extra?' extra':'')+'"><div class="opthead"><strong>'+esc(name)+'</strong>'+(extra?'<span class="choicetag warn">Acima do limite</span>':'')+
      (o.buff?button('buffnew',icon('sparkles')+'Criar buff','tinytext',(set.title.replace(/s$/,''))+'|'+name,'Criar um buff de '+name):'')+button('unchoose',icon('x')+'Retirar','tinytext quiet',key+'|'+name,'Retirar '+name)+'</div>'+optionText(rule.set,o)+'</div>'}).join('');
  const avail=set.opts.map(([name])=>optionOf(rule.set,name)).filter(o=>!chosen.includes(o.name)&&!(rule.exclude||[]).includes(o.name));
  const rows=avail.map(o=>{const lock=o.lv&&L<o.lv?'Nível '+o.lv:taken.has(o.name)?'Já em '+taken.get(o.name):'';
    return '<div class="opt avail'+(lock?' locked':'')+'"><div class="optmain"><strong>'+esc(o.name)+'</strong>'+(lock?'<span class="choicetag">'+esc(lock)+'</span>':'')+'<p>'+esc(o.summary)+'</p></div>'+
      (lock?'':button('choose','Escolher',left>0?'add small':'btn small',key+'|'+o.name,left>0?'Escolher '+o.name:'Retire uma escolha antes de pegar '+o.name))+'</div>'}).join('');
  const list=avail.length?(left>0?'<div class="optlist"><p class="optlabel">Disponíveis para escolher</p>'+rows+'</div>':'<details class="optlist more"><summary>Outras opções ('+avail.length+')</summary><p class="choicehint">Para trocar, retire uma escolha.</p>'+rows+'</details>'):'';
  return '<section class="choices'+(left>0?' tochoose':'')+'">'+head(rule.title,count)+(cards||'<p class="choiceempty">Nada escolhido ainda.</p>')+list+'</section>';
}
// Olhos Sombrios também mexe em Percepção (treinamento e +2): fica ligado à marcação da origem.
function syncAnatomy(a){
  const key='origem:Físico Amaldiçoado',list=choiceList(a,key),has=list.includes('Olhos Sombrios');
  if(a.shadowEyes&&!has)a.choices={...(a.choices||{}),[key]:[...list,'Olhos Sombrios']};
  if(!a.shadowEyes&&has)a.choices={...(a.choices||{}),[key]:list.filter(n=>n!=='Olhos Sombrios')};
}
function optionBuffEffects(a,name){for(const set of Object.values(OptionSets)){const o=set.opts.find(x=>x[0]===name);if(o?.[3]?.buff)return o[3].buff(a)}return null}
function bookOptionTargets(){
  const out=[];for(const [set,s] of Object.entries(OptionSets))if(s.book!==false)for(const [name,,page] of s.opts)out.push({key:optKey(set,name),name,page,set});
  return out;
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const act=b.dataset.act;
  if(act!=='choose'&&act!=='unchoose'&&act!=='choicejump')return;
  e.preventDefault();const a=c();
  if(act==='choicejump'){
    const st=choiceStatus(a);if(!st.first)return;
    tab='Habilidades';keepOpen=st.first;render();
    const el=document.querySelector('details.ability[data-ability-place="sheet"][data-key="'+CSS.escape(st.first)+'"]');
    revealAbilityCategory(el);
    el?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    el?.querySelector('.choices .add')?.focus({preventScroll:true});
    return;
  }
  const i=b.dataset.v.indexOf('|'),key=b.dataset.v.slice(0,i),name=b.dataset.v.slice(i+1),rule=ChoiceRules[key];if(!rule)return;
  const list=choiceList(a,key);
  if(act==='choose'){
    if(list.includes(name))return;
    if(list.length>=rule.count(a,ruleLevel(a,key))){notify('Limite atingido: retire uma escolha antes.');return}
    a.choices={...(a.choices||{}),[key]:[...list,name]};
  }else a.choices={...(a.choices||{}),[key]:list.filter(n=>n!==name)};
  if(key==='origem:Físico Amaldiçoado')a.shadowEyes=a.choices[key].includes('Olhos Sombrios');
  keepOpen=key;reconcile(a);save();render();notify((act==='choose'?'Escolhido: ':'Retirado: ')+name);
  const place=b.closest?.('[data-ability-place]')?.dataset.abilityPlace||'sheet';
  document.querySelector('details.ability[data-ability-place="'+place+'"][data-key="'+CSS.escape(key)+'"] .choices')?.scrollIntoView({block:'nearest'});
});
document.addEventListener('submit',e=>{
  const f=e.target;if(!f.classList?.contains('choiceslots'))return;e.preventDefault();
  const a=c(),key=f.dataset.key,vals=[...f.querySelectorAll('[name=slot]')].map(i=>i.value.trim()).filter(Boolean);
  a.choices={...(a.choices||{}),[key]:vals};keepOpen=key;save();render();notify('Escolhas salvas');
});
