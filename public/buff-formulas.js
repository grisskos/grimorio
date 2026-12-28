// Gramática compartilhada pela ficha e pela validação do Worker. Sem código executável na entrada.
globalThis.BuffFormula=(()=>{
  const vars=new Set(['NIVEL','BT','PV_MAX','DESLOCAMENTO_BASE',...['FOR','DES','CON','INT','SAB','PRE'].map(k=>'MOD_'+k)]);
  const unary={PISO:Math.floor,TETO:Math.ceil,ARRED:Math.round,ABS:Math.abs};
  const cache=new Map();
  function parse(source){
    if(typeof source!=='string'||!source.trim()||source.length>80)throw Error('Use uma fórmula de até 80 caracteres.');
    if(cache.has(source))return cache.get(source);
    const tokens=source.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[−–]/g,'-')
      .match(/[A-Z_]+|\d+(?:[.,]\d+)?|[^\s]/g)||[];
    let pos=0;
    const peek=()=>tokens[pos];
    const take=s=>peek()===s&&++pos;
    const expect=s=>{if(!take(s))throw Error('Esperado “'+s+'” na fórmula.')};
    function atom(){
      if(take('+'))return atom();
      if(take('-')){const child=atom();return get=>-child(get)}
      if(take('(')){const child=sum();expect(')');return child}
      const word=tokens[pos++];
      if(!word)throw Error('Complete a fórmula.');
      if(/^\d/.test(word)){const n=Number(word.replace(',','.'));return ()=>n}
      if(vars.has(word))return get=>get(word);
      if(Object.hasOwn(unary,word)){
        expect('(');const value=sum();expect(')');return get=>unary[word](value(get));
      }
      if(word==='MIN'||word==='MAX'){
        expect('(');const a=sum();expect(';');const b=sum();expect(')');
        const fn=word==='MIN'?Math.min:Math.max;
        return get=>fn(a(get),b(get));
      }
      throw Error('Termo inválido na fórmula: '+word);
    }
    function product(){
      let value=atom();
      while(peek()==='*'||peek()==='/'){
        const op=tokens[pos++],left=value,right=atom();
        value=get=>{
          const b=right(get);
          if(op==='/'&&b===0)throw Error('Divisão por zero.');
          return op==='*'?left(get)*b:left(get)/b;
        };
      }
      return value;
    }
    function sum(){
      let value=product();
      while(peek()==='+'||peek()==='-'){
        const op=tokens[pos++],left=value,right=product();
        value=get=>op==='+'?left(get)+right(get):left(get)-right(get);
      }
      return value;
    }
    const result=sum();
    if(pos!==tokens.length)throw Error('Confira os operadores e parênteses da fórmula.');
    if(cache.size>=128)cache.delete(cache.keys().next().value);
    cache.set(source,result);
    return result;
  }
  return Object.freeze({
    valid(source){try{parse(source);return true}catch{return false}},
    evaluate(source,get){
      const n=parse(source)(get);
      if(!Number.isFinite(n))throw Error('Resultado inválido na fórmula.');
      return n;
    }
  });
})();
