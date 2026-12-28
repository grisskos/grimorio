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

## Buffs por fórmula e segundo uniforme

Em **Buffs → Criar buff**, selecione o efeito e digite o valor ou a fórmula. Para Guarda das Sombras, use **Redução de dano** com `NIVEL` e ligue o buff enquanto a condição estiver valendo. A prévia mostra o bônus atual. A ficha recalcula o valor ao mudar o nível, o treinamento ou os atributos. Recursos temporários são concedidos apenas na ativação.

| Fórmula | Efeito |
| --- | --- |
| `BT * 1,5` | Deslocamento em metros igual a uma vez e meia o treinamento |
| `MIN(NIVEL; 10)` | Bônus por nível limitado a 10 |
| `TETO(NIVEL / 2)` | Metade do nível arredondada para cima |
| `MOD_CON + BT` | Modificador de Constituição mais treinamento |
| `PISO(PV_MAX / 10)` | Um décimo dos PV máximos arredondado para baixo |

A ficha aceita as seis abreviações de atributo com o prefixo `MOD_`, além de `DESLOCAMENTO_BASE` (9 m). Aceita também `MAX`, `ABS`, `ARRED`, parênteses e as quatro operações básicas. Separe os argumentos com ponto e vírgula. Os bônus inteiros arredondam para baixo por padrão. Deslocamento aceita duas casas decimais, inclusive valores negativos. Para combinar dados e fórmula em um buff de dano, adicione dois efeitos.

O interpretador em `public/buff-formulas.js` é compartilhado com a validação do Worker. A ficha salva a expressão, limitada a 80 caracteres. Atributos e PV usados na fórmula incluem ajustes fixos e excluem outros bônus por fórmula para evitar ciclos. Se uma expressão ficar inválida durante o jogo, por exemplo por divisão por zero, a ficha ignora aquele efeito até o cálculo voltar a ser válido.

Em **Equipamentos → Arsenal em uso → Segundo uniforme**, ative a exceção e escolha quais benefícios da segunda peça serão somados. O vínculo com uma habilidade é opcional. Enquanto faltar a habilidade vinculada, os efeitos da segunda peça ficam suspensos. A carga continua seguindo o inventário. As penalidades de Destreza das peças em uso se somam. Com duas peças, é possível escolher qual será a secundária. Desativar a exceção desequipa a secundária e conserva o item.
