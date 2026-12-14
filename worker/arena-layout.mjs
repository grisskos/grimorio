export const arenaLayout = String.raw`
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-@@HASH@@'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src data: blob:; base-uri 'none'; form-action 'none'">
  <title>Simulador de confrontos · Grimório</title>
  <link rel="stylesheet" href="/style.css">
  <link rel="stylesheet" href="/arena.css">
</head>
<body class="arena-workspace">
<div class="arena-board" id="board" hidden>
  <button class="arena-quiet arena-leave-presentation" type="button" id="leave-presentation" hidden>Sair da apresentação</button>
  <div class="arena-heading arena-admin">
    <h1>Arena</h1>
    <div class="arena-actions">
      <button class="arena-quiet" type="button" id="swap">Trocar lados</button>
      <button class="arena-quiet" type="button" id="reset">Limpar confronto</button>
      <button class="arena-quiet" type="button" id="presentation">Modo apresentação</button>
    </div>
  </div>
  <section id="match" class="arena-match" aria-label="Confronto">
    <div class="arena-stage" id="stage">
      <div class="arena-team-pane" data-side="A">
        <section class="arena-fighter" id="A" data-side="A"></section>
        <div class="arena-roster-panel">
          <div class="arena-roster" id="Aroster" hidden></div>
          <div class="arena-actions arena-admin"><button class="arena-quiet" type="button" id="Aadd">Adicionar em A</button></div>
          <details class="arena-disclosure arena-roster-details arena-admin">
            <summary><span>Detalhes do poder <small id="Aledger-label"></small></span><span class="arena-plus" aria-hidden="true"></span></summary>
            <div id="Aledger"></div>
          </details>
          <details class="arena-disclosure arena-roster-details arena-admin" id="Ateam-settings" hidden>
            <summary><span>Coordenação da equipe A</span><span class="arena-plus" aria-hidden="true"></span></summary>
            <div class="arena-team-controls" id="Ateam-controls"></div>
          </details>
        </div>
      </div>
      <div class="arena-team-pane" data-side="B">
        <section class="arena-fighter" id="B" data-side="B"></section>
        <div class="arena-roster-panel">
          <div class="arena-roster" id="Broster" hidden></div>
          <div class="arena-actions arena-admin"><button class="arena-quiet" type="button" id="Badd">Adicionar em B</button></div>
          <details class="arena-disclosure arena-roster-details arena-admin">
            <summary><span>Detalhes do poder <small id="Bledger-label"></small></span><span class="arena-plus" aria-hidden="true"></span></summary>
            <div id="Bledger"></div>
          </details>
          <details class="arena-disclosure arena-roster-details arena-admin" id="Bteam-settings" hidden>
            <summary><span>Coordenação da equipe B</span><span class="arena-plus" aria-hidden="true"></span></summary>
            <div class="arena-team-controls" id="Bteam-controls"></div>
          </details>
        </div>
      </div>
      <span class="arena-vs" aria-hidden="true">VS</span>
    </div>
    <div class="arena-prognosis">
      <div class="arena-odds" aria-label="Chances de vitória">
        <div data-side="A"><span class="arena-side-name" id="an"></span><b id="ap">—</b></div>
        <div data-side="B"><span class="arena-side-name" id="bn"></span><b id="bp">—</b></div>
      </div>
      <div class="arena-meter" aria-hidden="true"><i id="bar"></i></div>
      <div class="arena-analysis arena-admin">
        <p id="favorite" class="arena-favorite"></p><p id="math" class="arena-hint"></p>
      </div>
      <p id="narrative-impact" class="arena-hint arena-admin" role="status"></p>
      <div class="arena-run arena-actions">
        <button class="arena-primary" type="button" id="fight">Simular confronto</button>
        <button class="arena-quiet" type="button" id="skip" hidden>Pular animação</button>
        <button class="arena-quiet arena-admin" type="button" id="batch">Simular 1.000 vezes</button>
        <button class="arena-quiet arena-admin" type="button" id="last-result" hidden>Ver último resultado</button>
      </div>
      <p id="batchout" role="status" class="sr-only"></p>
    </div>
    <section class="arena-surface arena-batch arena-admin" id="batch-report" aria-labelledby="batch-heading" hidden>
      <h2 id="batch-heading">1.000 confrontos simulados</h2>
      <div id="batch-chart" class="arena-batch-chart"></div>
    </section>
  </section>
  <div id="editors" class="arena-admin" hidden><div id="Aeditor" hidden></div><div id="Beditor" hidden></div></div>
  <section class="arena-victory" id="report" aria-labelledby="arena-report" hidden>
    <div class="arena-victory-stage">
      <div class="arena-victory-art"><span id="victory-seal" class="arena-placeholder"></span><img id="victory-image" alt="" hidden></div>
      <div class="arena-victory-info">
        <span id="victory-effects" class="arena-victory-effects" aria-hidden="true"></span>
        <p id="victory-class" class="arena-victory-class"></p>
        <h2 id="arena-report" tabindex="-1"></h2>
        <p id="victory-title" class="arena-victory-title" hidden></p>
        <div id="victory-feats" class="arena-victory-feats"></div>
        <dl class="arena-victory-values">
          <div id="winner-power" hidden><dt>Poder do vencedor</dt><dd></dd></div>
          <div id="loser-power" hidden><dt>Poder do adversário</dt><dd></dd></div>
          <div><dt>Chance inicial</dt><dd id="victory-chance"></dd></div>
        </dl>
      </div>
    </div>
    <div class="arena-victory-body">
      <div id="victory-breakdown" hidden></div>
      <h3>Relato do confronto</h3><ol class="arena-beats" id="result"></ol>
      <div class="arena-actions">
        <button class="arena-primary" type="button" id="rematch">Revanche</button>
        <button class="arena-quiet arena-admin" type="button" id="export" disabled>Exportar relato</button>
        <button class="arena-quiet" type="button" id="back">Voltar à configuração</button>
      </div>
    </div>
  </section>
  <details class="arena-surface arena-disclosure arena-admin" id="conditions">
    <summary><span>Condições do confronto<small id="condition-preview"></small></span><span class="arena-plus" aria-hidden="true"></span></summary>
    <div class="arena-fields">
      <label for="allow">Possibilidade narrativa
        <select id="allow">
          <option value="both">Ambos podem vencer</option>
          <option value="A">A não pode vencer</option>
          <option value="B">B não pode vencer</option>
        </select>
      </label>
      <label for="luck">Intensidade do acaso
        <select id="luck">
          <option value="0">Realista</option><option value="1" selected>Narrativo</option><option value="2">Caótico</option>
        </select>
      </label>
      <label class="arena-wide" for="context">Contexto do confronto
        <textarea id="context" rows="2" maxlength="2000" placeholder="Cenário, objetivos ou condições da luta"></textarea>
      </label>
    </div>
    <label class="arena-motion"><input type="checkbox" id="animate" checked> Animação do confronto</label>
    <details class="arena-scale arena-disclosure">
      <summary><span>Escala de poder</span><span class="arena-plus" aria-hidden="true"></span></summary>
      <dl>
        <div><dt>1 a 90</dt><dd>Potencial comum</dd></div>
        <div><dt>91 a 99</dt><dd>Ápice dos feiticeiros</dd></div>
        <div><dt>100</dt><dd>Limite humano</dd></div>
        <div><dt>101+</dt><dd>Além do limite, cada ponto vale dez.</dd></div>
      </dl>
    </details>
  </details>
  <details class="arena-surface arena-disclosure arena-admin" id="arena-narrative">
    <summary><span>Influência narrativa</span><span class="arena-plus" aria-hidden="true"></span></summary>
    <p class="arena-hint">O piso só eleva a chance natural do azarão quando os dois lados podem vencer. Os fatores abaixo entram no relato.</p>
    <div id="arena-narrative-editor"></div>
  </details>
  <details class="arena-surface arena-disclosure arena-admin" id="arena-balance">
    <summary><span>Balanceamento</span><span class="arena-plus" aria-hidden="true"></span></summary>
    <div class="arena-actions arena-editor-actions">
      <button class="arena-quiet" type="button" id="arena-balance-reset">Restaurar padrões</button>
      <button class="arena-quiet" type="button" id="arena-data-export">Exportar dados da Arena</button>
    </div>
    <div id="arena-balance-editor"></div>
  </details>
  <details class="arena-surface arena-disclosure arena-admin" id="catalog">
    <summary><span>Catálogo de combatentes</span><span class="arena-plus" aria-hidden="true"></span></summary>
    <div class="arena-catalog-tools">
      <div class="arena-actions">
        <button class="arena-quiet" type="button" id="catalog-new">Cadastrar combatente</button>
        <button class="arena-quiet" type="button" id="catalog-export">Exportar catálogo</button>
        <button class="arena-quiet" type="button" id="catalog-import">Importar catálogo</button>
        <input type="file" accept=".json,application/json" id="catalog-import-file" hidden>
      </div>
      <div class="arena-fields arena-catalog-filters">
        <label for="catalog-search">Buscar por nome<input id="catalog-search" type="search" autocomplete="off"></label>
        <label for="catalog-campaign">Campanha<select id="catalog-campaign"><option value="">Todas</option></select></label>
        <label for="catalog-sort">Ordenação<select id="catalog-sort">
          <option value="power-desc">Maior poder</option><option value="power-asc">Menor poder</option><option value="name">Nome</option>
        </select></label>
        <label class="arena-filter-check"><input id="catalog-favorites" type="checkbox"> Somente favoritos</label>
      </div>
    </div>
    <p class="arena-hint" id="catalog-status" role="status"></p>
    <p class="arena-hint" id="catalog-destination" role="status"></p>
    <div id="catalog-editor" hidden></div>
    <div class="arena-catalog-grid" id="catalog-list"></div>
  </details>
  <section class="arena-surface arena-admin" aria-labelledby="arena-history">
    <div class="arena-section-head">
      <h2 id="arena-history">Histórico</h2>
      <button class="arena-quiet" type="button" id="clear" disabled>Limpar histórico</button>
    </div>
    <p id="history-status" class="arena-hint" role="status"></p>
    <div class="arena-history" id="history"></div>
  </section>
</div>
`;
