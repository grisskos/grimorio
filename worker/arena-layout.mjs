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
  <div class="arena-heading arena-admin">
    <h1>Arena</h1>
    <div class="arena-actions">
      <button class="arena-quiet" type="button" id="swap">Trocar lados</button>
      <button class="arena-quiet" type="button" id="reset">Limpar confronto</button>
    </div>
  </div>
  <section id="match" class="arena-match" aria-label="Confronto">
    <div class="arena-stage" id="stage">
      <section class="arena-fighter" id="A" data-side="A"></section>
      <section class="arena-fighter" id="B" data-side="B"></section>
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
      <div class="arena-run arena-actions">
        <button class="arena-primary" type="button" id="fight">Simular confronto</button>
        <button class="arena-quiet arena-admin" type="button" id="batch">Simular 1.000 vezes</button>
      </div>
      <p id="batchout" role="status" class="arena-hint"></p>
    </div>
  </section>
  <div id="editors" class="arena-admin" hidden><div id="Aeditor" hidden></div><div id="Beditor" hidden></div></div>
  <section class="arena-surface" id="report" aria-labelledby="arena-report">
    <div class="arena-section-head">
      <h2 id="arena-report">Resultado</h2>
      <button class="arena-quiet" type="button" id="export" disabled>Exportar relato</button>
    </div>
    <div id="result" aria-live="polite"><p class="arena-hint">Simule um confronto para gerar seu relato.</p></div>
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
  <section class="arena-surface arena-admin" aria-labelledby="arena-history">
    <div class="arena-section-head">
      <h2 id="arena-history">Histórico</h2>
      <button class="arena-quiet" type="button" id="clear" disabled>Limpar histórico</button>
    </div>
    <div class="arena-history" id="history"></div>
  </section>
</div>
`;
