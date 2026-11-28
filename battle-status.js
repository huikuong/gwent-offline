(function(root){'use strict';
// Compact heraldic emblems; original inline vector artwork, no external fonts.
const symbols={
 infused:'<path d="m12 2 2.6 6.8L22 12l-7.4 3.2L12 22l-2.6-6.8L2 12l7.4-3.2Z"/><path d="m12 7 1.3 3.4L17 12l-3.7 1.6L12 17l-1.3-3.4L7 12l3.7-1.6Z" class="icon-cut"/>',
 shield:'<path d="M12 2c3 2 5.2 2.4 8 2.6v6.2c0 4.6-3.2 8.4-8 11.2-4.8-2.8-8-6.6-8-11.2V4.6C6.8 4.4 9 4 12 2Z"/><path d="M12 5v13.5c3.3-2.3 5-4.9 5-7.8V7a23 23 0 0 1-5-2Z" class="icon-cut"/>',
 veil:'<path d="M4 5c5-3 11-3 16 0v14c-5-3-11-3-16 0Z"/><path d="M8 5v12M12 4v12M16 5v12" class="icon-line icon-cut-line"/>',
 lock:'<path d="M5 10h14v11H5Z"/><path d="M8 10V7a4 4 0 0 1 8 0v3" class="icon-line"/><path d="M12 13a1.5 1.5 0 0 0-.75 2.8V18h1.5v-2.2A1.5 1.5 0 0 0 12 13Z" class="icon-cut"/>',
 doomed:'<path d="M12 2a8 8 0 0 0-8 8c0 3 1.6 4.9 4 6v5h8v-5c2.4-1.1 4-3 4-6a8 8 0 0 0-8-8Z"/><path d="m7 9 3 1v3H7Zm10 0-3 1v3h3Zm-5 3-2 4h4Zm-2 5v4m4-4v4" class="icon-cut icon-cut-line"/>',
 bleeding:'<path d="M12 2C10 7 5 10.2 5 15a7 7 0 0 0 14 0c0-4.8-5-8-7-13Z"/><path d="M8 14c-1 3 1 5 3 5" class="icon-line icon-cut-line"/>',
 vitality:'<path d="M12 21c-1.5-3.8-3-6.4-6-8C2.5 11 2 6 4 3c5 0 8 4 8 8 0-4 3-8 8-8 2 3 1.5 8-2 10-3 1.6-4.5 4.2-6 8Z"/><path d="M6 7c3 2 5 5 6 10 1-5 3-8 6-10" class="icon-line icon-cut-line"/>',
 poison:'<path d="M9 2h6v3h-1v5c3 1 5 3 5 6a7 7 0 0 1-14 0c0-3 2-5 5-6V5H9Z"/><path d="M8 15h8m-7 3 2-1m3 2 1-1" class="icon-line icon-cut-line"/>',
 bounty:'<path d="M5 2h14v20l-3-1-4 1-4-1-3 1Z"/><circle cx="12" cy="11" r="5" class="icon-cut"/><path d="m12 7 1.2 2.5L16 10l-2 2 .5 3-2.5-1.4L9.5 15l.5-3-2-2 2.8-.5Z"/>',
 spying:'<path d="M2 12c2-4 5.4-7 10-7s8 3 10 7c-2 4-5.4 7-10 7s-8-3-10-7Z"/><circle cx="12" cy="12" r="5" class="icon-cut"/><circle cx="12" cy="12" r="2.4"/><path d="m12 2 1 3h-2Z"/>',
 resilient:'<path d="M8 2h8l-1 7 6 3-1 5-8 5-8-5-1-5 6-3Z"/><path d="M8 12h8v4l-4 2-4-2Z" class="icon-cut"/><path d="M12 5v4" class="icon-line icon-cut-line"/>',
 immune:'<path d="m12 2 2 4 4-1v4l4 3-4 3v4l-4-1-2 4-2-4-4 1v-4l-4-3 4-3V5l4 1Z"/><circle cx="12" cy="12" r="5.2" class="icon-cut"/><path d="m9 12 2 2 4-5" class="icon-line"/>',
 defender:'<path d="M5 3h4v3h6V3h4v7h-2v10H7V10H5Z"/><path d="M10 20v-5a2 2 0 0 1 4 0v5M10 9h4" class="icon-cut icon-cut-line"/>',
 rupture:'<path d="M12 2 4 5v6c0 4 3 8 8 11l-3-8 4-3-3-4Zm2 0 1 6-3 4 3 4-1 5c4-3 6-6 6-10V5Z"/>',
 armor:'<path d="M8 2c0 3 8 3 8 0l5 4-3 5v10H6V11L3 6Z"/><path d="M8 9c2 2 6 2 8 0M9 15h6M9 18h6" class="icon-line icon-cut-line"/>',
 generic:'<path d="m12 2 3 5 6 2-3 5v6l-6-1-6 1v-6L3 9l6-2Z"/><circle cx="12" cy="12" r="2.2" class="icon-cut"/>'
};
const labels={infused:'灌注',shield:'护盾',veil:'遮蔽',lock:'锁定',doomed:'佚亡',bleeding:'重伤',vitality:'活力',poison:'中毒',bounty:'赏金',spying:'潜伏',resilient:'坚韧',immune:'免疫',defender:'卫士',rupture:'破裂',armor:'护甲'};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function badge(key,value,keywordMap){
 const known=Object.hasOwn(symbols,key),symbol=known?key:'generic',keyword=keywordMap?.get?.(key);
 const count=typeof value==='number'&&Number.isFinite(value)&&value>0?Math.floor(value):0;
 const showCount=count>1||key==='armor'&&count>0,label=((Object.hasOwn(labels,key)?labels[key]:keyword?.name)||'其他状态')+(showCount?' '+count:'');
 return `<span class="status-icon status-${symbol}" role="img" aria-label="${esc(label)}" data-status="${esc(key)}"${keyword?' data-keyword="'+esc(key)+'" title=""':' title="'+esc(label)+'"'}><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${symbols[symbol]}</svg>${showCount?`<b class="status-count" aria-hidden="true">${count}</b>`:''}</span>`;
}
function render(u,keywordMap){
 if(!u)return'';
 return Object.entries(u.status||{}).filter(([,v])=>v&&(!(typeof v==='number')||v>0)).map(([key,value])=>badge(key,value,keywordMap)).join('')+(u.armor>0?badge('armor',u.armor,keywordMap):'');
}
function powerClass(u,fallbackBase){
 if(!u)return'';const current=Number(u.power),base=Number(u.base??fallbackBase);
 return Number.isFinite(current)&&Number.isFinite(base)?current>base?'power-boosted':current<base?'power-damaged':'':'';
}
root.GwentStatusIcons={render,powerClass};
})(typeof window==='undefined'?globalThis:window);
