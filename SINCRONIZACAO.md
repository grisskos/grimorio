# Sincronização do Grimório

O R2 continua sendo a fonte das fichas, mesas e combates. O checkpoint anterior às mudanças é `checkpoint-antes-realtime-2026-12-07` (`afaffa9`).

## Etapa 1 · Consultas adaptativas

- O combate é consultado a cada 12 s em repouso e a cada 1,5 s durante a coleta de iniciativa ou o combate. A primeira solicitação de iniciativa pode levar até 12 s para aparecer numa ficha já aberta, além da latência da rede.
- O índice pessoal passa de 20 s para 30 s em repouso e mantém 20 s durante o combate. O Worker só recebe uma leitura da ficha quando a revisão do índice mudou ou a ficha é nova. O Escudo usa sua própria lista e suspende esse índice pessoal enquanto estiver aberto.
- O Escudo consulta a lista a cada 15 s em repouso e a cada 6 s quando acompanha um combate na mesa selecionada. Cada ciclo ainda percorre as páginas da lista. O botão **Atualizar** mantém a consulta manual.
- As leituras periódicas são suspensas com a aba oculta ou o navegador offline. A volta à aba ou à rede tenta conciliar de novo, com pelo menos 1 s entre consultas. Chamadas GET simultâneas equivalentes compartilham uma requisição na mesma aba, isolada por conta. As leituras após uma gravação seguem consultando o estado atual.
- O Owlbear mantém a sincronização existente. Os testes locais exercitam o Kokusen recebido pela ponte do SDK, sua exibição no token vinculado e a remoção após 1 s.

### Requisições ao Worker

Simulação de 45 s após a carga inicial, com uma página de resultados, rede sem latência e uma aba visível. A contagem soma as leituras de combate, índice e lista do mestre, conforme a tela. Escritas e requisições independentes da extensão ficam fora dessa conta.

| Cenário | Antes | Etapa 1 |
| --- | ---: | ---: |
| Ficha vinculada em repouso | 10 | 4 |
| Ficha em iniciativa ou combate por 45 s | 32 | 32 |
| Ficha com combate encerrado aos 30 s | 24 | 22 |
| Ficha sem mesa | 2 | 1 |
| Escudo em repouso, com mesa selecionada | 17 | 6 |
| Escudo em combate, com mesa selecionada | 39 | 37 |

Use `npm test` para testar a cadência, a retomada, a deduplicação, a separação por conta e as regressões de fichas, permissões, revisões e Owlbear. Nesta etapa, o consumo adicional no Supabase Realtime é de 0 mensagens e 0 conexões.

## Etapa 2 · Iniciativa e turnos por eventos

O Worker publica um lote de avisos privados depois que o R2 confirma a revisão de uma mudança de combate. Cada conta recebe apenas os identificadores relevantes e a revisão. A ficha e o Escudo usam as rotas HTTPS autorizadas para ler o estado, no máximo uma vez por ciclo local de 750 ms para avisos acumulados. Em uma reconexão, o cliente volta a consultar o R2 pelo Worker.

Com o canal saudável, há uma verificação de segurança a cada 30 s em combate e a cada 60 s em repouso. Com o canal indisponível ou desabilitado, voltam os intervalos da etapa 1. Uma aba em segundo plano, offline ou sem combate de mesa para acompanhar fecha o canal. A lista do Escudo e o índice da conta mantêm os intervalos da etapa 1. O Owlbear mantém seus próprios vínculos e a integração de Kokusen.

| Leituras em 45 s | Etapa 1 | Etapa 2 |
| --- | ---: | ---: |
| Ficha de mesa em repouso | 4 | 2 |
| Ficha em combate, entre ações | 32 | 4 |
| Escudo em repouso, com mesa selecionada | 6 | 4 |
| Escudo em combate, entre ações | 37 | 9 |

