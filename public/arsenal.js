function renderArsenal(a){
  $('#main').innerHTML='<div class="arsenal-page"><div class="intro arsenal-intro"><div><div class="eyebrow">'+esc(a.name)+
    '</div><h1>Equipamentos</h1></div><div class="intro-right"><a class="btn pagelink" href="#ficha">Ficha de personagem</a>'+pageLinks(a,'equipamentos')+
    '</div></div><div class="arsenal-layout"><aside class="arsenal-sidebar" aria-label="Arsenal em uso e carga">'+wornPanel(a)+loadPanel(a)+
    '</aside><section class="panel pad arsenal-inventory" aria-label="Inventário">'+gearBody(a)+'</section></div></div>';
}
