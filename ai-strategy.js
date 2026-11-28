(function(root){'use strict';
const ROWS=['melee','ranged'];
function install(Game){
 const legacy=Game.prototype.ai;
 const margin=(g,o)=>g.score(o)-g.score(1-o);
 function choice(g,p){
  const score=id=>{
   if(p.kind==='row'||p.kind==='anyRow'){
    const [owner,row]=p.kind==='anyRow'?id.split(':'):[p.op.targetOwner??p.owner,id],next=p.op.next;
    return next&&['weather','splitDamage'].includes(next.kind)?g.units(+owner).filter(u=>u.row===row).length:9-g.state.players[+owner].rows[row].length;
   }
   const u=g.locate(id)?.u,c=u?g.card(u):g.card(p.kind==='choice'?p.op.choices[+id]?.previewId:id);
   if(!c)return 0;
   const kind=p.op.kind==='sequence'?p.op.ops[0]?.kind:p.op.kind;
   if(u&&kind==='damage'){const n=Math.max(0,(p.op.amount||1)-u.armor);return u.status.shield?0:Math.min(u.power,n)+(u.power<=n?2:0);}
   if(u&&['destroy','banish','seize'].includes(kind))return u.power;
   if(u&&kind==='consume')return u.power+(g.registry[u.id]?.deathwish?4:0);
   if(u&&kind==='heal')return u.base-u.power;
   if(u&&kind==='boost')return (g.registry[u.id]?.events?2:0)+(u.power<3?1:0);
   return (u?.power??c.power)+c.provisions*.25;
  };
  return p.options.map((id,i)=>({id,i,n:score(id)})).sort((a,b)=>b.n-a.n||a.i-b.i).slice(0,p.required).map(x=>x.id);
 }
 function settle(g){for(let n=0;g.state.pending;n++){if(n>=80)throw Error('AI preview choice limit');g.resolve(choice(g,g.state.pending));}}
 function clone(g){const c=new Game(g.data,g.registry,{saved:g.state});c.state.events=[];c.state.log=[];return c;}
 // Planning sees public cards and its own hand. Hidden enemy cards are inert
 // estimates, and unknown draw order/random outcomes are sampled separately.
 function observation(game,o){
  const g=clone(game),enemy=g.state.players[1-o],sample=g.card(202184),faction=g.card(enemy.leader);
  g.registry={...g.registry,[-1]:{},[-2]:{}};
  for(const [id,type,power] of [[-1,4,5],[-2,8,0]])g.cards.set(id,{...sample,id,type_id:type,power,armour:0,provisions:5,faction_id:enemy.faction,faction:faction.faction,categories_en:[],keywords:[],name_en:'Unknown',display_name:'未知卡牌'});
  const visible=new Set(game.state.pending?.kind==='target'?game.state.pending.options:[]);
  function mask(u,id){if(visible.has(u.uid))return u;return{...u,id,power:id===-1?5:0,base:id===-1?5:0,armor:0,status:{},locked:false,charges:0,orderUsed:true,counters:{},permanent:{},infusions:[],infusedCategories:[]};}
  enemy.hand=enemy.hand.map(u=>mask(u,-1));enemy.deck=enemy.deck.map(u=>mask(u,-1));enemy.startingDeck=enemy.startingDeck.map(()=>-1);
  for(const row of ROWS)enemy.rows[row]=enemy.rows[row].map(u=>u.faceDown?mask(u,-2):u);
  g.state.seed=(918273+g.state.turn*173+g.state.round*997+o*37)>>>0;
  g.state.players[o].deck.sort((a,b)=>a.id-b.id||a.uid.localeCompare(b.uid));g.shuffle(g.state.players[o].deck);return g;
 }
 // Preserve the planning-only definitions when branching an observation.
 function fork(g){const c=clone(g);for(const id of [-1,-2])if(g.cards.has(id))c.cards.set(id,g.cards.get(id));return c;}
 function actions(g,o,abilities=true){
  const p=g.state.players[o],out=[];
  if(!p.played)for(const u of p.hand){const c=g.card(u),side=g.registry[u.id]?.disloyal?1-o:o;
   for(const row of [4,8].includes(c.type_id)?ROWS.filter(r=>g.state.players[side].rows[r].length<9):[null])out.push({kind:'play',uid:u.uid,row,cards:1,expense:c.provisions+Math.max(0,u.power)*.25});
  }
  if(abilities)for(const u of [p.leader,p.stratagem,...g.board(o)].filter(Boolean)){
   const sp=g.registry[u.id];
   if(sp?.order&&(!sp.orderRows||sp.orderRows.includes(u.row))&&(!sp.orderCondition||sp.orderCondition(g,u))&&!u.locked&&!u.orderUsed&&u.charges>0&&u.cooldown===0&&(u.zone!=='board'||u.ready))out.push({kind:'order',uid:u.uid,cards:0,expense:u.zone==='leader'?6:u.zone==='stratagem'?1:0});
   if(g.canFee(u))out.push({kind:'fee',uid:u.uid,cards:0,expense:(typeof sp.feeCost==='function'?sp.feeCost(g,u):sp.feeCost)*.5});
   if(g.canSpring(u))out.push({kind:'spring',uid:u.uid,cards:0,expense:0});
  }return out;
 }
 function perform(g,a){if(a.kind==='play')g.play(a.uid,a.row);else if(a.kind==='end')g.endTurn(false);else g[a.kind](a.uid);}
 function branch(g,a,budget){if(budget.left--<=0)return null;try{const x=fork(g);perform(x,a);settle(x);return x;}catch{return null;}}
 function closing(g,o){
  try{
   const x=fork(g),p=x.state.players[o];if(p.acted&&!p.played&&p.hand.length)return null;
   x.endTurn(!p.acted);settle(x);
   let final=x;
   if(x.state.phase==='playing'&&x.state.players[1-o].passed&&x.state.active===o){final=fork(x);final.endTurn(true);settle(final);}
   const ended=['round_end','finished'].includes(final.state.phase),win=ended&&(final.state.lastRound.winner===o||final.state.phase==='finished'&&final.state.winner===o);
   return{g:win?final:x,margin:ended?final.state.lastRound.points[o]-final.state.lastRound.points[1-o]:margin(final,o),win};
  }catch{return null;}
 }
 function value(g,o){return margin(g,o)+g.state.players[o].hand.length*5+Math.min(6,g.state.players[o].coins)*.5;}
 function turns(g,o,budget,allowAbilities=true){
  const results=[],startHand=g.state.players[o].hand.length,initial={g,plan:[],cards:0,expense:0};let frontier=[initial];
  for(let depth=0;depth<3&&frontier.length&&budget.left>0;depth++){
   const setups=[];
   for(const node of frontier){
    const p=node.g.state.players[o];
    if(p.played||!p.hand.length){const end=closing(node.g,o);if(end)results.push({...node,...end});if(end?.win)continue;}
    for(const a of actions(node.g,o,allowAbilities)){
     if(depth===2&&a.kind!=='play'&&!p.played)continue;
     const next=branch(node.g,a,budget);if(!next)continue;
     const item={g:next,plan:node.plan.concat(a),cards:node.cards+a.cards,expense:node.expense+a.expense};
     if(next.state.players[o].played||!next.state.players[o].hand.length){const end=closing(next,o);if(end)results.push({...item,...end});if(end?.win)continue;}
     // At most two useful setup/finishing branches, rather than burning every ability.
     if(a.kind!=='play'||next.state.players[1-o].passed)setups.push({...item,rank:value(next,o)-value(g,o)-item.expense*.35});
    }
   }
   frontier=setups.sort((a,b)=>b.rank-a.rank).filter(x=>x.rank>0||x.g.state.players[o].hand.length>startHand).slice(0,2);
  }
  return results;
 }
 const reserveFor=(g,o)=>Math.max(g.state.round===1?4:5,(g.state.round===1?7:8)-Math.min(3,g.state.players[o].deck.length));
 const leastCost=(a,b)=>a.cards-b.cards||a.expense-b.expense||a.plan.length-b.plan.length||b.margin-a.margin;
 function decide(game){
  const o=game.state.active,g=observation(game,o),p=g.state.players[o],e=g.state.players[1-o],mustWin=e.wins>=1,budget={left:120};
  const stop=!p.acted?closing(g,o):null;
  if(e.passed&&stop?.win)return{pass:true,reason:'已确保赢下小局'};
  const acted=game.state.aiTurnActions?.turn===game.state.turn?game.state.aiTurnActions.count:0;
  if(p.played&&(e.passed&&closing(g,o)?.win||acted>=8))return{end:true};
  const options=turns(g,o,budget,acted<8);
  if(e.passed){
   let winners=options.filter(x=>x.win),front=options.filter(x=>!x.win&&x.g.state.phase==='playing').sort((a,b)=>b.margin-a.margin||leastCost(a,b)).slice(0,2);
   // Search up to three own turns against an opponent who has stopped playing.
   for(let depth=1;!winners.length&&depth<3&&budget.left>0;depth++){
    const next=[];
    for(const prev of front)for(const x of turns(prev.g,o,budget)){
     const item={...x,plan:prev.plan.concat({kind:'end',cards:0,expense:0},x.plan),cards:prev.cards+x.cards,expense:prev.expense+x.expense};
     if(item.win)winners.push(item);else if(item.g.state.phase==='playing')next.push(item);
    }
    front=next.sort((a,b)=>b.margin-a.margin||leastCost(a,b)).slice(0,2);
   }
   winners.sort(leastCost);
   if(winners.length){const best=winners[0],reserve=reserveFor(g,o);
    if(!p.acted&&!mustWin&&best.cards>=3&&p.hand.length-best.cards<reserve)return{pass:true,reason:'追分代价过高，保留后续小局手牌'};
    return best.plan.length?{action:best.plan[0]}:{end:true};
   }
  }
  const base=margin(g,o),cardGains=new Map();
  for(const x of options){const first=x.plan.find(a=>a.kind==='play');if(first)cardGains.set(first.uid,Math.max(cardGains.get(first.uid)||0,x.margin-base));}
  const gains=[...cardGains.values()].map(n=>Math.max(0,n)),bestGain=Math.max(0,...gains);
  // This is deliberately an optimistic estimate; synergy and recurring engines
  // get extra room so a heuristic never treats a close race as mathematically lost.
  const engines=g.units(o).filter(u=>!u.locked&&g.registry[u.id]?.events).length;
  const potential=gains.reduce((a,b)=>a+b,0)+(p.hand.length-cardGains.size)*8+engines*p.hand.length*2+8;
  if(!p.acted&&!mustWin){
   const reserve=reserveFor(g,o);
   if(-base>potential)return{pass:true,reason:'预计追分不足，保留后续小局手牌'};
   if(e.passed&&!options.some(x=>x.win)&&p.hand.length<=reserve&&-base>bestGain+3)return{pass:true,reason:'保留后续小局手牌'};
   if(!e.passed&&p.wins>e.wins&&p.hand.length<=10-Math.min(3,p.deck.length)&&e.hand.length>=p.hand.length-1&&Math.min(10,p.hand.length+Math.min(3,p.deck.length))>=Math.min(10,e.hand.length+Math.min(3,e.deck.length))-1)return{pass:true,reason:'保留决胜局手牌'};
   if(!e.passed&&p.hand.length<=reserve&&((base>=6&&p.hand.length>=e.hand.length-1)||(-base>bestGain+4&&e.hand.length>=p.hand.length)))return{pass:true,reason:'保留后续小局手牌'};
  }
  options.sort((a,b)=>(b.margin-b.expense*(mustWin?.12:.35))-(a.margin-a.expense*(mustWin?.12:.35))||leastCost(a,b));
  const best=options[0];if(best)return best.plan.length?{action:best.plan[0]}:{end:true};
  if(p.played)return{end:true};
  const play=actions(g,o,false)[0];return play?{action:play}:p.hand.length&&p.acted?{discard:p.hand[0].uid}:{pass:true,reason:'没有可用出牌'};
 }
 Game.prototype.aiDecision=function(){return decide(this);};
 Game.prototype.ai=function(){
  const s=this.state;if(s.pending){this.resolve(choice(this,s.pending));return;}
  if(s.phase!=='playing')return legacy.call(this);
  const d=decide(this);
  if(d.pass){this.log('停牌：'+d.reason);this.endTurn(true);return;}
  if(d.end){this.endTurn(false);return;}
  if(d.discard){this.discardHand(d.discard);return;}
  if(s.aiTurnActions?.turn!==s.turn)s.aiTurnActions={turn:s.turn,count:0};s.aiTurnActions.count++;perform(this,d.action);
 };
}
const api={install};if(typeof module!=='undefined')module.exports=api;root.ModernAIStrategy=api;
})(typeof window!=='undefined'?window:globalThis);
