(function(){'use strict';
const data=GWENT_DATA,registry=ModernCardEffects.build(data),cards=new Map(data.cards.map(c=>[c.id,c])),rules=ModernDeckRules.create(data);
const $=s=>document.querySelector(s),esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const textOverrides={200530:'狂热。指令：对一个敌军单位造成2点伤害，并灌注“每当自身获得增益，对自身造成1点伤害”。',200532:'坚韧。狂热。指令：使一个单位获得3点增益，并灌注“每当自身成为玛哈坎麦酒或金色酒沫的目标，获得2点增益”。冷却：2。'};
const effectText=c=>textOverrides[c.id]|| (c.type_id===1?c.effect_zh.replace(/\s*该能力可?为.*人口上限。\s*/g,''):c.effect_zh);
const factionNames=['中立','怪兽','尼弗迦德','北方领域','松鼠党','史凯利杰','辛迪加'],factionKeys=['neutral','monsters','nilfgaard','northern','scoiatael','skellige','syndicate'];
const key='gwent-modern-v4',read=(k,d)=>{try{return JSON.parse(localStorage.getItem(key+k))??d;}catch{return d;}},write=(k,d)=>localStorage.setItem(key+k,JSON.stringify(d));
const usable=c=>!!registry[c.id]&&!registry[c.id].partialPool;
let battleUI=null;
let screen='home',savedDecks=read(':decks',[]),deck=null,game=null,selected=null,page=0,filter={q:'',faction:'all',type:'all',rarity:'all',effect:'all',ready:false},aiTimer=null,matchId='',lastEvent=0,musicSettings=read(':audio',{music:true,sound:true,musicVolume:.25,effectsVolume:.4});
const leaderDefaults=[132103,200162,201595,202115,200161,202347];
function defaultDeck(leader){
 const l=cards.get(leader),available=data.cards.filter(c=>c.constructible&&usable(c)&&(c.faction_id===0||c.faction_id===l.faction_id||c.secondary_factions.includes(l.faction)));
 const result={id:'starter-'+l.faction_id,name:l.faction+' · '+l.display_name,leader,stratagem:202140,cards:[]},limit=150+l.provisions;let cost=0;
 const score=c=>(c.faction_id===l.faction_id?4:0)+c.provisions+(registry[c.id]?.order?2:0)+(c.type_id===2?1:0);
 const take=(type,target)=>{const sorted=available.filter(c=>type==='unit'?c.type_id===4:c.type_id!==4).sort((a,b)=>score(b)-score(a)||a.id-b.id);let added=0;for(const c of sorted){const cap=c.group==='铜卡'?2:1;while(added<target&&result.cards.filter(id=>id===c.id).length<cap&&result.cards.length<25&&cost+c.provisions+(24-result.cards.length)*4<=limit){result.cards.push(c.id);cost+=c.provisions;added++;}}return added;};
 take('unit',13);take('special',6);take('unit',25-result.cards.length);take('special',25-result.cards.length);
 return result;
}

const starters=leaderDefaults.map(defaultDeck);
const opponents=data.cards.filter(c=>c.type_id===1).sort((a,b)=>a.faction_id-b.faction_id||a.id-b.id).map(c=>({...defaultDeck(c.id),id:'npc-'+c.id}));
let selectedOpponent=String(read(':opponent','random'));
if(selectedOpponent!=='random'&&!opponents.some(d=>String(d.leader)===selectedOpponent))selectedOpponent='random';
let selectedMatch=null,matchChoices=[],leaderFilter='all';
deck=read(':editing',null)||structuredClone(starters[2]);
const tracks={...GWENT_AUDIO_TRACKS};tracks.battle_syndicate=tracks.battle_nilfgaard;
const leaderMusic=Object.entries(tracks).filter(([k])=>k.startsWith('battle_leader_')).map(([,v])=>v);
for(const [i,c] of data.cards.filter(c=>c.type_id===1).entries())if(leaderMusic.length)tracks['battle_leader_'+c.id]=leaderMusic[i%leaderMusic.length];
const audio=new GwentAudio.Director({tracks});
function syncAudio(){const state=game?{...game.state,players:game.state.players.map(p=>({...p,faction:factionKeys[p.faction],leader:p.leader.id}))}:null;audio.sync({screen:screen==='battle'?'game':screen==='library'?'library':screen==='deck'?'deck':'home',state,matchId,settings:musicSettings});}
document.addEventListener('pointerdown',()=>audio.unlock(),{once:true});document.addEventListener('visibilitychange',()=>audio.setHidden(document.hidden));
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),4000);}
function persist(){write(':editing',deck);if(game)write(':match',{id:matchId,state:game.serialize()});}
function statusLabels(u){return GwentStatusIcons.render(u,keywordMap);}
const keywordMap=new Map(data.keywords.map(k=>[k.key,{key:k.key,name:k.description_zh.split(/[：:]/)[0].trim(),description:k.description_zh}]));
keywordMap.set('evolve',{key:'evolve',name:'历变',description:'历变：满足卡面条件时，变为对应的下一形态；触发时机、所在区域与条件以该卡牌说明为准。'});
keywordMap.set('transform',{key:'transform',name:'历变',description:'历变：按卡面指定的能力，变为指定卡牌。'});
function evolutionKey(c){return /历变/.test(effectText(c))?(/\bEvolve\b/i.test(c.effect_en)?'evolve':'transform'):null;}
function cardKeywordKeys(c){return [...new Set([...(evolutionKey(c)?[evolutionKey(c)]:[]),...c.keywords])];}
function evolutionHelp(c){const key=evolutionKey(c);return key?`<div class="card-effect-glossary">${esc(keywordMap.get(key).description)}</div>`:'';}
const visibleKeywords=new Set(['evolve','transform','order','deploy','deathwish','thrive','harmony','symbiosis','formation','zeal','resilient','echo','assimilate','inspire','inspired','tribute','fee','insanity','veteran','bloodthirst','armor','shield','veil','defender','immune','adrenaline','devotion','flanking','patience','bonded','cooldown','sabbath','frost','bleeding','vitality','poison','ambush','berserk','dominance','consume','bounty','profit','vice','grace','infuse','infused','doomed','spying']);
function keywords(c){return cardKeywordKeys(c).filter(k=>visibleKeywords.has(k)).map(k=>keywordMap.get(k)).filter(Boolean);}

