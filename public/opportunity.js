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
 sellers:[/(\d[\d.,]*)\s*(?:farkl[iı]\s*)?sat[iı]c[iı]/i],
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
  const adds=firstMatch(block,patterns.adds),views=firstMatch(block,patterns.views),comments=firstMatch(block,patterns.comments),sellers=firstMatch(block,patterns.sellers);
  const lines=block.split(/\n/).map(clean).filter(Boolean);
  const title=lines.find(l=>/[A-Za-zÇĞİÖŞÜçğıöşü]{3}/.test(l)&&l.length>10&&l.length<180&&!/trendyol|anasayfa|kategori|filtrele|sırala|sepete ekle|favori|yorum|değerlendirme|satıcı|tl\b/i.test(l)&&!new RegExp(codeRx.source,'i').test(l))||lines.find(l=>l.length>10&&l.length<180)||'Ürün adı bulunamadı';
  if(!price&&!adds&&!views&&!comments&&!codes.length)continue;
  const fullCode=codes[0]||'',colorCode=codes.length>1?codes[1]:(fullCode.match(/[-_]([A-Z0-9]{3,})$/i)||[])[1]||'';
  const name=clean(title);
  found.push({name,code:fullCode,colorCode,adds,views,comments:comments??0,sellers,price,raw:block});
 }
 return found;
}
function dedupe(items){const m=new Map();for(const p of items){const k=norm(p.code||p.name);if(!m.has(k))m.set(k,p);else{const q=m.get(k);for(const key of ['adds','views','comments','sellers','price'])if(q[key]===null&&p[key]!==null)q[key]=p[key];if(q.name==='Ürün adı bulunamadı'&&p.name)q.name=p.name}}return [...m.values()]}
function parseStock(){return [...new Set($('opStockCodes').value.split(/[\n,;\t ]+/).map(x=>clean(x).toUpperCase()).filter(x=>x.length>3))]}
function familyCode(code){const p=clean(code).toUpperCase().split(/[-_]/);return p.length>1?p.slice(0,-1).join('-'):p[0]||''}
function seo(name,code,color){let base=clean(name).replace(codeRx,' ').replace(/\s+/g,' ').trim();let t=[base,color].filter(Boolean).join(' ');if(!/ayakkab|sneaker|koşu|spor|bot/i.test(t))t+=' Spor Ayakkabı';return t.slice(0,100).trim()}
function enrich(items,stock){
 const maxListings=Math.max(1,Number($('opMaxListings').value)||3),maxColors=Math.max(1,Number($('opMaxColors').value)||3),minAdds=Math.max(0,Number($('opMinAdds').value)||0),only=$('opOnlyStock').checked;
 const comm=(Number($('opCommission').value)||0)/100,cargo=Number($('opCargo').value)||0,cost=$('opCost').value.trim()===''?null:Number($('opCost').value);
 const stocked=new Set(stock.map(norm)),snapshot=JSON.parse(localStorage.getItem('ty_finder_snapshot')||'{}');
 return items.map(p=>{
  const rise=p.adds===null?null:p.adds/(Math.max(0,p.comments??0)+10),hot=rise!==null&&rise>=5&&p.adds>=150;
  const exact=!!p.code&&stocked.has(norm(p.code)),family=familyCode(p.code),related=family?stock.filter(c=>familyCode(c)===family):[];
  const stockedMatch=exact? p.code : related[0]||'',existingListingCount=p.sellers??0;
  const saturated=(existingListingCount>maxListings)||(p.colorCode&&related.length>maxColors);
  const eligible=(p.adds===null||p.adds>=minAdds)&&(!only||exact)&&!saturated;
  const profit=p.price===null||cost===null?null:p.price-p.price*comm-cargo-cost;
  const key=norm(p.code||p.name),prev=snapshot[key];
  const delta=prev?{adds:p.adds!==null&&prev.adds!==null?p.adds-prev.adds:null,price:p.price!==null&&prev.price!==null?p.price-prev.price:null,sellers:p.sellers!==null&&prev.sellers!==null?p.sellers-prev.sellers:null}:null;
  return {...p,rise,hot,exact,stockedMatch,related,eligible,saturated,profit,costMissing:cost===null,delta};
 }).filter(p=>!only||p.exact).sort((a,b)=>(b.rise??-1)-(a.rise??-1));
}
let results=[];
let sortKey='rise',sortDirection=-1;
function render(){
 const rows=results;
 const displayRows=[...rows].sort((a,b)=>{const av=a[sortKey],bv=b[sortKey];if(av===null||av===undefined)return 1;if(bv===null||bv===undefined)return -1;return (Number(av)-Number(bv))*sortDirection;});$('opKpiFamilies').textContent=rows.length;$('opKpiMissing').textContent=rows.filter(x=>x.exact||x.related.length).length;$('opKpiCart').textContent=rows.filter(x=>x.rise!==null&&x.rise>=5).length;$('opKpiHigh').textContent=rows.filter(x=>x.hot).length;
 $('opResultsMeta').textContent=rows.length+' ilan bulundu · '+rows.filter(x=>x.eligible).length+' filtreyi geçti';
 $('opResultsBody').innerHTML=displayRows.map(p=>{const codeLink=p.code?'https://www.trendyol.com/sr?q='+encodeURIComponent(p.code):'';return '<tr><td><b>'+esc(p.name)+'</b><small>'+ (p.comments??0)+' yorum</small></td><td><b>'+esc(p.code||'Kod bulunamadı')+'</b><small>'+esc(p.colorCode||'Renk kodu yok')+'</small></td><td>'+(p.adds??'—')+'</td><td>'+(p.views??'—')+'</td><td><b>'+(p.rise===null?'—':p.rise.toFixed(2))+'</b>'+(p.hot?' 🔥':'')+'</td><td>'+(p.sellers??'—')+'</td><td>'+money(p.price)+'<small>Kâr: '+(p.profit===null?'Maliyet gir':money(p.profit))+'</small></td><td><small>'+(p.exact?'Stok kodu eşleşti':p.related.length?'Aynı ailede '+p.related.length+' kod':'Stok eşleşmesi yok')+'</small><small>'+(p.delta?'Δ ekleme: '+(p.delta.adds??'—'):'İlk kayıt')+'</small></td><td>'+(codeLink?'<a target="_blank" rel="noopener" href="'+codeLink+'">Trendyol’da kodu ara ↗</a>':'<span>Kod olmadığı için bağlantı üretilemedi</span>')+'</td></tr>'}).join('');
 const expansions=[];
 for(const p of rows.filter(x=>x.eligible)){
  const fam=p.code?familyCode(p.code):'';
  const related=parseStock().filter(c=>fam&&familyCode(c)===fam&&!norm(c).includes(norm(p.code)));
  const candidates=related.slice(0,Math.max(0,Number($('opMaxColors').value)||3));
  for(const c of candidates)expansions.push({source:p.name,code:c,kind:'Stokta bulunan aynı model ailesi kodu',title:seo(p.name,c,p.colorCode)});
  if(p.exact&&!candidates.length)expansions.push({source:p.name,code:p.code,kind:'Stokta tam model kodu var; mevcut varyant/barkod teyidi gerekli',title:seo(p.name,p.code,p.colorCode)});
 }
 $('opExpansion').innerHTML=expansions.length?'<table><thead><tr><th>Popüler ilan</th><th>Açılabilecek stok kodu</th><th>Eşleşme türü</th><th>SEO başlık taslağı</th></tr></thead><tbody>'+expansions.map(x=>'<tr><td>'+esc(x.source)+'</td><td>'+esc(x.code)+'</td><td>'+esc(x.kind)+'</td><td>'+esc(x.title)+'</td></tr>').join('')+'</tbody></table>':'<p class="hint">Filtreleri geçen ilanlar için stok kodlarınla doğrulanabilir aynı model ailesi eşleşmesi bulunamadı. Kod benzerliği tek başına ürün eşleşmesi kabul edilmez.</p>';
 $('opResults').hidden=false;$('opCopy').disabled=!rows.length;$('opExport').disabled=!rows.length;
}
function saveSnapshot(){
 const raw=[...parseText($('opSearchText').value),...parseText($('opProductText').value)],items=dedupe(raw),snap={};
 for(const p of items)snap[norm(p.code||p.name)]={adds:p.adds,price:p.price,sellers:p.sellers,at:new Date().toISOString()};
 localStorage.setItem('ty_finder_snapshot',JSON.stringify(snap));setStatus(items.length+' ilan için bugünkü değerler kaydedildi. Sonraki kayıtta Δ farkları gösterilecek.');
}
function setStatus(s,err=false){$('opStatus').textContent=s;$('opStatus').style.color=err?'#b42318':'#596273'}
function analyze(){
 const raw=[...parseText($('opSearchText').value),...parseText($('opProductText').value)];
 if(!raw.length){setStatus('Yapıştırılan metinde ürün/ilan bilgisi ayırt edilemedi. Ürün kartı metinlerini veya ürün detay metnini ekle.',true);return}
 const stock=parseStock();results=enrich(dedupe(raw),stock);
 if(!results.length){setStatus('Filtrelere uyan ilan bulunamadı. Minimum ekleme veya stok filtresini kontrol et.',true);return}
 render();setStatus(results.length+' ilan ayrıştırıldı. '+results.filter(x=>x.hot).length+' ilan 🔥 kriterini karşıladı. Eksik bilgiler tahmin edilmedi.');
}
function copyTable(){
 const headers=['Ürün','Tam ürün kodu','Renk kodu','3 günde ekleme','24 sa görüntülenme','Yorum','Yükseliş','Satıcı','Fiyat','Fırsat','Stok eşleşmesi','Kâr/adet','Δ gün','Trendyol kod arama bağlantısı'];
 const rows=results.map(p=>[p.name,p.code,p.colorCode,p.adds,p.views,p.comments,p.rise===null?'':p.rise.toFixed(2),p.sellers,p.price,p.hot?'🔥':p.eligible?'Uygun':'Filtre dışı',p.stockedMatch,p.profit===null?'Maliyet gir':p.profit,p.delta?JSON.stringify(p.delta):'İlk kayıt',p.code?'https://www.trendyol.com/sr?q='+encodeURIComponent(p.code):'']);
 const text=[headers,...rows].map(r=>r.map(x=>String(x??'')).join('\t')).join('\n');navigator.clipboard.writeText(text).then(()=>setStatus('Tablo panoya kopyalandı.')).catch(()=>setStatus('Tarayıcı pano erişimini engelledi; Excel aktarımını kullan.',true));
}
async function exportXlsx(){
 const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('Fırsat İlanlar'),ex=wb.addWorksheet('Yanına Açılacaklar');
 ws.addRow(['Ürün','Tam Ürün Kodu','Renk Kodu','3 Günlük Ekleme','24 Saat Görüntülenme','Yorum','Yükseliş','Satıcı','Fiyat TL','🔥','Stok Eşleşmesi','Komisyon %','Kargo TL','Birim Maliyet TL','Tahmini Kâr TL','Δ Ekleme','Δ Fiyat','Δ Satıcı','Filtre Durumu','Arama Sorguları','Trendyol Kod Arama Bağlantısı']);
 const stock=parseStock(),commission=Number($('opCommission').value)||0,cargo=Number($('opCargo').value)||0,cost=$('opCost').value.trim()===''?null:Number($('opCost').value);
 for(const p of results)ws.addRow([p.name,p.code,p.colorCode,p.adds,p.views,p.comments,p.rise,p.sellers,p.price,p.hot?'🔥':'',p.stockedMatch,commission,cargo,cost,p.profit,p.delta?.adds,p.delta?.price,p.delta?.sellers,p.eligible?'Uygun':p.saturated?'Doygun':'Filtre dışı',$('opQueries').value,p.code?'https://www.trendyol.com/sr?q='+encodeURIComponent(p.code):'']);
 ex.addRow(['Popüler İlan','Açılabilecek Model Kodu','Eşleşme Türü','Önerilen SEO Başlığı','Stokta Doğrulanan Kod','Trendyol Kod Arama Bağlantısı']);
 for(const p of results.filter(x=>x.eligible)){
  const fam=p.code?familyCode(p.code):'',related=stock.filter(c=>fam&&familyCode(c)===fam&&!norm(c).includes(norm(p.code))).slice(0,Math.max(1,Number($('opMaxColors').value)||3));
  for(const c of related)ex.addRow([p.name,c,'Aynı model ailesi kodu; barkod/renk/beden teyidi gerekir',seo(p.name,c,p.colorCode),c,'https://www.trendyol.com/sr?q='+encodeURIComponent(c)]);
  if(p.exact&&!related.length)ex.addRow([p.name,p.code,'Tam kod stokta; gerçek varyant ve katalog uygunluğunu doğrula',seo(p.name,p.code,p.colorCode),p.code,'https://www.trendyol.com/sr?q='+encodeURIComponent(p.code)]);
 }
 for(const sh of wb.worksheets){sh.views=[{state:'frozen',ySplit:1}];sh.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sh.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF25364A'}};sh.columns.forEach(c=>c.width=24);sh.autoFilter={from:{row:1,column:1},to:{row:1,column:sh.columnCount}}}
 const buf=await wb.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');a.href=url;a.download='Trendyol_Firsat_Bulucu.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function sortViews(){
 if(sortKey==='views')sortDirection*=-1;else{sortKey='views';sortDirection=-1;}
 const label=sortDirection===-1?'24 saat görüntülenme: en yüksek önce ↓':'24 saat görüntülenme: en düşük önce ↑';
 const top=$('opViewsSortControl'),head=$('opViewsSort');
 if(top)top.textContent=label;
 if(head)head.textContent='24 sa. görüntülenme '+(sortDirection===-1?'↓':'↑');
 setStatus('Sıralama değişti: '+label);
 render();
}
function init(){
 const tabs=document.querySelectorAll('[data-app-tab]'),legacy=[...document.querySelectorAll('body > main > .panel:not(#opportunityPanel)')];
 tabs.forEach(b=>b.addEventListener('click',()=>{const target=b.dataset.appTab;tabs.forEach(t=>t.classList.toggle('active',t===b));legacy.forEach(p=>p.hidden=target!=='legacy');$('opportunityPanel').hidden=target!=='opportunity';$('mainHeading').textContent=target==='legacy'?'Trendyol Excel Hazırlayıcı':'Trendyol Fırsat Bulucu';$('mainSubheading').textContent=target==='legacy'?'Korayspor ürün Excel’inden seçtiğin model kodlarını Trendyol şablonuna aktar.':'Ham Trendyol metninden yükselen ilanları ve stok kodu fırsatlarını çıkar.'}));
 $('opAnalyze').onclick=analyze;
 $('opViewsSort').onclick=sortViews;
 $('opViewsSortControl').onclick=sortViews;
 $('opSaveSnapshot').onclick=saveSnapshot;
 $('opCopy').onclick=copyTable;
 $('opExport').onclick=exportXlsx;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();