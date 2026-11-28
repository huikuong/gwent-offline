(function(root){'use strict';
function create(data){const cards=new Map(data.cards.map(c=>[c.id,c]));
 function validate(deck,{requireImplemented=false,registry={}}={}){const errors=[],leader=cards.get(Number(deck?.leader)),ids=deck?.cards||[],counts=new Map();let provisions=0,units=0;
  if(!leader||leader.type_id!==1)errors.push('请选择领袖能力。');
  if(ids.length<25)errors.push('牌组至少需要25张卡。');
  for(const id of ids){const c=cards.get(Number(id));if(!c||!c.constructible){errors.push('不可投入的卡牌：'+id);continue;}counts.set(c.id,(counts.get(c.id)||0)+1);provisions+=c.provisions;units+=c.type_id===4;
   if(leader&&c.faction_id!==0&&c.faction_id!==leader.faction_id&&!c.secondary_factions.includes(leader.faction))errors.push(c.display_name+'不属于当前阵营。');
   if(requireImplemented&&(!registry[c.id]||registry[c.id].partialPool))errors.push(c.display_name+'的效果尚未完成。');
  }
  for(const [id,n] of counts){const c=cards.get(id),cap=c.group==='铜卡'?2:1;if(n>cap)errors.push(c.display_name+'最多'+cap+'张。');}
  if(units<13)errors.push('牌组至少需要13张单位。');const limit=150+(leader?.provisions||0);if(provisions>limit)errors.push('人口费用超过'+limit+'。');
  const stratagem=cards.get(Number(deck?.stratagem||202140));if(!stratagem||stratagem.type_id!==16||leader&&stratagem.faction_id!==0&&stratagem.faction_id!==leader.faction_id)errors.push('战术牌不合法。');
  if(requireImplemented&&leader&&!registry[leader.id])errors.push('领袖能力尚未完成。');if(requireImplemented&&stratagem&&!registry[stratagem.id])errors.push('战术牌效果尚未完成。');
  return {ok:!errors.length,errors:[...new Set(errors)],size:ids.length,units,provisions,limit};
 }return{validate};}
const api={create};if(typeof module!=='undefined')module.exports=api;root.ModernDeckRules=api;
})(typeof window!=='undefined'?window:globalThis);
