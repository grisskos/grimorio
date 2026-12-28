import {readMesas} from './mesas.mjs';
import {notebookId as validId,notebookLabel as cleanLabel,notebookText as text,defaultCategories} from './notebook-schema.mjs';
const modes=['collaborate','own','read'];
const failure=(message,status)=>[{error:message},status];
const scopes=['party','announcements'];
function rights(book,note,actor,master){
  if(master)return {edit:true,remove:true};
  if(note.scope==='announcements'||note.locked||book.mode==='read')return {edit:false,remove:false};
  const mine=note.owner===actor;
  return {edit:book.mode==='collaborate'||mine,remove:mine};
}
function response(book,revision,actor,master){
  return [{revision,mode:book.mode,categories:book.categories,notes:book.notes.map(note=>{
    const {owner,...visible}=note;return {...visible,...rights(book,note,actor,master),mine:owner===actor};
  })}];
}
function changeNotebook(book,input,actor,name,master){
  if(input?.op==='settings'){
    if(!master)return failure('Apenas o mestre administra o caderno.',403);
    if(!modes.includes(input.mode))return failure('Permissão inválida.',400);
    if(book.mode===input.mode)return 'unchanged';
    book.mode=input.mode;return null;
  }
  if(input?.op==='category'){
    if(!master)return failure('Apenas o mestre administra as categorias da mesa.',403);
    if(!validId(input.id)||defaultCategories.some(c=>c.id===input.id))return failure('Categoria inválida.',400);
    const existing=book.categories.find(c=>c.id===input.id);
    if(input.remove){
      if(!existing)return 'unchanged';
      book.categories=book.categories.filter(c=>c!==existing);
      for(const note of book.notes)if(note.category===input.id)Object.assign(note,{category:'default-0',revision:crypto.randomUUID(),updatedAt:Date.now(),updatedBy:name});
    }else{
      const label=cleanLabel(input.name,72);
      if(!label||!existing&&book.categories.length>=50)return failure('Nome ou limite de categorias inválido.',400);
      if(existing?.name===label)return 'unchanged';
      if(existing)existing.name=label;else book.categories.push({id:input.id,name:label});
    }
    return null;
  }
  if(!['save','delete'].includes(input?.op)||!validId(input.id))return failure('Operação inválida.',400);
  const note=book.notes.find(n=>n.id===input.id);
  if(note){
    const permission=rights(book,note,actor,master);
    if(!(input.op==='delete'?permission.remove:permission.edit))return failure('Você não tem permissão para alterar esta anotação.',403);
    if(note.revision!==input.revision){
      const retry=input.op==='save'&&note.owner===actor&&input.scope===note.scope&&
        cleanLabel(input.title,120)===note.title&&input.content===note.content&&input.category===note.category&&
        (input.pinned===true)===note.pinned&&(input.archived===true)===note.archived&&(!master||(input.locked===true)===note.locked);
      if(retry)return 'unchanged';
      return failure('A anotação foi alterada. Confira a versão atual.',409);
    }
  }else{
    if(input.op==='delete')return failure('Anotação indisponível.',404);
    if(input.revision!==null)return failure('A anotação foi removida.',409);
    if(!master&&(book.mode==='read'||input.scope!=='party'))return failure('Você não pode publicar neste espaço.',403);
    if(book.notes.length>=160)return failure('Limite de anotações da mesa atingido.',400);
  }
  if(input.op==='delete'){book.notes=book.notes.filter(n=>n!==note);return null}
  const title=cleanLabel(input.title,120),scope=note?.scope||input.scope;
  if(!title||!text(input.content,24000)||!scopes.includes(scope)||!validId(input.category)||
    ![...defaultCategories,...book.categories].some(c=>c.id===input.category))return failure('Confira o título, conteúdo e categoria.',400);
  const canManage=master||!note||note.owner===actor,now=Date.now();
  const fields={title,content:input.content,category:input.category,revision:crypto.randomUUID(),updatedAt:now,updatedBy:name,
    pinned:canManage?input.pinned===true:note.pinned,archived:canManage?input.archived===true:note.archived,locked:master?input.locked===true:note?.locked===true};
  if(note&&['title','content','category','pinned','archived','locked'].every(key=>note[key]===fields[key]))return 'unchanged';
  if(note)Object.assign(note,fields);else book.notes.push({id:input.id,owner:actor,author:name,createdAt:now,scope,...fields});
  return null;
}
export async function tableNotebook(bucket,{table,sheet,prefix,actor,master},input){
  if(!validId(table)||!master&&!validId(sheet))return failure('Mesa ou ficha inválida.',400);
  const key='mestre/cadernos/'+table+'.json';
  for(let attempt=0;attempt<4;attempt++){
    const mesas=await readMesas(bucket);
    if(!master&&mesas.assign[prefix+sheet]!==table)return failure('A ficha não pertence a esta mesa.',403);
    if(!mesas.tables.some(t=>t.id===table))return failure('Mesa indisponível.',404);
    let author='Mestre';
    if(!master){
      const row=await (input===undefined?bucket.head(prefix+sheet):bucket.get(prefix+sheet));
      if(!row||row.customMetadata?.removed==='1')return failure('Ficha indisponível.',404);
      if(input!==undefined){const data=await row.json();if(data.removed)return failure('Ficha indisponível.',404);author=cleanLabel(data.sheet?.name??data.name,120)||'Jogador';}
    }
    const row=await bucket.get(key),book=row?await row.json():{mode:'collaborate',categories:[],notes:[]};
    if(input===undefined)return response(book,row?.etag??null,actor,master);
    if(['settings','category'].includes(input?.op)&&(row?.etag??null)!==input.revision)return failure('O caderno mudou. Atualize e tente novamente.',409);
    const error=changeNotebook(book,input,actor,author,master);
    if(error==='unchanged')return response(book,row?.etag??null,actor,master);
    if(error)return error;
    const body=JSON.stringify(book);
    if(new TextEncoder().encode(body).length>1500000)return failure('O caderno atingiu o limite de armazenamento.',413);
    const saved=await bucket.put(key,body,{onlyIf:row?{etagMatches:row.etag}:{etagDoesNotMatch:'*'}});
    if(saved)return response(book,saved.etag,actor,master);
  }
  return failure('Alterações simultâneas. Atualize e tente novamente.',409);
}
