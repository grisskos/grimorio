const artifactSubcategories=['Canalizador','Relíquia','Barreira','Ritual','Selamento','Purificação','Amplificação'];
const artifactInfoFields=[['activation','Tempo de ativação',180],['duration','Duração',180],['conditions','Condições de utilização',1600],
  ['limits','Limites de utilização',1000],['consequences','Consequências',2000],['supernatural','Propriedades sobrenaturais',6000]];

function artifactFields(a,x){
  const data=x.artifact||{};
  return '<fieldset><legend>Identificação do artefato</legend><div class="fgrid">'+field('Nome','name',x.name||'','text','required maxlength="100"')+
    field('Subcategoria opcional','artifactSubcategory',data.subcategory||'','text','maxlength="90" list="artifact-subcategories"')+gradeField(x)+'</div>'+
    '<datalist id="artifact-subcategories">'+artifactSubcategories.map(name=>'<option value="'+esc(name)+'"></option>').join('')+'</datalist></fieldset>'+
    bookDisclosure('Propriedades e uso','<div class="form topgap">'+artifactInfoFields.map(([key,label,max])=>max>180?
      '<label>'+label+'<textarea name="artifact_'+key+'" maxlength="'+max+'" rows="3">'+esc(data[key])+'</textarea></label>':
      field(label,'artifact_'+key,data[key]||'','text','maxlength="'+max+'"')).join('')+'</div>')+commonBottom(x,1);
}

function artifactFromForm(draft){
  const art={},subcategory=String(draft.artifactSubcategory||'').trim().slice(0,90);
  if(subcategory)art.subcategory=subcategory;
  for(const [key,,max] of artifactInfoFields){const value=String(draft['artifact_'+key]||'').trim().slice(0,max);if(value)art[key]=value}
  return art;
}

function artifactDetails(x){
  const data=x.artifact||{};
  return bookFacts([['Subcategoria',data.subcategory],...artifactInfoFields.filter(([,,max])=>max<=180).map(([key,label])=>[label,data[key]])])+
    (x.description?'<p class="skill-book-text">'+esc(x.description)+'</p>':'')+
    artifactInfoFields.filter(([key,,max])=>max>180&&data[key]).map(([key,label])=>'<section class="arsenal-prose"><h4>'+label+'</h4><p>'+esc(data[key])+'</p></section>').join('');
}
