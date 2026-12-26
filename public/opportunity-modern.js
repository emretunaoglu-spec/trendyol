(()=>{'use strict';
const $=id=>document.getElementById(id), fmt=n=>n===null||n===undefined||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString('tr-TR'), money=n=>n?Number(n).toLocaleString('tr-TR',{maximumFractionDigits:2})+' TL':'—';
const parseNum=s=>{if(s===null||s===undefined)return null;let raw=String(s).trim();if(!raw||raw==='—')return null;const mult=/b\s*$/i.test(raw)?1000:1;let v=raw.replace(/b\s*$/i,'').replace(/[^\d,.-]/g,'');if(!v)return null;if(v.includes(',')&&v.includes('.'))v=v.lastIndexOf(',')>v.lastIndexOf('.')?v.replace(/\./g,'').replace(',','.'):v.replace(/,/g,'');else if(v.includes(','))v=v.replace(',','.');else if(/\.\d{3}$/.test(v)||/\.\d{3}(?:\.|$)/.test(v))v=v.replace(/\./g,'');const n=Number(v)*mult;return Number.isFinite(n)?n:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=x=>String(x.id||x.code||x.title).toLocaleLowerCase('tr');
let rows=[],sortKey='score',sortDir=-1,stars={};try{stars=JSON.parse(localStorage.getItem('tystar')||'{}')}catch{}
const readHistory=()=>{try{return JSON.parse(localStorage.getItem('tyhist')||'[]')}catch{return []}};
function legacyRows(){
 const body=$('opResultsBody');if(!body)return [];
 return [...body.querySelectorAll('tr')].filter(tr=>!tr.querySelector('.op-empty')).map(tr=>{
  const c=[...tr.children],a=c[7]?.querySelector('a'),ratingText=c[5]?.textContent||'',ratingMatch=ratingText.match(/(\d+(?:[.,]\d+)?)/),commentMatch=ratingText.match(/([\d.,]+)\s*yorum/i);
  const title=c[0]?.querySelector('b')?.textContent?.trim()||c[0]?.textContent?.trim()||'Ürün';
  const fav=c[4]?.textContent?.trim()||'',id=c[1]?.textContent?.trim()||'';
  const priceText=c[6]?.textContent||'',priceMatch=priceText.match(/[\d.]+(?:,\d{1,2})?/);
  return {title,id,code:id,cart:parseNum(c[2]?.textContent),view:parseNum(c[3]?.textContent),bask:null,fav:parseNum(fav),favText:fav,price:priceMatch?parseNum(priceMatch[0]):null,rating:ratingMatch?parseNum(ratingMatch[1]):null,comments:commentMatch?parseNum(commentMatch[1]):null,url:a?.href||'',brand:(title.split(/\s+/)[0]||'').trim(),disc:null};
 }).filter(x=>x.title);
}
function dedupe(a){const m=new Map();for(const x of a){const k=key(x);if(!m.has(k))m.set(k,x);else{const p=m.get(k);['cart','view','bask','fav','price','rating','comments'].forEach(f=>{if(p[f]===null&&x[f]!==null)p[f]=x[f]});if(!p.url&&x.url)p.url=x.url}}return [...m.values()]}
function snapshotDelta(x){const h=readHistory();for(let i=h.length-1;i>=0;i--){const p=(h[i].items||[]).find(y=>y.key===key(x));if(p)return x.cart!==null&&p.cart!==null?x.cart-p.cart:null}return null}
function enrich(a){const max={};['cart','view','bask','fav'].forEach(k=>max[k]=Math.max(1,...a.map(x=>x[k]||0)));return a.map(x=>{const weights={cart:30,view:25,bask:25,fav:20};let score=0;Object.keys(weights).forEach(k=>score+=weights[k]*Math.log1p(x[k]||0)/Math.log1p(max[k]));return {...x,delta:snapshotDelta(x),mom:x.comments>0&&x.cart!==null?x.cart/x.comments:null,score:Math.round(score)}})}
function filtered(){
 let a=rows.slice(),q=($('opModernSearch').value||'').toLocaleLowerCase('tr'),brand=$('opModernBrand').value,min=Number($('opModernMin').value)||0,pmin=Number($('opModernPmin').value)||0,pmax=Number($('opModernPmax').value)||0;
 a=a.filter(x=>(!q||(x.title+' '+x.code+' '+x.id).toLocaleLowerCase('tr').includes(q))&&(!brand||x.brand===brand)&&(x.cart||0)>=min&&(!pmin||x.price!==null&&x.price>=pmin)&&(!pmax||x.price!==null&&x.price<=pmax)&&(!$('opModernRise').checked||(x.mom!==null&&x.mom>=2))&&(!$('opModernOnly').checked||x.cart!==null||x.view!==null||x.bask!==null||x.fav!==null)&&(!$('opModernWatch').checked||stars[key(x)]));
 if($('opModernDedupe').checked)a=dedupe(a);
 const sort=$('opModernSort').value;
 const val=(x,k)=>x[k]===null||x[k]===undefined?-Infinity:Number(x[k]);
 const sorters={score:(a,b)=>val(a,'score')-val(b,'score'),cart:(a,b)=>val(a,'cart')-val(b,'cart'),bask:(a,b)=>val(a,'bask')-val(b,'bask'),view:(a,b)=>val(a,'view')-val(b,'view'),fav:(a,b)=>val(a,'fav')-val(b,'fav'),price:(a,b)=>val(a,'price')-val(b,'price'),delta:(a,b)=>val(a,'delta')-val(b,'delta'),disc:(a,b)=>val(a,'disc')-val(b,'disc'),mom:(a,b)=>val(a,'mom')-val(b,'mom')};
 a.sort((x,y)=>(sorters[sort]||sorters.score)(x,y)*sortDir);return a;
}
function card(title,value,sub){return '<div class="pm-kpi"><span>'+esc(title)+'</span><b>'+esc(value)+'</b><small>'+esc(sub||'')+'</small></div>'}
function render(){
 const all=filtered(),total=rows.length,withCart=rows.filter(x=>x.cart!==null).length,withViews=rows.filter(x=>x.view!==null).length;
 $('opModernStats').innerHTML=card('TOPLAM ÜRÜN',fmt(total),'Analize dahil edilen ilan')+card('SEPET VERİSİ',fmt(withCart),'3 günlük ekleme bilgisi bulunan')+card('24 SAAT İNCELEME',fmt(withViews),'Görüntülenme bilgisi bulunan')+card('TAKİP LİSTESİ',fmt(Object.keys(stars).length),'Kaydedilen ürün');
 const brands=[...new Set(rows.map(x=>x.brand).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr')),old=$('opModernBrand').value;
 $('opModernBrand').innerHTML='<option value="">Marka: Hepsi</option>'+brands.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');$('opModernBrand').value=brands.includes(old)?old:'';
 $('opModernMeta').textContent=all.length+' ürün gösteriliyor · toplam okunan: '+total;
 const leaders=[['cart','En çok sepete eklenen (3 gün)'],['view','En çok incelenen (24 saat)'],['bask','Sepette en çok bekleyen'],['fav','En çok favorilenen']];
 $('opModernLead').innerHTML=leaders.map(([k,t])=>{const x=rows.reduce((p,c)=>(c[k]||0)>(p?.[k]||0)?c:p,null);return x&&x[k]!==null?'<div class="pm-kpi"><span>'+t+'</span><b>'+fmt(x[k])+'</b><small>'+esc(x.title)+'</small></div>':''}).join('');
 $('opModernTop').innerHTML=all.slice(0,3).map((x,i)=>'<article class="pm-product"><div class="pm-rank">'+(i+1)+'. POPÜLER</div><b>'+esc(x.title)+'</b><strong>'+fmt(x.score)+' puan</strong><small>'+money(x.price)+' · Sepet '+fmt(x.cart)+' · Görüntülenme '+fmt(x.view)+'</small><a href="'+esc(x.url||('https://www.trendyol.com/sr?q='+encodeURIComponent(x.id||x.title)))+'" target="_blank" rel="noopener">Ürünü aç ↗</a></article>').join('');
 const bands=[[0,1500],[1500,3000],[3000,5000],[5000,Infinity]];
 $('opModernBands').innerHTML=bands.map(([lo,hi])=>{const b=rows.filter(x=>x.price!==null&&x.price>lo&&x.price<=hi);if(!b.length)return '';const avg=b.reduce((s,x)=>s+x.score,0)/b.length;return '<div class="pm-band"><span>'+fmt(lo)+' – '+(hi===Infinity?'5.000+':fmt(hi))+' TL</span><b>'+Math.round(avg)+' puan</b><small>'+b.length+' ürünün ortalaması</small></div>'}).join('');
 const max=Math.max(1,...all.slice(0,10).map(x=>x.cart||0));
 $('opModernChart').innerHTML=all.slice(0,10).map(x=>'<div class="pm-bar"><span title="'+esc(x.title)+'">'+esc(x.title)+'</span><i><em style="width:'+Math.max(1,Math.round((x.cart||0)/max*100))+'%"></em></i><b>'+fmt(x.cart)+'</b></div>').join('');
 const cols=[['#',''],['Ürün','title'],['Ürün kodu','code'],['Sepete eklenen (3 gün)','cart'],['İnceleyen (24 saat)','view'],['Sepette','bask'],['Favori','fav'],['Fiyat','price'],['Puan (yorum)','rating'],['Trendyol no','id'],['İndirim','disc'],['Sepet/yorum','mom'],['Δ Sepet','delta'],['Popülerlik','score']];
 $('opModernHead').innerHTML=cols.map(c=>'<th data-sort="'+c[1]+'">'+c[0]+(c[1]===sortKey?(sortDir<0?' ↓':' ↑'):'')+'</th>').join('');
 $('opModernBody').innerHTML=all.length?all.map((x,i)=>'<tr><td>'+(i+1)+'</td><td class="pm-title"><button class="pm-star" data-star="'+esc(key(x))+'">'+(stars[key(x)]?'★':'☆')+'</button><a href="'+esc(x.url||('https://www.trendyol.com/sr?q='+encodeURIComponent(x.id||x.title)))+'" target="_blank" rel="noopener">'+esc(x.title)+'</a></td><td><code>'+esc(x.code||'—')+'</code></td><td class="n">'+fmt(x.cart)+'</td><td class="n">'+fmt(x.view)+'</td><td class="n">'+fmt(x.bask)+'</td><td class="n">'+(x.favText||fmt(x.fav))+'</td><td class="n">'+money(x.price)+'</td><td class="n">'+(x.rating===null?'—':x.rating.toFixed(1)+' ('+fmt(x.comments)+')')+'</td><td>'+esc(x.id||'—')+'</td><td class="n">'+(x.disc===null?'—':'%'+fmt(x.disc))+'</td><td class="n">'+(x.mom===null?'—':x.mom.toFixed(1))+'</td><td class="n">'+(x.delta===null?'—':(x.delta>0?'+':'')+fmt(x.delta))+'</td><td class="n"><b>'+fmt(x.score)+'</b></td></tr>').join(''):'<tr><td class="pm-empty" colspan="14">'+(total?'Filtrelere uyan ürün yok.':'Henüz veri yok. Metni yapıştırıp Analiz et’e basın.')+'</td></tr>';
 $('opModernStatus').textContent=total?all.length+' ürün gösteriliyor (toplam okunan: '+total+')'+(readHistory().length?' · son kayıt: '+new Date(readHistory().at(-1).t).toLocaleString('tr-TR'):''):'Marka sayfasından kopyaladığın metni yukarıya yapıştır.';
}
function readLegacy(){const a=legacyRows();if(a.length){rows=enrich(dedupe(a));try{localStorage.setItem('tyrows',JSON.stringify(rows))}catch{}render()}else{$('opModernStatus').textContent=$('opStatus')?.textContent||'Metin analiz edilemedi. Kaynak sayfadan kopyalanan metni kontrol et.'}}
function analyze(add){const input=$('opModernInput').value.trim();if(!input){$('opModernStatus').textContent='Önce Trendyol marka sayfasından kopyaladığın metni yapıştır.';return}const legacy=$('opSearchText');legacy.value=add?(legacy.value.trim()+'\n\n'+input):input;$('opAnalyze').click();setTimeout(readLegacy,0)}
function saveSnap(){if(!rows.length){$('opModernStatus').textContent='Önce ürünleri analiz et.';return}const h=readHistory();h.push({t:Date.now(),items:rows.map(x=>({key:key(x),cart:x.cart,price:x.price,fav:x.fav,comments:x.comments}))});try{localStorage.setItem('tyhist',JSON.stringify(h.slice(-10)));localStorage.setItem('tyrows',JSON.stringify(rows));render();$('opModernStatus').textContent='Bugünkü kayıt saklandı. Sonraki analizde Δ Sepet farkı gösterilecek.'}catch(e){$('opModernStatus').textContent='Kayıt saklanamadı: '+e.message}}
function copyTable(){const a=filtered(),head=['#','Ürün','Ürün kodu','Sepet 3 gün','İnceleme 24 saat','Sepette','Favori','Fiyat','Puan','Trendyol no','İndirim','Sepet/yorum','Δ Sepet','Popülerlik'];const lines=[head,...a.map((x,i)=>[i+1,x.title,x.code,x.cart,x.view,x.bask,x.favText||x.fav,x.price,x.rating,x.id,x.disc,x.mom,x.delta,x.score])];navigator.clipboard.writeText(lines.map(r=>r.map(v=>String(v??'')).join('\t')).join('\n')).then(()=>$('opModernStatus').textContent='Tablo panoya kopyalandı.').catch(()=>$('opModernStatus').textContent='Pano erişimi engellendi.')}
function backup(){const data={ty:1,rows,history:readHistory(),stars};const s=JSON.stringify(data);navigator.clipboard.writeText(s).then(()=>$('opModernStatus').textContent='Yedek panoya kopyalandı.').catch(()=>prompt('Yedek verisi:',s))}
function restore(){const s=prompt('Yedek JSON verisini buraya yapıştır:');if(!s)return;try{const d=JSON.parse(s);if(!d.ty)throw Error();rows=d.rows||[];localStorage.setItem('tyrows',JSON.stringify(rows));localStorage.setItem('tyhist',JSON.stringify(d.history||[]));stars=d.stars||{};localStorage.setItem('tystar',JSON.stringify(stars));render();$('opModernStatus').textContent='Yedek yüklendi: '+rows.length+' ürün.'}catch{$('opModernStatus').textContent='Geçerli bir yedek bulunamadı.'}}
function init(){
 const old=$('opResultsBody');if(!old)return;
 $('opModernAnalyze').onclick=()=>analyze(false);$('opModernAdd').onclick=()=>analyze(true);
 $('opModernClear').onclick=()=>{rows=[];$('opModernInput').value='';$('opSearchText').value='';try{localStorage.removeItem('tyrows')}catch{}render()};
 $('opModernSnap').onclick=saveSnap;$('opModernHistClear').onclick=()=>{localStorage.removeItem('tyhist');render();$('opModernStatus').textContent='Geçmiş kayıtları silindi.'};
 $('opModernBackup').onclick=backup;$('opModernRestore').onclick=restore;$('opModernCopy').onclick=copyTable;
 ['opModernSearch','opModernBrand','opModernSort','opModernMin','opModernPmin','opModernPmax','opModernRise','opModernOnly','opModernDedupe','opModernWatch'].forEach(id=>$(id).addEventListener('input',render));
 $('opModernHead').onclick=e=>{const k=e.target.dataset.sort;if(!k)return;if(k===sortKey)sortDir*=-1;else{sortKey=k;sortDir=-1}render()};
 $('opModernBody').onclick=e=>{const b=e.target.closest('[data-star]');if(!b)return;const k=b.dataset.star;if(stars[k])delete stars[k];else stars[k]=1;localStorage.setItem('tystar',JSON.stringify(stars));render()};
 const observer=new MutationObserver(()=>{if(!$('opResults').hidden)readLegacy()});observer.observe(old,{childList:true,subtree:true});
 try{const saved=JSON.parse(localStorage.getItem('tyrows')||'[]');if(saved.length)rows=enrich(saved)}catch{}render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();