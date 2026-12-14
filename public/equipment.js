/* Equipamentos de Feiticeiros & Maldições v2.5.2 (Setsugiri e Parker): armas (p. 132–138), níveis de dano (p. 139),
   uniformes (p. 140), escudos (p. 141), acessórios (p. 146–149) e encantamentos (p. 155–160).
   Os textos são resumos para a ficha; consulte a página indicada para a regra completa. */
(() => {
  const W = (name, damage, type, crit, props, slots, cost, group, cat, tier, page) => ({name, damage, type, crit, props, slots, cost, group, cat, tier, page});
  const weapons = [
    W('Adaga','1d6','Pf',18,['Apunhaladora','Arremessável [6/18m]','Fineza','Leve','Marcial','Modular Ct'],1,1,'Faca','corpo','Simples',132),
    W('Bastão','1d6/1d8','Im',19,['Ampla','Dupla','Marcial','Versátil'],2,1,'Bastão','corpo','Simples',132),
    W('Clava','1d8/1d10','Im',20,['Versátil'],1,1,'Bastão','corpo','Simples',132),
    W('Espada Curta','1d6','Ct',19,['Fineza','Leve','Marcial','Modular Pf'],1,1,'Espada','corpo','Simples',132),
    W('Faixas','','Im',20,['Especial'],1,1,'Pugilato','corpo','Simples',132),
    W('Foice','1d6','Ct',19,['Fineza','Leve','Marcial'],1,1,'Haste','corpo','Simples',132),
    W('Lança','1d6/1d8','Pf',19,['Arremessável [6/18m]','Estendida','Versátil'],1,1,'Haste','corpo','Simples',132),
    W('Leque','1d6','Im',18,['Fineza','Enérgica','Leve','Especial'],1,1,'','corpo','Simples',132),
    W('Machado','1d8/1d10','Ct',20,['Versátil'],1,1,'Machado','corpo','Simples',132),
    W('Mangual','1d8','Im',20,['Ampla','Enérgica'],1,1,'Chicote','corpo','Simples',132),
    W('Manoplas','','Im',20,['Aparar','Duas Mãos','Dupla','Especial','Pesada [16]'],1,2,'Pugilato','corpo','Simples',132),
    W('Martelo','1d8/1d10','Im',20,['Versátil'],1,1,'Martelo','corpo','Simples',132),
    W('Soco Inglês','','Im',20,['Enérgica','Especial','Fineza','Marcial'],1,2,'Pugilato','corpo','Simples',132),
    W('Tridente','1d6/1d8','Pf',19,['Arremessável [6/18m]','Estendida','Versátil'],1,1,'Haste','corpo','Simples',132),
    W('Arco Curto','1d6','Pf',19,['Duas Mãos','Mortal d10','Alcance [24/48m]'],2,1,'Arco','distancia','Simples',132),
    W('Besta Leve','1d8','Pf',19,['Mortal d10','Leve','Alcance [24/48m]','Recarga [1]'],1,1,'Arco','distancia','Simples',132),
    W('Pistola','1d10','Pf',20,['Alcance [36/72m]','Emperrar','Leve','Recarga [12]'],1,2,'Tiro','distancia','Simples',132),
    W('Azagaia','1d6','Pf',20,['Leve','Alcance [12/24m]'],1,1,'Dardo','arremesso','Simples',132),
    W('Dardo','1d4','Pf',18,['Leve','Alcance [12/24m]','Especial'],1,1,'Dardo','arremesso','Simples',132),
    W('Faca de Arremesso','1d6','Pf',20,['Leve','Alcance [12/24m]','Modular Ct'],1,1,'Faca','arremesso','Simples',132),
    W('Adagas Duplas','2d4','Pf',18,['Apunhaladora','Duas Mãos','Fineza','Leve','Marcial','Modular Ct','Especial'],2,2,'Faca','corpo','Complexas',133),
    W('Adaga de Aparar','1d4','Pf',18,['Aparar','Apunhaladora','Fineza','Leve','Marcial','Modular Ct'],1,1,'Faca','corpo','Complexas',133),
    W('Alabarda','1d10','Ct',20,['Duas Mãos','Estendida','Modular Pf','Pesada [14]','Especial'],2,2,'Haste','corpo','Complexas',133),
    W('Chicote','1d4','Ct',19,['Estendida','Fineza','Leve','Especial'],1,1,'Chicote','corpo','Complexas',133),
    W('Chicote de Corrente','1d6/1d8','Im',19,['Estendida','Pesada [14]','Versátil','Especial'],2,2,'Chicote','corpo','Complexas',133),
    W('Chicote Espinhento','1d6 + 1d6','Ct e Pf',19,['Estendida','Fineza','Leve','Especial'],1,3,'Chicote','corpo','Complexas',133),
    W('Clava Pesada','2d6','Im',20,['Duas Mãos','Pesada [16]','Oscilante'],2,2,'Bastão','corpo','Complexas',133),
    W('Corrente de Aço','2d4/2d6','Im',20,['Estendida','Enérgica','Pesada [14]','Versátil'],2,1,'Chicote','corpo','Complexas',133),
    W('Espada de Gancho','1d8','Ct',20,['Fineza','Leve','Marcial','Especial'],1,2,'Espada','corpo','Complexas',133),
    W('Espada Longa','1d8/1d10','Ct',20,['Modular Pf','Versátil'],1,1,'Espada','corpo','Complexas',133),
    W('Katana','1d6/1d8','Ct',19,['Versátil','Fatal d10','Fineza'],1,1,'Espada','corpo','Complexas',133),
    W('Espada Grande','1d12','Ct',20,['Ampla','Duas Mãos','Modular Pf','Pesada [14]'],2,2,'Espada','corpo','Complexas',133),
    W('Espada Colossal','2d8','Ct',20,['Ampla','Duas Mãos','Modular Im','Pesada [20]','Especial'],4,3,'Espada','corpo','Complexas',133),
    W('Foice Grande','1d8/1d10','Ct',20,['Ampla','Versátil'],2,2,'Haste','corpo','Complexas',133),
    W('Kusarigama','1d6','Ct',19,['Duas Mãos','Dupla','Especial','Estendida','Enérgica','Modular Im'],1,2,'Haste','corpo','Complexas',133),
    W('Lança Grande','1d12','Pf',20,['Duas Mãos','Enérgica','Estendida','Pesada [14]'],2,1,'Haste','corpo','Complexas',133),
    W('Machado Grande','1d10','Ct',20,['Ampla','Duas Mãos','Pesada [16]'],2,1,'Machado','corpo','Complexas',133),
    W('Martelo Grande','1d12','Im',20,['Duas Mãos','Pesada [16]'],2,1,'Martelo','corpo','Complexas',133),
    W('Nunchaku','1d8','Im',19,['Dupla','Enérgica','Fineza','Marcial'],1,1,'Bastão','corpo','Complexas',133),
    W('Nunchaku Pesado','2d6','Im',20,['Duas Mãos','Dupla','Estendida','Marcial','Pesada [14]','Enérgica'],2,2,'Bastão','corpo','Complexas',133),
    W('Rapieira','1d8','Pf',19,['Fineza','Mortal d10'],1,1,'Espada','corpo','Complexas',133),
    W('Arco Longo','1d10','Pf',19,['Duas Mãos','Mortal d12','Alcance [30/60m]'],2,1,'Arco','distancia','Complexas',134),
    W('Bazuca','3d12','Im',19,['Alcance [9/18m]','Duas Mãos','Emperrar','Recarga [1]','Especial','Pesada [16]'],4,4,'Tiro','distancia','Complexas',134),
    W('Besta Pesada','1d12','Pf',20,['Pesada [14]','Alcance [45/90m]','Recarga [1]','Mortal d12'],2,1,'Besta','distancia','Complexas',134),
    W('Escopeta','2d6','Pf',20,['Alcance [9/18m]','Duas Mãos','Emperrar','Especial','Recarga [2]'],2,2,'Tiro','distancia','Complexas',134),
    W('Metralhadora','1d12','Pf',19,['Alcance [30/60m]','Duas Mãos','Emperrar','Especial','Recarga [30]'],4,3,'Tiro','distancia','Complexas',134),
    W('Rifle','2d8','Pf',20,['Alcance [60/120m]','Duas Mãos','Emperrar','Recarga [20]'],2,2,'Tiro','distancia','Complexas',134),
    W('Rifle de Precisão','2d10','Pf',19,['Alcance [120/240m]','Duas Mãos','Emperrar','Recarga [5]'],4,3,'Tiro','distancia','Complexas',134),
    W('Chakram','2d4','Ct',20,['Arremessável [12/24m]','Especial','Leve'],1,1,'Faca','arremesso','Complexas',134),
    W('Kunai','1d6','Pf',19,['Apunhaladora','Arremessável [9/18m]','Fineza','Leve'],1,1,'Dardo','arremesso','Complexas',134),
    W('Rede','','',20,['Alcance [9/27m]','Especial'],1,2,'','arremesso','Complexas',134),
    W('Shuriken','1d4','Ct',18,['Arremessável [12/24m]','Mortal d8','Leve'],1,1,'Dardo','arremesso','Complexas',134)
  ];
  const props = {
    'Alcance':'Ataque à distância: até o primeiro valor o ataque é normal; até o segundo, com desvantagem. Também há desvantagem contra alvos no seu alcance corpo a corpo.',
    'Ampla':'Uma vez por rodada, escolha outra criatura adjacente ao alvo: se a Defesa dela for menor que o seu resultado, ela sofre metade do dano.',
    'Aparar':'Se for treinado, use uma ação de movimento para se posicionar com a arma e ganhar +2 na Defesa até o seu próximo turno.',
    'Apunhaladora':'Contra criaturas desprevenidas, causa dano extra igual ao bônus de treinamento.',
    'Arremessável':'Pode ser arremessada, no alcance indicado.',
    'Duas Mãos':'Só é manejada direito com as duas mãos.',
    'Dupla':'Serve para os ataques extras da luta com duas armas e de estilos duplos, como se fossem uma arma de uma mão e uma leve.',
    'Emperrar':'Num desastre (1 natural no ataque), a arma emperra e exige uma ação comum para voltar a funcionar.',
    'Enérgica':'Atacando mais de uma vez no turno, o segundo ataque ganha dano igual ao número de dados da arma, e cada ataque seguinte soma +1.',
    'Especial':'Tem um traço próprio, descrito abaixo.',
    'Estendida':'Aumenta em 1,5 m o alcance corpo a corpo.',
    'Fatal':'No crítico, o dado de dano da arma vira o dado indicado, também nos dados extras do crítico. Se o dado já for maior, some um dado desse tamanho.',
    'Fineza':'Use Destreza no lugar de Força no ataque e no dano.',
    'Leve':'Pode ser usada na luta com duas armas.',
    'Marcial':'Integra-se ao corpo e funciona com as habilidades do Lutador.',
    'Modular':'Pode causar o tipo de dano indicado no lugar do padrão.',
    'Mortal':'No crítico, adiciona um dado de dano do tamanho indicado.',
    'Oscilante':'Ao errar, ganhe +2 no próximo ataque antes do fim do turno.',
    'Pesada':'Sem Força igual ou maior que o valor indicado, os ataques têm desvantagem.',
    'Recarga':'Exige munição: depois do número de ataques indicado, gaste uma ação bônus para recarregar.',
    'Versátil':'Pode ser usada com uma ou duas mãos; o primeiro dano é com uma mão e o segundo, com duas.'
  };
  const extraProps = ['Ampla','Aparar','Apunhaladora','Duas Mãos','Dupla','Emperrar','Enérgica','Estendida','Fineza','Leve','Marcial','Oscilante'];
  const special = {
    'Adagas Duplas':'Presas ao portador, não podem ser desarmadas e contam como uma única arma de duas mãos.',
    'Alabarda':'+2 nos testes da manobra Derrubar.',
    'Bazuca':'O ataque é comparado com a Defesa de todos a até 7,5 m do alvo, e quem for superado sofre o dano. Recarregar exige ação completa; cada munição tem custo 1 e ocupa 1 espaço.',
    'Chakram':'Volta para a sua mão depois de cada arremesso.',
    'Chicote':'Agarre mesmo com a mão do chicote ocupada, se o alvo estiver no alcance da arma, com +2 no teste.',
    'Chicote de Corrente':'Tem o traço do chicote. Com ação bônus, prenda a corrente no cabo de outra arma corpo a corpo para usar com ela o alcance e o efeito crítico do chicote (ocupa as duas mãos; soltar custa outra ação bônus).',
    'Chicote Espinhento':'Causa 1d6 cortante e 1d6 perfurante; ao subir o nível de dano, cada dado sobe. Só a menor RD ou resistência conta. Tem o traço do chicote.',
    'Dardo':'Coberto de veneno, aumenta em +2 a CD do veneno ao acertar.',
    'Escopeta':'Atinge também as criaturas num cone de 3 m à frente cuja Defesa seja superada, com os dados de dano da arma. Recarregar exige ação comum.',
    'Espada de Gancho':'Ao acertar, puxe o alvo 1,5 m na sua direção. Empunhando duas, ambas ganham Estendida.',
    'Espada Colossal':'Como Ampla, mas atinge também uma terceira criatura adjacente ao alvo.',
    'Faixas':'Não contam como arma: os golpes com elas são ataques desarmados, com o seu dano desarmado. Ainda assim podem virar Ferramentas Amaldiçoadas como armas.',
    'Kusarigama':'Use a foice (cortante) ou o peso (impacto). +2 nos testes de manobra; ao subir o nível de dano, cada dado sobe.',
    'Leque':'Fechado causa impacto e conta como bastão; aberto, cortante e conta como faca. Trocar é ação livre. +2 em Enganação para Fintar.',
    'Manoplas':'Ocupam as duas mãos e usam o seu dano desarmado, que sobe 1 nível a cada 2 de modificador de Força. Dá para carregar e agarrar, mas não para manejar outras armas.',
    'Metralhadora':'Depois de atacar, use a ação bônus para um ataque extra gastando mais uma munição. Recarregar exige ação comum.',
    'Rede':'Ao acertar, o alvo fica Enredado; escapar exige ação completa e Atletismo ou Acrobacia CD 20. A rede tem 5 PV.',
    'Soco Inglês':'Usa o seu dano desarmado e impede manejar outras armas ou itens. Aplica o efeito crítico do grupo Faca, com CD +1 a cada 2 de modificador de Força ou Destreza.'
  };
  const critEffects = {
    'Arco':'Se o alvo estiver junto a uma superfície, fica preso (Imóvel) até arrancar a flecha com ação bônus ou de movimento.',
    'Bastão':'Empurre o alvo até 3 m.','Besta':'Sangramento (CD de Especialização, Xd8).',
    'Chicote':'TR de Reflexos ou fica caído.','Dardo':'Sangramento (CD de Especialização, Xd6).',
    'Espada':'Sangramento (CD de Especialização, Xd8).','Faca':'Sangramento (CD de Especialização, Xd6).',
    'Haste':'Mova o alvo 3 m em qualquer direção.',
    'Machado':'Uma criatura adjacente com Defesa menor que o seu resultado sofre metade do dano rolado.',
    'Martelo':'TR de Fortitude ou fica caído.','Pugilato':'TR de Fortitude ou fica Desorientado por 1 rodada.',
    'Tiro':'TR de Fortitude ou fica Lento por 1 rodada.'
  };
  const damageTypes = {'Ct':'Cortante','Pf':'Perfurante','Im':'Impacto'};
  const allDamageTypes = ['Cortante','Perfurante','Impacto','Ácido','Congelante','Chocante','Queimante','Sônico','Energético','Energia Reversa','Psíquico','Radiante','Necrótico','Venenoso'];
  const uniforms = {
    comum:{name:'Uniforme comum',def:0,pen:0,cost:0,slots:0,text:'Mantém a Defesa padrão.'},
    leve:{name:'Revestimento Leve',def:2,pen:0,cost:1,slots:0,text:'Um reforço leve no uniforme.'},
    medio:{name:'Revestimento Médio',def:4,pen:2,cost:2,slots:2,text:'Placas e camadas extras que pesam no uniforme.'},
    robusto:{name:'Revestimento Robusto',def:6,pen:4,cost:3,slots:4,text:'Placas fortes e peças como coletes, com peso de armadura.'},
    medida:{name:'Sob Medida',def:1,pen:0,cost:2,slots:0,text:'Feito para o corpo do feiticeiro: +2 em Acrobacia e Furtividade.'}
  };
  // Os escudos ocupam dois espaços pela regra de carregamento (p. 129).
  const shields = {
    pequeno:{name:'Escudo Pequeno',damage:'1d3',rd:2,pen:0,cost:2,slots:2,text:'Preso ao braço, deixa a mão livre.'},
    leve:{name:'Escudo Leve',damage:'1d4',rd:2,pen:1,cost:1,slots:2,text:'Leve e bom contra golpes simples.'},
    medio:{name:'Escudo Médio',damage:'1d6',rd:4,pen:2,cost:2,slots:2,text:'Equilibra defesa e agilidade.'},
    pesado:{name:'Escudo Pesado',damage:'1d8',rd:6,pen:4,cost:3,slots:2,text:'Cobre boa parte do corpo, mas é difícil de manejar.'}
  };
  const A = (name, cost, page, text) => ({name, cost, page, text});
  const accessories = [
    A('Brinco da Comunicação',1,146,'Sintonize com até 6 pessoas que também usem o brinco para conversar mentalmente a até 30 m. Sintonizar em combate é ação completa, e o brinco brilha enquanto vocês falam.'),
    A('Chaveiro Canalizador',1,146,'+1 na CD Amaldiçoada.'),
    A('Amuleto do Vislumbre',2,147,'Visão no escuro de 9 m e +2 em Percepção. Uma vez por dia, com ação bônus, enxergue de olhos fechados numa área de 9 m por 1 minuto.'),
    A('Apanhador de Saúde',2,147,'Ao ser curado, recebe +1 por dado de cura, até metade do seu nível.'),
    A('Bracelete do Vigor',2,147,'+10 pontos de vida máximos.'),
    A('Faixa de Foco',2,147,'+2 nos testes de concentração; uma vez por dia, mantenha a concentração sem precisar testar.'),
    A('Pulseira Magistral',2,147,'Treinamento em uma perícia à escolha enquanto usar.'),
    A('Anéis do Conhecimento',3,148,'+2 em Sabedoria, podendo passar do limite até 30.'),
    A('Bracelete da Força',3,148,'+2 em Força, podendo passar do limite até 30.'),
    A('Chaveiro Absorsor',3,148,'Ao eliminar um inimigo com energia amaldiçoada (ou feito dela), recupere 2 PE.'),
    A('Cinturão do Inabalável',3,148,'+2 em Constituição, podendo passar do limite até 30.'),
    A('Faixas Céleres',3,148,'+2 em Destreza, podendo passar do limite até 30.'),
    A('Ombreiras do Vigor Superior',3,148,'Pensadas para usar com o Bracelete do Vigor: +20 pontos de vida máximos.'),
    A('Ornamento Fascinante',3,148,'+2 em Presença, podendo passar do limite até 30.'),
    A('Pingente do Intelecto',3,149,'+2 em Inteligência, podendo passar do limite até 30.'),
    A('Pulseira Primacial',3,149,'Mestre em uma perícia em que já é treinado, enquanto usar.'),
    A('Laço da Vida',4,149,'Ao morrer, ignore a morte uma vez: o laço some, você cura metade dos PV e recebe 1 nível de exaustão. Não funciona com 5 níveis de exaustão.')
  ];
  // Encantamentos: [nome, texto, regra de pré-requisito (opcional), usa cargas]
  const E = (name, text, req = '', charges = false) => ({name, text, req, charges});
  const enchantments = {
    arma: [
      E('Afiada','Ganha Fatal d8; se já tiver Fatal, o dado sobe um nível.','cortepf'),
      E('Amplificadora','Depois de atacar com ela, o próximo Feitiço de dano ou Técnica Marcial de ataque até o fim do próximo turno causa dados extras iguais a metade do bônus de treinamento (dano após ataque, só no primeiro golpe).'),
      E('Armazenadora','No descanso longo, guarde até 5 PE na arma e recupere-os enquanto a empunhar. Só uma arma armazenadora por vez.'),
      E('Balanceada','+2 nos testes de manobra enquanto a empunhar.'),
      E('Canalizadora','+2 na CD Amaldiçoada enquanto a empunhar.'),
      E('Cano Alongado','O alcance aumenta em 1/4.','distancia'),
      E('Certeira','Margem de crítico −1. Não combina com Destruidora.','semDestruidora'),
      E('Compartimento','Guarda um óleo ou veneno de Mistura; em combate, aplique-o na arma com ação livre.'),
      E('Complementar','+2 na CD de Especialização e de Estilo Marcial enquanto a empunhar.'),
      E('Cruel','+3 nas rolagens de dano.'),
      E('Defensora','Ganha Aparar; se já tiver, o bônus de Defesa de Aparar sobe 1.','corpo'),
      E('Destruidora','Um dado de dano extra no crítico. Não combina com Certeira.','semCerteira'),
      E('Discreta','+5 em Furtividade e Prestidigitação para esconder a arma.'),
      E('Drenadora','Uma vez por turno, ao matar com ela uma criatura que usa energia amaldiçoada, ganhe 2 PE temporários por grau da criatura (2 no quarto grau, até 10 no especial).'),
      E('Elemental','Troque de vez o tipo de dano da arma por um elemental.','grau2'),
      E('Harmonizada','Ao critar, a próxima habilidade que gaste PE ou estamina até o fim do seu próximo turno custa 1 a menos.'),
      E('Horrenda','Habilidades que exigem TR e causam Abalado ou Amedrontado ganham, na CD, o bônus da arma.','outroEnc'),
      E('Longa','+1,5 m de alcance.','corpo'),
      E('Otimizada','Sacá-la é ação livre e, empunhando-a, você ganha +2 na Iniciativa.'),
      E('Penetrante','Os ataques ignoram RD igual ao seu bônus de treinamento.'),
      E('Poderosa','+2 nas rolagens de dano.','cruel'),
      E('Potente','Mais um dado de dano no dano padrão da arma.','grau1'),
      E('Precisa','+2 nas jogadas de ataque.'),
      E('Reluzente','+2 para fintar. No crítico, o alvo testa contra sua CD de Especialização ou Estilo: na falha fica Desprevenido (ou Cego, se já estava) por 1 rodada. −5 em Furtividade em lugares iluminados.'),
      E('Retorno','Volta para a sua mão depois do arremesso, se não ficar presa.','arremesso'),
      E('Sintonizada','Escolha um tipo de dano (não físico nem alma): ao causá-lo com feitiço ou aptidão, os ataques com a arma causam +1d8 desse tipo até o fim do próximo turno.','grau2')
    ],
    escudo: [
      E('Avassalador','Atacando com o escudo, o dano conta três níveis acima.','destruidor'),
      E('Bloqueador','Criaturas a até 1,5 m atrás de você recebem meia cobertura.'),
      E('Destruidor','Atacando com o escudo, o dano conta dois níveis acima.','espinhoso'),
      E('Disco','Ganha o traço Arremesso (6/18).','escudoLeveMedio'),
      E('Espinhoso','Atacando com o escudo, o dano conta um nível acima.'),
      E('Esponja','Ao cair ou sofrer dano de uma estrutura, use a reação para reduzir o dano em 10 (15 no segundo grau, 20 no primeiro).'),
      E('Expansão de Escudo','Com ação bônus, crie uma cópia de energia do escudo e escolha outra criatura a até 1,5 m para receber os benefícios dele.'),
      E('Intangível','Não ocupa a mão para fins de habilidades, mas a mão continua sem poder segurar outros objetos.'),
      E('Isolante','A RD do escudo vale também contra um tipo de dano elemental à sua escolha.'),
      E('Polido','A penalidade do escudo cai em 2.'),
      E('Reforçado','+2 de RD contra dano físico.')
    ],
    armadura: [
      E('Aeronauta','Ao cair, use a reação para planar: no fim dos seus turnos você desce só 6 m.'),
      E('Ajustado','A penalidade do uniforme cai em 1; se já for 0, ganhe +2 em Furtividade.'),
      E('Blindado','+2 na Defesa do uniforme.'),
      E('Distorcivo','Uma vez por turno, ação livre e 1 carga: vá para um espaço livre a até 6 m que você perceba, sem provocar ataque de oportunidade.','',true),
      E('Escaldante','Quem agarra ou está agarrado por você testa contra sua CD de Especialização no início de cada turno: perde Xd6 de vida na falha ou metade no sucesso (X = metade do treinamento).'),
      E('Estimulante','Reação e 1 carga: vantagem num TR de Fortitude, Reflexos ou Vontade.','',true),
      E('Furtivo','Bônus em Furtividade igual ao custo do uniforme.'),
      E('Impulso','Ação de movimento e 1 carga: dispare em linha reta até o dobro do movimento; quem estiver no caminho testa Reflexos e sofre 1d10 de impacto a cada 6 m percorridos (metade no sucesso).','propulsor',true),
      E('Isolante','RD 5 contra dano queimante e congelante.'),
      E('Marcial','+2 nos testes de manobra.'),
      E('Material Pesado','+2 em TRs de Fortitude.','revestimentoPesado'),
      E('Propulsor','+3 m de deslocamento.'),
      E('Repulsor','Reação a um ataque corpo a corpo e 1 carga: quem estiver a até 1,5 m testa Fortitude contra sua CD de Especialização e é empurrado 3 m (1,5 m no sucesso).','grau2',true),
      E('Resiliente','RD 5 contra um tipo de dano (exceto físicos, alma e energético); RD 10 no grau especial.'),
      E('Revestido com Espinhos','Quem atacar você corpo a corpo estando adjacente testa Fortitude contra sua CD de Especialização: sofre Xd6 + sua Constituição de dano perfurante (metade no sucesso; X = treinamento).'),
      E('Ricochete','Ataques à distância contra você têm 20% de chance de falhar; com reação e 1 carga, a chance sobe para 50% até o seu próximo turno.','',true)
    ]
  };
  const grades = ['Sem grau','4º grau','3º grau','2º grau','1º grau','Grau especial'];
  const gradeIndex = g => Math.max(0, grades.indexOf(g));
  // Encantamentos acumulados por grau (p. 155): armas 0/1/2/4/4, escudos 0/1/2/3/3, uniformes 1/2/3/4/4.
  const enchantSlots = {arma:[0,0,1,2,4,4], escudo:[0,0,1,2,3,3], armadura:[0,1,2,3,4,4]};
  const weaponBonus = [0,1,2,3,4,5], shieldBonus = [0,1,2,3,4,5];
  const reqText = {
    cortepf:'Só em armas de dano cortante ou perfurante.', distancia:'Só em armas à distância.', corpo:'Só em armas corpo a corpo.',
    arremesso:'Só em armas de arremesso.', grau2:'Exige ferramenta de segundo grau ou acima.', grau1:'Exige ferramenta de primeiro grau ou acima.',
    cruel:'Exige Cruel na arma.', outroEnc:'Exige outro encantamento na arma.', semDestruidora:'Não combina com Destruidora.',
    semCerteira:'Não combina com Certeira.', destruidor:'Exige Destruidor no escudo.', espinhoso:'Exige Espinhoso no escudo.',
    escudoLeveMedio:'Só em escudos leves e médios.', propulsor:'Exige Propulsor no uniforme.', revestimentoPesado:'Exige revestimento médio ou robusto.'
  };
  // Níveis de dano (p. 139). Trabalha com a lista de tamanhos dos dados; 2d4 e 2d6 ficam nas linhas de 1d8 e 1d12.
  const sizes = [2,3,4,6,8,10,12];
  function parseDice(text) {
    const t = String(text||'').replace(/\s/g,'').toLowerCase();
    if (!t) return null;
    const dice = []; let flat = 0;
    for (const part of t.split('+')) {
      const m = part.match(/^(\d*)d(\d+)$/);
      if (m) { const n = Number(m[1]||1), d = Number(m[2]); if (n < 1 || n > 40 || d < 2 || d > 100) return null; for (let i = 0; i < n; i++) dice.push(d); continue; }
      if (/^\d+$/.test(part)) { flat += Number(part); continue; }
      return null;
    }
    return {dice: dice.sort((x,y)=>y-x), flat};
  }
  function formatDice(p) {
    if (!p) return '';
    const counts = new Map(); for (const d of p.dice) counts.set(d, (counts.get(d)||0)+1);
    const parts = [...counts].sort((x,y)=>y[0]-x[0]).map(([d,n])=>n+'d'+d);
    if (p.flat) parts.push(String(p.flat));
    return parts.join(' + ') || '0';
  }
  const next = d => sizes[Math.min(sizes.length-1, sizes.indexOf(d)+1)] || d+2;
  const prev = d => sizes[Math.max(0, sizes.indexOf(d)-1)];
  function normalize(dice) {
    if (dice.length === 2 && dice[0] === 4 && dice[1] === 4) return [8];
    if (dice.length === 2 && dice[0] === 6 && dice[1] === 6) return [12];
    return dice;
  }
  function stepUp(p) {
    let dice = normalize(p.dice.slice());
    if (!dice.length) return {dice:[2], flat: Math.max(0, p.flat-1)};
    const same = dice.every(d => d === dice[0]);
    if (same && dice[0] < 12 && sizes.includes(dice[0])) dice = dice.map(next);
    else if (same) dice.push(4);
    else { const low = Math.min(...dice), i = dice.lastIndexOf(low); dice[i] = low >= 10 ? 12 : next(low); }
    return {dice: dice.sort((x,y)=>y-x), flat: p.flat};
  }
  function stepDown(p) {
    let dice = normalize(p.dice.slice());
    if (!dice.length) return {dice:[], flat: Math.max(1, p.flat)};
    const same = dice.every(d => d === dice[0]);
    if (same && dice.length === 1) return dice[0] <= 2 ? {dice:[], flat: p.flat + 1} : {dice:[prev(dice[0])], flat: p.flat};
    if (same) dice = dice.map(d => d > 2 ? prev(d) : d);
    else { const low = Math.min(...dice), i = dice.lastIndexOf(low); if (low <= 4) dice.splice(i,1); else dice[i] = prev(low); }
    return {dice: dice.sort((x,y)=>y-x), flat: p.flat};
  }
  function shiftDamage(text, levels) {
    const p = parseDice(text);
    if (!p || (!p.dice.length && !p.flat)) return text;
    let q = p;
    for (let i = 0; i < Math.abs(levels); i++) q = levels > 0 ? stepUp(q) : stepDown(q);
    return formatDice(q);
  }
  function addDie(text) {
    const p = parseDice(text);
    if (!p || !p.dice.length) return text;
    return formatDice({dice: [...p.dice, Math.max(...p.dice)], flat: p.flat});
  }
  const propKey = p => String(p).trim().replace(/\s*\[.*$/,'').replace(/\s+d\d+$/i,'').replace(/^Modular\s+.+$/,'Modular').replace(/^Duas mãos$/i,'Duas Mãos');
  const propValue = (list, key) => { const p = (list||[]).find(x => propKey(x) === key); return p ? (p.match(/d(\d+)$/i)?.[1] || p.match(/\[(.*)\]/)?.[1] || p.replace(/^Modular\s+/,'')) : null; };
  globalThis.Equip = {weapons, props, extraProps, special, critEffects, damageTypes, allDamageTypes, uniforms, shields, accessories, enchantments, grades, gradeIndex,
    enchantSlots, weaponBonus, shieldBonus, reqText, parseDice, formatDice, shiftDamage, addDie, propKey, propValue};
})();
