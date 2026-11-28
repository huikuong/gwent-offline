(function(root){'use strict';
function build(data){const registry={},byName=new Map(data.cards.map(c=>[c.name_en,c.id]));
const run=(g,u,ops,actor)=>g.enqueue(ops,{owner:actor??u.owner,source:u.uid},true);
const unitTarget=text=>{let m=text.match(/^(?:(a random|an?|all|\d+|the highest-power|the lowest-power) )?(allied |enemy )?unit(?:s)?(?: with (\d+) or (less|more) power)?$/);if(!m)return null;return{side:m[2]?.trim()==='allied'?'allied':m[2]?.trim()==='enemy'?'enemy':'any',count:/^\d+$/.test(m[1])?Number(m[1]):1,random:m[1]==='a random',all:m[1]==='all',highest:m[1]==='the highest-power',lowest:m[1]==='the lowest-power',...(m[3]?{[m[4]==='less'?'maxPower':'minPower']:Number(m[3])}:{})};};
function action(text){let m;text=text.trim().replace(/\.$/,'');
 if((m=text.match(/^(Damage|Boost|Heal) (.+) by (\d+)$/))){const target=m[2]==='self'?{target:'self'}:unitTarget(m[2]);if(target)return{kind:m[1].toLowerCase(),...target,amount:Number(m[3])};}
 if((m=text.match(/^(Purify|Lock|Destroy|Banish) (.+)$/))){const target=m[2]==='self'?{target:'self'}:unitTarget(m[2]);if(target)return{kind:m[1]==='Lock'?'status':m[1].toLowerCase(),...target,...(m[1]==='Lock'?{status:'lock'}:{})};}
 if((m=text.match(/^Give (.+) (Bleeding|Vitality) \((\d+)\)$/))){const target=unitTarget(m[1]);if(target)return{kind:'status',...target,status:m[2].toLowerCase(),amount:Number(m[3])};}
 if((m=text.match(/^Give (.+) (?:a )?(Shield|Veil|Doomed|Zeal|Resilience)$/))){const target=unitTarget(m[1]);if(target)return{kind:'status',...target,status:{Shield:'shield',Veil:'veil',Doomed:'doomed',Zeal:'zeal',Resilience:'resilient'}[m[2]]};}
 if((m=text.match(/^Gain (\d+) Armor$/)))return{kind:'armor',target:'self',amount:Number(m[1])};
 if((m=text.match(/^Gain Vitality \((\d+)\)$/)))return{kind:'status',target:'self',status:'vitality',amount:Number(m[1])};
 if((m=text.match(/^Draw (?:a|1) card$/)))return{kind:'draw',amount:1};
 if((m=text.match(/^Draw (\d+) cards$/)))return{kind:'draw',amount:Number(m[1])};
 if((m=text.match(/^Gain (\d+) Coins?$/)))return{kind:'coins',amount:Number(m[1])};
 if((m=text.match(/^Play an? (unit|artifact|special card|Alchemy card|Tactic card|Warfare card|Nature card|Organic card|Raid card) from your (deck|graveyard)$/)))return{kind:'play',zone:m[2]==='graveyard'?'grave':'deck',type:m[1]==='artifact'?8:m[1]==='unit'?4:m[1]==='special card'?2:0,...(!['unit','artifact','special card'].includes(m[1])?{category:m[1].replace(' card','')}:{})};
 if((m=text.match(/^Consume (an? allied unit|\d+ allied units)$/))){const target=unitTarget(m[1]);return{kind:'consume',...target,excludeSelf:true};}
 if((m=text.match(/^Spawn (Frost|Rain|Fog|Storm) on an enemy row for (\d+) turns$/)))return{kind:'selectRow',side:'enemy',noCapacity:true,next:{kind:'weather',weather:m[1].toLowerCase(),amount:Number(m[2]),enemy:true}};
 return null;
}
function compile(c){if(c.effect_field_missing||c.role==='内部数据项'||c.type_id===1)return null;let text=(c.effect_en||'').trim();if(text===''||text==='No ability.')return{source:'exact-template',events:{}};
 const spec={source:'exact-template',events:{},statuses:[]};
 const passives=[];let changed=true;while(changed){changed=false;for(const word of ['Doomed','Shield','Veil','Immunity','Resilience','Defender','Zeal','Thrive','Formation','Resupply','Assimilate','Harmony','Intimidate'])if(text.startsWith(word+'.')){text=text.slice(word.length+1).trim();passives.push(word);changed=true;}}
 for(const w of passives){const st={Doomed:'doomed',Shield:'shield',Veil:'veil',Immunity:'immune',Resilience:'resilient',Defender:'defender'}[w];if(st)spec.statuses.push(st);if(w==='Zeal')spec.zeal=true;}
 let m=text.match(/(?:^|\n)Charges?: (\d+)\.?$/);if(m){spec.charges=Number(m[1]);text=text.slice(0,m.index).trim();}
 m=text.match(/(?:^|\n)Cooldown: (\d+)\.?$/);if(m){spec.cooldown=Number(m[1]);text=text.slice(0,m.index).trim();}
 const hooks={};if(text){const lines=text.split(/\n/).filter(Boolean);for(let line of lines){const h=line.match(/^(Deploy|Order|Deathwish)(?: \((Melee|Ranged)\))?: (.+)$/);if(h){const op=action(h[3]);if(!op)return null;(hooks[h[1].toLowerCase()]??=[]).push({op,row:h[2]?.toLowerCase()});}else{const op=action(line);if(!op||c.type_id!==2)return null;(hooks.deploy??=[]).push({op});}}}
 if(hooks.order?.every(x=>x.row))spec.orderRows=hooks.order.map(x=>x.row);
 for(const [hook,items] of Object.entries(hooks))spec[hook]=(g,u,p)=>{const actor=p.actor??u.owner;const ops=items.filter(x=>!x.row||u.row===x.row).map(x=>{const o={...x.op};if(o.kind==='selectRow'&&o.side==='enemy'){o.targetOwner=1-actor;o.next={...o.next,targetOwner:1-actor};}return o;});run(g,u,ops,actor);};
 if(passives.includes('Formation')){const fn=spec.enter;spec.enter=(g,u,p)=>{if(p.played){if(u.row==='melee')u.ready=true;else g.boost(u,1);}fn?.(g,u,p);};}
 if(passives.includes('Thrive'))spec.events.play=(g,u,p)=>{if(p.owner===u.owner&&p.uid!==u.uid&&u.zone==='board'&&g.card(p.id).type_id===4&&p.power>u.power)g.boost(u,1);};
 if(passives.includes('Resupply')){const fn=spec.events.play;spec.events.play=(g,u,p)=>{fn?.(g,u,p);if(p.owner===u.owner&&g.card(p.id).categories_en.includes('Warfare')&&u.cooldown>0)u.cooldown--;};}
 if(passives.includes('Assimilate')){const fn=spec.events.play;spec.events.play=(g,u,p)=>{fn?.(g,u,p);if(p.owner===u.owner&&p.created&&u.zone==='board')g.boost(u,1);};}
 if(passives.includes('Intimidate')){const fn=spec.events.play;spec.events.play=(g,u,p)=>{fn?.(g,u,p);if(p.owner===u.owner&&g.card(p.id).categories_en.includes('Crime')&&u.zone==='board')g.boost(u,1);};}
 // Harmony needs first-category uniqueness; no inferred substitute effect.
 if(passives.includes('Harmony'))return null;
 return spec;
}
for(const c of data.cards){const s=compile(c);if(s)registry[c.id]=s;}
const manual=(id,s)=>registry[id]={source:'explicit',events:{},...s};
const devote=(g,o)=>g.state.players[o].startingDeck.every(id=>g.card(id).faction_id!==0);
const adjacent=(g,u)=>{const r=g.state.players[u.owner].rows[u.row],i=r.indexOf(u);return[r[i-1],r[i+1]].filter(Boolean);};
const crew=(g,u)=>{const a=adjacent(g,u);return a.some(x=>g.registry[x.id]?.crew)||(a.length===2&&a.every(x=>g.card(x).categories_en.includes('Soldier')));};
manual(202140,{order:(g,u)=>run(g,u,{kind:'boost',side:'allied',amount:5})});
manual(202216,{deploy:(g,u,p)=>run(g,u,{kind:'purify',side:'any'},p.actor)});
manual(202402,{deploy:(g,u,p)=>run(g,u,{kind:'swapArmor',side:'any'},p.actor)});
manual(112213,{events:{turnEnd:(g,u,p)=>{if(p.owner===u.owner&&u.zone==='board')run(g,u,{kind:'boost',zone:'hand',lowest:true,manual:false,amount:1});}}});
manual(200299,{events:{turnEnd:(g,u,p)=>{if(p.owner!==u.owner||u.zone!=='board')return;const r=g.state.players[u.owner].rows[u.row],target=r[r.indexOf(u)+1];if(target&&g.card(target).type_id===4)g.boost(target,1,u.uid);}}});
manual(200038,{deathwish:(g,u,p)=>{const copies=g.state.players[u.owner].deck.filter(c=>c.id===u.id);for(const c of copies)g.deploy(c,u.owner,p.row,false);}});
manual(202680,{deploy:(g,u)=>{const devotion=devote(g,u.owner);if(u.row==='melee'||devotion)run(g,u,{kind:'status',side:'enemy',status:'bleeding',amount:4});if(u.row==='ranged'||devotion)g.spawn(u.id,u.owner,u.row,false);}});
manual(203001,{disloyal:true,deploy:(g,u,p)=>{g.gainCoins(p.actor,7,u.uid);g.status(u,'bounty');}});
manual(200091,{enter:(g,u)=>u.counters.timer=2,events:{turnEnd:(g,u,p)=>{if(p.owner!==u.owner||u.row!=='ranged'||!u.counters.timer)return;if(--u.counters.timer===0)for(let o=0;o<2;o++){const target=g.state.players[o].deck.find(c=>g.card(c).type_id===4);if(target){g.transfer(target,o,'hand');target.power=1;g.state.drawSerial++;g.emit('draw',{owner:o,uid:target.uid});}}}}});
manual(202889,{deploy:(g,u)=>run(g,u,{kind:'status',side:'enemy',status:'bleeding',amount:4}),events:{turnEnd:(g,u,p)=>{if(p.owner!==u.owner)return;run(g,u,[{kind:'status',side:'enemy',where:'noBleeding',status:'bleeding',amount:2,random:true,manual:false},{kind:'custom',uid:u.uid,step:'bleed'}]);}},steps:{bleed:(g,u)=>{if(!devote(g,u.owner))return;for(const x of g.units(1-u.owner).slice())if(x.status.bleeding){g.damage(x,1,u.uid,true);if(x.zone==='board'&&--x.status.bleeding<=0)delete x.status.bleeding;}}}});
manual(203260,{statuses:['resilient'],partialPool:true,deploy:(g,u)=>run(g,u,{kind:'create',factionId:3,bronze:true,type:4,withOrder:true,play:true}),order:(g,u)=>run(g,u,{kind:'refresh',side:'allied',bronze:true,withOrder:true})});
manual(203241,{charges:1,order:(g,u)=>run(g,u,{kind:'status',side:'any',status:'poison',hasStatus:true,notPoison:true}),events:{turnEnd:(g,u,p)=>{if(p.owner!==u.owner)return;const flank=adjacent(g,u).length===1;u.charges+=u.row==='melee'&&flank?2:1;if(u.row==='ranged'&&flank)u.armor++;u.orderUsed=false;}}});
manual(203261,{order:(g,u)=>{const p=g.state.players[u.owner];run(g,u,{kind:'damage',side:'enemy',amount:2+(p.ordersThisTurn||0),after:{kind:'custom',step:'excess',uid:u.uid}});},events:{},steps:{excess:(g,u,op)=>{if(op.excess>0)run(g,u,{kind:'boost',zone:'deck',noBoost:true,amount:op.excess,random:true,manual:false});}}});
manual(200049,{cooldown:2,order:(g,u)=>{if(u.row==='melee'){g.moveRow(u,'ranged');return;}g.moveRow(u,'melee');run(g,u,{kind:'damage',side:'enemy',highest:!crew(g,u),manual:crew(g,u),amount:3});},events:{play:(g,u,p)=>{if(p.owner===u.owner&&g.card(p.id).categories_en.includes('Warfare'))u.cooldown=Math.max(0,u.cooldown-1);}}});
manual(201624,{order:(g,u)=>run(g,u,{kind:'damage',side:'any',amount:1,after:{kind:'custom',uid:u.uid,step:'copy'}}),steps:{copy:(g,u,op)=>{if(g.locate(op.targetUid)?.zone!=='board')g.spawn(u.id,u.owner,u.row,false);}}});
manual(132101,{zeal:true,order:(g,u)=>run(g,u,{kind:'selectRow',noCapacity:true,next:{kind:'transform',side:'allied',category:'Human',all:true,manual:false,id:201624,keepPower:true}})});
manual(203070,{listenFrom:['grave'],deploy:(g,u)=>run(g,u,{kind:'damage',side:'any',count:3,amount:1,after:{kind:'custom',uid:u.uid,step:'spawnGrave'}}),steps:{spawnGrave:(g,u,op)=>{const target=g.locate(op.targetUid)?.u;if(op.damaged){const x=g.instance(u.id,u.owner);x.created=true;x.zone='grave';g.state.players[u.owner].grave.push(x);}}},events:{destroyed:(g,u,p)=>{if(u.zone==='grave'&&p.owner!==u.owner&&g.deploy(u,u.owner,'ranged',false))g.status(u,'doomed');}}});
manual(112210,{listenFrom:['deck'],events:{play:(g,u,p)=>{if(u.zone==='deck'&&p.owner===u.owner&&g.card(p.id).group==='金卡'){const rows=['melee','ranged'].filter(r=>g.state.players[u.owner].rows[r].length<9);if(rows.length)g.deploy(u,u.owner,g.pick(rows),false);}}}});
manual(112211,{events:{play:(g,u,p)=>{if(p.owner===u.owner&&g.card(p.id).type_id===2)run(g,u,{kind:'damage',side:'enemy',random:true,manual:false,amount:2});}}});
manual(112212,{events:{play:(g,u,p)=>{if(p.owner===u.owner&&g.card(p.id).type_id===2)run(g,u,{kind:'boost',side:'allied',random:true,manual:false,amount:2});}}});
manual(122311,{order:(g,u)=>{for(const c of g.state.players[u.owner].deck.filter(c=>c.id===u.id))g.deploy(c,u.owner,u.row,false);}});
manual(122312,{deploy:(g,u)=>{for(const x of adjacent(g,u))g.boost(x,2,u.uid);}});
manual(122317,{deploy:(g,u)=>g.boost(u,6),exposed:(g,u)=>{u.power=u.base;}});
manual(132209,{deathwish:(g,u)=>run(g,u,{kind:'destroy',side:'enemy',lowest:true,manual:false})});
manual(112209,{order:(g,u)=>g.transform(u,byName.get('Chort'))});
manual(112110,{enter:(g,u)=>u.counters.timer=4,events:{turnEnd:(g,u,p)=>{if(p.owner===u.owner&&u.counters.timer>0&&--u.counters.timer===0)g.draw(u.owner);}}});
manual(132103,{order:(g,u)=>run(g,u,{kind:'spawn',id:202706,play:true})});
manual(201595,{charges:3,order:(g,u)=>run(g,u,{kind:'customTarget',side:'allied',step:'shield'}),steps:{shield:(g,u,op)=>{const t=g.locate(op.targetUid)?.u;if(t){g.boost(t,2,u.uid);g.status(t,'shield');}}}});
manual(200168,{charges:3,order:(g,u)=>run(g,u,{kind:'customTarget',side:'allied',step:'zeal'}),steps:{zeal:(g,u,op)=>{const t=g.locate(op.targetUid)?.u;if(t){g.boost(t,2,u.uid);if(g.card(t).faction_id!==0)t.ready=true;}}}});
manual(131101,{charges:3,order:(g,u)=>run(g,u,{kind:'customTarget',side:'allied',step:'veil'}),steps:{veil:(g,u,op)=>{const t=g.locate(op.targetUid)?.u;if(t){g.boost(t,3,u.uid);if(g.card(t).faction_id!==0)g.status(t,'veil');}}}});
manual(200162,{charges:2,order:(g,u)=>run(g,u,{kind:'customTarget',side:'enemy',step:'lockDamage'}),steps:{lockDamage:(g,u,op)=>{const t=g.locate(op.targetUid)?.u;if(t){g.status(t,'lock');g.damage(t,3,u.uid);}}}});
manual(202115,{charges:3,order:(g,u)=>run(g,u,{kind:'spawn',id:202184})});
manual(200161,{charges:2,order:(g,u)=>{for(let i=0;i<4;i++){const t=g.pick(g.units(1-u.owner));if(t)g.damage(t,1,u.uid,true);}}});
manual(202347,{charges:3,order:(g,u)=>run(g,u,[{kind:'spawn',id:202359},{kind:'coins',amount:1}])});
manual(202185,{charges:3,order:(g,u)=>{run(g,u,[{kind:'status',side:'enemy',status:'bleeding',amount:3},...(u.charges===0?[{kind:'spawn',id:132313,row:g.pick(['melee','ranged'].filter(r=>g.state.players[u.owner].rows[r].length<9))}]:[])]);}});
// Each registered effect is either an exact whole-text template or an explicit implementation.
// Complex unmatched text stays unavailable for matches until its implementation is tested.
const extensions=root.ModernEffectExtensions||(typeof require==='function'?require('./effects-extensions.js'):null);if(extensions)extensions.extend(registry,data);const leaders=root.ModernLeaderEffects||(typeof require==='function'?require('./leader-effects.js'):null);if(leaders)leaders.extend(registry,data);const series=root.ModernEffectSeries||(typeof require==='function'?require('./effects-series.js'):null);if(series)series.extend(registry,data);const series2=root.ModernEffectSeries2||(typeof require==='function'?require('./effects-series2.js'):null);if(series2)series2.extend(registry,data);const series3=root.ModernEffectSeries3||(typeof require==='function'?require('./effects-series3.js'):null);if(series3)series3.extend(registry,data);const scenarios=root.ModernScenarios||(typeof require==='function'?require('./effects-scenarios.js'):null);if(scenarios)scenarios.extend(registry,data);const series4=root.ModernEffectSeries4||(typeof require==='function'?require('./effects-series4.js'):null);if(series4)series4.extend(registry,data);const series5=root.ModernEffectSeries5||(typeof require==='function'?require('./effects-series5.js'):null);if(series5)series5.extend(registry,data);const series6=root.ModernEffectSeries6||(typeof require==='function'?require('./effects-series6.js'):null);if(series6)series6.extend(registry,data);const series7=root.ModernEffectSeries7||(typeof require==='function'?require('./effects-series7.js'):null);if(series7)series7.extend(registry,data);const series8=root.ModernEffectSeries8||(typeof require==='function'?require('./effects-series8.js'):null);if(series8)series8.extend(registry,data);const series9=root.ModernEffectSeries9||(typeof require==='function'?require('./effects-series9.js'):null);if(series9)series9.extend(registry,data);const series10=root.ModernEffectSeries10||(typeof require==='function'?require('./effects-series10.js'):null);if(series10)series10.extend(registry,data);const series11=root.ModernEffectSeries11||(typeof require==='function'?require('./effects-series11.js'):null);if(series11)series11.extend(registry,data);const series12=root.ModernEffectSeries12||(typeof require==='function'?require('./effects-series12.js'):null);if(series12)series12.extend(registry,data);for(let pass=0;pass<12;pass++)for(const spec of Object.values(registry)){if(spec.unavailableDependency&&spec.requires?.every(id=>registry[id]&&!registry[id].partialPool)){delete spec.partialPool;delete spec.unavailableDependency;}if(spec.requires?.some(id=>!registry[id]||registry[id].partialPool)){spec.partialPool=true;spec.unavailableDependency=true;}}const availability=root.ModernEffectAvailability||(typeof require==='function'?require('./effect-availability.js'):null);if(availability)availability.finalize(registry,data);return registry;
}
const api={build};if(typeof module!=='undefined')module.exports=api;root.ModernCardEffects=api;
})(typeof window!=='undefined'?window:globalThis);