Medição local com canal simulado e uma reconciliação ao inscrever. Cada mudança externa vista na tela pode gerar uma leitura adicional. Um lote por gravação confirmada é enviado do Worker para o Supabase. Com oito contas em oito abas visíveis, são até oito conexões e, por mudança que afeta as oito contas, até 16 mensagens contabilizadas entre envios e entregas. Cem mudanças desse tipo gerariam até 1.600 mensagens. Os limites publicados do plano Free são 2 milhões de mensagens por mês e 200 conexões simultâneas. [Mensagens do Supabase Realtime](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages) · [Limites do Supabase Realtime](https://supabase.com/docs/guides/realtime/limits)

### Habilitação em um ambiente de teste

1. Use um projeto Supabase e contas fictícias. Configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` e `GM_USER_ID` conforme o [guia de instalação](LEIA-PRIMEIRO.md). Use UID real das contas do projeto de teste.
2. Aplique as políticas abaixo no projeto de teste. Em um projeto dedicado, desative **Allow public access** no Realtime. Cada sessão pode receber Broadcast no tópico `grimorio-v1:user:<UID>` da própria conta. Apenas o Worker publica nesses tópicos.
3. Defina `REALTIME_ENABLED="true"` e configure `SUPABASE_REALTIME_SECRET` como segredo de servidor do ambiente de teste. Em desenvolvimento, use `.dev.vars` fora do Git. Em um Worker de teste remoto, use um segredo do Wrangler. A configuração pública expõe somente a chave pública normal e um indicador de ativação.
4. Abra duas contas de teste e tente inscrever a segunda no canal da primeira. Confira convite, iniciativa, troca de turno, encerramento e recuperação depois de cortar a conexão. Rode também `npm test`. Sem o sinalizador ou sem o segredo, o Worker mantém as consultas da etapa 1.

```sql
create policy grimorio_own_broadcast on realtime.messages
  for select to authenticated
  using (
    extension = 'broadcast'
    and (select realtime.topic()) = 'grimorio-v1:user:' || (select auth.uid())::text
  );

create policy grimorio_restrict_reads on realtime.messages as restrictive
  for select to anon, authenticated
  using (
    coalesce((select realtime.topic()), '') not like 'grimorio-v1:user:%'
    or (
      extension = 'broadcast'
      and (select realtime.topic()) = 'grimorio-v1:user:' || (select auth.uid())::text
    )
  );

create policy grimorio_restrict_writes on realtime.messages as restrictive
  for insert to anon, authenticated
  with check (coalesce((select realtime.topic()), '') not like 'grimorio-v1:user:%');
```

[Autorização do Supabase Realtime](https://supabase.com/docs/guides/realtime/authorization) · [API de Broadcast](https://supabase.com/docs/guides/realtime/broadcast)

## Etapa 3 · Fichas e Escudo atualizados por revisão

Com `REALTIME_ENABLED` e `REALTIME_SHEETS_ENABLED="true"`, gravações confirmadas avisam o titular e o mestre. A ficha busca apenas os registros sinalizados pela revisão. O Escudo consulta até 16 resumos afetados por chamada autenticada e busca as mesas quando suas alterações são sinalizadas. A reconciliação paginada ocorre na inscrição, na reconexão e a cada 75 s de canal saudável. Quando o canal cai, voltam os intervalos das etapas anteriores.

| Leituras periódicas de lista em 45 s após inscrever | Etapa 2 | Etapa 3 |
| --- | ---: | ---: |
| Índice da ficha em repouso / combate | 1 / 2 | 0 / 0 |
| Lista do Escudo em repouso / combate | 3 / 7 | 0 / 0 |

Uma edição foi simulada em duas sessões isoladas. O titular fez uma consulta por ID, o mestre fez uma consulta pontual de resumo e a revisão da segunda ficha ficou intacta. Uma alteração de ficha entre duas contas gera até cinco mensagens de Broadcast quando o mestre também tem a extensão inscrita.

## Etapa 4 · Owlbear por vínculo

Use `REALTIME_OWLBEAR_ENABLED="true"` junto dos sinalizadores anteriores para habilitar o canal privado na extensão do mestre. A extensão ignora avisos de fichas sem vínculo na cena e gravações que não mudaram as métricas ou os efeitos. Alterações relevantes solicitam só as chaves afetadas. A checagem periódica com vínculos passa de 1,4 s para 4 s enquanto o canal está conectado. Se a inscrição cair, a extensão volta ao intervalo de 1,4 s. A primeira inscrição e a reconexão solicitam uma leitura completa dos vínculos.

Com um lote de vínculos estáveis e sem eventos, os intervalos correspondem a até 32 ciclos antigos ou 11 com canal saudável por janela de 45 s, após a reconciliação. São até nove conexões com oito abas e uma extensão. O teste local confirma o efeito de Kokusen durante 1 s, somente no token visível correspondente, e a remoção ao trocar de cena. Recompile com `npm run build:owlbear` e confira a reprodução com `npm run build:owlbear -- --check`.

## Validação no Supabase de teste

As medições de consumo foram feitas localmente com serviços simulados. No projeto Supabase de teste, a validação com duas contas temporárias confirmou as três políticas de RLS e as inscrições privadas. A assinatura do canal da outra conta foi recusada. Os avisos do Worker chegaram por Broadcast real para o jogador e o mestre após as gravações no armazenamento simulado. O teste cobriu edição de ficha, restrição do resumo ao mestre, convite, iniciativa, reconexão, mudança de rodada e encerramento.

A rota do Owlbear devolveu o efeito Kokusen da ficha vinculada no mesmo teste com Supabase hospedado. Os testes locais da extensão confirmaram a exibição apenas no token vinculado e a remoção após 1 s.

Na sala real, a extensão hospedada estava ativa. O Owlbear aceitou o endereço do manifesto da prévia local, mas manteve a extensão desabilitada e não carregou sua página de fundo. A animação da versão de teste ainda precisa ser confirmada numa sala real. As entradas identificadas pelo endereço da prévia e a cena vazia criadas para o teste foram removidas.

## Rolagens da mesa e Escudo do mestre

Na ficha vinculada a uma campanha, o painel **Rolagens da mesa** mostra os 40 resultados compartilhados mais recentes, com personagem, teste, fórmula e total. As novas rolagens entram automaticamente. O histórico pessoal de cada ficha continua disponível. O Escudo abre em `/mestre/` e verifica a conta no servidor antes de carregar as mesas. Os ataques do mestre ficam no navegador, separados por conta. As rolagens do mestre começam privadas e podem ser compartilhadas na mesa selecionada.

O R2 guarda o histórico por mesa. O Worker verifica a associação da ficha à mesa antes de ler ou incluir resultados, e publica o aviso de revisão pelo canal privado existente após a gravação. Cada rolagem compartilhada acrescenta um envio ao Worker. O painel fechado ou em uma aba inativa não consulta o histórico. Com o Realtime ativo, o painel aberto consulta nas mudanças e verifica o histórico a cada 90 s. No fallback, verifica a cada 25 s em repouso e a cada 6 s em combate. O histórico compartilhado não exige outro canal nem uma política nova no Supabase.
