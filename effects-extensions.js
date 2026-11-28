(function(root){'use strict';
function extend(registry,data){
 const cards=data.cards,byName=new Map(cards.map(c=>[c.name_en,c.id]));
 const run=(g,u,ops,p={})=>g.enqueue(ops,{owner:p.actor??u.owner,source:u.uid},true);
 const register=(id,spec)=>{registry[id]={source:'explicit-extension',events:{},...spec};};
 const nameId=name=>byName.get(name);
 const target=text=>{
  const t={side:'any'};let s=text.trim().replace(/^(?:a|an|the) /,'');
  if(s==='self')return{target:'self'};
  if(s.startsWith('all ')){t.all=true;t.manual=false;s=s.slice(4);}
  if(s.startsWith('other ')){t.excludeSelf=true;s=s.slice(6);}
  if(s.startsWith('adjacent ')){t.adjacent=true;t.all=true;t.manual=false;s=s.slice(9);}
  let m=s.match(/^(\d+) (random )?/);if(m){t.count=+m[1];t.random=!!m[2];if(t.random)t.manual=false;s=s.slice(m[0].length);}
  if(s.startsWith('random ')){t.random=true;t.manual=false;s=s.slice(7);}
  if(s.startsWith('highest-power ')){t.highest=true;t.manual=false;s=s.slice(14);}
  if(s.startsWith('lowest-power ')){t.lowest=true;t.manual=false;s=s.slice(13);}
  if(s.startsWith('damaged ')){t.where='damaged';s=s.slice(8);}
  for(const [word,status] of [['Doomed','doomed'],['Locked','lock']])if(s.startsWith(word+' ')){t.requiredStatus=status;s=s.slice(word.length+1);}
  if(s.startsWith('allied ')){t.side='allied';s=s.slice(7);}else if(s.startsWith('enemy ')){t.side='enemy';s=s.slice(6);}
  if(s==='unit or an artifact')return{...t,type:0,types:[4,8]};
  if(s.endsWith(' on this row')){t.row='source';s=s.slice(0,-12);}
  if(s.endsWith(' in your deck')){t.zone='deck';t.side='allied';s=s.slice(0,-13);}
  if(s.endsWith(' in hand')){t.zone='hand';t.side='allied';s=s.slice(0,-8);}
  if(s.endsWith(' with a status')){t.hasStatus=true;s=s.slice(0,-14);}
  m=s.match(/^(\d+)-provision cost unit$/);if(m)return{...t,provision:+m[1]};
  if(s==='unit'||s==='units')return t;
  const categories=new Set(cards.flatMap(c=>c.categories_en));
  if(categories.has(s))return{...t,category:s};
  if(s.endsWith('s')&&categories.has(s.slice(0,-1)))return{...t,category:s.slice(0,-1)};
  return null;
 };
 const sequence=(t,ops)=>({kind:'sequence',...t,ops});
 function action(raw){const s=raw.trim().replace(/\.$/,''),n=x=>+x;let m,t;
  if((m=s.match(/^(Damage|Boost|Heal) (.+) by (\d+)(, ignoring its Armor)?$/))&&(t=target(m[2])))return{kind:m[1].toLowerCase(),...t,amount:n(m[3]),ignoreArmor:!!m[4]};
  if((m=s.match(/^(Poison|Lock|Purify|Destroy|Banish|Reset) (.+)$/))&&(t=target(m[2])))return{kind:({Poison:'status',Lock:'status',Reset:'resetUnit'})[m[1]]||m[1].toLowerCase(),...t,...(m[1]==='Poison'?{status:'poison'}:m[1]==='Lock'?{status:'lock'}:{})};
  if((m=s.match(/^Reset the power of (.+)$/))&&(t=target(m[1])))return{kind:'resetPower',...t};
  if((m=s.match(/^Heal (.+)$/))&&(t=target(m[1])))return{kind:'heal',...t,amount:999};
  if((m=s.match(/^Place a Bounty on (.+)$/))&&(t=target(m[1])))return{kind:'status',...t,status:'bounty'};
  if((m=s.match(/^Give (.+) (?:a )?(Shield|Zeal|Veil|Rupture)$/))&&(t=target(m[1])))return{kind:'status',...t,status:m[2].toLowerCase()};
  if((m=s.match(/^Move (.+) to the other row$/))&&(t=target(m[1])))return{kind:'move',...t};
  if((m=s.match(/^Set (.+)'s power to (\d+)$/))&&(t=target(m[1])))return{kind:'setPower',...t,amount:n(m[2])};
  if((m=s.match(/^(Lock|Purify) (.+) and (damage it by (\d+)|reset its power|boost it by (\d+))$/))&&(t=target(m[2])))return sequence(t,[{kind:m[1]==='Lock'?'status':'purify',status:'lock'},m[4]?{kind:'damage',amount:n(m[4])}:m[5]?{kind:'boost',amount:n(m[5])}:{kind:'resetPower'}]);
  if((m=s.match(/^(Damage|Boost) (.+) by (\d+) and give it (Veil|Doomed)$/))&&(t=target(m[2])))return sequence(t,[{kind:m[1].toLowerCase(),amount:n(m[3])},{kind:'status',status:m[4].toLowerCase()}]);
  if((m=s.match(/^Damage (.+) by (\d+), then boost it by (\d+)$/))&&(t=target(m[1])))return sequence(t,[{kind:'damage',amount:n(m[2])},{kind:'boost',amount:n(m[3])}]);
  if((m=s.match(/^Boost (.+) by (\d+) and remove its Lock$/))&&(t=target(m[1])))return sequence(t,[{kind:'boost',amount:n(m[2])},{kind:'unlock'}]);
  if((m=s.match(/^Duel (.+)$/))&&(t=target(m[1])))return{kind:'duel',...t};
  if((m=s.match(/^Gain (\d+) Coins?$/)))return{kind:'coins',amount:n(m[1])};
  if(s==='Play any card from your deck')return{kind:'play',zone:'deck',side:'allied',type:0};
  if((m=s.match(/^Play (?:a|an|the) (Deathwish unit|Echo card|Raid|Crime|Tactic|Warfare|Alchemy card|Nature card|Organic card|highest-power unit|lowest-power unit) from your deck$/))){const x=m[1];return{kind:'play',zone:'deck',type:x.includes('unit')?4:0,...(x.startsWith('highest')?{highest:true}:x.startsWith('lowest')?{lowest:true}:x.startsWith('Deathwish')?{keyword:'deathwish'}:x.startsWith('Echo')?{keyword:'echo'}:{category:x.replace(' card','')})};}
  if((m=s.match(/^Spawn (?:(\d+)|a|an) (.+) on (this row|an allied row|a random enemy row)$/))){let name=m[2];if(!nameId(name)&&name.endsWith('s'))name=name.slice(0,-1);const id=nameId(name);if(!id)return null;return{kind:'spawnMany',id,count:+m[1]||1,rowSource:m[3]==='this row',enemyRandom:m[3]==='a random enemy row'};}
  if((m=s.match(/^Spawn and play (?:a|an) (.+)$/))&&nameId(m[1]))return{kind:'spawn',id:nameId(m[1]),play:true};
  if((m=s.match(/^Create and play a bronze (Skellige|Monsters|Nilfgaard|Scoia'tael|Northern Realms) card$/)))return{kind:'create',factionId:{Skellige:5,Monsters:1,Nilfgaard:2,"Scoia'tael":4,'Northern Realms':3}[m[1]],bronze:true,play:true,partialPool:true};
  if((m=s.match(/^(Damage|Boost) all units on (a row|an allied row) by (\d+)$/)))return{kind:'selectAnyRow',side:m[2]==='a row'?'any':'allied',next:{kind:m[1].toLowerCase(),all:true,manual:false,amount:+m[3]}};
  return null;
 }
 for(const c of cards){if(registry[c.id]||c.effect_field_missing||c.role==='内部数据项'||c.type_id===1)continue;
  let text=c.effect_en.trim(),spec={source:'exact-extended-template',events:{},statuses:[]},passives=[],profit=null,match,changed=true;
  while(changed){changed=false;match=text.match(/^(Doomed|Shield|Veil|Resilience|Immunity|Defender|Disloyal|Zeal|Veteran|Echo|Thrive|Harmony|Assimilate|Intimidate)(?: (\d+))?\.\s*/);if(match){passives.push([match[1],+match[2]||1]);text=text.slice(match[0].length);changed=true;}
   match=text.match(/^Profit (\d+)\.\s*/);if(match){profit=+match[1];text=text.slice(match[0].length);changed=true;}}
  match=text.match(/(?:^|\n)Charges?: (\d+)\.?$/);if(match){spec.charges=+match[1];text=text.slice(0,match.index).trim();}
  match=text.match(/(?:^|\n)Cooldown: (\d+)\.?$/);if(match){spec.cooldown=+match[1];text=text.slice(0,match.index).trim();}
  let valid=true;const hooks={};
  for(const line of text.split('\n').filter(Boolean)){
   let m=line.match(/^(Deploy|Order|Deathwish)(?: \((Melee|Ranged)\))?: (.+)$/),fn=m?m[1].toLowerCase():'deploy',body=m?m[3]:line,row=m?.[2]?.toLowerCase();
   if(!m&&c.type_id!==2){valid=false;break;}const op=action(body);if(!op){valid=false;break;}(hooks[fn]??=[]).push({op,row});if(op.partialPool)spec.partialPool=true;if(op.id)(spec.requires??=[]).push(op.id);
  }
  if(!valid)continue;
  for(const [word,amount] of passives){const key={Doomed:'doomed',Shield:'shield',Veil:'veil',Resilience:'resilient',Immunity:'immune',Defender:'defender'}[word];if(key)spec.statuses.push(key);if(word==='Zeal')spec.zeal=true;if(word==='Disloyal')spec.disloyal=true;if(word==='Veteran')spec.veteran=true;if(word==='Echo')spec.echo=true;}
  if(hooks.order?.every(x=>x.row))spec.orderRows=hooks.order.map(x=>x.row);
  for(const [h,ops] of Object.entries(hooks))spec[h]=(g,u,p)=>run(g,u,ops.filter(x=>!x.row||u.row===x.row||h==='deathwish'&&p.row===x.row).map(x=>({...x.op,deathRow:p.row})),p);
  if(profit!=null){const deploy=spec.deploy;spec.deploy=(g,u,p)=>{g.gainCoins(p.actor??u.owner,profit,u.uid);deploy?.(g,u,p);};}
  const reactions=passives.filter(([p])=>['Thrive','Assimilate','Intimidate','Harmony'].includes(p));
  if(reactions.length)spec.events.play=(g,u,p)=>{if(p.owner!==u.owner||p.uid===u.uid)return;const c=g.card(p.id);for(const [kind,amount] of reactions){let active=false;if(kind==='Thrive')active=c.type_id===4&&p.power>u.power;if(kind==='Assimilate')active=p.created;if(kind==='Intimidate')active=c.categories_en.includes('Crime');if(kind==='Harmony')active=c.type_id===4&&c.faction_id!==0&&!g.units(u.owner).some(x=>x.uid!==p.uid&&g.card(x).categories_en[0]===c.categories_en[0]);if(active)g.boost(u,amount,u.uid);}};
  registry[c.id]=spec;
 }
 // Entries with conditional text have dedicated functions rather than guessed templates.
 register(122213,{crew:true});
 register(203087,{enter:(g,u)=>u.counters.timer=3,events:{turnEnd:(g,u,p)=>{if(p.owner===u.owner&&u.counters.timer>0&&--u.counters.timer===0)g.gainCoins(u.owner,6,u.uid);}}});
 register(202338,{events:{coins:(g,u,p)=>{if(p.owner===u.owner&&p.n>0)g.boost(u,1,u.uid);}}});
 register(202340,{events:{turnEnd:(g,u,p)=>{if(p.owner===u.owner&&u.row==='ranged')g.gainCoins(u.owner,1,u.uid);}}});
 register(202844,{events:{status:(g,u,p)=>{if(p.status==='poison')g.gainCoins(u.owner,2,u.uid);}}});
 register(202236,{order:(g,u)=>{if(u.row==='melee'){const l=g.state.players[u.owner].leader;l.charges=registry[l.id]?.charges??1;l.orderUsed=false;l.cooldown=0;}}});
 register(200212,{events:{damaged:(g,u,p)=>{if(p.uid===u.uid&&u.power<=5)g.destroy(u,u.uid);}}});
 register(202286,{events:{damaged:(g,u,p)=>{if(p.uid===u.uid&&u.power<=2)g.transform(u,nameId('Bear Abomination'));}}});
 register(202297,{deploy:(g,u,p)=>g.gainCoins(p.actor??u.owner,g.units(u.owner).some(x=>x.uid!==u.uid&&x.id===u.id)?5:3,u.uid)});
 register(202543,{deploy:(g,u,p)=>run(g,u,{kind:'destroy',side:'enemy',hasStatus:true},p)});
 register(132312,{deploy:(g,u,p)=>run(g,u,[{kind:'destroy',side:'allied',lowest:true,manual:false},{kind:'destroy',side:'enemy',lowest:true,manual:false}],p)});
 register(202411,{deploy:(g,u,p)=>run(g,u,{kind:'damage',side:'enemy',amount:4,ignoreArmor:true},p)});
 register(202559,{deploy:(g,u,p)=>g.gainCoins(p.actor??u.owner,3,u.uid),feeCost:1,fee:(g,u)=>g.boost(u,1,u.uid)});
 register(202379,{deploy:(g,u,p)=>g.gainCoins(p.actor??u.owner,2,u.uid),feeCost:1,fee:(g,u)=>run(g,u,{kind:'boost',side:'allied',amount:1})});
 register(202315,{deploy:(g,u,p)=>g.gainCoins(p.actor??u.owner,2,u.uid),feeCost:2,fee:(g,u)=>run(g,u,{kind:'purify',side:'any'})});
 register(202341,{feeCost:2,fee:(g,u)=>g.boost(u,g.state.players[u.owner].coins+2>=7-(registry[g.state.players[u.owner].leader.id]?.hoardDiscount||0)?3:2,u.uid)});
 register(162402,{statuses:['doomed'],disloyal:true,events:{turnEnd:(g,u,p)=>{if(p.owner!==u.owner)return;const row=g.state.players[u.owner].rows[u.row],i=row.indexOf(u);for(const x of [row[i-1],row[i+1]].filter(Boolean))if(g.card(x).type_id===4)g.status(x,'poison');g.destroy(u,u.uid);}}});
 register(152318,{events:{damaged:(g,u,p)=>{if(p.uid===u.uid)for(const x of g.state.players[u.owner].deck.filter(x=>x.id===u.id))g.deploy(x,u.owner,u.row,false);}}});
 register(152307,{orderCondition:(g,u)=>u.power<=3,order:(g,u)=>g.spawn(u.id,u.owner,u.row,false)});
 register(203237,{statuses:['doomed'],order:(g,u)=>run(g,u,{kind:'customTarget',side:'allied',categoriesAny:['Agent','Bandit','Soldier'],where:'notPlayedThisTurn',step:'replay'}),steps:{replay:(g,u,op)=>{const t=g.locate(op.targetUid)?.u;if(!t)return;g.transfer(t,u.owner,'hand');g.status(t,'doomed');run(g,u,{kind:'play',targets:[t.uid],zone:'hand'});}}});
 // Do not allow an otherwise implemented parent to crash on an unavailable child card.
 for(let pass=0;pass<10;pass++)for(const spec of Object.values(registry))if(spec.requires?.some(id=>!registry[id]||registry[id].partialPool)){spec.partialPool=true;spec.unavailableDependency=true;}
 return registry;
}
const api={extend};if(typeof module!=='undefined')module.exports=api;root.ModernEffectExtensions=api;
})(typeof window!=='undefined'?window:globalThis);
