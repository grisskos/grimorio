# Grimório

Ficha digital para **Feiticeiros & Maldições**, com rolagens, recursos de combate, equipamentos, técnicas, invocações e gerenciamento de campanhas pelo Escudo do mestre. O aplicativo usa Cloudflare Workers, grava fichas no R2 e autentica jogadores pelo Supabase. O Owlbear Rodeo acompanha os PV dos personagens vinculados no mapa.

## Rodar e testar

Com Git e Node.js 24, clone o repositório e instale as dependências.

```sh
git clone https://github.com/grisskos/grimorio.git
cd grimorio
npm ci
npm test
```

Os testes usam dados fictícios e podem rodar sem uma conta Supabase ou Cloudflare. Para abrir a ficha com login, copie `wrangler.example.jsonc` para `wrangler.jsonc`. Preencha os três campos em `vars` com uma conta de teste do Supabase e execute `npm run dev -- --local`. O R2 local do Wrangler guarda as fichas na pasta `.wrangler/`.

O Git ignora `wrangler.jsonc`. Mantenha a configuração particular de cada ambiente e use a chave publicável do Supabase nas variáveis disponibilizadas ao navegador.

## Onde está cada parte

| Pasta | Conteúdo |
| --- | --- |
| [`public/`](public/) | Ficha, páginas do personagem, Escudo do mestre e regras da interface |
| [`public/owlbear/`](public/owlbear/) | Extensão do Owlbear Rodeo e `manifest.json` |
| [`worker/`](worker/) | API, validação, armazenamento e testes |
| [`scripts/`](scripts/) | Build da extensão |
| [`.vscode/tasks.json`](.vscode/tasks.json) | Tarefas para iniciar o servidor, validar o pacote e publicar na Cloudflare |

Use `npm run build:owlbear` após modificar os arquivos-fonte da extensão. `npm run build:owlbear -- --check` confere se os bundles salvos correspondem ao código-fonte. A extensão instalada no Owlbear usa `/owlbear/manifest.json` no endereço HTTPS da instância do Grimório.

- [Configuração e publicação na Cloudflare](LEIA-PRIMEIRO.md)
- [Histórico de mudanças](ESTABILIZACAO.md)
