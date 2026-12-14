const bookThemes={technique:'#E45463',maximum:'#D9B66E',domain:'#E45463',martial:'#CB754C'};
const bookIcons={technique:'bolt',maximum:'orbit',domain:'layers',martial:'swords'};

function bookHero({kind,title,label,actions='',metrics='',body='',record={}}){
  return '<section class="skill-book-hero" data-book-kind="'+kind+'">'+
    '<div class="skill-book-banner"><div class="skill-book-mark">'+icon(bookIcons[kind])+'</div>'+
    '<div class="skill-book-identity"><p class="skill-book-label">'+esc(label)+'</p><h2>'+esc(title)+'</h2></div>'+actions+'</div>'+metrics+body+'</section>';
}

function bookMetrics(values){
  return '<dl class="skill-book-metrics">'+values.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
}

function bookCapacity(label,used,limit){
  return '<div class="skill-book-capacity"><span>'+esc(label)+'</span><strong>'+used+' <small>/ '+limit+'</small></strong>'+
    '<progress max="'+Math.max(1,limit)+'" value="'+Math.min(used,limit)+'" aria-label="'+esc(label)+'" aria-valuetext="'+used+' de '+limit+' utilizados"></progress></div>';
}

function bookDisclosure(label,body,cls=''){
  return '<details class="skill-book-disclosure '+cls+'"><summary><span>'+esc(label)+'</span>'+bookExpandMark()+'</summary>'+body+'</details>';
}

function bookExpandMark(){
  return '<span class="skill-book-expand" aria-hidden="true">'+icon('plus')+icon('minus')+'</span>';
}

function bookProse(label,text,empty=''){
  if(!String(text||'').trim())return empty?'<div class="skill-book-prose"><h3>'+esc(label)+'</h3><p class="sectionhint">'+esc(empty)+'</p></div>':'';
  const content='<p class="skill-book-text">'+esc(text)+'</p>';
  return text.length>700||text.split('\n').length>7?bookDisclosure(label,content,'skill-book-prose'):
    '<div class="skill-book-prose"><h3>'+esc(label)+'</h3>'+content+'</div>';
}
