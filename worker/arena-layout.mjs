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
  <div class="arena-battle">
    <section class="arena-combatants" aria-label="Combatentes">
      <div class="arena-fighters">
        <section class="panel pad arena-fighter" id="A"></section>
        <section class="panel pad arena-fighter" id="B"></section>
      </div>
      <div class="arena-actions">
        <button class="btn small" type="button" id="swap">Trocar lados</button>
        <button class="btn small quiet" type="button" id="reset">Limpar confronto</button>
      </div>
    </section>
    <aside class="arena-controls">
      <section class="panel pad arena-prognosis" aria-labelledby="arena-chances">
        <h2 id="arena-chances">Chances de vitória</h2>
        <div class="arena-odds">
          <div><span id="an" class="arena-side-name"></span><b id="ap">—</b></div>
          <div><span id="bn" class="arena-side-name"></span><b id="bp">—</b></div>
        </div>
        <div class="arena-meter" aria-hidden="true"><i id="bar"></i></div>
        <p id="math" class="sectionhint"></p>
        <div class="arena-actions">
          <button class="add" type="button" id="fight">Simular confronto</button>
          <button class="btn" type="button" id="batch">Simular 1.000 vezes</button>
        </div>
        <p id="batchout" role="status" class="sectionhint"></p>
      </section>
      <section class="panel pad form arena-conditions" aria-labelledby="arena-conditions">
        <h2 id="arena-conditions">Condições</h2>
        <label for="allow">Possibilidade narrativa
          <select id="allow">
            <option value="both">Ambos podem vencer</option>
            <option value="A">A não pode vencer</option>
            <option value="B">B não pode vencer</option>
          </select>
        </label>
        <label for="luck">Intensidade do acaso
          <select id="luck">
            <option value="0">Realista</option>
            <option value="1" selected>Narrativo</option>
            <option value="2">Caótico</option>
          </select>
        </label>
        <label for="context">Contexto do confronto
          <textarea id="context" rows="2" maxlength="2000" placeholder="Cenário, objetivos ou condições da luta"></textarea>
        </label>
        <details class="arena-scale">
          <summary>Escala de poder</summary>
          <dl>
            <div><dt>1 a 90</dt><dd>Potencial comum</dd></div>
            <div><dt>91 a 99</dt><dd>Ápice dos feiticeiros</dd></div>
            <div><dt>100</dt><dd>Limite humano</dd></div>
            <div><dt>101+</dt><dd>Além do limite, cada ponto vale dez.</dd></div>
          </dl>
        </details>
      </section>
    </aside>
  </div>
  <div class="arena-records">
    <section class="panel pad" id="report" aria-labelledby="arena-report">
      <div class="arena-section-head">
        <h2 id="arena-report">Resultado</h2>
        <button class="btn small" type="button" id="export" disabled>Exportar relato</button>
      </div>
      <div id="result" aria-live="polite"><p class="empty">Simule um confronto para gerar seu relato.</p></div>
    </section>
    <section class="panel pad" aria-labelledby="arena-history">
      <div class="arena-section-head">
        <h2 id="arena-history">Histórico</h2>
        <button class="btn small quiet" type="button" id="clear" disabled>Limpar histórico</button>
      </div>
      <div class="arena-history" id="history"></div>
    </section>
  </div>
  <p class="sectionhint arena-footnote">As probabilidades são próprias da Arena. Combatentes e histórico ficam salvos neste navegador pela conta do mestre.</p>
</div>
`;
