import {OBR,buildPath,buildText,partKey,valuesKey} from './core.js';

function roundedCommands(width,height){
  const r=Math.min(width,height)/2,k=r*.552285;
  return [[0,r,0],[1,width-r,0],[4,width-r+k,0,width,r-k,width,r],
    [1,width,height-r],[4,width,height-r+k,width-r+k,height,width-r,height],
    [1,r,height],[4,r-k,height,0,height-r+k,0,height-r],[1,0,r],[4,0,r-k,r-k,0,r,0],[5]];
}

const rounded=(width,height,color,opacity)=>buildPath().commands(roundedCommands(width,height)).fillColor(color).fillOpacity(opacity).strokeWidth(0);
const label=(text,width,height,fontSize)=>buildText().plainText(text).textType('PLAIN').width(width).height(height)
  .fontSize(fontSize).fontWeight(600).textAlign('CENTER').textAlignVertical('MIDDLE').lineHeight(1).fillColor('#ffffff');

function clip(points,boundary,side){
  const result=[];
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const da=side*(a[0]+a[1]-boundary),db=side*(b[0]+b[1]-boundary);
    if(da>=0)result.push(a);
    if((da>=0)!==(db>=0)){
      const t=da/(da-db);
      result.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
    }
  }
  return result;
}

function stripedSegment(width,height){
  const r=Math.min(width,height)/2,outline=[];
  for(const [cx,cy,start] of [[width-r,r,-90],[width-r,height-r,0],[r,height-r,90],[r,r,180]]){
    for(let step=0;step<=8;step++){
      const angle=(start+step*90/8)*Math.PI/180;
      outline.push([cx+r*Math.cos(angle),cy+r*Math.sin(angle)]);
    }
  }
  const commands=[],pitch=height*.85;
  for(let start=0;start<width+height;start+=pitch){
    const stripe=clip(clip(outline,start,1),start+pitch*.42,-1);
    if(stripe.length<3)continue;
    stripe.forEach(([x,y],index)=>commands.push([index===0?0:1,x,y]));
    commands.push([5]);
  }
  return buildPath().commands(commands).fillColor('#a97724').fillOpacity(1).strokeWidth(0);
}

export async function paintBars(token,sheet,existing){
  const pv=sheet?.pv,temp=pv?.temp||0,ca=Number.isFinite(sheet?.ca)?String(sheet.ca):'–';
  const values=JSON.stringify([pv?.value,pv?.max,temp,ca]);
  const hasTemp=temp>0&&pv?.max>0;
  const names=['fundo','vida',...(hasTemp?['temporarios','listras']:[]),'defesa','pv','ca'];
  if(existing.length===names.length&&names.every((part,index)=>existing.some(item=>
    item.metadata[partKey]===part&&item.metadata[valuesKey]===values&&
    item.visible===token.visible&&item.zIndex===token.zIndex+index+1)))return;

  const bounds=await OBR.scene.items.getItemBounds([token.id]);
  const width=bounds.width;
  if(!(width>0))return;
  const height=width*.098,badge=width*.145,left=bounds.center.x-width/2,top=bounds.max.y-height*.8;
  const badgeX=left+width-badge,badgeY=top-badge-height*.1;
  const ratio=pv?.max>0?Math.min(1,Math.max(0,pv.value/pv.max)):0;
  const pvText=pv?pv.value+'/'+pv.max+(temp?' +'+temp:''):'PV —';
  const shapes=[
    [rounded(width,height,'#54545b',.9),left,top,'Fundo dos PV'],
    [rounded(Math.max(width*ratio,.001),height,'#c43e41',ratio ? .96 : 0),left,top,'PV restantes']
  ];
  if(hasTemp){
    const tempWidth=width*Math.min(1,temp/pv.max),x=left+Math.min(width*ratio,width-tempWidth);
    shapes.push([rounded(tempWidth,height,'#edbd54',1),x,top,'PV temporários'],
      [stripedSegment(tempWidth,height),x,top,'Listras dos PV temporários']);
  }
  shapes.push([rounded(badge,badge,'#4d86ba',1),badgeX,badgeY,'Defesa'],
    [label(pvText,width,height,Math.min(height*.93,width/(pvText.length*.62))),left,top,'Pontos de vida'],
    [label(ca,badge,badge,Math.min(badge*.68,badge/(ca.length*.68))),badgeX,badgeY,'Valor da Defesa']);

  const additions=[],updates=new Map(),obsolete=new Set(existing);
  shapes.forEach(([builder,x,y,name],index)=>{
    const part=names[index];
    const item=builder.name(name).layer('ATTACHMENT').locked(true).position({x,y}).metadata({[partKey]:part,[valuesKey]:values}).build();
    Object.assign(item,{attachedTo:token.id,visible:token.visible,disableHit:true,
      disableAttachmentBehavior:['ROTATION'],disableAutoZIndex:true,zIndex:token.zIndex+index+1});
    const previous=existing.find(value=>value.metadata[partKey]===part&&value.type===item.type);
    if(previous){obsolete.delete(previous);updates.set(previous.id,item)}
    else additions.push(item);
  });
  if(additions.length)await OBR.scene.items.addItems(additions);
  if(updates.size)await OBR.scene.items.updateItems([...updates.keys()],items=>{
    for(const item of items){
      const next=updates.get(item.id);
      for(const field of ['text','commands','style','metadata','position','scale','rotation','visible','zIndex'])
        if(field in next)item[field]=next[field];
    }
  });
  if(obsolete.size)await OBR.scene.items.deleteItems([...obsolete].map(item=>item.id));
}
