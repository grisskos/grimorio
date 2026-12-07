/* Regra opcional "Ultrapassando o Nível 20" — Feiticeiros & Maldições, Guia do Narrador v0.4, p. 24–32.
   Descrições resumidas; o texto integral aparece na ficha quando o PDF do Guia é carregado (Textos do livro).
   fx: efeitos aplicados automaticamente pela ficha. 'treino' = bônus de treinamento (maestria); 'meiotreino' = metade dele; '@pick' = escolha feita na habilidade. */
globalThis.Legendary={
  melhorias:[
    [21,'Melhoria de Alma','Sua integridade da alma máxima aumenta em 15.',27,{fx:[{t:'soulmax',v:15}]}],
    [21,'Melhoria de Alma (segunda vez)','Sua integridade da alma máxima aumenta em mais 10.',27,{id:'melhoria-de-alma-2',needs:'melhoria-de-alma',fx:[{t:'soulmax',v:10}]}],
    [21,'Melhoria de Atenção','Seu valor de Atenção aumenta em 5.',27,{fx:[{t:'attention',v:5}]}],
    [21,'Melhoria de Classe de Armadura','Sua Classe de Armadura aumenta em 3.',27,{fx:[{t:'defense',v:3}]}],
    [21,'Melhoria de Classe de Armadura (segunda vez)','Sua Classe de Armadura aumenta em mais 2.',27,{id:'melhoria-de-classe-de-armadura-2',needs:'melhoria-de-classe-de-armadura',fx:[{t:'defense',v:2}]}],
    [21,'Melhoria de Classe de Dificuldade','A CD dos seus feitiços, aptidões amaldiçoadas e habilidades de especialização aumenta em 3.',27,{}],
    [21,'Melhoria de Classe de Dificuldade (segunda vez)','A CD dessas habilidades aumenta em mais 2.',27,{id:'melhoria-de-classe-de-dificuldade-2',needs:'melhoria-de-classe-de-dificuldade'}],
    [21,'Melhoria de Dano','Todo dano que você causa com habilidade, aptidão ou ataque soma seu bônus de treinamento.',27,{fx:[{t:'damage',v:'treino'}]}],
    [21,'Melhoria de Energia','Seus pontos de energia máximos aumentam em 6.',27,{fx:[{t:'pemax',v:6}]}],
    [21,'Melhoria de Energia (segunda vez)','Seus pontos de energia máximos aumentam em mais 4.',27,{id:'melhoria-de-energia-2',needs:'melhoria-de-energia',fx:[{t:'pemax',v:4}]}],
    [21,'Melhoria de Movimento','Seu deslocamento aumenta em 6 metros.',27,{}],
    [21,'Melhoria de Perícia','Escolha uma perícia: ela recebe um bônus igual à metade do seu bônus de treinamento.',27,{pick:'skill',fx:[{t:'skill',k:'@pick',v:'meiotreino'}]}],
    [21,'Melhoria de Precisão','Suas rolagens de ataque somam metade do seu bônus de treinamento.',27,{fx:[{t:'hit',v:'meiotreino'}]}],
    [21,'Melhoria de Resistência','Escolha um teste de resistência: ele recebe metade do seu bônus de treinamento, e a margem de crítico dele diminui no mesmo valor.',27,{}],
    [21,'Melhoria de Vida','Seus pontos de vida máximos aumentam em 20.',27,{fx:[{t:'pvmax',v:20}]}],
    [21,'Melhoria de Vida (segunda vez)','Seus pontos de vida máximos aumentam em mais 15.',27,{id:'melhoria-de-vida-2',needs:'melhoria-de-vida',fx:[{t:'pvmax',v:15}]}],
    [21,'Melhoria de Vida (terceira vez)','Seus pontos de vida máximos aumentam em mais 15.',27,{id:'melhoria-de-vida-3',needs:'melhoria-de-vida-2',fx:[{t:'pvmax',v:15}]}]
  ],
  lendarias:[
    [22,'Agilidade Inigualável','Você recebe uma ação de movimento adicional em todo turno.',28,{}],
    [22,'Aperfeiçoamento de Atributo','Escolha um atributo: ele aumenta em 2 e pode passar do máximo de 30.',28,{pick:'attr',fx:[{t:'attr',k:'@pick',v:2}]}],
    [22,'Conhecimento Iluminado','Torne-se especialista em 3 perícias à sua escolha.',28,{masteries:3}],
    [22,'Consciência Absoluta da Alma','Sua integridade da alma máxima aumenta em 25.',28,{fx:[{t:'soulmax',v:25}]}],
    [22,'Dominância em Técnica','Receba 2 habilidades de técnica adicionais.',28,{}],
    [22,'Favorecido pela Energia','Receba 2 aptidões amaldiçoadas à sua escolha.',28,{apts:2}],
    [22,'Inesgotável','Seus pontos de energia (ou de estamina) máximos aumentam em 6.',28,{fx:[{t:'pemax',v:6}]}],
    [22,'Inquebrável','Seus pontos de vida máximos aumentam em 30.',28,{fx:[{t:'pvmax',v:30}]}],
    [22,'Intocável','Sua Classe de Armadura aumenta em 5.',28,{fx:[{t:'defense',v:5}]}],
    [22,'Motivação Constante','Ao acertar um ataque crítico, receba 15 PV temporários, que podem acumular.',28,{}],
    [22,'Negar a Morte','Uma vez por cena, se fosse cair a 0 PV ou menos, ignore o dano excedente e fique com PV igual ao dobro do seu nível.',29,{}],
    [22,'Preparo Absoluto','Receba +5 em Iniciativa.',29,{fx:[{t:'initiative',v:5}]}],
    [22,'Resistência Lendária','Duas vezes por dia, transforme um teste de resistência em sucesso crítico automático.',29,{}],
    [22,'Um com o Mundo','Receba +10 em Percepção e em Atenção.',29,{fx:[{t:'skill',k:'Percepção',v:10},{t:'attention',v:10}]}],
    [22,'Visar o Sucesso','Ao falhar em um teste de perícia, gaste 2 PE para rolar de novo e fique com o melhor resultado. Não vale para ataques.',29,{}],
    [26,'Atingir Ápice','Libera uma habilidade ápice da sua especialização, se você cumprir os requisitos dela.',29,{pre:'Nível 26'}]
  ],
  apices:{
    'Lutador':[[26,'Poder da Trindade','Uma vez por dia, com ação livre, por uma rodada: RD 40 contra todo dano, sucesso automático em testes de resistência, todos os ataques acertam (role só para ver o crítico) e causam +10 de dano; ao terminar o turno, faça outro turno logo em seguida. Ao sair do estado, receba 2 pontos de exaustão.',31,{needs:['atingir-apice','lutador-corpo-sincronizado','lutador-mente-em-paz','lutador-alma-quieta'],pre:'20 níveis de Lutador, Corpo Sincronizado, Mente em Paz e Alma Quieta'}]],
    'Especialista em Combate':[[26,'Invencível sob o Sol','No seu turno, com ação livre, entre em Invencibilidade: +12 na Classe de Armadura e nos testes de resistência, efeitos positivos de todas as suas posturas ativos ao mesmo tempo, margem de crítico 1 menor e imunidade a críticos inimigos. Dura até 4 rodadas; cada rodada mantida custa 4 PE e 1 ponto de exaustão no final.',31,{needs:['atingir-apice','especialista-em-combate-assumir-postura','especialista-em-combate-preparacao-rapida','especialista-em-combate-mestre-da-postura'],pre:'20 níveis de Especialista em Combate, Assumir Postura, Preparação Rápida e Mestre da Postura'}]],
    'Especialista em Técnica':[[26,'Força do Infinito','Com ação livre, entre em Infinitude: seu deslocamento vira voo, feitiços de nível 1 e 2 custam 0 e, com ação comum, force uma criatura a um teste de Vontade com CD +6; na falha, ela usa uma ação ou feitiço dela contra um alvo à sua escolha, inclusive ela mesma. Dura até 3 rodadas; cada rodada mantida custa 5 PE e 1 ponto de exaustão no final.',30,{needs:['atingir-apice','especialista-em-tecnica-manipulacao-perfeita','especialista-em-tecnica-dominancia-em-feitico'],pre:'20 níveis de Especialista em Técnica, Manipulação Perfeita e Dominância em Habilidade (Dominância em Feitiço no livro atual)'}]],
    'Controlador':[[26,'Rei do Tabuleiro','Com ação livre, torne-se o Rei durante seu turno: o comando alcança tantas invocações quanto você pode manter (ou dá esse número de comandos a uma só), Agilidade no Campo de Batalha custa 0 e pode ser usada duas vezes, e Flanco Avançado vale contra qualquer criatura ao alcance de uma invocação. No fim do turno, receba 2 pontos de exaustão; até seu próximo turno, suas invocações não podem ser dissipadas nem exorcizadas à força.',32,{needs:['atingir-apice','controlador-flanco-avancado','controlador-mestre-do-controle'],pre:'20 níveis de Controlador, Flanco, Agilidade no Campo de Batalha, Flanco Avançado e Mestre do Controle'}]],
    'Suporte':[[26,'Maré da Vida','Gaste o turno inteiro expandindo sua aura sobre os aliados: quem estiver coberto não cai a 0 PV, não tem a alma reduzida, ignora condições impostas e recebe sua cura básica no começo de cada turno. Dura até 4 rodadas; cada rodada mantida custa 4 PE e 1 ponto de exaustão ao encerrar.',31,{needs:['atingir-apice','suporte-intervencao','suporte-purificacao-da-alma'],pre:'20 níveis de Suporte, Intervenção e Purificação da Alma'}]],
    'Restringido':[[26,'Fluxo Invencível','Com ação livre e 6 pontos de estamina, entre em Fluxo: ataques causam dano extra igual ao seu bônus de luta e somam metade dele no acerto, +12 nos testes de resistência, margem de crítico 2 menor, críticos com +2 dados de dano, RD 30, +12 na Classe de Armadura e um ataque adicional na ação de atacar. Dura até 2 rodadas; cada rodada mantida custa 4 de estamina e 1 ponto de exaustão no final.',30,{needs:['atingir-apice'],origin:'Restringido',pre:'20 níveis de Restringido e Ápice Corporal Humano'}]]
  }
};