function keywordHTML(key,{focusable=false}={}){const k=keywordMap.get(key);return k?`<span class="effect-keyword" data-keyword="${esc(key)}" title=""${focusable?' tabindex="0"':''}>${esc(k.name)}</span>`:'';}
function richEffect(c){
 const byName=new Map(cardKeywordKeys(c).map(key=>{const k=keywordMap.get(key);return k?[k.name,key]:null;}).filter(Boolean));
 const names=[...byName.keys()].sort((a,b)=>b.length-a.length);
 if(!names.length)return esc(effectText(c)||'无能力。');
 const pattern=new RegExp('('+names.map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','g');
 return (effectText(c)||'无能力。').split(pattern).map(part=>byName.has(part)?keywordHTML(byName.get(part),{focusable:true}):esc(part)).join('');
}
let keywordTip=null,keywordTarget=null;
function hideKeywordTooltip(){if(keywordTarget)keywordTarget.removeAttribute('aria-describedby');keywordTarget=null;if(keywordTip)keywordTip.hidden=true;}
function showKeywordTooltip(target){
 const k=keywordMap.get(target.dataset.keyword);if(!k)return;
 hideCardEffectTooltip();
 hideKeywordTooltip();
 if(!keywordTip){keywordTip=document.createElement('div');keywordTip.id='keyword-tooltip';keywordTip.setAttribute('role','tooltip');keywordTip.hidden=true;}
 const host=target.closest('dialog')||document.body;if(keywordTip.parentElement!==host)host.appendChild(keywordTip);
 const colon=k.description.search(/[：:]/),description=colon>=0?k.description.slice(colon+1).trim():k.description;
 keywordTip.innerHTML=`<strong>${esc(k.name)}</strong><p>${esc(description)}</p>`;keywordTip.hidden=false;keywordTarget=target;target.setAttribute('aria-describedby','keyword-tooltip');
 const r=target.getBoundingClientRect(),t=keywordTip.getBoundingClientRect(),gap=10;
 const left=Math.max(8,Math.min(r.left,innerWidth-t.width-8));
 const top=Math.max(8,Math.min(r.bottom+gap+t.height>innerHeight?r.top-t.height-gap:r.bottom+gap,innerHeight-t.height-8));
 keywordTip.style.left=left+'px';keywordTip.style.top=top+'px';
}
document.addEventListener('pointerover',e=>{const target=e.target.closest?.('[data-keyword]');if(target&&target!==keywordTarget)showKeywordTooltip(target);});
document.addEventListener('pointerout',e=>{if(keywordTarget&&e.target.closest?.('[data-keyword]')===keywordTarget&&!keywordTarget.contains(e.relatedTarget))hideKeywordTooltip();});
document.addEventListener('focusin',e=>{const target=e.target.closest?.('[data-keyword]');if(target)showKeywordTooltip(target);});
document.addEventListener('focusout',e=>{if(e.target===keywordTarget)hideKeywordTooltip();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideKeywordTooltip();});
document.addEventListener('scroll',hideKeywordTooltip,true);window.addEventListener('resize',hideKeywordTooltip);
document.addEventListener('close',hideKeywordTooltip,true);
let cardEffectTip=null,cardEffectTarget=null,cardEffectPending=null,cardEffectTimer=null,cardPointerDown=false;
function effectPreviewCard(node){
 const card=node?.closest?.('.card[data-card-id],[data-effect-card]');
 return card&&!card.classList.contains('facedown')&&(card.matches('.battle [data-effect-card]')||card.matches('.hand [data-hand]')||card.matches('#choices[open] .choice-grid [data-pick]')||card.matches('#choices[open] .revealed-cards .card'))?card:null;
}
function hideCardEffectTooltip(){
 clearTimeout(cardEffectTimer);cardEffectTimer=null;cardEffectPending=null;
 if(cardEffectTarget){const ids=(cardEffectTarget.getAttribute('aria-describedby')||'').split(/\s+/).filter(id=>id&&id!=='card-effect-tooltip');if(ids.length)cardEffectTarget.setAttribute('aria-describedby',ids.join(' '));else cardEffectTarget.removeAttribute('aria-describedby');}
 cardEffectTarget=null;if(cardEffectTip)cardEffectTip.hidden=true;
}
function showCardEffectTooltip(target){
 if(battleUI?.dragging||!target.isConnected||!effectPreviewCard(target))return;
 const c=cards.get(Number(target.dataset.effectCard||target.dataset.cardId));if(!c)return;
 hideCardEffectTooltip();hideKeywordTooltip();
 if(!cardEffectTip){cardEffectTip=document.createElement('div');cardEffectTip.id='card-effect-tooltip';cardEffectTip.setAttribute('role','tooltip');cardEffectTip.hidden=true;}
 // Keep the preview in the modal's top layer during mulligan and card choices.
 const host=target.closest('dialog[open]')||document.body;if(cardEffectTip.parentElement!==host)host.appendChild(cardEffectTip);
 const unit=target.dataset.effectUid&&game?.locate(target.dataset.effectUid)?.u,blessing=unit?.renfriBlessing&&cards.get(unit.renfriBlessing);
 let description=effectText(c)||'无能力。';if(blessing)description+='\n\n'+blessing.display_name+'\n'+effectText(blessing);
 if(unit&&registry[c.id]?.order)description+='\n\n'+(unit.cooldown>0?'冷却：'+unit.cooldown:unit.orderUsed?'本次能力已使用':'剩余充能：'+unit.charges);
 cardEffectTip.innerHTML=`<strong>${esc(c.display_name)}</strong><p>${esc(description)}</p>${evolutionHelp(c)}`;
 cardEffectTip.hidden=false;cardEffectTarget=target;
 target.setAttribute('aria-describedby',[target.getAttribute('aria-describedby'),'card-effect-tooltip'].filter(Boolean).join(' '));
 const r=target.getBoundingClientRect(),t=cardEffectTip.getBoundingClientRect(),gap=12,margin=10;
 let left=r.left+(r.width-t.width)/2,top=r.top-t.height-gap;
 if(!target.closest('.hand')&&innerWidth-r.right>=t.width+gap+margin){left=r.right+gap;top=r.top;}
 else if(!target.closest('.hand')&&r.left>=t.width+gap+margin){left=r.left-t.width-gap;top=r.top;}
 else if(top<margin)top=r.bottom+gap;
 cardEffectTip.style.left=Math.max(margin,Math.min(left,innerWidth-t.width-margin))+'px';
 cardEffectTip.style.top=Math.max(margin,Math.min(top,innerHeight-t.height-margin))+'px';
}
document.addEventListener('pointerover',e=>{
 if(e.pointerType==='touch')return;
 const target=effectPreviewCard(e.target);if(!target)return;
 if(e.target.closest('[data-keyword]')){hideCardEffectTooltip();return;}
 if(target===cardEffectTarget||target===cardEffectPending)return;
 hideCardEffectTooltip();cardEffectPending=target;
 cardEffectTimer=setTimeout(()=>showCardEffectTooltip(target),180);
});
document.addEventListener('pointerout',e=>{
 const target=cardEffectTarget||cardEffectPending;
 if(target&&target.contains(e.target)&&!target.contains(e.relatedTarget))hideCardEffectTooltip();
});
document.addEventListener('focusin',e=>{const target=effectPreviewCard(e.target);if(target&&e.target===target&&!cardPointerDown)showCardEffectTooltip(target);});
document.addEventListener('focusout',e=>{if(cardEffectTarget?.contains(e.target)&&!cardEffectTarget.contains(e.relatedTarget))hideCardEffectTooltip();});
document.addEventListener('pointerdown',()=>{cardPointerDown=true;hideCardEffectTooltip();},true);
document.addEventListener('pointerup',()=>{cardPointerDown=false;},true);
document.addEventListener('pointercancel',()=>{cardPointerDown=false;},true);
document.addEventListener('click',hideCardEffectTooltip,true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideCardEffectTooltip();});
document.addEventListener('scroll',hideCardEffectTooltip,true);
document.addEventListener('close',hideCardEffectTooltip,true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hideCardEffectTooltip();});
window.addEventListener('resize',hideCardEffectTooltip);window.addEventListener('blur',()=>{cardPointerDown=false;hideCardEffectTooltip();});
function leaderIcon(c){return c.images.ability_img_path?.local||c.art;}
// These two non-constructible records remain in the source snapshot, but their
// current game role is unconfirmed. Keep definitions available without listing them.
const unlistedCatalogIds=new Set([202892,203189]);
const catalogVisible=c=>c.role!=='内部数据项'&&!unlistedCatalogIds.has(c.id);
const renfriFamily=[203088,...Array.from({length:14},(_,i)=>203172+i)];
function relatedCards(c){
 const family=renfriFamily.includes(c.id)?new Set(renfriFamily):null;
 return data.cards.filter(t=>t.id!==c.id&&catalogVisible(t)&&(family?family.has(t.id):t.art===c.art));
}
function relatedHTML(c){
 const related=relatedCards(c);if(!related.length)return'';
 return `<section class="related-cards"><h3>关联卡牌</h3><div class="related-card-list">${related.map(t=>`<button data-detail="${t.id}"><img src="${esc(t.art)}" alt="" class="${t.art_kind==='ability'?'ability-thumbnail':''}"><span>${esc(t.display_name)}<small>${t.constructible?'可构筑牌':t.art_kind==='ability'?'能力选项':t.type_id===8?'衍生神器':'形态／效果选项'}</small></span></button>`).join('')}</div></section>`;
}

