export const notebookId=value=>typeof value==='string'&&/^[a-z0-9-]{1,64}$/i.test(value);
export const notebookLabel=(value,max)=>typeof value==='string'&&!/[\x00-\x1f\x7f]/.test(value)&&value.trim().length<=max?value.trim():'';
export const notebookText=(value,max)=>typeof value==='string'&&value.length<=max;
export const defaultCategories=['Geral','Combate','Personagem','Sessão','Missões','Investigação','NPCs','Inimigos','Técnicas','Lore','Pessoal']
  .map((name,i)=>({id:'default-'+i,name}));
export function validNotebook(value){
  if(!value||!Array.isArray(value.notes)||value.notes.length>160||!Array.isArray(value.categories)||value.categories.length>50)return false;
  const categoryIds=new Set(defaultCategories.map(c=>c.id)),ids=new Set();
  for(const category of value.categories){
    if(!notebookId(category?.id)||categoryIds.has(category.id)||!notebookLabel(category.name,72))return false;
    categoryIds.add(category.id);
  }
  for(const note of value.notes){
    if(!notebookId(note?.id)||ids.has(note.id)||!notebookLabel(note.title,120)||!notebookText(note.content,4000000)||!categoryIds.has(note.category)||
      !notebookId(note.revision)||!notebookText(note.author,120)||!notebookText(note.updatedBy,120)||!Number.isSafeInteger(note.createdAt)||!Number.isSafeInteger(note.updatedAt)||
      note.createdAt<0||note.updatedAt<note.createdAt||note.scope!=='personal'||typeof note.pinned!=='boolean'||typeof note.archived!=='boolean')return false;
    ids.add(note.id);
  }
  return true;
}
