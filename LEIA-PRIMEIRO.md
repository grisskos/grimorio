# Colocar o Grimório no ar na sua conta

O site roda na Cloudflare Workers, as fichas e os retratos ficam no seu bucket privado do Cloudflare R2 e as contas dos jogadores ficam no Supabase Auth. Você controla os dois projetos. Para esta versão, o mestre cria os acessos dos jogadores com e-mail e senha.

## 1. Criar as contas da mesa

1. Abra https://supabase.com/dashboard e crie um projeto. Se houver uma região próxima dos jogadores, selecione-a.
2. Em Authentication → Users → Add user → Create new user, crie seu usuário de mestre com e-mail e senha. Marque a confirmação automática para essa conta criada por você. Copie o User UID (UUID) dessa linha.
3. Crie do mesmo modo uma conta por jogador. Use senhas individuais. Para uma mesa fechada, desative o cadastro público nas configurações de Authentication e mantenha o provedor Email habilitado.
4. No projeto, abra Connect para copiar a Project URL. Em Settings → API Keys, copie a chave pública que começa com sb_publishable_. Uma chave secreta ou service_role dá privilégios administrativos e deve ficar fora deste arquivo.
5. Se ainda não tiver `wrangler.jsonc`, copie `wrangler.example.jsonc` para esse nome. `SUPABASE_URL` recebe a URL do projeto, `SUPABASE_PUBLISHABLE_KEY` recebe a chave pública e `GM_USER_ID` recebe o UID da sua conta de mestre. Escolha também os nomes do Worker e do bucket em `name` e `bucket_name` para sua instalação.

## 2. Publicar pelo Windows

1. Instale a versão LTS atual do Node.js em https://nodejs.org/. Abra sua conta em https://dash.cloudflare.com/ e habilite R2 Object Storage. Confira as condições e a cobrança exibidas pela Cloudflare antes de ativar.
2. Abra a pasta do repositório que contém `package.json` e a sua configuração `wrangler.jsonc`. Na barra de endereço do Explorador, digite cmd e pressione Enter.
3. Execute cada linha abaixo separadamente. O login abre o navegador para autorizar a sua conta da Cloudflare. Substitua `nome-do-seu-bucket` pelo valor de `bucket_name` ao criar o bucket pela primeira vez.

```bat
npm ci
npx wrangler login
npx wrangler r2 bucket create nome-do-seu-bucket
npm run deploy
```

4. Se a Cloudflare pedir um subdomínio workers.dev, escolha um para a sua conta. Ao terminar, copie o endereço HTTPS que o comando imprimir. Esse é o endereço para compartilhar com os jogadores.
5. Em publicações futuras, entre nessa mesma pasta, mantenha a configuração e o bucket e execute npm run deploy depois de atualizar os arquivos.

## 3. Testar antes da sessão

Entre como jogador, crie um personagem em Minhas fichas e aguarde “Salvo na conta”. Abra o endereço em outro navegador ou celular, entre com o mesmo e-mail e confira o nome, os PV e o retrato. Outra conta de jogador deve ver apenas os próprios personagens.

Entre com a conta cujo UID você configurou como GM_USER_ID. Abra Escudo do mestre e confira o personagem do jogador, seus recursos e suas últimas rolagens. O escudo consulta o último registro salvo mesmo quando o jogador fecha o site.

## 4. Atualizar uma versão já publicada

1. Atualize o código pelo Git. Use o mesmo `wrangler.jsonc` e o mesmo bucket da instância existente.
2. Na pasta do projeto, execute `npm ci`, `npm test` e `npm run deploy` quando quiser publicar na Cloudflare.

## 5. Escudo do mestre

- Arena abre em uma aba própria pelo Escudo. O simulador começa com dois combatentes em branco, acompanha o tema do Grimório e guarda os confrontos e o histórico no navegador, por conta do mestre.
- Mesas: use Nova mesa para separar as campanhas. Cada cartão tem um seletor de mesa; marque vários cartões para mover ou apagar de uma vez.
- Abrir e editar: abre a ficha do jogador com uma faixa amarela no topo. As mudanças vão direto para a conta do jogador, que recebe a atualização em alguns segundos. Use Voltar ao escudo para sair.
- Se o jogador mexer na mesma ficha ao mesmo tempo, o escudo carrega a versão mais nova e avisa para refazer a última mudança.
- Apagar: tira a ficha, o retrato e o histórico do armazenamento e da conta do jogador. Fica só um marcador de poucos bytes para a ficha não voltar de um aparelho antigo. Não dá para desfazer.
- O retrato aparece no canto de cada cartão depois que o jogador abre o Grimório atualizado ou edita a ficha.

## Se algo travar

- “npm não é reconhecido” → instale o Node.js LTS e abra um novo cmd.
- Erro de acesso ao R2 → confira se o R2 está ativado na mesma conta escolhida no login do Wrangler. Se você já criou o bucket, pule a etapa de criação.
- Erro ao entrar → confira a Project URL, a chave pública, o e-mail confirmado e a senha. Depois de editar wrangler.jsonc, execute npm run deploy novamente.
- Escudo ausente → confira o UID em Authentication → Users. Ele precisa ser o da conta que abriu a ficha. Salve a configuração, publique outra vez e recarregue.
- Dados antigos → o novo domínio tem armazenamento separado. Este pacote inclui o aplicativo e começa sem os registros do site anterior. A opção de importar dados locais só enxerga registros do próprio domínio.

Documentação dos serviços: https://developers.cloudflare.com/r2/get-started/workers-api/ e https://supabase.com/docs/guides/auth/passwords