function cardHTML(c,u,attrs=''){
 if(u?.faceDown&&u.owner===1)return `<button class="card facedown" ${attrs.replace(/data-detail="[^"]*"/g,'')} title="未翻开的陷阱"><span class="cardname">陷阱</span></button>`;
 const hoverPreview=/\bdata-(hand|pick)=/.test(attrs);
 const labels=keywords(c),type=c.art_kind==='ability'?['leader','能力选项']:({1:['leader','领袖能力'],2:['special','特殊牌'],8:['artifact','神器'],16:['stratagem','战术牌']})[c.type_id]||['card','卡牌'];
 const badge=c.type_id===4?`<span class="power ${GwentStatusIcons.powerClass(u,c.power)}" aria-label="战力">${u?.power??c.power}</span>`:`<span class="power type-badge" aria-label="${type[1]}" title="${type[1]}"><img class="type-icon" src="assets/ui/type-${type[0]}.svg" alt=""></span>`;
 return `<button class="card ${c.group==='金卡'?'gold':'bronze'} ${c.type_id===1?'leader-card':''} ${c.art_kind==='ability'?'ability-card':''}" data-card-id="${c.id}" style="background-image:url('${esc(c.art)}');--faction-color:var(--faction-${c.faction_id})" ${attrs} aria-label="${esc(c.display_name)}"${hoverPreview?'':` title="${esc(c.display_name)}"`}>${badge}<span class="status">${statusLabels(u)}</span><span class="card-caption"><span class="cardname">${esc(c.display_name)}</span><span class="card-keywords">${labels.slice(0,3).map(k=>keywordHTML(k.key)).join(' · ')}</span></span>${c.art_kind==='ability'?'':`<span class="cost" aria-label="${c.type_id===1?'构筑上限增加':'人口费用'}">${c.type_id===1?'+':''}${c.provisions}</span>`}</button>`;
}
function entry(c,{add=false,pick=null,unit=null,zoneContext=null}={}){const count=deck.cards.filter(id=>id===c.id).length,cap=c.group==='铜卡'?2:1;return`<article class="card-entry">${cardHTML(c,unit,pick?`data-pick="${esc(pick)}"`:`data-detail="${c.id}"${zoneContext?` data-zone-context="${esc(zoneContext)}"`:""}`)}<div class="meta" title="${esc(c.categories_zh.join(' / ')||c.faction)}">${esc(c.categories_zh.join(' / ')||c.faction)}</div>${add?`<button class="add" data-add="${c.id}" ${count>=cap?'disabled':''}>${count?`已投入 ${count} / ${cap}`:'＋ 加入牌组'}</button>`:''}</article>`;}
function render(){
 clearTimeout(aiTimer);battleUI?.cancelDrag();hideKeywordTooltip();hideCardEffectTooltip();document.body.dataset.screen=screen;
 $('#app').innerHTML=`<header><button class="brand" data-nav="home" aria-label="返回酒馆"><img src="assets/ui/gwent-192.png" alt=""><span>GWENT<small>巫师之昆特牌</small></span></button><nav>${screen==='home'?'':[['home','返回酒馆'],['library','卡片图鉴'],['deck','编辑卡组'],...(game?[['battle','当前对局']]:[])].map(([id,n])=>`<button data-nav="${id}" class="${screen===id?'active':''}">${n}</button>`).join('')}<button class="sound-button" data-action="sound" aria-label="${musicSettings.music?'关闭':'开启'}配乐">${musicSettings.music?'♫':'♪'}<span>${musicSettings.music?'配乐开启':'配乐关闭'}</span></button></nav></header><main class="screen-${screen}">${screen==='home'?home():screen==='deck'?editor():screen==='library'?library():screen==='match'?matchPicker():battle()}</main>`;
 if(screen==='deck'||screen==='library')renderList();syncAudio();if(screen==='battle'){presentChoice();animate();scheduleAI();}
}
function deckPreview(d){const ids=[...new Set(d.cards)].sort((a,b)=>cards.get(b).provisions-cards.get(a).provisions).slice(0,3);return`<div class="representatives">${ids.map(id=>`<img class="${cards.get(id)?.group==='金卡'?'gold':'bronze'}" src="${esc(cards.get(id)?.art)}" alt="${esc(cards.get(id)?.display_name)}">`).join('')}</div>`;}
function home(){return`<section class="tavern-menu"><div class="tavern-title"><div class="title-latin">GWENT</div><h1>巫师之昆特牌</h1><div class="title-ornament" aria-hidden="true"></div></div><div class="tavern-actions"><button data-action="quick"><img src="assets/ui/menu-battle.svg" alt=""><span>开始对战</span><i aria-hidden="true">◆</i></button><button data-nav="library"><img src="assets/ui/menu-cards.svg" alt=""><span>卡片图鉴</span><i aria-hidden="true">◆</i></button><button data-nav="deck"><img src="assets/ui/menu-quill.svg" alt=""><span>编辑卡组</span><i aria-hidden="true">◆</i></button></div></section>`;}

