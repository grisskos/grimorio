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

## Checkpoints para retomar

1. **Combate por eventos.** Ativar o Broadcast privado apenas em ambiente de teste. Usar o UID autenticado para autorizar a leitura do próprio canal. O Worker determina os destinatários pelas permissões da campanha e publica um aviso mínimo após a gravação condicional no R2. Na inscrição inicial e na reconexão, reconciliar pelo Worker. Manter a consulta adaptativa quando o canal falhar.
2. **Alterações no Escudo e nas fichas.** Publicar avisos com a revisão dos registros alterados. Consultar apenas os registros afetados com as permissões atuais e recorrer à paginação completa após uma lacuna ou alteração de acesso. Verificar a convergência em duas sessões antes de reduzir o fallback.
3. **Owlbear.** Habilitar em separado. Validar vínculo, expiração e deduplicação do Kokusen em sala de teste, inclusive ao reconectar, trocar de cena ou desvincular um token. Medir o consumo com até oito usuários e uma extensão ativa.

O rascunho local `wip/realtime-privado` (`67da2e6`) contém a proposta de RLS para `realtime.messages`, o formato dos canais e a configuração das variáveis. Consulte com `git show wip/realtime-privado:SINCRONIZACAO.md`. Antes de ativar, valide as políticas com contas diferentes, em um projeto de teste, e mantenha `SUPABASE_REALTIME_SECRET` como segredo exclusivo do Worker. O rascunho ainda precisa de regressões e de recompilação da extensão.
