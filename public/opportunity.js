(()=>{
'use strict';
const $=id=>document.getElementById(id);
const norm=s=>String(s??'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[ıİ]/g,'i').replace(/[^a-z0-9]/g,'');
const aliases={
 name:['urunadi','urunismi','productname','producttitle','urun','urunbasligi','baslik'],
 barcode:['barkod','barcode','ean','gtin','urunbarkodu'],
 model:['modelkodu','modelcode','modelno','model','stokmodelkodu','modelnumarasi'],
 brand:['marka','brand'],
 color:['renk','renkadi','color','webcolor'],
 size:['beden','numara','size','varyant'],
 stock:['stok','stokadedi','stokmiktari','quantity','availablequantity','mevcutstok'],
 price:['satisfiyati','fiyat','price','urunfiyati','listefiyati'],
 views:['goruntulenme','goruntuleme','goruntulenmesayisi','urungoruntulenme','urunziyaret','ziyaret','views','productviews','impression'],
 carts:['sepeteeklenme','sepeteeklenmesayisi','sepeteeklemeadedi','sepeteeklenenurunadedi','sepeteeklenen','sepeteekleme','sepetadedi','addtocart','cartadditions','carts'],
 orders:['brutsiparis','brutsiparisadedi','brutsiparismiktari','siparissayisi','siparismiktari','siparis','siparisadedi','siparisadet','orders','ordercount','grossorders'],
 sales:['satisadedi','satilanadet','netsatis','sales','unitssold'],
 favorites:['favori','favorisayisi','favoriyeeklenme','favoriyeeklenmesayisi','favorites']
};
const numeric=v=>{if(typeof v==='number')return v;let s=String(v??'').trim().replace(/\s/g,'');if(!s)return 0;if(s.includes(',')&&s.includes('.'))s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'');else s=s.replace(',','.');const n=Number(s.replace(/[^\d.-]/g,''));return Number.isFinite(n)?n:0};
const val=(row,map,key)=>map[key]===undefined?'':row[map[key]];
const clean=s=>String(s??'').replace(/\s+/g,' ').trim();
function mapHeaders(headers){const n=headers.map(norm),map={};for(const [key,opts] of Object.entries(aliases)){for(let i=0;i<n.length;i++){if(opts.some(o=>n[i]===norm(o)||n[i].includes(norm(o))&&norm(o).length>5)){map[key]=i;break}}}return map}
async function readSheet(file){
 const wb=new ExcelJS.Workbook();await wb.xlsx.load(await file.arrayBuffer());let best=null;
 for(const ws of wb.worksheets)for(let r=1;r<=Math.min(ws.rowCount,25);r++){const headers=ws.getRow(r).values.slice(1).map(clean),map=mapHeaders(headers);const score=Object.keys(map).length+(map.barcode!==undefined?3:0)+(map.model!==undefined?3:0)+(map.views!==undefined?2:0)+(map.carts!==undefined?2:0);if(!best||score>best.score)best={ws,headerRow:r,headers,map,score}}
 if(!best||best.score<2)throw new Error(file.name+' dosyasında tanınabilir sütun başlığı bulunamadı.');
 const rows=[];for(let r=best.headerRow+1;r<=best.ws.rowCount;r++){const cells=best.ws.getRow(r).values.slice(1);if(cells.every(x=>x===null||x===undefined||String(x).trim()===''))continue;const o={};for(const k of Object.keys(aliases))o[k]=val(cells,best.map,k);for(const k of ['views','carts','orders','sales','favorites','stock','price'])o[k]=numeric(o[k]);for(const k of ['name','barcode','model','brand','color','size'])o[k]=clean(o[k]);o._row=r;if(o.name||o.barcode||o.model)rows.push(o)}
 return {rows,headers:best.headers,map:best.map,sheet:best.ws.name,headerRow:best.headerRow,file:file.name};
}
function identity(p){return p.model?'m:'+norm(p.brand)+'|'+norm(p.model):p.barcode?'b:'+norm(p.barcode):'n:'+norm(p.brand)+'|'+norm(p.name).replace(/\d{5,}/g,'')}
function variant(p){return [norm(p.color),norm(p.size)].filter(Boolean).join('|')}
function percentile(values,v){if(!values.length)return 0;const sorted=[...values].sort((a,b)=>a-b);return sorted.filter(x=>x<=v).length/sorted.length}
function analyze(perf,store,supplier){
 const storeByBarcode=new Map(store.rows.filter(x=>norm(x.barcode)).map(x=>[norm(x.barcode),x])),storeByName=new Map(store.rows.filter(x=>norm(x.name)).map(x=>[norm(x.name),x])),storeByVariant=new Set(store.rows.map(x=>identity(x)+'|'+variant(x))),supplyByFamily=new Map();
 for(const p of supplier.rows){const k=identity(p);if(!supplyByFamily.has(k))supplyByFamily.set(k,[]);supplyByFamily.get(k).push(p)}
 const enrichedPerf=perf.rows.map(p=>{const m=storeByBarcode.get(norm(p.barcode))||storeByName.get(norm(p.name));return {...p,model:p.model||m?.model||'',brand:p.brand||m?.brand||'',color:p.color||m?.color||'',size:p.size||m?.size||''}});
 const groups=new Map();for(const p of enrichedPerf){const k=identity(p);if(!groups.has(k))groups.set(k,{key:k,items:[],name:p.name,brand:p.brand,model:p.model,views:0,carts:0,orders:0,sales:0,favorites:0});const g=groups.get(k);g.items.push(p);g.views+=p.views;g.carts+=p.carts;g.orders+=p.orders;g.sales+=p.sales;g.favorites+=p.favorites;if(!g.name&&p.name)g.name=p.name}
 const viewValues=[...groups.values()].map(x=>x.views),cartValues=[...groups.values()].map(x=>x.carts),result=[];
 for(const g of groups.values()){
  const cartRate=g.views?g.carts/g.views:0,orderRate=g.carts?g.orders/g.carts:0,gap=Math.max(0,g.carts-g.orders),familySupply=supplyByFamily.get(g.key)||[];
  const missing=familySupply.filter(p=>!storeByBarcode.has(norm(p.barcode))&&!storeByVariant.has(identity(p)+'|'+variant(p))),stocked=missing.filter(p=>p.stock>0);
  const demand=percentile(viewValues,g.views)*.45+percentile(cartValues,g.carts)*.55,gapScore=g.carts?Math.min(1,gap/Math.max(5,g.carts))*(g.carts>=5?1:.35):0,variantScore=familySupply.length?Math.min(1,missing.length/Math.max(1,familySupply.length)):0,stockScore=missing.length?Math.min(1,stocked.length/Math.max(1,missing.length)):0,confidence=g.model?1:g.items.some(x=>x.barcode)?.75:.45;
  const score=Math.round(100*(.25*demand+.25*gapScore+.25*variantScore+.15*stockScore+.10*confidence)),reasons=[];
  if(g.carts>=5&&orderRate<.25)reasons.push('Sepet ilgisi siparişe zayıf dönüşüyor');if(missing.length)reasons.push(missing.length+' tedarikçi varyantı mağaza listesinde bulunamadı');if(stocked.length)reasons.push(stocked.length+' eksik varyantta kaynak stok mevcut');if(g.views>=20&&cartRate<.01)reasons.push('Görüntülenme var, sepete ekleme düşük');if(!familySupply.length)reasons.push('Tedarikçi dosyasında kesin aile eşleşmesi bulunamadı');
  const action=stocked.length?'Stoklu gerçek varyantı ve katalog uygunluğunu incele':g.carts>=5&&orderRate<.25?'Fiyat, teslimat, görsel ve ürün bilgisini incele':'Performansı izlemeye al';
  result.push({...g,cartRate,orderRate,gap,missing,stocked,score,reasons,action,confidence});
 }
 return result.sort((a,b)=>b.score-a.score);
}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
let state={perf:null,store:null,supplier:null,results:[]};
function status(msg,error=false){const el=$('opStatus');el.textContent=msg;el.style.color=error?'#b42318':'#596273'}
function fileLabel(id,data){const el=$(id+'Label');if(el)el.textContent=data?data.file+' · '+data.rows.length+' satır':'Henüz yüklenmedi'}
function renderDiagnostics(){const box=$('opDiagnostics');if(!box)return;box.innerHTML=[['Performans',state.perf],['Mağaza',state.store],['Tedarikçi',state.supplier]].map(([name,d])=>'<div class="op-diagnostic"><b>'+name+'</b><span>'+(d?esc(d.rows.length+' satır · '+d.sheet+' · '+Object.keys(d.map).join(', ')):'Bekleniyor')+'</span></div>').join('')}
async function load(id,key){const f=$(id).files[0];if(!f)return;try{status('Excel okunuyor: '+f.name);const d=await readSheet(f);state[key]=d;fileLabel(id,d);status(f.name+' okundu. Sayfa: '+d.sheet+' · Başlık satırı: '+d.headerRow+' · Tanınan alanlar: '+Object.keys(d.map).join(', '));renderDiagnostics()}catch(e){state[key]=null;fileLabel(id,null);status(e.message,true);renderDiagnostics()}}
function seoTitle(p){const base=clean(p.name).replace(/\b[A-Z]{1,5}\d{2,8}(?:-[A-Z0-9]{2,8})+\b/gi,' ').replace(/\s+/g,' ').trim(),n=norm(base),type=/kosu|running/.test(n)?'Koşu Ayakkabısı':/sneaker|court|lifestyle/.test(n)?'Sneaker Ayakkabı':'Spor Ayakkabı';return [p.brand,base,p.color,type].filter(Boolean).join(' ').replace(/\s+/g,' ').slice(0,100).trim()}
function render(){const rows=state.results,body=$('opResultsBody');if(!body)return;$('opKpiFamilies').textContent=rows.length;$('opKpiMissing').textContent=rows.reduce((n,x)=>n+x.missing.length,0);$('opKpiCart').textContent=rows.filter(x=>x.carts>=5&&x.orderRate<.25).length;$('opKpiHigh').textContent=rows.filter(x=>x.score>=65).length;$('opResultsMeta').textContent=rows.length+' ürün ailesi analiz edildi · '+(state.perf?.file||'');
 body.innerHTML=rows.map((x,i)=>'<tr><td><span class="op-score '+(x.score>=75?'high':x.score>=50?'mid':'low')+'">'+x.score+'</span></td><td><b>'+esc(x.name||x.model||'İsimsiz ürün')+'</b><small>'+esc(x.brand+' '+x.model)+'</small></td><td>'+x.views.toLocaleString('tr-TR')+'</td><td>'+x.carts.toLocaleString('tr-TR')+'</td><td>'+x.orders.toLocaleString('tr-TR')+'</td><td>'+x.gap.toLocaleString('tr-TR')+'</td><td>'+Math.round(x.orderRate*100)+'%</td><td>'+x.missing.length+' / '+x.stocked.length+'</td><td>'+esc(x.action)+'</td><td><button class="op-small" data-detail="'+i+'">İncele</button></td></tr>').join('');
 body.querySelectorAll('[data-detail]').forEach(b=>b.addEventListener('click',()=>detail(Number(b.dataset.detail))));$('opResults').hidden=false;$('opExport').disabled=!rows.length;
}
function detail(i){const x=state.results[i],box=$('opDetail');if(!x||!box)return;const missing=x.missing.map(p=>'<tr><td>'+esc(p.color)+'</td><td>'+esc(p.size)+'</td><td>'+esc(p.barcode)+'</td><td>'+p.stock+'</td><td>'+esc(seoTitle(p))+'</td></tr>').join('');
 box.innerHTML='<div class="op-detail-head"><div><h3>'+esc(x.name)+'</h3><p>Fırsat puanı: <b>'+x.score+'/100</b> · Eşleşme güveni: '+Math.round(x.confidence*100)+'%</p></div><button class="op-small" id="opCloseDetail">Kapat</button></div><p><b>Analiz:</b> '+esc(x.reasons.join(' · ')||'Belirgin bir risk/fırsat sinyali yok.')+'</p><p><b>Öneri:</b> '+esc(x.action)+'</p><div class="op-table-wrap"><table><thead><tr><th>Renk</th><th>Beden</th><th>Barkod</th><th>Kaynak stok</th><th>SEO başlık taslağı</th></tr></thead><tbody>'+(missing||'<tr><td colspan="5">Eksik varyant tespit edilmedi veya kesin eşleşme bulunamadı.</td></tr>')+'</tbody></table></div>';$('opCloseDetail').onclick=()=>box.hidden=true;box.hidden=false;box.scrollIntoView({behavior:'smooth',block:'nearest'})}
async function exportXlsx(){const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('Fırsat Listesi');ws.addRow(['Fırsat Puanı','Ürün Ailesi','Marka','Model Kodu','Görüntülenme','Sepete Eklenme','Brüt Sipariş','Sepet Açığı','Sepetten Siparişe %','Eksik Varyant','Stoklu Eksik Varyant','Önerilen Aksiyon','Fırsat Nedenleri']);
 for(const x of state.results)ws.addRow([x.score,x.name,x.brand,x.model,x.views,x.carts,x.orders,x.gap,Math.round(x.orderRate*100),x.missing.length,x.stocked.length,x.action,x.reasons.join(' | ')]);
 const detailWs=wb.addWorksheet('Varyant Fırsatları');detailWs.addRow(['Ana Ürün','Marka','Model','Renk','Beden','Barkod','Kaynak Stok','Önerilen Başlık']);for(const x of state.results)for(const p of x.missing)detailWs.addRow([x.name,p.brand,p.model,p.color,p.size,p.barcode,p.stock,seoTitle(p)]);
 for(const sh of wb.worksheets){sh.views=[{state:'frozen',ySplit:1}];sh.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};sh.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF25364A'}};sh.columns.forEach(c=>c.width=22);sh.autoFilter={from:{row:1,column:1},to:{row:1,column:sh.columnCount}}}
 const buf=await wb.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');a.href=url;a.download='Akilli_Trendyol_Firsat_Listesi.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function init(){const tabs=document.querySelectorAll('[data-app-tab]'),legacy=[...document.querySelectorAll('body > main > .panel:not(#opportunityPanel)')];tabs.forEach(b=>b.addEventListener('click',()=>{const target=b.dataset.appTab;tabs.forEach(t=>t.classList.toggle('active',t===b));legacy.forEach(p=>p.hidden=target!=='legacy');$('opportunityPanel').hidden=target!=='opportunity';$('mainHeading').textContent=target==='legacy'?'Trendyol Excel Hazırlayıcı':'Akıllı Trendyol Asistanı';$('mainSubheading').textContent=target==='legacy'?'Korayspor ürün Excel’inden seçtiğin model kodlarını Trendyol şablonuna aktar.':'Performans, mağaza kataloğu ve tedarikçi stoklarını analiz ederek ölçülebilir fırsatları bul.'}));
 $('opPerf').addEventListener('change',()=>load('opPerf','perf'));$('opStore').addEventListener('change',()=>load('opStore','store'));$('opSupplier').addEventListener('change',()=>load('opSupplier','supplier'));
 $('opAnalyze').addEventListener('click',()=>{if(!state.perf||!state.store||!state.supplier){status('Analiz için üç Excel dosyasını da yükle: performans, mağaza ürünleri ve tedarikçi ürünleri.',true);return}if(state.perf.map.carts===undefined||state.perf.map.orders===undefined){status('Performans dosyasında sepete eklenme ve sipariş sütunları tanınamadı. Başlıkları kontrol et.',true);return}if(state.perf.map.views===undefined)status('Uyarı: Görüntülenme sütunu bulunamadı. Talep skoru sepet verisine daha fazla dayanacak.',true);else status('Analiz çalıştırılıyor…');try{state.results=analyze(state.perf,state.store,state.supplier);render();status('Analiz tamamlandı. Skorlar göreli öncelik göstergesidir; satış tahmini veya garanti değildir.')}catch(e){status('Analiz hatası: '+e.message,true)}});
 $('opExport').addEventListener('click',exportXlsx);renderDiagnostics()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();