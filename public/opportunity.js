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
function seo(name,code,color){let base=clean(name).replace(codeRx,' ').replace(/\s+/g,' ').trim();let t=[base,color].filter(Boolean).join(' ');if(!/ayakkab|sneaker|koşu|spor|bot/i.test(t))t+=' Spor Ayakkabı';return t.slice(0,100).trim()}
function enrich(items){
 const minAdds=Math.max(0,Number($('opMinAdds').value)||0);
 const comm=(Number($('opCommission').value)||0)/100,cargo=Number($('opCargo').value)||0,cost=$('opCost').value.trim()===''?null:Number($('opCost').value);
 const snapshot=JSON.parse(localStorage.getItem('ty_finder_snapshot')||'{}');
 return items.map(p=>{
  const rise=p.adds===null?null:p.adds/(Math.max(0,p.comments??0)+10),hot=rise!==null&&rise>=5&&p.adds>=150;
  const eligible=p.adds===null||p.adds>=minAdds,profit=p.price===null||cost===null?null:p.price-p.price*comm-cargo-cost;
  const key=norm(p.code||p.name),prev=snapshot[key];
  const delta=prev?{adds:p.adds!==null&&prev.adds!==null?p.adds-prev.adds:null,price:p.price!==null&&prev.price!==null?p.price-prev.price:null}:null;
  return {...p,rise,hot,eligible,profit,costMissing:cost===null,delta};
 }).sort((a,b)=>(b.rise??-1)-(a.rise??-1));
}
let results=[];
let sortKey='rise',sortDirection=-1;
function render(){
 const rows=results,displayRows=[...rows].sort((a,b)=>{const av=a[sortKey],bv=b[sortKey];if(av===null||av===undefined)return 1;if(bv===null||bv===undefined)return -1;return (Number(av)-Number(bv))*sortDirection;});
 $('opKpiFamilies').textContent=rows.length;$('opKpiMissing').textContent=rows.filter(x=>x.views!==null).length;
 $('opKpiCart').textContent=rows.filter(x=>x.rise!==null&&x.rise>=5).length;$('opKpiHigh').textContent=rows.filter(x=>x.hot).length;
 $('opResultsMeta').textContent=rows.length+' ilan bulundu · '+rows.filter(x=>x.eligible).length+' filtreyi geçti';
 $('opResultsBody').innerHTML=displayRows.map(p=>{
  const link=p.code?'https://www.trendyol.com/sr?q='+encodeURIComponent(p.code):'';
  return '<tr data-views="'+(p.views??'')+'"><td><b>'+esc(p.name)+'</b><small>'+(p.comments??0)+' yorum</small></td><td><b>'+esc(p.code||'Kod bulunamadı')+'</b><small>'+esc(p.colorCode||'Renk kodu yok')+'</small></td><td>'+(p.adds??'—')+'</td><td>'+(p.views??'—')+'</td><td><b>'+(p.rise===null?'—':p.rise.toFixed(2))+'</b>'+(p.hot?' 🔥':'')+'</td><td>'+money(p.price)+'<small>Kâr: '+(p.profit===null?'Maliyet gir':money(p.profit))+'</small></td><td>'+(p.delta?'Δ ekleme: '+(p.delta.adds??'—'):'İlk kayıt')+'</td><td>'+(link?'<a target="_blank" rel="noopener" href="'+link+'">Trendyol’da kodu ara ↗</a>':'<span>Kod olmadığı için bağlantı üretilemedi</span>')+'</td></tr>';
 }).join('');
 $('opResults').hidden=false;$('opCopy').disabled=!rows.length;$('opExport').disabled=!rows.length;
}
function saveSnapshot(){
 const raw=[...parseText($('opSearchText').value),...parseText($('opProductText').value)],items=dedupe(raw),snap={};
 for(const p of items)snap[norm(p.code||p.name)]={adds:p.adds,price:p.price,at:new Date().toISOString()};
 localStorage.setItem('ty_finder_snapshot',JSON.stringify(snap));setStatus(items.length+' ilan için bugünkü değerler kaydedildi. Sonraki kayıtta Δ farkları gösterilecek.');
}
function setStatus(s,err=false){$('opStatus').textContent=s;$('opStatus').style.color=err?'#b42318':'#596273'}
function analyze(){
 const raw=[...parseText($('opSearchText').value),...parseText($('opProductText').value)];
 if(!raw.length){setStatus('Yapıştırılan metinde ürün/ilan bilgisi ayırt edilemedi. Ürün kartı metinlerini veya ürün detay metnini ekle.',true);return}
 results=enrich(dedupe(raw));
 if(!results.length){setStatus('Filtrelere uyan ilan bulunamadı. Minimum ekleme veya stok filtresini kontrol et.',true);return}
 render();setStatus(results.length+' ilan ayrıştırıldı. '+results.filter(x=>x.hot).length+' ilan 🔥 kriterini karşıladı. Eksik bilgiler tahmin edilmedi.');
}
function copyTable(){
 const headers=['Ürün','Tam ürün kodu','Renk kodu','3 günde ekleme','24 sa görüntülenme','Yorum','Yükseliş','Fiyat','Fırsat','Kâr/adet','Δ ekleme','Δ fiyat','Trendyol kod arama bağlantısı'];
 const rows=results.map(p=>[p.name,p.code,p.colorCode,p.adds,p.views,p.comments,p.rise===null?'':p.rise.toFixed(2),p.price,p.hot?'🔥':p.eligible?'Uygun':'Filtre dışı',p.profit===null?'Maliyet gir':p.profit,p.delta?.adds,p.delta?.price,p.code?'https://www.trendyol.com/sr?q='+encodeURIComponent(p.code):'']);
 const t=[headers,...rows].map(r=>r.map(x=>String(x??'')).join('\\t')).join('\\n');
 navigator.clipboard.writeText(t).then(()=>setStatus('Tablo panoya kopyalandı.')).catch(()=>setStatus('Tarayıcı pano erişimini engelledi; Excel aktarımını kullan.',true));
}
async function exportXlsx(){
 const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('Fırsat İlanlar');
 const commission=Number($('opCommission').value)||0,cargo=Number($('opCargo').value)||0,cost=$('opCost').value.trim()===''?null:Number($('opCost').value);
 ws.addRow(['Ürün','Tam Ürün Kodu','Renk Kodu','3 Günlük Ekleme','24 Saat Görüntülenme','Yorum','Yükseliş','Fiyat TL','🔥','Komisyon %','Kargo TL','Birim Maliyet TL','Tahmini Kâr TL','Δ Ekleme','Δ Fiyat','Filtre Durumu','Arama Sorguları','Trendyol Kod Arama Bağlantısı']);
 for(const p of results)ws.addRow([p.name,p.code,p.colorCode,p.adds,p.views,p.comments,p.rise,p.price,p.hot?'🔥':'',commission,cargo,cost,p.profit,p.delta?.adds,p.delta?.price,p.eligible?'Uygun':'Filtre dışı',$('opQueries').value,p.code?'https://www.trendyol.com/sr?q='+encodeURIComponent(p.code):'']);
 ws.views=[{state:'frozen',ySplit:1}];ws.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF25364A'}};ws.columns.forEach(c=>c.width=24);ws.autoFilter={from:{row:1,column:1},to:{row:1,column:ws.columnCount}};
 const buf=await wb.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),el=document.createElement('a');el.href=url;el.download='Trendyol_Firsat_Bulucu.xlsx';el.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function init(){
 const tabs=document.querySelectorAll('[data-app-tab]'),legacy=[...document.querySelectorAll('body > main > .panel:not(#opportunityPanel)')];
 tabs.forEach(b=>b.addEventListener('click',()=>{const target=b.dataset.appTab;tabs.forEach(t=>t.classList.toggle('active',t===b));legacy.forEach(p=>p.hidden=target!=='legacy');$('opportunityPanel').hidden=target!=='opportunity';$('mainHeading').textContent=target==='legacy'?'Trendyol Excel Hazırlayıcı':'Trendyol Fırsat Bulucu';$('mainSubheading').textContent=target==='legacy'?'Korayspor ürün Excel’inden seçtiğin model kodlarını Trendyol şablonuna aktar.':'Ham Trendyol metninden yükselen ilanları ve stok kodu fırsatlarını çıkar.'}));
 $('opAnalyze').onclick=analyze;

 $('opSaveSnapshot').onclick=saveSnapshot;
 $('opCopy').onclick=copyTable;
 $('opExport').onclick=exportXlsx;
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();