function filters(){
 const types=screen==='deck'?[['all','全部类型'],['4','单位'],['2','特殊牌'],['8','神器']]:[['all','全部可构筑牌'],['4','可构筑单位'],['2','可构筑特殊牌'],['8','可构筑神器'],['1','领袖能力'],['16','战术牌'],['token','衍生／形态／选项']];
 const effects=[...keywordMap.values()].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
 return`<div class="toolbar"><input id="search" type="search" placeholder="搜索卡名、类别或效果" value="${esc(filter.q)}" aria-label="搜索卡牌"><select id="filter-faction" aria-label="阵营"><option value="all">全部阵营</option>${factionNames.map((n,i)=>`<option value="${i}" ${filter.faction===String(i)?'selected':''}>${n}</option>`).join('')}</select><select id="filter-type" aria-label="卡牌类型">${types.map(([v,n])=>`<option value="${v}" ${filter.type===v?'selected':''}>${n}</option>`).join('')}</select><select id="filter-rarity" aria-label="稀有度"><option value="all">全部稀有度</option><optgroup label="卡框">${[['gold','金卡'],['bronze','铜卡']].map(([v,n])=>`<option value="${v}" ${filter.rarity===v?'selected':''}>${n}</option>`).join('')}</optgroup><optgroup label="稀有度">${[['5','普通'],['15','稀有'],['20','史诗'],['25','传奇']].map(([v,n])=>`<option value="${v}" ${filter.rarity===v?'selected':''}>${n}</option>`).join('')}</optgroup></select><select id="filter-effect" aria-label="技能效果"><option value="all">全部效果</option>${effects.map(k=>`<option value="${esc(k.key)}" ${filter.effect===k.key?'selected':''}>${esc(k.key==='evolve'?'历变（阶段形态）':k.key==='transform'?'历变（变形指令）':k.name)}</option>`).join('')}</select><button class="filter-reset" data-action="reset-filters">重置筛选</button></div><p id="count" class="muted small"></p><div id="cards-list" class="card-grid"></div><div id="paging" class="paging"></div>`;
}
function library(){return`<div class="page-heading"><div><span class="eyebrow">藏牌之书</span><h2>卡片图鉴</h2></div><img class="heading-ornament" src="assets/ui/ornament-rule.svg" alt=""></div>${filters()}`;}
function editor(){const v=rules.validate(deck),counts=new Map(),leader=cards.get(deck.leader);for(const id of deck.cards)counts.set(id,(counts.get(id)||0)+1);return`<div class="editor"><section><div class="page-heading"><div><span class="eyebrow">筹备你的下一场胜利</span><h2>编辑卡组</h2></div></div>${filters()}</section><aside class="panel deck-panel"><div class="deck-panel-heading"><h3>我的牌组</h3><button data-action="new-deck" title="新建牌组">＋ 新建</button></div><label class="field-label" for="saved-deck">已保存</label><select id="saved-deck"><option value="">选择牌组…</option>${savedDecks.map(d=>`<option value="${esc(d.id)}" ${d.id===deck.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select><label class="field-label" for="deck-name">牌组名称</label><input id="deck-name" value="${esc(deck.name)}" aria-label="牌组名称"><button class="leader-selection" data-action="choose-leader"><img src="${esc(leaderIcon(leader))}" alt="${esc(leader.display_name)}"><span><small>${esc(leader.faction)}</small><strong>${esc(leader.display_name)}</strong><em>更换领袖能力 ›</em></span></button><div class="deck-totals"><div><b>${v.size}</b><small>卡牌 / 至少25</small></div><div><b>${v.units}</b><small>单位 / 至少13</small></div><div class="${v.provisions>v.limit?'over-budget':''}"><b>${v.provisions}<span>/${v.limit}</span></b><small>人口费用</small></div></div><label class="field-label" for="stratagem">先手战术牌</label><select id="stratagem" aria-label="先手战术牌">${data.cards.filter(c=>c.type_id===16&&(c.faction_id===0||c.faction_id===leader.faction_id)).map(c=>`<option value="${c.id}" ${deck.stratagem===c.id?'selected':''}>${esc(c.display_name)}</option>`).join('')}</select><div class="deck-actions"><button class="primary" data-action="save-deck">保存卡组</button><button data-action="save-copy">另存为</button><button data-action="start">开始对战</button></div>${!v.ok?`<p class="errors">${v.errors.slice(0,5).map(esc).join('<br>')}</p>`:''}<div class="deck-list">${[...counts].map(([id,n])=>{const c=cards.get(id);return`<div class="deck-row"><img src="${esc(c.art)}" alt=""><button class="deck-card-name" data-detail="${id}">${esc(c.display_name)}</button><b>×${n}</b><button data-remove="${id}" aria-label="移除${esc(c.display_name)}">−</button></div>`;}).join('')||'<p class="empty-deck">从左侧挑选卡牌，组成你的牌组。</p>'}</div><div class="deck-file-actions"><button data-action="export-deck">导出牌组</button><button data-action="import-deck">导入牌组</button><button data-detail="${deck.leader}">领袖详情</button></div><input class="hidden" id="import-file" type="file" accept="application/json"></aside></div>`;}
function openMatchPicker(){
 selectedMatch=null;matchChoices=[];const seen=new Set();
 const add=(d,source,force=false)=>{const signature=JSON.stringify([d.leader,d.stratagem,[...d.cards].sort((a,b)=>a-b)]);if(seen.has(signature)&&!force)return;seen.add(signature);matchChoices.push({deck:structuredClone(d),source});};
 savedDecks.forEach(d=>add(d,'我的牌组',true));if(deck.cards.length)add(deck,'当前牌组');starters.forEach(d=>add(d,'旅店牌组'));
 screen='match';render();
}
function opponentPicker(){
 const opponent=opponents.find(d=>String(d.leader)===selectedOpponent),leader=opponent&&cards.get(opponent.leader);
 return`<section class="match-opponent"><label class="field-label" for="opponent">选择对手</label><select id="opponent"><option value="random" ${selectedOpponent==='random'?'selected':''}>随机对手</option>${factionNames.slice(1).map((name,i)=>`<optgroup label="${esc(name)}">${opponents.filter(d=>cards.get(d.leader).faction_id===i+1).map(d=>`<option value="${d.leader}" ${selectedOpponent===String(d.leader)?'selected':''}>${esc(cards.get(d.leader).display_name)}</option>`).join('')}</optgroup>`).join('')}</select><div class="opponent-preview" aria-live="polite">${leader?`<div class="opponent-heading"><img src="${esc(leaderIcon(leader))}" alt=""><div><span class="eyebrow">${esc(leader.faction)}</span><h4>${esc(leader.display_name)}</h4></div></div><div class="effect">${richEffect(leader)}</div>`:'<div class="opponent-heading"><img src="assets/ui/menu-cards.svg" alt=""><div><h4>随机对手</h4><p>六大阵营 · 开战时揭晓</p></div></div>'}</div></section>`;
}
function matchPicker(){
 const selected=selectedMatch===null?null:matchChoices[selectedMatch],v=selected&&rules.validate(selected.deck,{requireImplemented:true,registry}),leader=selected&&cards.get(selected.deck.leader),saved=read(':match',null);
 return`<div class="page-heading"><div><span class="eyebrow">落座之前</span><h2>选择牌组与对手</h2></div>${saved&&saved.state.phase!=='finished'?'<button data-action="resume">继续未完的牌局</button>':''}</div><div class="match-layout"><section class="match-decks">${matchChoices.map(({deck:d,source},i)=>{const l=cards.get(d.leader),check=rules.validate(d,{requireImplemented:true,registry});return`<button class="match-deck ${selectedMatch===i?'selected':''}" data-match-deck="${i}" aria-pressed="${selectedMatch===i}"><div class="match-deck-heading"><img src="${esc(leaderIcon(l))}" alt="${esc(l.display_name)}"><span><small>${esc(source)} · ${esc(l.faction)}</small><strong>${esc(d.name)}</strong></span><i>${selectedMatch===i?'◆':'◇'}</i></div>${deckPreview(d)}<div class="match-deck-meta"><span>${esc(l.display_name)}</span><span>${d.cards.length} 张 · ${check.provisions}/${check.limit}</span></div>${!check.ok?'<p class="errors">需要调整构筑</p>':''}</button>`;}).join('')}</section><aside class="panel match-confirm">${selected?`<section class="match-player"><div class="match-player-heading"><img class="match-leader-art" src="${esc(leader.art)}" alt="${esc(leader.display_name)}"><div><span class="eyebrow">己方 · ${esc(leader.faction)}</span><h3>${esc(leader.display_name)}</h3><p class="chosen-deck-name">${esc(selected.deck.name)}</p></div></div><div class="effect">${richEffect(leader)}</div>${!v.ok?`<p class="errors">${v.errors.map(esc).join('<br>')}</p>`:''}</section>`:'<div class="empty-selection"><img src="assets/ui/menu-cards.svg" alt=""><h3>选择你的牌组</h3><p>牌桌已经备好。</p></div>'}${opponentPicker()}<button class="primary" data-action="confirm-match" ${v?.ok?'':'disabled'}>确认，开始对战</button><button data-action="edit-match">${selected?'编辑此牌组':'编辑卡组'}</button></aside></div>`;
}
function showLeaderPicker(){const el=$('#detail');leaderFilter=String(cards.get(deck.leader).faction_id);el.innerHTML=`<div class="dialog-heading"><div><span class="eyebrow">率领你的牌组</span><h2>选择领袖能力</h2></div><button data-action="close-detail" aria-label="关闭领袖选择">关闭</button></div><div class="faction-tabs">${factionNames.slice(1).map((name,i)=>`<button data-leader-faction="${i+1}" class="${leaderFilter===String(i+1)?'active':''}">${name}</button>`).join('')}</div><div id="leader-options" class="leader-options"></div>`;renderLeaderOptions();el.showModal();}
function renderLeaderOptions(){hideKeywordTooltip();const list=data.cards.filter(c=>c.type_id===1&&String(c.faction_id)===leaderFilter);$('#leader-options').innerHTML=list.map(c=>`<article class="leader-option ${c.id===deck.leader?'selected':''}"><button class="leader-art-button" data-detail="${c.id}" aria-label="查看${esc(c.display_name)}"><img src="${esc(c.art)}" alt="${esc(c.display_name)}"></button><div><h3>${esc(c.display_name)}</h3><p class="leader-limit">人口上限 ${150+c.provisions}</p><div class="effect">${richEffect(c)}</div><button class="primary" data-select-leader="${c.id}">${c.id===deck.leader?'当前领袖':'选择此能力'}</button></div></article>`).join('');}
function selectLeader(id){const c=cards.get(id);if(!c||c.type_id!==1)return;if(c.faction_id===cards.get(deck.leader).faction_id)deck.leader=id;else deck=structuredClone(savedDecks.find(d=>d.leader===id)||defaultDeck(id));filter={q:'',faction:'all',type:'all',rarity:'all',effect:'all',ready:false};page=0;persist();$('#detail').close();render();}
function saveDeck(copy=false){deck.name=$('#deck-name').value.trim()||'未命名牌组';if(copy||deck.id.startsWith('starter-'))deck.id='deck-'+crypto.randomUUID();const i=savedDecks.findIndex(d=>d.id===deck.id);if(i>=0)savedDecks[i]=structuredClone(deck);else savedDecks.push(structuredClone(deck));write(':decks',savedDecks);persist();render();toast('已保存：'+deck.name);}
function filtered(){let list=data.cards.filter(catalogVisible);if(screen==='library'&&!['1','16','token'].includes(filter.type))list=list.filter(c=>c.constructible);if(screen==='deck')list=list.filter(c=>c.constructible&&(c.faction_id===0||c.faction_id===cards.get(deck.leader).faction_id||c.secondary_factions.includes(cards.get(deck.leader).faction)));
 if(filter.q){const q=filter.q.toLocaleLowerCase();list=list.filter(c=>(c.display_name+' '+c.name_en+' '+c.categories_zh.join(' ')+' '+c.effect_zh).toLocaleLowerCase().includes(q));}if(filter.faction!=='all')list=list.filter(c=>String(c.faction_id)===filter.faction);if(filter.type==='token')list=list.filter(c=>c.role==='衍生物／变形／选项');else if(filter.type!=='all')list=list.filter(c=>c.type_id===Number(filter.type));if(filter.rarity==='gold'||filter.rarity==='bronze')list=list.filter(c=>c.group===(filter.rarity==='gold'?'金卡':'铜卡'));else if(filter.rarity!=='all')list=list.filter(c=>c.rarity_id===Number(filter.rarity));if(filter.effect!=='all')list=list.filter(c=>cardKeywordKeys(c).includes(filter.effect));if(filter.ready)list=list.filter(usable);return list.sort((a,b)=>a.faction_id-b.faction_id||b.provisions-a.provisions||a.id-b.id);}
function renderList(){hideKeywordTooltip();const all=filtered(),pages=Math.max(1,Math.ceil(all.length/24));page=Math.min(page,pages-1);$('#count').textContent=`${all.length} 张卡牌 · 第 ${page+1} / ${pages} 页`;$('#cards-list').innerHTML=all.slice(page*24,(page+1)*24).map(c=>entry(c,{add:screen==='deck'})).join('');$('#paging').innerHTML=`<button data-page="${page-1}" ${page===0?'disabled':''}>上一页</button><span>${page+1} / ${pages}</span><button data-page="${page+1}" ${page+1>=pages?'disabled':''}>下一页</button>`;}
function showDetail(id,zoneContext=null){hideKeywordTooltip();hideCardEffectTooltip();const c=cards.get(Number(id));if(!c)return;const el=$('#detail');el.innerHTML=`<button class="close" data-action="close-detail" aria-label="关闭卡牌详情">关闭</button>${zoneContext?`<button class="zone-back" data-zone="${esc(zoneContext)}">返回${zoneContext.endsWith(":banished")?"放逐区":"弃牌区"}</button>`:""}<div class="detail-content"><figure class="detail-art ${c.group==='金卡'?'gold':'bronze'} ${c.art_kind==='ability'?'ability-art':''}"><img src="${esc(c.art)}" alt="${esc(c.display_name)}"></figure><section><div class="eyebrow">${esc(c.faction)} · ${c.type_id===1?'领袖能力':!c.constructible&&c.role==='衍生物／变形／选项'?(c.art_kind==='ability'?'能力选项':'衍生／形态／选项'):esc(c.group)}</div><h2>${esc(c.display_name)}</h2><p class="detail-categories">${esc(c.categories_zh.join(' / '))}</p><div class="detail-stats">${c.type_id===4?`<span>战力 <b>${c.power}</b></span>${c.armour?`<span>护甲 <b>${c.armour}</b></span>`:''}`:''}${c.art_kind==='ability'?'':`<span>${c.type_id===1?'人口上限':'人口费用'} <b>${c.type_id===1?150+c.provisions:c.provisions}</b></span>`}</div><div class="effect">${richEffect(c)}</div>${c.flavor_zh?`<p class="flavor">${esc(c.flavor_zh)}</p>`:''}${relatedHTML(c)}</section></div>`;if(!el.open)el.showModal();el.scrollTop=0;}
function showZone(owner,zone){
 if(!game||![0,1].includes(owner)||!['grave','banished'].includes(zone))return;
 hideKeywordTooltip();hideCardEffectTooltip();battleUI.cancelDrag();
 const name=zone==='banished'?'放逐区':'弃牌区',units=game.state.players[owner][zone]||[],el=$('#detail');
 el.innerHTML=`<button data-action="close-detail">关闭</button><h2>${owner?'对手':'己方'}${name} · ${units.length}</h2>${units.length?`<div class="choice-grid">${units.map(u=>entry(cards.get(u.id),{unit:u,zoneContext:owner+':'+zone})).join('')}</div>`:`<p class="empty-zone">${name}暂无卡牌。</p>`}`;
 if(!el.open)el.showModal();el.scrollTop=0;
}
function begin(d,opponentId=selectedOpponent){
 const validation=rules.validate(d,{requireImplemented:true,registry});if(!validation.ok)throw Error(validation.errors.join('；'));
 const opponent=opponentId==='random'?opponents[Math.floor(Math.random()*opponents.length)]:opponents.find(x=>String(x.leader)===String(opponentId));
 if(!opponent)throw Error('请选择有效的对手。');
 const enemyValidation=rules.validate(opponent,{requireImplemented:true,registry});if(!enemyValidation.ok)throw Error(enemyValidation.errors.join('；'));
 game=new ModernGwent.Game(data,registry,{playerDeck:structuredClone(d),enemyDeck:structuredClone(opponent),seed:Date.now()>>>0});matchId=String(Date.now());selected=null;lastEvent=0;screen='battle';persist();render();
}
function battle(){if(!game)return'';const s=game.state,p=s.players[0],e=s.players[1];const bar=(o)=>{const p=s.players[o],leader=cards.get(p.leader.id);return`<div class="player-bar"><div class="player-identity"><span>${o?'对手':'你'}</span><button class="identity-ability" data-detail="${leader.id}" data-effect-card="${leader.id}" data-effect-uid="${p.leader.uid}" aria-label="${o?'对手':'己方'}领袖：${esc(leader.display_name)}"><img src="${esc(leaderIcon(leader))}" alt=""><span>${esc(leader.display_name)}</span></button><span class="gems">${'◆'.repeat(p.wins)}${'◇'.repeat(2-p.wins)}</span>${p.stratagem?`<button class="identity-stratagem" data-detail="${p.stratagem.id}" data-effect-card="${p.stratagem.id}" data-effect-uid="${p.stratagem.uid}" aria-label="${o?'对手':'己方'}战术：${esc(cards.get(p.stratagem.id).display_name)}"><img src="${esc(cards.get(p.stratagem.id).art)}" alt=""><span>${esc(cards.get(p.stratagem.id).display_name)}</span></button>`:''}</div><span class="score">${game.score(o)}</span></div>`;};
 const placement=battleUI.rowChoice(),action=placement?{kind:'row',pending:placement.pending}:null,legal=action?battleUI.legalRows(action):[];
 const rows=(o,order)=>order.map(row=>{const list=s.players[o].rows[row],canPlace=legal.some(r=>r.owner===o&&r.row===row);return`<div class="combat-row ${o?'enemy':''} ${canPlace?'drop-eligible':''}" data-owner="${o}" data-row="${row}" aria-label="${o?'对方':'己方'}${row==='melee'?'近战':'远程'}列"><div class="row-name">${row==='melee'?'近战':'远程'}</div><div class="row-cards">${list.map(u=>`<div class="board-piece">${cardHTML(cards.get(u.id),u,`data-detail="${u.id}" data-uid="${u.uid}"`)}${o===0&&game.canSpring(u)?`<button class="piece-action" data-spring="${u.uid}">翻开</button>`:o===0&&canOrder(u)?`<button class="piece-action" data-order="${u.uid}">指令 ${u.charges}</button>`:o===0&&canFee(u)?`<button class="piece-action" data-fee="${u.uid}">费用 ${typeof registry[u.id].feeCost==='function'?registry[u.id].feeCost(game,u):registry[u.id].feeCost}</button>`:''}</div>`).join('')}</div><span class="weather">${Object.entries(s.players[o].weather[row]).map(([k,v])=>({frost:'霜',rain:'雨',fog:'雾',storm:'风暴',cataclysm:'灾变',blood_moon:'血月',dragons_dream:'龙之梦'}[k]+' '+v)).join(' · ')}</span></div>`;}).join('');
 let result='';if(['round_end','finished'].includes(s.phase)){const winner=s.phase==='finished'?s.winner:s.lastRound.winner;result=`<div class="panel round-result ${winner===1?'result-loss':''}" role="status" aria-live="polite"><h2>${s.phase==='finished'?(winner===null?'平局':winner===0?'胜利':'失利'):(winner===null?'小局平局':winner===0?'小局胜利':'小局失利')}</h2><strong>${s.lastRound.points[0]} : ${s.lastRound.points[1]}</strong><button class="primary" data-action="${s.phase==='finished'?'home':'next-round'}">${s.phase==='finished'?'返回大厅':'下一小局'}</button></div>`;}
 const dock=placement?`<section class="placement-dock">${cardHTML(cards.get(placement.sourceId),null,'data-row-drag="true"')}<p>${placement.inserts?'拖至战列打出':'拖动以选择效果战列'}</p></section>`:'';
 return`<div class="battle"><section class="battle-board"><div class="spell-drop-zone" data-spell-drop aria-hidden="true"><span>松开施放</span></div>${result}${bar(1)}${rows(1,['ranged','melee'])}<div class="round-divider">第 ${s.round} 局 · ${s.phase==='mulligan'?'调度手牌':s.active===0?'你的回合':'对手的回合'}</div>${rows(0,['melee','ranged'])}${bar(0)}<div class="hand">${p.hand.map(u=>cardHTML(cards.get(u.id),u,`data-hand="${u.uid}" class-extra="${u.uid===selected?'selected':''}"`)).join('')}</div></section><aside class="battle-side">${dock}<section class="panel"><button class="battle-leader" data-detail="${p.leader.id}" data-effect-card="${p.leader.id}" data-effect-uid="${p.leader.uid}"><img src="${esc(leaderIcon(cards.get(p.leader.id)))}" alt="${esc(cards.get(p.leader.id).display_name)}"><h3>${esc(cards.get(p.leader.id).display_name)}</h3></button><div class="effect">${richEffect(cards.get(p.leader.id))}${p.leader.renfriBlessing?"<hr>"+richEffect(cards.get(p.leader.renfriBlessing)):""}</div><p>金币 ${p.coins} / 9</p><div class="actions"><button data-order="${p.leader.uid}" data-effect-card="${p.leader.id}" data-effect-uid="${p.leader.uid}" ${canOrder(p.leader)?'':'disabled'}>使用领袖 · ${p.leader.charges}</button>${p.stratagem?`<button data-order="${p.stratagem.uid}" data-effect-card="${p.stratagem.id}" data-effect-uid="${p.stratagem.uid}" ${canOrder(p.stratagem)?'':'disabled'}>使用${cards.get(p.stratagem.id).display_name}</button>`:''}<button class="primary" data-action="end-turn" ${s.active!==0||s.phase!=='playing'||s.pending||!p.played&&p.hand.length?'disabled':''}>结束回合</button><button data-action="pass" ${s.active!==0||s.phase!=='playing'||s.pending||p.acted&&p.hand.length?'disabled':''}>停牌</button>${selected?'<button data-action="discard">丢弃所选手牌</button><button data-action="cancel-select">取消选择</button>':''}</div></section><section class="panel"><p>己方牌堆 ${p.deck.length} · 弃牌区 ${p.grave.length}</p><p>对手牌堆 ${e.deck.length} · 手牌 ${e.hand.length}</p><div class="actions"><button data-zone="0:grave">己方弃牌区</button><button data-zone="1:grave">对手弃牌区</button><button data-zone="0:banished">己方放逐区 · ${p.banished.length}</button><button data-zone="1:banished">对手放逐区 · ${e.banished.length}</button><button data-action="save-match">保存进度</button></div></section><section class="panel battle-log">${s.log.slice(-15).map(esc).join('<br>')||'单位拖至战列放置；法术拖至战场上方施放。'}</section></aside></div>`;
}
function canOrder(u){const s=game.state,sp=registry[u.id];return s.phase==='playing'&&s.active===0&&!s.pending&&!u.locked&&sp?.order&&(!sp.orderRows||sp.orderRows.includes(u.row))&&(!sp.orderCondition||sp.orderCondition(game,u))&&!u.orderUsed&&u.charges>0&&!u.cooldown&&(u.zone!=='board'||u.ready);}
function canFee(u){return game.state.active===0&&game.canFee(u);}
let choiceSelection=null;
function revealedCards(items){return`<div class="revealed-cards">${items.filter(u=>cards.has(u.id)).map((u,i)=>`<div class="revealed-card">${entry(cards.get(u.id),{unit:u.uid?u:null})}<p>${i+1}. ${esc(cards.get(u.id).display_name)}</p>${u.zone?`<small>${u.owner===0?'己方':'对手'} · ${({deck:'牌堆',hand:'手牌',grave:'弃牌区',banished:'放逐区'})[u.zone]||'卡牌'}</small>`:''}</div>`).join('')}</div>`;}
function presentChoice(){
 hideKeywordTooltip();hideCardEffectTooltip();const s=game.state,el=$('#choices');if(el.open)el.close();
 if(s.phase==='mulligan'&&!s.players[0].mulliganDone){choiceSelection=null;const p=s.players[0];el.innerHTML=`<h2>调度手牌</h2><p>剩余 ${p.mulligan} 次机会 · 点击要替换的牌</p><div class="choice-grid">${p.hand.map(u=>entry(cards.get(u.id),{pick:'mulligan:'+u.uid,unit:u})).join('')}</div><button class="primary" data-action="mulligan-ready">完成调度</button>`;el.showModal();return;}
 const p=s.pending;
 if(p?.kind==='reveal'){
  choiceSelection=null;const source=cards.get(p.op.sourceId);
  el.innerHTML=`<h2>揭示卡牌</h2><p>${esc(source?.display_name||'卡牌效果')}</p>${revealedCards(p.op.cards)}<button id="confirm-reveal" class="primary">继续结算</button>`;
  $('#confirm-reveal').onclick=()=>act(()=>game.resolve('continue'));el.showModal();return;
 }
 if(!p||p.owner!==0||['row','anyRow'].includes(p.kind)){choiceSelection=null;return;}
 if(choiceSelection?.game!==game||choiceSelection.pending!==p)choiceSelection={game,pending:p,values:[]};
 let chosen=choiceSelection.values;
 el.innerHTML=`<h2>${p.kind==='target'?'选择目标':p.kind==='card'?'选择创造的卡牌':'选择效果'}</h2><p>${esc(game.card(game.locate(p.op.source||p.op.uid)?.u)?.display_name||'卡牌效果')} · 需要选择 ${p.required} 项${p.op.requiredStatus==='spying'?' · 仅限具有潜伏的敌军单位':''}</p>${p.op.inspection?`<h3>${esc(p.op.inspection.title)}</h3>${revealedCards(p.op.inspection.cards)}`:''}<p id="choice-progress" role="status" aria-live="polite"></p><div class="choice-grid">${p.options.map(id=>{if(p.kind==='target'){const u=game.locate(id)?.u;return u?'<div>'+entry(cards.get(u.id),{pick:id,unit:u})+'<p class="small muted">'+(u.owner===0?'己方':'对手')+' · '+({hand:'手牌',deck:'牌堆',grave:'弃牌区',board:u.row==='melee'?'近战':'远程'}[u.zone]||u.zone)+'</p></div>':'';}if(p.kind==='card')return entry(cards.get(Number(id)),{pick:id});const title=p.op.choices[Number(id)].label,preview=p.op.choices[Number(id)].previewId;if(preview&&cards.has(preview))return`<div>${entry(cards.get(preview),{pick:id})}<p class="small muted">${esc(title)}</p></div>`;return`<button data-pick="${esc(id)}">${esc(title)}</button>`;}).join('')}</div><button id="confirm-choice" class="primary" disabled>确认选择</button>`;
 const update=()=>{
  choiceSelection.values=chosen;
  el.querySelectorAll('[data-pick]').forEach(b=>{const index=chosen.indexOf(b.dataset.pick),on=index>=0;b.classList.toggle('selected',on);b.setAttribute('aria-pressed',String(on));b.querySelector('.choice-check')?.remove();if(on){const mark=document.createElement('span');mark.className='choice-check';mark.setAttribute('aria-hidden','true');mark.textContent=p.required>1?'✓ '+(index+1):'✓';b.appendChild(mark);}});
  $('#choice-progress').textContent=`已选 ${chosen.length} / ${p.required}`;$('#confirm-choice').disabled=chosen.length!==p.required;
 };
 el.querySelectorAll('[data-pick]').forEach(btn=>btn.onclick=()=>{const id=btn.dataset.pick;if(chosen.includes(id))chosen=chosen.filter(v=>v!==id);else{if(p.required===1)chosen=[];if(chosen.length<p.required)chosen.push(id);}update();});
 $('#confirm-choice').onclick=()=>act(()=>game.resolve(chosen));update();el.showModal();
}
$('#choices').addEventListener('cancel',e=>e.preventDefault());
function scheduleAI(){if(!game||screen!=='battle'||game.state.pending?.kind==='reveal')return;const s=game.state;if(s.phase==='mulligan'&&s.players[0].mulliganDone&&!s.players[1].mulliganDone){aiTimer=setTimeout(()=>act(()=>game.ready(1)),300);return;}if(s.phase==='playing'&&(s.pending?s.pending.owner===1:s.active===1))aiTimer=setTimeout(()=>act(()=>game.ai()),350);}
function animate(){if(!game)return;for(const e of game.state.events.filter(x=>x.serial>lastEvent)){const el=document.querySelector(`[data-uid="${e.uid}"]`);if(el)el.classList.add(e.type==='damage'?'hit':'flash');}lastEvent=game.state.events.at(-1)?.serial||lastEvent;document.querySelectorAll('[class-extra="selected"]').forEach(el=>el.classList.add('selected'));}
function act(fn){try{fn();selected=null;persist();render();}catch(e){toast(e.message);console.error(e);}}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.matchDeck!=null){selectedMatch=+d.matchDeck;render();return;}if(d.selectLeader){selectLeader(+d.selectLeader);return;}if(d.leaderFaction){leaderFilter=d.leaderFaction;document.querySelectorAll('[data-leader-faction]').forEach(el=>el.classList.toggle('active',el.dataset.leaderFaction===leaderFilter));renderLeaderOptions();return;}if(d.pick?.startsWith('mulligan:')){act(()=>game.mulligan(0,d.pick.slice(9)));return;}if(d.detail){showDetail(d.detail,d.zoneContext);return;}if(d.nav){screen=d.nav;filter={q:'',faction:'all',type:'all',rarity:'all',effect:'all',ready:false};page=0;render();return;}if(d.page!=null){page=+d.page;renderList();return;}if(d.starter!=null){deck=structuredClone(starters[+d.starter]);screen='deck';filter={q:'',faction:'all',type:'all',rarity:'all',effect:'all',ready:false};persist();render();return;}if(d.add){const c=cards.get(+d.add);if(deck.cards.filter(id=>id===c.id).length<(c.group==='铜卡'?2:1))deck.cards.push(c.id);persist();render();return;}if(d.remove){deck.cards.splice(deck.cards.indexOf(+d.remove),1);persist();render();return;}
 if(d.spring){act(()=>game.spring(d.spring));return;}if(d.order){act(()=>game.order(d.order));return;}if(d.fee){act(()=>game.fee(d.fee));return;}if(d.hand){if(game.state.active!==0||game.state.phase!=='playing'||game.state.pending||game.state.players[0].played){showDetail(game.locate(d.hand).u.id);return;}selected=d.hand;render();return;}if(d.zone){const [o,z]=d.zone.split(':');showZone(+o,z);return;}
 switch(d.action){case'reset-filters':filter={q:'',faction:'all',type:'all',rarity:'all',effect:'all',ready:false};page=0;render();break;case'close-detail':$('#detail').close();break;case'quick':case'start':openMatchPicker();break;case'confirm-match':if(selectedMatch!==null)act(()=>begin(matchChoices[selectedMatch].deck));break;case'edit-match':if(selectedMatch!==null)deck=structuredClone(matchChoices[selectedMatch].deck);screen='deck';filter={q:'',faction:'all',type:'all',rarity:'all',effect:'all',ready:false};page=0;persist();render();break;case'choose-leader':showLeaderPicker();break;case'resume':{const saved=read(':match',null);if(saved)act(()=>{game=new ModernGwent.Game(data,registry,{saved:saved.state});matchId=saved.id;screen='battle';});break;}case'home':screen='home';render();break;case'sound':musicSettings.music=!musicSettings.music;write(':audio',musicSettings);render();break;case'mulligan-ready':act(()=>game.ready(0));break;case'end-turn':act(()=>game.endTurn());break;case'pass':act(()=>game.endTurn(true));break;case'next-round':act(()=>game.nextRound());break;case'discard':act(()=>game.discardHand(selected));break;case'cancel-select':selected=null;render();break;case'save-match':persist();toast('对局进度已保存');break;case'save-deck':saveDeck();break;case'save-copy':saveDeck(true);break;case'new-deck':deck={id:'deck-'+crypto.randomUUID(),name:'新牌组',leader:deck.leader,stratagem:202140,cards:[]};persist();render();break;case'export-deck':{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({schema:4,deck},null,2)],{type:'application/json'}));a.download=deck.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);break;}case'import-deck':$('#import-file').click();break;}
});
let composing=false;document.addEventListener('compositionstart',e=>{if(e.target.id==='search')composing=true;});document.addEventListener('compositionend',e=>{if(e.target.id==='search'){composing=false;filter.q=e.target.value;page=0;renderList();}});document.addEventListener('input',e=>{if(e.target.id==='search'&&!composing){filter.q=e.target.value;page=0;renderList();}if(e.target.id==='deck-name'){deck.name=e.target.value;persist();}});
document.addEventListener('change',async e=>{const el=e.target;if(el.id==='opponent'){if(el.value!=='random'&&!opponents.some(d=>String(d.leader)===el.value))return;selectedOpponent=el.value;write(':opponent',selectedOpponent);render();$('#opponent')?.focus();return;}if(['filter-faction','filter-type','filter-rarity','filter-effect'].includes(el.id)){filter[el.id.slice(7)]=el.value;page=0;renderList();}if(el.id==='ready-only'){filter.ready=el.checked;page=0;renderList();}if(el.id==='leader')selectLeader(+el.value);if(el.id==='stratagem'){deck.stratagem=+el.value;persist();render();}if(el.id==='saved-deck'&&el.value){deck=structuredClone(savedDecks.find(d=>d.id===el.value));persist();render();}if(el.id==='import-file'&&el.files[0])try{const x=JSON.parse(await el.files[0].text());if(x.schema!==4||!cards.has(x.deck?.leader)||!Array.isArray(x.deck.cards)||x.deck.cards.some(id=>!cards.has(id)))throw Error('不是新版牌组文件');deck={...x.deck,id:'deck-'+crypto.randomUUID()};persist();render();}catch(err){toast(err.message);}});
battleUI=GwentBattleInteractions.create({getGame:()=>game,getScreen:()=>screen,getSelected:()=>selected,getCard:id=>cards.get(id),act,cue:()=>audio.cue('card'),hideHover:()=>{hideCardEffectTooltip();hideKeywordTooltip();}});
window.GwentModernApp={get game(){return game;},get deck(){return deck;},get starters(){return starters;},get opponents(){return opponents;},get savedDecks(){return savedDecks;},get screen(){return screen;},registry,data,defaultDeck,begin,render,showDetail};render();
})();
