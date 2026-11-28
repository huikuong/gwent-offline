(function(root){'use strict';
root.GwentBattleInteractions={create(api){
 let drag=null,slot=null,skipClickUntil=0,cancelledPointer=null;
 const rows=()=>[...document.querySelectorAll('.combat-row[data-row]')];
 function rowChoice(){
  const g=api.getGame(),p=g?.state.pending;if(!p||p.owner!==0||!['row','anyRow'].includes(p.kind))return null;
  const op=p.op,next=op.next||{},uid=next.targets?.[0]||op.targets?.[0],u=uid&&g.locate(uid)?.u;
  const sourceId=u?.id||op.id||next.id||g.locate(op.source||op.uid||next.uid)?.u?.id||g.state.players[0].leader.id;
  const owner=op.targetOwner??op.owner??p.owner;
  const inserts=p.kind==='row'&&(op.id||['play','spawn','spawnMany'].includes(next.kind))&&[4,8,16].includes(api.getCard(sourceId)?.type_id);
  return {pending:p,sourceId,inserts:!!inserts,options:p.options.map(option=>{const [o,r]=String(option).split(':');return p.kind==='anyRow'?{owner:+o,row:r,option}:{owner,row:option,option};})};
 }
 function canHand(uid){
  const g=api.getGame(),s=g?.state,u=g?.locate(uid)?.u;
  return api.getScreen()==='battle'&&s?.phase==='playing'&&s.active===0&&!s.pending&&!s.queue.length&&!s.players[0].played&&!s.players[0].passed&&u?.zone==='hand'&&u.owner===0&&[2,4,8].includes(g.card(u).type_id);
 }
 function handAction(uid){if(!canHand(uid))return null;const g=api.getGame();return {kind:g.card(g.locate(uid).u).type_id===2?'spell':'hand',uid};}
 function legalRows(action){
  const g=api.getGame();if(!g||api.getScreen()!=='battle')return [];
  if(action?.kind==='spell')return [];
  if(action?.kind==='hand'){
   if(!canHand(action.uid))return [];const u=g.locate(action.uid).u;if(![4,8].includes(g.card(u).type_id))return [];const owner=g.registry[u.id]?.disloyal?1:0;
   return ['melee','ranged'].filter(row=>g.state.players[owner].rows[row].length<9).map(row=>({owner,row}));
  }
  const choice=rowChoice();return choice&&(!action?.pending||choice.pending===action.pending)?choice.options:[];
 }
 function actionNow(){const choice=rowChoice();return choice?{kind:'row',pending:choice.pending}:null;}
 function allowed(el,action){return legalRows(action).find(r=>r.owner===+el.dataset.owner&&r.row===el.dataset.row);}
 function position(el,x){return [...el.querySelectorAll('.board-piece')].filter(piece=>{const r=piece.getBoundingClientRect();return x>r.left+r.width/2;}).length;}
 const spellZones=()=>[...document.querySelectorAll('.battle-board [data-spell-drop]')];
 function spellZoneAt(x,y){return document.elementFromPoint(x,y)?.closest('.battle-board [data-spell-drop]');}
 function mark(action){document.body.classList.toggle('spell-dragging',action.kind==='spell');for(const el of rows()){const ok=!!allowed(el,action);el.classList.toggle('drop-eligible',ok);el.classList.toggle('drop-blocked',!ok&&action.kind!=='spell');}}
 function animateLayout(change){
  const pieces=[...document.querySelectorAll('.board-piece')],before=new Map(pieces.map(p=>[p,p.getBoundingClientRect().left]));
  pieces.forEach(p=>p.getAnimations().forEach(a=>a.cancel()));change();
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(const p of pieces){const dx=before.get(p)-p.getBoundingClientRect().left;if(Math.abs(dx)>.5)p.animate([{transform:`translateX(${dx}px)`},{transform:'translateX(0)'}],{duration:170,easing:'ease-out'});}
 }
 function clearSlot(){if(slot){const old=slot;slot=null;animateLayout(()=>old.remove());}rows().forEach(el=>el.classList.remove('drop-active'));}
 function preview(el,index,action){
  if(action.kind==='row'&&!rowChoice()?.inserts){clearSlot();el.classList.add('drop-active');drag.rowEl=el;drag.index=0;return;}
  if(drag?.rowEl===el&&drag?.index===index&&slot)return;
  animateLayout(()=>{slot?.remove();slot=document.createElement('div');slot.className='drop-slot';slot.setAttribute('aria-hidden','true');const list=el.querySelector('.row-cards'),pieces=[...list.children].filter(p=>p.classList.contains('board-piece'));list.insertBefore(slot,pieces[index]||null);});
  rows().forEach(row=>row.classList.toggle('drop-active',row===el));drag.rowEl=el;drag.index=index;
 }
 function cancelDrag(){
  const old=drag;drag=null;if(old?.active)cancelledPointer=old.pointerId;old?.ghost?.remove();old?.source.classList.remove('drag-source');
  if(old?.source.hasPointerCapture?.(old.pointerId))old.source.releasePointerCapture(old.pointerId);
  clearSlot();document.body.classList.remove('card-dragging','spell-dragging');spellZones().forEach(el=>el.classList.remove('spell-drop-active'));
  for(const el of rows()){el.classList.remove('drop-blocked');el.classList.toggle('drop-eligible',!!allowed(el,actionNow()));}
 }
 function commit(action,el,index){
  if(action.kind==='spell'){
   if(!el?.isConnected||!el.matches('.battle-board [data-spell-drop]')||!canHand(action.uid))return;
   const g=api.getGame();if(g.card(g.locate(action.uid).u).type_id!==2)return;
   api.act(()=>g.play(action.uid));api.cue();return;
  }
  const r=allowed(el,action);if(!r)return;
  api.act(()=>{if(action.kind==='hand')api.getGame().play(action.uid,r.row,index);else api.getGame().resolve([r.option],index);});api.cue();
 }
 document.addEventListener('pointerdown',e=>{
  cancelledPointer=null;
  if(e.button!==0||document.querySelector('dialog[open]'))return;
  const source=e.target.closest?.('[data-hand],[data-row-drag]');if(!source)return;
  const choice=rowChoice(),action=source.hasAttribute('data-row-drag')&&choice?{kind:'row',pending:choice.pending}:source.dataset.hand?handAction(source.dataset.hand):null;
  if(!action||(action.kind==='spell'?!spellZones().length:!legalRows(action).length))return;
  cancelDrag();drag={...action,source,pointerId:e.pointerId,x:e.clientX,y:e.clientY,active:false,rowEl:null,index:0};
 });
 document.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.pointerId)return;
  if(!drag.active){if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;drag.active=true;api.hideHover();
   const r=drag.source.getBoundingClientRect();drag.offsetX=drag.x-r.left;drag.offsetY=drag.y-r.top;
   drag.ghost=drag.source.cloneNode(true);for(const a of [...drag.ghost.attributes])if(a.name.startsWith('data-')||a.name.startsWith('aria-')||a.name==='id')drag.ghost.removeAttribute(a.name);
   drag.ghost.classList.add('drag-ghost');drag.ghost.style.width=r.width+'px';drag.ghost.style.height=r.height+'px';drag.ghost.setAttribute('aria-hidden','true');
   document.body.appendChild(drag.ghost);drag.source.classList.add('drag-source');document.body.classList.add('card-dragging');drag.source.setPointerCapture(e.pointerId);mark(drag);
  }
  e.preventDefault();drag.ghost.style.left=(e.clientX-drag.offsetX)+'px';drag.ghost.style.top=(e.clientY-drag.offsetY)+'px';
  if(drag.kind==='spell'){const el=spellZoneAt(e.clientX,e.clientY);spellZones().forEach(zone=>zone.classList.toggle('spell-drop-active',zone===el));return;}
  const el=document.elementFromPoint(e.clientX,e.clientY)?.closest('.combat-row[data-row]');
  if(el&&allowed(el,drag))preview(el,position(el,e.clientX),drag);else{clearSlot();drag.rowEl=null;}
 });
 document.addEventListener('pointerup',e=>{
  if(e.pointerId===cancelledPointer){cancelledPointer=null;skipClickUntil=performance.now()+350;e.preventDefault();return;}
  if(!drag||e.pointerId!==drag.pointerId)return;const action=drag,active=drag.active;
  const el=active&&(action.kind==='spell'?spellZoneAt(e.clientX,e.clientY):document.elementFromPoint(e.clientX,e.clientY)?.closest('.combat-row[data-row]'));
  const index=el&&action.kind!=='spell'?(action.rowEl===el?action.index:position(el,e.clientX)):0;
  if(active){e.preventDefault();skipClickUntil=performance.now()+350;}cancelDrag();if(active&&el)commit(action,el,index);
 });
 document.addEventListener('click',e=>{if(e.detail&&performance.now()<skipClickUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drag){skipClickUntil=performance.now()+350;cancelDrag();}});
 document.addEventListener('pointercancel',cancelDrag);window.addEventListener('blur',cancelDrag);window.addEventListener('resize',cancelDrag);
 document.addEventListener('dragstart',e=>{if(e.target.closest?.('[data-hand],[data-row-drag]'))e.preventDefault();});
 return {rowChoice,legalRows,cancelDrag,get dragging(){return !!drag?.active;}};
}};
})(window);
