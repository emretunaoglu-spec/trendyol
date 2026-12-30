(()=>{
'use strict';
const $=id=>document.getElementById(id);
const norm=s=>String(s??'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[ıİ]/g,'i').replace(/[^a-z0-9]/g,'');
const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
const num=s=>{if(s===null||s===undefined||s==='')return null;let x=String(s).replace(/[^\d,.-]/g,'').trim();if(!x)return null;if(x.includes(',')&&x.includes('.'))x=x.lastIndexOf(',')>x.lastIndexOf('.')?x.replace(/\./g,'').replace(',','.'):x.replace(/,/g,'');else x=x.replace(',','.');const n=Number(x);return Number.isFinite(n)?n:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>n===null||n===undefined?'—':n.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})+' TL';
const codeRx=/\b[A-Z0-9]{2,}(?:[-_][A-Z0-9]{2,}){1,3}\b/ig;
const patterns={
 adds:[/(?:son\s*)?3\s*g[uü]n(?:de|d[e]?|l[uü]k)[^\n]{0,35}?(\d[\d.,]*)\s*(?:ki[sş]i|kez|adet)?[^\n]{0,30}?(?:sepete|ekle)/i,/(?:3\s*g[uü]n(?:de)?|son\s*3\s*g[uü]n)[^\n]{0,45}?(\d[\d.,]*)\s*(?:ki[sş]i|kez|adet)?/i,/(?:sepete\s*)?(\d[\d.,]*)\s*(?:ki[sş]i)?\s*(?:son\s*3\s*g[uü]n|3\s*g[uü]nde)/i],
 views:[/son\s*24\s*saat(?:te)?[^\n]{0,35}?(\d[\d.,]*)\s*(?:ki[sş]i)?[^\n]{0,20}?(?:g[oö]r[uü]nt[uü]le|ziyaret)/i,/24\s*saatte[^\n]{0,25}?(\d[\d.,]*)\s*(?:ki[sş]i)?/i],
 comments:[/(\d[\d.,]*)\s*(?:yorum|de[gğ]erlendirme|yorum\s*ve\s*de[gğ]erlendirme)/i,/(\d[\d.,]*)\s*(?:ki[sş]i)?\s*(?:yorum\s*yapm[iı][sş]|de[gğ]erlendirmi[sş])/i],
 prices:[/(\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*TL/i,/₺\s*(\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/i]
};
function firstMatch(text,list){for(const re of list){const m=text.match(re);if(m)return num(m[1])}return null}
function extractBlocks(raw){
 const lines=raw.split(/\r?\n/).map(clean);
 let blocks=raw.split(/\n\s*\n+/).map(clean).filter(x=>x.length>8);
 if(blocks.length<=1){
  const chunks=[];for(let i=0;i<lines.length;i+=9){const c=lines.slice(i,i+9).filter(Boolean).join('\n');if(c.length>8)chunks.push(c)}blocks=chunks;
 }
 return blocks;
}
function parseText(raw){
 const found=[];
 for(const block of extractBlocks(raw)){
  const codes=[...block.matchAll(codeRx)].map(m=>m[0].toUpperCase());
  const price=firstMatch(block,patterns.prices);
  const adds=firstMatch(block,patterns.adds),views=firstMatch(block,patterns.views),comments=firstMatch(block,patterns.comments);
  const lines=block.split(/\n/).map(clean).filter(Boolean);
  const title=lines.find(l=>/[A-Za-zÇĞİÖŞÜçğıöşü]{3}/.test(l)&&l.length>10&&l.length<180&&!/trendyol|anasayfa|kategori|filtrele|sırala|sepete ekle|favori|yorum|değerlendirme|satıcı|tl\b/i.test(l)&&!new RegExp(codeRx.source,'i').test(l))||lines.find(l=>l.length>10&&l.length<180)||'Ürün adı bulunamadı';
  if(!price&&!adds&&!views&&!comments&&!codes.length)continue;
  const fullCode=codes[0]||'',colorCode=codes.length>1?codes[1]:(fullCode.match(/[-_]([A-Z0-9]{3,})$/i)||[])[1]||'';
  const name=clean(title);
  found.push({name,code:fullCode,colorCode,adds,views,comments:comments??0,price,raw:block});
 }
 return found;
}
function dedupe(items){const m=new Map();for(const p of items){const k=norm(p.productId||p.code||p.name);if(!m.has(k))m.set(k,p);else{const q=m.get(k);for(const key of ['adds','views','comments','price','rating','favorite'])if((q[key]===null||q[key]===undefined||q[key]==='')&&p[key]!==null&&p[key]!==undefined)q[key]=p[key];for(const key of ['favoriteDisplay','url','image'])if(!q[key]&&p[key])q[key]=p[key];if(p.labels?.length)q.labels=[...new Set([...(q.labels||[]),...p.labels])];if(q.name==='Ürün adı bulunamadı'&&p.name)q.name=p.name}}return [...m.values()]}
function seo(name,code,color){let base=clean(name).replace(codeRx,' ').replace(/\s+/g,' ').trim();let t=[base,color].filter(Boolean).join(' ');if(!/ayakkab|sneaker|koşu|spor|bot/i.test(t))t+=' Spor Ayakkabı';return t.slice(0,100).trim()}

function parseJsonPayload(raw){
 if(!raw.trim())return [];
 let root;try{root=JSON.parse(raw)}catch(e){throw new Error('JSON alanındaki veri geçerli JSON değil. Yanıtın tamamını, başından sonuna kadar yapıştır.')}
 const byId=new Map(),social={};
 function walk(node){
  if(!node||typeof node!=='object')return;
  if(Array.isArray(node)){node.forEach(walk);return;}
  if(node.socialProofs&&typeof node.socialProofs==='object')Object.assign(social,node.socialProofs);
  if(node.data&&node.data.socialProofs&&typeof node.data.socialProofs==='object')Object.assign(social,node.data.socialProofs);
  const id=node.id??node.productId??node.contentId;
  const name=node.name??node.title;
  if(id!==undefined&&name&&((node.price!==undefined&&node.price!==null)||node.url||node.productUrl||node.image||node.images||node.ratingScore)){
   const key=String(id);
   const priceObj=node.price&&typeof node.price==='object'?node.price:{};
   const price=num(priceObj.current??priceObj.discountedPrice??node.currentPrice??node.price);
   const rating=node.ratingScore?.averageRating??node.averageRating??node.rating??null;
   const comments=node.ratingScore?.commentCount??node.commentCount??node.reviewCount??0;
   const labels=[...(Array.isArray(node.labels)?node.labels:[]),...(Array.isArray(node.topLabels)?node.topLabels:[])].map(x=>typeof x==='string'?x:(x?.displayName??x?.name??x?.text??'')).filter(Boolean);
   byId.set(key,{name:clean(name),code:'',colorCode:'',productId:key,url:node.url||node.productUrl||'',image:node.image||node.bigImage||(Array.isArray(node.images)?node.images[0]:'')||'',price,adds:null,views:null,comments:Number(comments)||0,rating:rating===null?null:Number(rating),favorite:null,favoriteDisplay:'',labels:[...new Set(labels)],rawJson:true});
  }
  Object.values(node).forEach(v=>{if(v&&typeof v==='object')walk(v)});
 }
 walk(root);
 const socialMap={...social};
 function findSocial(n){if(!n||typeof n!=='object')return;if(n.socialProofs&&typeof n.socialProofs==='object')Object.assign(socialMap,n.socialProofs);if(n.data?.socialProofs)Object.assign(socialMap,n.data.socialProofs);Object.values(n).forEach(v=>{if(v&&typeof v==='object')findSocial(v)})}
 findSocial(root);
 for(const [id,p] of byId){
  const proofs=socialMap[id]||[];
  const fav=Array.isArray(proofs).find(x=>/favoritecount/i.test(x?.key||''));
  if(fav){p.favoriteDisplay=String(fav.value??'');p.favorite=num(fav.value);}
 }
 return [...byId.values()];
}

const HISTORY_KEY='ty_finder_history_v1';
function readHistory(){
 try{const v=JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]');return Array.isArray(v)?v:[]}catch{return []}
}
function latestSavedItem(key){
 const history=readHistory();
 for(let i=history.length-1;i>=0;i--){
  const item=(history[i].items||[]).find(x=>x.key===key);
  if(item)return {...item,savedAt:history[i].at};
 }
 const legacy=(()=>{try{return JSON.parse(localStorage.getItem('ty_finder_snapshot')||'{}')}catch{return {}}})();
 return legacy[key]?{...legacy[key],savedAt:null}:null;
}
function signedMoney(v){
 if(v===null||v===undefined)return '—';
 if(v>0)return '+'+money(v);
 if(v<0)return '−'+money(Math.abs(v));
 return '0,00 TL';
}
function enrich(items){
 const comm=(Number($('opCommission').value)||0)/100,campaign=(Number($('opCampaign')?.value)||0)/100,withholding=(Number($('opWithholding')?.value)||0)/100,cargo=Number($('opCargo').value)||0,service=Number($('opService')?.value)||0,cost=$('opCost').value.trim()===''?null:Number($('opCost').value);
 return items.map(p=>{
  const eligible=true,profit=p.price===null||cost===null?null:p.price-p.price*comm-p.price*campaign-p.price*withholding-cargo-service-cost;
  const key=norm(p.productId||p.code||p.name),prev=latestSavedItem(key);
  const delta=prev?{
   price:p.price!==null&&prev.price!==null?p.price-prev.price:null,
   favorite:p.favorite!==null&&prev.favorite!==null?p.favorite-prev.favorite:null,
   comments:p.comments!==null&&prev.comments!==null?p.comments-prev.comments:null,
   rating:p.rating!==null&&prev.rating!==null?p.rating-prev.rating:null,
   savedAt:prev.savedAt
  }:null;
  return {...p,key,eligible,profit,costMissing:cost===null,delta};
 }).sort((a,b)=>(b.profit??-Infinity)-(a.profit??-Infinity));
}
function saveSnapshot(){
 let items=results;
 if(!items.length){
  const raw=[...parseJsonPayload($('opJsonText').value),...parseJsonPayload($('opSocialJsonText').value),...parseText($('opSearchText').value),...parseText($('opProductText').value)];
  items=dedupe(raw);
 }
 if(!items.length){setStatus('Önce ürün verisi ekle veya Fırsatları bul işlemini çalıştır.',true);return}
 const now=new Date(),record={
  id:now.getTime(),at:now.toISOString(),label:now.toLocaleString('tr-TR'),
  items:items.map(p=>({key:norm(p.productId||p.code||p.name),productId:p.productId||p.code||'',name:p.name,price:p.price??null,favorite:p.favorite??null,favoriteDisplay:p.favoriteDisplay||'',comments:p.comments??null,rating:p.rating??null}))
 };
 const history=readHistory();history.push(record);
 const trimmed=history.slice(-60);
 try{
  localStorage.setItem(HISTORY_KEY,JSON.stringify(trimmed));
  const legacy={};for(const p of items)legacy[norm(p.productId||p.code||p.name)]={adds:p.adds??null,price:p.price??null,at:record.at};
  localStorage.setItem('ty_finder_snapshot',JSON.stringify(legacy));
  results=enrich(items);render();
  setStatus(items.length+' ürün için '+record.label+' tarihli kayıt oluşturuldu. Tarayıcıda son 60 kayıt saklanır.');
 }catch(e){setStatus('Kayıt tarayıcı depolama alanına yazılamadı: '+(e.message||e),true)}
}
function renderHistory(){
 const host=$('opHistoryBody');if(!host)return;
 const history=readHistory().slice().reverse();
 $('opHistoryCount').textContent=history.length+' kayıt · en fazla 60 kayıt saklanır';
 host.innerHTML=history.length?history.slice(0,12).map((h,i)=>{
  const prev=history[i+1],count=h.items?.length||0;
  const changed=prev?(h.items||[]).filter(p=>(prev.items||[]).some(x=>x.key===p.key)).length:0;
  return '<tr><td>'+esc(h.label||h.at||'—')+'</td><td>'+count+'</td><td>'+(prev?changed+' ortak ürün':'İlk kayıt')+'</td></tr>';
 }).join(''):'<tr><td colspan="3" class="op-empty">Henüz geçmiş kaydı yok. Ürünleri analiz ettikten sonra “Bugünü kaydet” ile ilk kaydı oluştur.</td></tr>';
 const changes=$('opHistoryChanges');if(!changes)return;
 const compared=results.filter(p=>p.delta);
 changes.innerHTML=compared.length?compared.slice(0,20).map(p=>{
  const price=p.delta.price===null?'—':signedMoney(p.delta.price);
  const fav=p.delta.favorite===null?'—':(p.delta.favorite>0?'+':'')+p.delta.favorite;
  const comments=p.delta.comments===null?'—':(p.delta.comments>0?'+':'')+p.delta.comments;
  return '<tr><td><b>'+esc(p.name)+'</b><small>'+esc(p.productId||p.code||'')+'</small></td><td>'+price+'</td><td>'+fav+'</td><td>'+comments+'</td></tr>';
 }).join(''):'<tr><td colspan="4" class="op-empty">Karşılaştırma için önce kayıt oluştur; yeni veriyi tekrar analiz ettiğinde değişimler burada görünür.</td></tr>';
}
let results=[];
let sortKey='rise',sortDirection=-1;
function safeProductUrl(raw,productId){
 const fallback=productId?'https://www.trendyol.com/sr?q='+encodeURIComponent(productId):'';
 if(!raw)return fallback;
 const value=String(raw).trim();
 if(/^https:\/\/(?:www\.)?trendyol\.com(?:\/|\?|#|$)/i.test(value))return value;
 if(/^\/(?!\/)[A-Za-z0-9_./?&=%#:+-]*$/.test(value))return 'https://www.trendyol.com'+value;
 return fallback;
}
function render(){
 const all=results;
 $('opKpiFamilies').textContent=all.length.toLocaleString('tr-TR');
 $('opKpiMissing').textContent=all.filter(x=>x.price!==null).length.toLocaleString('tr-TR');
 $('opKpiCart').textContent=all.filter(x=>x.rating!==null&&x.rating!==undefined&&Number.isFinite(Number(x.rating))).length.toLocaleString('tr-TR');
 $('opKpiHigh').textContent=all.filter(x=>x.favoriteDisplay).length.toLocaleString('tr-TR');
 const query=clean($('opTableSearch')?.value||'').toLocaleLowerCase('tr');
 const mode=$('opSortSelect')?.value||'default';
 let rows=all.filter(p=>!query||(p.name+' '+(p.productId||p.code||'')).toLocaleLowerCase('tr').includes(query));
 const value=(p,k)=>p[k]===null||p[k]===undefined?-Infinity:Number(p[k]);
 const sorters={priceDesc:(a,b)=>value(b,'price')-value(a,'price'),priceAsc:(a,b)=>value(a,'price')-value(b,'price'),ratingDesc:(a,b)=>value(b,'rating')-value(a,'rating'),commentsDesc:(a,b)=>value(b,'comments')-value(a,'comments'),favoriteDesc:(a,b)=>value(b,'favorite')-value(a,'favorite')};
 if(sorters[mode])rows=[...rows].sort(sorters[mode]);
 $('opResultsMeta').textContent=rows.length+' / '+all.length+' ürün · '+all.filter(x=>x.price!==null).length+' fiyat · '+all.filter(x=>x.rating!==null&&x.rating!==undefined).length+' puan';
 $('opResultsBody').innerHTML=rows.length?rows.map(p=>{
  const link=safeProductUrl(p.url,p.productId||p.code);
  const labels=p.labels?.length?p.labels.slice(0,2).join(' · '):'';
  return '<tr><td><b>'+esc(p.name)+'</b><small>'+esc(labels)+'</small></td><td>'+esc(p.productId||p.code||'—')+'</td><td>'+(p.adds===null?'—':esc(p.adds))+'</td><td>'+(p.views===null?'—':esc(p.views))+'</td><td>'+(p.favoriteDisplay?esc(p.favoriteDisplay):'—')+'</td><td>'+(p.rating===null||p.rating===undefined||!Number.isFinite(Number(p.rating))?'—':Number(p.rating).toFixed(2))+' <small>'+(p.comments??0)+' yorum</small></td><td>'+money(p.price)+'<small>Kâr: '+(p.profit===null?'Maliyet gir':money(p.profit))+'</small></td><td>'+(link?'<a target="_blank" rel="noopener" href="'+esc(link)+'">Ürünü aç ↗</a>':'—')+'</td></tr>';
 }).join(''):'<tr><td class="op-empty" colspan="8">Aramana uygun ürün bulunamadı.</td></tr>';
 $('opResults').hidden=false;$('opCopy').disabled=!all.length;$('opExport').disabled=!all.length;
 renderHistory();
}
function saveSnapshot(){
 const raw=[...parseJsonPayload($('opJsonText').value),...parseJsonPayload($('opSocialJsonText').value),...parseText($('opSearchText').value),...parseText($('opProductText').value)],items=dedupe(raw),snap={};
 for(const p of items)snap[norm(p.productId||p.code||p.name)]={adds:p.adds,price:p.price,at:new Date().toISOString()};
 localStorage.setItem('ty_finder_snapshot',JSON.stringify(snap));setStatus(items.length+' ilan için bugünkü değerler kaydedildi. Sonraki kayıtta Δ farkları gösterilecek.');
}
function setStatus(s,err=false){$('opStatus').textContent=s;$('opStatus').style.color=err?'#b42318':'#596273'}
function analyze(){
 try{
  const roots=[];
  for(const id of ['opJsonText','opSocialJsonText']){const raw=$(id).value.trim();if(raw)roots.push(JSON.parse(raw))}
  const jsonItems=roots.length?parseJsonPayload(JSON.stringify(roots)):[];

  const textItems=[...parseText($('opSearchText').value),...parseText($('opProductText').value)];
  const all=dedupe([...jsonItems,...textItems]);
  if(!all.length){setStatus('Henüz ürün JSON verisi veya ayrıştırılabilir metin yok.',true);return}
  results=enrich(all);
  render();
  setStatus(results.length+' ürün işlendi. Fiyat, puan, yorum ve bulunan favori bilgileri gösteriliyor. 24 saat görüntülenme ve 3 günlük sepete ekleme verileri henüz bulunmadığı için boş bırakıldı.');
 }catch(e){setStatus(e.message||String(e),true)}
}
function copyTable(){
 const headers=['Ürün','Ürün ID','3 gün sepete ekleme','24 saat görüntülenme','Favori','Puan','Yorum','Fiyat TL','Tahmini Kâr TL','Önceki fiyat farkı TL','Favori farkı','Yorum farkı','Ürün bağlantısı'];
 const rows=results.map(p=>[p.name,p.productId||p.code,'—','—',p.favoriteDisplay,p.rating??'',p.comments??0,p.price??'',p.profit===null?'Maliyet gir':p.profit,p.delta?.price??'',p.delta?.favorite??'',p.delta?.comments??'',p.url||'']);
 const t=[headers,...rows].map(r=>r.map(x=>String(x??'')).join('\\t')).join('\\n');
 navigator.clipboard.writeText(t).then(()=>setStatus('Tablo panoya kopyalandı.')).catch(()=>setStatus('Tarayıcı pano erişimini engelledi; Excel aktarımını kullan.',true));
}
async function exportXlsx(){
 const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('Fırsat İlanlar');
 const commission=Number($('opCommission').value)||0,campaign=Number($('opCampaign')?.value)||0,withholding=Number($('opWithholding')?.value)||0,cargo=Number($('opCargo').value)||0,service=Number($('opService')?.value)||0,cost=$('opCost').value.trim()===''?null:Number($('opCost').value);
 ws.addRow(['Ürün','Ürün ID','3 Günlük Sepete Ekleme','24 Saat Görüntülenme','Favori','Puan','Yorum','Fiyat TL','Tahmini Kâr TL','Komisyon %','Kampanya %','Stopaj %','Kargo TL','Hizmet TL','Birim Maliyet TL','Önceki Fiyat Farkı TL','Favori Farkı','Yorum Farkı','Arama Sorguları','Ürün Bağlantısı']);
 for(const p of results)ws.addRow([p.name,p.productId||p.code,'—','—',p.favoriteDisplay,p.rating??'',p.comments??0,p.price??'',p.profit,commission,campaign,withholding,cargo,service,cost,p.delta?.price??'',p.delta?.favorite??'',p.delta?.comments??'',$('opQueries').value,p.url||'']);
 ws.views=[{state:'frozen',ySplit:1}];ws.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF25364A'}};ws.columns.forEach(c=>c.width=24);ws.autoFilter={from:{row:1,column:1},to:{row:1,column:ws.columnCount}};
 const buf=await wb.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),el=document.createElement('a');el.href=url;el.download='Trendyol_Firsat_Bulucu.xlsx';el.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function fetchFromSearchUrl(){
 const raw=($('opSearchUrl')?.value||'').trim();
 if(!raw){setStatus('Önce Trendyol kategori veya arama bağlantısını yapıştır.',true);return}
 let page;
 try{page=new URL(raw)}catch{setStatus('Geçerli bir bağlantı gir.',true);return}
 if(!/(^|\.)trendyol\.com$/i.test(page.hostname)){setStatus('Yalnızca trendyol.com bağlantıları kabul edilir.',true);return}
 const q=page.searchParams.get('q')||page.searchParams.get('query')||'';
 const slug=page.pathname.split('/').filter(Boolean).pop()||'';
 const category=!q&&/-c\d+$/i.test(slug)?slug:'';
 if(!q&&!category){setStatus('Bağlantıda arama kelimesi veya kategori kodu bulunamadı.',true);return}
 const endpoint='/_api/trendyol-search?'+(category?'category='+encodeURIComponent(category):'q='+encodeURIComponent(q));
 setStatus('Trendyol ürünleri güvenli sunucu bağlantısı üzerinden isteniyor…');
 const btn=$('opFetchUrl');if(btn)btn.disabled=true;
 try{
  const response=await fetch(endpoint,{method:'GET',credentials:'same-origin',headers:{'Accept':'application/json'}});
  const rawBody=await response.text();
  let data;try{data=JSON.parse(rawBody)}catch{throw new Error('Sunucu JSON yerine farklı bir yanıt döndürdü (HTTP '+response.status+').')}
  if(!response.ok)throw new Error(data.detail||data.error||('HTTP '+response.status));
  const found=parseJsonPayload(JSON.stringify(data));
  if(!found.length)throw new Error('Trendyol yanıtı geldi ancak ürün alanları tanınamadı. API yanıt yapısını incelememiz gerekiyor.');
  $('opJsonText').value=JSON.stringify(data,null,2);
  results=enrich(found);render();
  setStatus(found.length+' ürün '+(category?'kategori':'arama')+' bağlantısından alındı.');
 }catch(e){
  setStatus('Sunucu üzerinden otomatik erişim başarısız: '+String(e?.message||e)+' Bu kez CORS değil, sunucu/Trendyol yanıtını kontrol edeceğiz.',true);
 }finally{if(btn)btn.disabled=false}
}
function moneyFormat(value){
 return Number.isFinite(value)?value.toLocaleString('tr-TR',{style:'currency',currency:'TRY',minimumFractionDigits:2,maximumFractionDigits:2}):'—';
}
const PROFIT_STORAGE_KEY='pazarpilot_profit_settings_v1';
const PROFIT_INPUT_IDS=['paPrice','paCost','paCommission','paCampaign','paWithholding','paCargo','paService','paOther'];
function readProfitSettings(){
 try{const saved=JSON.parse(localStorage.getItem(PROFIT_STORAGE_KEY)||'null');if(saved&&typeof saved==='object')PROFIT_INPUT_IDS.forEach(id=>{if(Number.isFinite(Number(saved[id]))&&saved[id]!==null&&saved[id]!==''&&$(id))$(id).value=saved[id]})}catch{}
}
function saveProfitSettings(){
 try{const values={};PROFIT_INPUT_IDS.forEach(id=>values[id]=$(id)?.value??'');localStorage.setItem(PROFIT_STORAGE_KEY,JSON.stringify(values))}catch{}
}
function calculateProfit(){
 const v=Object.fromEntries(PROFIT_INPUT_IDS.map(id=>[id,Number($(id)?.value??NaN)]));
 const price=v.paPrice,cost=v.paCost,commission=v.paCommission,campaign=v.paCampaign,withholding=v.paWithholding;
 const fixed=v.paCargo+v.paService+v.paOther,rate=(commission+campaign+withholding)/100;
 const percentages=[commission,campaign,withholding];
 const hasEmpty=PROFIT_INPUT_IDS.some(id=>$(id)?.value.trim()==='');
 const valid=!hasEmpty&&Object.values(v).every(Number.isFinite)&&Object.values(v).every(n=>n>=0)&&percentages.every(n=>n<=100)&&price>0&&rate<1;
 const card=$('profitPanel')?.querySelector('.profit-result-card');
 if(!valid){
  ['paNet','paMargin','paPayout','paBreakEven','paFees','paCommissionValue','paCampaignValue','paWithholdingValue','paFixedValue','paCostValue','paTotalCost'].forEach(id=>{if($(id))$(id).textContent='—'});
  let reason='Tüm alanlara sıfır veya pozitif değer gir; satış fiyatı sıfırdan büyük olmalı.';
  if(percentages.some(n=>Number.isFinite(n)&&n>100))reason='Oran alanlarının her biri %100 veya altında olmalı.';
  else if(percentages.every(Number.isFinite)&&rate>=1)reason='Oranlı kesintilerin toplamı %100 veya üzerinde olamaz.';
  $('paVerdict').textContent=reason;$('paMeter').style.width='0%';card?.classList.remove('is-profit','is-loss');return;
 }
 const commissionFee=price*commission/100,campaignFee=price*campaign/100,withholdingFee=price*withholding/100;
 const variableFees=commissionFee+campaignFee+withholdingFee,fees=variableFees+fixed,payout=price-fees,net=payout-cost;
 const totalCost=fees+cost,margin=net/price*100,breakEven=(cost+fixed)/(1-rate);
 $('paNet').textContent=moneyFormat(net);$('paMargin').textContent=margin.toLocaleString('tr-TR',{maximumFractionDigits:1})+'%';$('paPayout').textContent=moneyFormat(payout);$('paBreakEven').textContent=moneyFormat(breakEven);$('paFees').textContent=moneyFormat(fees);
 $('paCommissionValue').textContent=moneyFormat(commissionFee);$('paCampaignValue').textContent=moneyFormat(campaignFee);$('paWithholdingValue').textContent=moneyFormat(withholdingFee);$('paFixedValue').textContent=moneyFormat(fixed);$('paCostValue').textContent=moneyFormat(cost);$('paTotalCost').textContent=moneyFormat(totalCost);
 $('paMeter').style.width=Math.max(0,Math.min(100,margin))+'%';
 $('paVerdict').textContent=net>0?'Bu varsayımlarla ürün başına '+moneyFormat(net)+' kalıyor. İade, reklam ve dahil edilmeyen masrafları da kontrol et.':net<0?'Bu fiyat ve maliyetlerle her satışta '+moneyFormat(Math.abs(net))+' zarar oluşuyor. Fiyatı veya maliyetleri yeniden değerlendir.':'Bu satış fiyatı başa baş noktasında; ek giderler kâra geçmene neden olabilir.';
 card?.classList.toggle('is-profit',net>=0);card?.classList.toggle('is-loss',net<0);
}
function initProfitCalculator(){
 const defaults={paPrice:1000,paCost:500,paCommission:15,paCampaign:10,paWithholding:0,paCargo:99,paService:13.19,paOther:0};
 readProfitSettings();
 PROFIT_INPUT_IDS.forEach(id=>$(id)?.addEventListener('input',()=>{saveProfitSettings();calculateProfit()}));
 $('paReset')?.addEventListener('click',()=>{Object.entries(defaults).forEach(([id,value])=>$(id).value=value);saveProfitSettings();calculateProfit();});
 calculateProfit();
}
function init(){
 const tabs=document.querySelectorAll('[data-app-tab]'),legacy=[...document.querySelectorAll('body > main > .panel:not(#opportunityPanel):not(#profitPanel):not(#autoScanPanel):not(#kesintiPanel)')];
 const headings={
  legacy:['Akıllı Excel Hazırlayıcı','Kaynak ürünlerini ve Trendyol kategori şablonunu eşleştir; beden ve barkod varyantlarını hazırla.'],
  opportunity:['Trendyol Fırsat Bulucu','Ürün performansını karşılaştır, yükselen ilanları keşfet ve doğrulanmış verilerle karar ver.'],
  profit:['Kâr Analizi','Komisyon, kampanya, kargo ve ürün maliyetini düşerek satış başına kalan tutarı hesapla.'],
  autoscan:['Otomatik Tarama','Trendyol arama veya kategori bağlantısını ekle; ürün listesini doğrudan ET üzerinden taramayı dene.'],
  kesinti:['Kesinti Dedektifi','Hakediş ve kargo kesintilerini ürün komisyon oranı ve desi tarifesiyle karşılaştır.']
 };
 tabs.forEach(b=>b.addEventListener('click',()=>{
  const target=b.dataset.appTab;
  tabs.forEach(t=>t.classList.toggle('active',t===b));
  legacy.forEach(p=>p.hidden=target!=='legacy');
  $('opportunityPanel').hidden=target!=='opportunity';
  $('profitPanel').hidden=target!=='profit';
  $('autoScanPanel').hidden=target!=='autoscan';
  $('kesintiPanel').hidden=target!=='kesinti';
  const excelHero=$('excelModuleHero');if(excelHero)excelHero.hidden=target!=='legacy';
  $('mainHeading').textContent=headings[target][0];
  $('mainSubheading').textContent=headings[target][1];
  window.scrollTo({top:0,behavior:'smooth'});
 }));
 $('opAnalyze').onclick=analyze;
 $('opTableSearch')?.addEventListener('input',render);
 $('opSortSelect')?.addEventListener('change',render);
 $('opFetchUrl').onclick=fetchFromSearchUrl;
 $('opSaveSnapshot').onclick=saveSnapshot;
 $('opCopy').onclick=copyTable;
 $('opExport').onclick=exportXlsx;
 initProfitCalculator();
 renderHistory();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();