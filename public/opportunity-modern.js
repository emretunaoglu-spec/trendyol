(()=>{'use strict';
const $=id=>document.getElementById(id), fmt=n=>n===null||n===undefined||!Number.isFinite(Number(n))?'—':Number(n).toLocaleString('tr-TR'), money=n=>n?Number(n).toLocaleString('tr-TR',{maximumFractionDigits:2})+' TL':'—';
const parseNum=s=>{if(s===null||s===undefined)return null;let raw=String(s).trim();if(!raw||raw==='—')return null;const mult=/b\s*$/i.test(raw)?1000:1;let v=raw.replace(/b\s*$/i,'').replace(/[^\d,.-]/g,'');if(!v)return null;if(v.includes(',')&&v.includes('.'))v=v.lastIndexOf(',')>v.lastIndexOf('.')?v.replace(/\./g,'').replace(',','.'):v.replace(/,/g,'');else if(v.includes(','))v=v.replace(',','.');else if(/\.\d{3}$/.test(v)||/\.\d{3}(?:\.|$)/.test(v))v=v.replace(/\./g,'');const n=Number(v)*mult;return Number.isFinite(n)?n:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=x=>String(x.id||x.code||x.title).toLocaleLowerCase('tr');
let rows=[],sortKey='score',sortDir=-1,stars={},matchStats={plainRows:0,matchedRows:0,ambiguousRows:0};let pastedHtml='',pastePending=false;try{stars=JSON.parse(localStorage.getItem('tystar')||'{}')}catch{}
const readHistory=()=>{try{return JSON.parse(localStorage.getItem('tyhist')||'[]')}catch{return []}};
function legacyRows(){
 const body=$('opResultsBody');if(!body)return [];
 const heads=[...(body.closest('table')?.querySelectorAll('thead th')||[])].map(th=>th.textContent.trim().toLocaleLowerCase('tr'));
 const col=(...terms)=>{const i=heads.findIndex(h=>terms.some(t=>h.includes(t)));return i>=0?i:-1};
 const ix={title:col('ürün'),id:col('ürün id','id'),cart:col('3 gün sepet','sepet'),view:col('24 saat','görüntüleme'),fav:col('favori'),rating:col('puan'),price:col('fiyat'),link:heads.length-1};
 const txt=(cells,i)=>i>=0?cells[i]?.textContent?.trim()||'':'';
 return [...body.querySelectorAll('tr')].filter(tr=>!tr.querySelector('.op-empty')).map(tr=>{
  const c=[...tr.children],titleCell=c[ix.title],title=titleCell?.querySelector('b')?.textContent?.trim()||txt(c,ix.title)||'Ürün';
  const ratingText=txt(c,ix.rating),ratingMatch=ratingText.match(/(?:^|\\s)([0-5](?:[.,]\\d+)?)(?=\\s|$|\\()/),commentMatch=ratingText.match(/([\\d.,]+)\\s*yorum/i);
  const fav=txt(c,ix.fav),id=txt(c,ix.id),priceText=txt(c,ix.price),priceMatch=priceText.match(/[\\d.]+(?:,\\d{1,2})?/);
  const a=c[ix.link]?.querySelector('a')||titleCell?.querySelector('a');
  return {title,id,code:id,cart:parseNum(txt(c,ix.cart)),view:parseNum(txt(c,ix.view)),bask:null,fav:parseNum(fav),favText:fav,price:priceMatch?parseNum(priceMatch[0]):null,rating:ratingMatch?parseNum(ratingMatch[1]):null,comments:commentMatch?parseNum(commentMatch[1]):null,url:a?.href||'',brand:(title.split(/\\s+/)[0]||'').trim(),disc:null};
 }).filter(x=>x.title);
}
function parseHtmlCards(raw){
 if(!raw||!/<a\s[^>]*href=/i.test(raw)||!/-p-\d+/i.test(raw))return [];
 const doc=new DOMParser().parseFromString(raw,'text/html'),seen=new Set(),out=[];
 const tx=n=>{let s='';n.childNodes.forEach(ch=>{s+=ch.nodeType===3?ch.nodeValue+'\n':(ch.nodeType===1?tx(ch):'')});return s};
 const metric=(blob,re)=>{const m=blob.match(re);return m?parseNum(m[1]+(m[2]||'')):null};
 doc.querySelectorAll('a[href*="-p-"]').forEach(a=>{
  let href=(a.getAttribute('href')||'').replace(/^https?:\/\/(www\.)?trendyol\.com/i,'');if(href.charAt(0)!=='/')return;
  const pid=(href.match(/-p-(\d+)/)||[])[1];if(!pid||seen.has(href))return;seen.add(href);
  const lines=tx(a).split('\n').map(x=>x.trim()).filter(Boolean);if(!lines.length)return;
  const slug=(href.split('/')[1]||'').split('?')[0],slugNorm=slug.replace(/[^a-z0-9]/gi,'').toLowerCase();
  const slugLine=lines.find(x=>x.replace(/[^a-z0-9]/gi,'').toLowerCase()===slugNorm);
  const di=lines.findIndex(x=>/^Damga+$/.test(x));let title=di>0?lines[di-1]:(slugLine&&lines[lines.indexOf(slugLine)+1]?slugLine+' '+lines[lines.indexOf(slugLine)+1]:lines[0]);
  if(!title||title.length<4)title=lines[0];
  const blob=lines.join('\n'),cart=metric(blob,/günde\s*([\d.,]+)\s*(B?)\+?\s*kişi\s*(?:sepete\s*)?ekledi/i),view=metric(blob,/saatte\s*([\d.,]+)\s*(B?)\+?\s*kişi\s*(?:inceledi|görüntüledi)/i),fav=metric(blob,/([\d.,]+)\s*(B?)\+?\s*kişi\s*favoriledi/i),bask=metric(blob,/([\d.,]+)\s*(B?)\+?\s*kişinin\s*sepetinde/i);
  const prices=[];for(const line of lines){const m=line.match(/([\d.]+(?:,\d{1,2})?)\s*TL/);if(m){const v=parseNum(m[1]);if(v!==null)prices.push(v)}}
  const price=prices[0]??null,old=prices.length>1?Math.max(...prices):null,disc=old&&price&&old>price?Math.round((1-price/old)*100):null;
  const ratingLine=lines.find(x=>/^\d[.,]\d\s*\([\d.]+\)$/.test(x))||'',rm=ratingLine.match(/(\d[.,]\d)\s*\(([\d.]+)\)/);
  const code=(title+' '+blob).match(/\b[A-Z]{1,3}\d{4,9}\b|\b\d{6}-\d{2}\b/gi);
  const img=a.querySelector('img'),image=img?.getAttribute('src')||'';
  out.push({title,id:pid,code:code?code[code.length-1].toUpperCase():'',cart,view,bask,fav,favText:fav===null?'':fmt(fav),price,disc,rating:rm?parseNum(rm[1]):null,comments:rm?parseNum(rm[2]):null,url:'https://www.trendyol.com'+href,brand:slug||title.split(/\s+/)[0],image});
 });
 return out;
}
function plainMetricRows(raw){
 const out=[],norm=s=>String(s||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'');
 const chunks=String(raw||'').split(/sepete\s+ekle/ig);
 for(const chunk of chunks){
  const lines=chunk.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(!lines.length)continue;
  const patterns=[
   {key:'cart',re:/3\s*g[uü]nde\s*([\d.,]+)\s*(B?)\s*ki[sş]i\s*(?:sepete\s*)?ekledi/i},
   {key:'view',re:/(?:son\s*)?24\s*saat(?:te)?\s*([\d.,]+)\s*(B?)\s*(?:ki[sş]i\s*)?(?:inceledi|g[oö]r[uü]nt[uü]ledi|ziyaret etti)/i},
   {key:'fav',re:/([\d.,]+)\s*(B?)\s*ki[sş]i\s*favoriledi/i},
   {key:'bask',re:/([\d.,]+)\s*(B?)\s*ki[sş]inin\s*sepetinde/i}
  ];
  const item={title:'',cart:null,view:null,fav:null,bask:null,favText:''};
  let metricAt=Infinity;
  for(const p of patterns){const m=chunk.match(p.re);if(m){item[p.key]=parseNum(m[1]+(m[2]||''));if(p.key==='fav')item.favText=m[1]+(m[2]||'');const ix=lines.findIndex(x=>p.re.test(x));if(ix>=0)metricAt=Math.min(metricAt,ix);}}
  if(metricAt!==Infinity){
   for(let i=metricAt-1;i>=0;i--){
    const s=lines[i];
    if(s.length>8&&!/^(damga|hizli teslimat|super kampanya|super firsat urunu|en cok|flaş|flash|sepette|kargo bedava)/i.test(s)&&!/[🧡❤️🚀]/u.test(s)){item.title=s;break}
   }
  }
  const productId=(chunk.match(/-p-(\\d+)/i)||[])[1]||'';
  if((item.title||productId)&&(item.cart!==null||item.view!==null||item.fav!==null||item.bask!==null)){item.id=productId;item.match=norm(item.title);out.push(item)}
 }
 return out;
}
function parsePlainProducts(raw){
 const chunks=String(raw||'').split(/sepete\s+ekle/ig),out=[];
 const skip=/^(damga+|süper fırsat ürünü|en çok|son \d+ günün en düşük fiyatı|kargo bedava|\d+ tl kupon|sepette|\d{2}\s*:\s*\d{2}\s*:\s*\d{2}|yarın kargoda|çarşamba kapında|değerlendirme fotoğrafları mevcut)/i;
 for(const chunk of chunks){
  const lines=chunk.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);if(!lines.length)continue;
  const blob=lines.join('\n');
  const metric=re=>{const m=blob.match(re);return m?parseNum((m[1]||'')+(m[2]||'')):null};
  const cart=metric(/(?:son\s*)?3\s*günde\s*([\d.,]+)\s*(B?)\+?\s*(?:kişi\s*)?(?:sepete\s*)?ekledi/i);
  const sold=metric(/son\s*3\s*günde\s*([\d.,]+)\s*(B?)\+?\s*ürün\s*satıldı/i);
  const fav=metric(/([\d.,]+)\s*(B?)\+?\s*kişi\s*favoriledi/i);
  const bask=metric(/([\d.,]+)\s*(B?)\+?\s*kişinin\s*sepetinde/i);
  const view=metric(/24\s*saat(?:te)?\s*([\d.,]+)\s*(B?)\+?\s*(?:kişi\s*)?(?:inceledi|görüntüledi)/i);
  const ratingMatch=blob.match(/([0-5][.,]\d)\s*\(\s*([\d.]+)\s*\)/);
  const prices=[...blob.matchAll(/([\d.]+(?:,\d{1,2})?)\s*TL/g)].map(m=>parseNum(m[1])).filter(n=>n!==null);
  const titleCandidates=lines.filter(s=>s.length>12&&/[a-zçğıöşü]{3}/i.test(s)&&!skip.test(s)&&!/[🧡❤️🚀]/u.test(s)&&!/(favoriledi|kişi ekledi|satıldı|\bTL\b|\([\d.]+\)|^[0-5][.,]\d$)/i.test(s));
  let title=titleCandidates.sort((a,b)=>b.length-a.length)[0]||'';
  title=title.replace(/^Stanley\s*Resmi satıcı rozeti\s*/i,'').trim();
  const codeMatch=blob.match(/\b[A-Z]{1,3}\d{4,9}\b|\b\d{5,6}-\d{2,5}\b/i);
  if(!title||(!cart&&!fav&&!bask&&!view&&!prices.length&&!ratingMatch&&!sold))continue;
  out.push({title,id:'',code:codeMatch?codeMatch[0].toUpperCase():'',cart,view,bask,fav,favText:fav===null?'':fmt(fav),price:prices[0]??null,disc:prices.length>1&&prices[0]>0?Math.round((1-prices[0]/Math.max(...prices))*100):null,rating:ratingMatch?parseNum(ratingMatch[1]):null,comments:ratingMatch?parseNum(ratingMatch[2]):null,url:'',brand:(title.split(/\s+/)[0]||'').trim()});
 }
 return out;
}
function mergePlainMetrics(items,plain){
 matchStats={plainRows:plain?.length||0,matchedRows:0,ambiguousRows:0};
 if(!plain?.length)return items;
 const norm=s=>String(s||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'');
 const used=new Set();
 return items.map(x=>{
  const a=norm(x.title),tokens=a.match(/[a-z0-9]{3,}/g)||[];
  let candidates=plain.map((p,i)=>({p,i,score:0}));
  const idHits=candidates.filter(z=>z.p.id&&String(z.p.id)===String(x.id)&&!used.has(z.i));
  let exact=idHits.length?idHits:candidates.filter(z=>z.p.match===a&&!used.has(z.i));
  let hit=exact.length===1?exact[0]:null;
  if(exact.length>1)matchStats.ambiguousRows++;
  if(!hit&&!exact.length){
   const partial=candidates.filter(z=>!used.has(z.i)&&a&&z.p.match&&(z.p.match.includes(a)||a.includes(z.p.match))&&Math.min(a.length,z.p.match.length)>24);
   if(partial.length===1)hit=partial[0];else if(partial.length>1)matchStats.ambiguousRows++;
  }
  if(!hit&&!exact.length&&tokens.length>=3){
   candidates=candidates.filter(z=>!used.has(z.i)).map(z=>{const pt=z.p.match.match(/[a-z0-9]{3,}/g)||[];const overlap=tokens.filter(t=>pt.includes(t)).length;const denominator=Math.max(1,Math.min(tokens.length,pt.length));return {...z,score:overlap/denominator}});
   candidates.sort((u,v)=>v.score-u.score);
   if(candidates[0]?.score>=0.82&&(!candidates[1]||candidates[0].score-candidates[1].score>=0.12))hit=candidates[0];
   else if(candidates[0]?.score>=0.72)matchStats.ambiguousRows++;
  }
  if(!hit)return x;
  used.add(hit.i);matchStats.matchedRows++;
  const y={...x};['cart','view','fav','bask'].forEach(k=>{if(y[k]===null||y[k]===undefined)y[k]=hit.p[k]});if(!y.favText&&hit.p.favText)y.favText=hit.p.favText;return y;
 });
}
function dedupe(a){const m=new Map();for(const x of a){const k=key(x);if(!m.has(k))m.set(k,x);else{const p=m.get(k);['cart','view','bask','fav','price','rating','comments'].forEach(f=>{if(p[f]===null&&x[f]!==null)p[f]=x[f]});if(!p.url&&x.url)p.url=x.url}}return [...m.values()]}
function snapshotDelta(x){const h=readHistory();for(let i=h.length-1;i>=0;i--){const p=(h[i].items||[]).find(y=>y.key===key(x));if(p)return x.cart!==null&&p.cart!==null?x.cart-p.cart:null}return null}
function enrich(a){const numeric=['cart','view','bask','fav','price','rating','comments','disc'];const normalized=a.map(raw=>{const x={...raw};numeric.forEach(k=>{if(x[k]!==null&&x[k]!==undefined&&x[k]!==''){const n=parseNum(x[k]);x[k]=n===null?null:n}else x[k]=null});x.title=String(x.title||x.name||'Ürün');x.brand=String(x.brand||'');x.code=String(x.code||'');x.id=String(x.id||'');x.url=String(x.url||'');x.favText=String(x.favText||'');return x});const max={};['cart','view','bask','fav'].forEach(k=>max[k]=Math.max(1,...normalized.map(x=>x[k]||0)));return normalized.map(x=>{const weights={cart:30,view:25,bask:25,fav:20};let score=0;Object.keys(weights).forEach(k=>score+=weights[k]*Math.log1p(x[k]||0)/Math.log1p(max[k]));return {...x,delta:snapshotDelta(x),mom:x.comments>0&&x.cart!==null?x.cart/x.comments:null,score:Math.round(score)}})}
function filtered(){
 let a=rows.slice(),q=($('opModernSearch').value||'').toLocaleLowerCase('tr'),brand=$('opModernBrand').value,min=Number($('opModernMin').value)||0,pmin=Number($('opModernPmin').value)||0,pmax=Number($('opModernPmax').value)||0;
 a=a.filter(x=>(!q||(x.title+' '+x.code+' '+x.id).toLocaleLowerCase('tr').includes(q))&&(!brand||x.brand===brand)&&(x.cart||0)>=min&&(!Number($('opModernMinFav')?.value)||x.fav!==null&&x.fav>=Number($('opModernMinFav').value))&&(!Number($('opModernMinView')?.value)||x.view!==null&&x.view>=Number($('opModernMinView').value))&&(!pmin||x.price!==null&&x.price>=pmin)&&(!pmax||x.price!==null&&x.price<=pmax)&&(!$('opModernRise').checked||(x.mom!==null&&x.mom>=2))&&(!$('opModernOnly').checked||x.cart!==null||x.view!==null||x.bask!==null||x.fav!==null)&&(!$('opModernWatch').checked||stars[key(x)]));
 if($('opModernDedupe').checked)a=dedupe(a);
 const sort=sortKey;
 const val=(x,k)=>x[k]===null||x[k]===undefined?-Infinity:Number(x[k]);
 const sorters={title:(a,b)=>a.title.localeCompare(b.title,'tr'),code:(a,b)=>String(a.code||'').localeCompare(String(b.code||''),'tr'),id:(a,b)=>String(a.id||'').localeCompare(String(b.id||''),'tr'),score:(a,b)=>val(a,'score')-val(b,'score'),cart:(a,b)=>val(a,'cart')-val(b,'cart'),bask:(a,b)=>val(a,'bask')-val(b,'bask'),view:(a,b)=>val(a,'view')-val(b,'view'),fav:(a,b)=>val(a,'fav')-val(b,'fav'),price:(a,b)=>val(a,'price')-val(b,'price'),delta:(a,b)=>val(a,'delta')-val(b,'delta'),disc:(a,b)=>val(a,'disc')-val(b,'disc'),mom:(a,b)=>val(a,'mom')-val(b,'mom')};
 a.sort((x,y)=>(sorters[sort]||sorters.score)(x,y)*sortDir);return a;
}
function productComment(x,pool){
 const available=['cart','view','bask','fav'].filter(k=>x[k]!==null&&x[k]!==undefined);
 if(!available.length)return 'Yorum için yeterli ilgi verisi yok. Kaynakta bulunmayan metrikler tahmin edilmez.';
 const median=a=>{const v=a.filter(n=>Number.isFinite(n)).sort((a,b)=>a-b);if(v.length<3)return null;const m=Math.floor(v.length/2);return v.length%2?v[m]:(v[m-1]+v[m])/2};
 const compare=k=>{if(x[k]===null||x[k]===undefined)return null;const base=median(pool.map(p=>p[k]));return base===null||base<=0?null:{k,high:x[k]>=base*1.2,low:x[k]<base*.8}};
 const signals=['cart','view','bask','fav'].map(compare).filter(Boolean),high=signals.filter(s=>s.high),low=signals.filter(s=>s.low);
 const priceBase=median(pool.map(p=>p.price)),priceKnown=x.price!==null&&priceBase!==null&&priceBase>0,expensive=priceKnown&&x.price>priceBase*1.1,cheap=priceKnown&&x.price<priceBase*.9;
 const names={cart:'3 günlük sepet ilgisi',view:'24 saat inceleme',bask:'sepette bekleyen',fav:'favori ilgisi'},parts=[];
 if(high.length)parts.push(high.map(s=>names[s.k]+' analizdeki ürünlerin medyanının üzerinde').join(', ')+'.');
 else if(low.length)parts.push(low.map(s=>names[s.k]+' analizdeki ürünlerin medyanının altında').join(', ')+'.');
 else parts.push('İlgi göstergeleri analizdeki ürünlerin genel seviyesine yakın veya karşılaştırma için sınırlı.');
 if(priceKnown)parts.push(expensive?'Fiyatı analizdeki ürünlerin medyanından yüksek.':cheap?'Fiyatı analizdeki ürünlerin medyanından düşük.':'Fiyatı analizdeki ürünlerin medyanına yakın.');
 if(x.rating!==null)parts.push('Ürün puanı '+Number(x.rating).toLocaleString('tr-TR')+(x.comments!==null?' ('+fmt(x.comments)+' yorum)':'')+'.');
 let verdict='Takibe alınabilir';if(high.length>=2&&!expensive)verdict='Güçlü aday';else if(high.length>=2&&expensive)verdict='Takibe al · fiyatı kontrol et';else if(low.length>=2)verdict='Düşük öncelik';if(available.length===1)verdict='Ek veri bekle';
 return parts.join(' ')+' '+verdict+'.';
}
function card(title,value,sub){return '<div class="pm-kpi"><span>'+esc(title)+'</span><b>'+esc(value)+'</b><small>'+esc(sub||'')+'</small></div>'}
function render(){
 try {
 const all=filtered(),total=rows.length,withCart=rows.filter(x=>x.cart!==null).length,withViews=rows.filter(x=>x.view!==null).length;
 $('opModernStats').innerHTML=card('TOPLAM ÜRÜN',fmt(total),'Analize dahil edilen ilan')+card('SEPET VERİSİ',fmt(withCart),'3 günlük ekleme bilgisi bulunan')+card('24 SAAT İNCELEME',fmt(withViews),'Görüntülenme bilgisi bulunan')+card('TAKİP LİSTESİ',fmt(Object.keys(stars).length),'Kaydedilen ürün');
 $('opModernAudit').innerHTML='<div class="pm-audit-head"><b>Veri kontrol raporu</b><span>'+fmt(total)+' ürün tarandı</span></div><div class="pm-audit-grid">'+[['3 günlük sepet',withCart],['24 saat inceleme',withViews],['Favori',rows.filter(x=>x.fav!==null).length],['Sepette bekleyen',rows.filter(x=>x.bask!==null).length]].map(([n,v])=>'<div><span>'+n+'</span><b>'+fmt(v)+'</b><small>%'+(total?Math.round(v/total*100):0)+' veri kapsamı</small></div>').join('')+'</div><small class="pm-audit-note">Metinden bulunan metrik kaydı: '+fmt(matchStats.plainRows)+' · Ürünle eşleşen: '+fmt(matchStats.matchedRows)+' · Güvenli eşleşmeyen/kararsız: '+fmt(matchStats.ambiguousRows)+'. Eksik değerler tahmin edilmez.</small>';

 const brands=[...new Set(rows.map(x=>x.brand).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr')),old=$('opModernBrand').value;
 $('opModernBrand').innerHTML='<option value="">Marka: Hepsi</option>'+brands.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');$('opModernBrand').value=brands.includes(old)?old:'';
 if($('opModernMeta')) $('opModernMeta').textContent=all.length+' ürün gösteriliyor · toplam okunan: '+total;
 const leaders=[['cart','En çok sepete eklenen (3 gün)'],['view','En çok incelenen (24 saat)'],['bask','Sepette en çok bekleyen'],['fav','En çok favorilenen']];
 $('opModernLead').innerHTML=leaders.map(([k,t])=>{const x=rows.reduce((p,c)=>(c[k]||0)>(p?.[k]||0)?c:p,null);return x&&x[k]!==null?'<div class="pm-kpi"><span>'+t+'</span><b>'+fmt(x[k])+'</b><small>'+esc(x.title)+'</small></div>':''}).join('');
 $('opModernTop').innerHTML=all.slice(0,3).map((x,i)=>'<article class="pm-product"><div class="pm-rank">'+(i+1)+'. POPÜLER</div>'+(x.image?'<img src="'+esc(x.image)+'" alt="" loading="lazy">':'')+'<b>'+esc(x.title)+'</b><strong>'+fmt(x.score)+' puan</strong><small>'+money(x.price)+' · Sepet '+fmt(x.cart)+' · Görüntülenme '+fmt(x.view)+'</small><a href="'+esc(x.url||('https://www.trendyol.com/sr?q='+encodeURIComponent(x.id||x.title)))+'" target="_blank" rel="noopener">Ürünü aç ↗</a></article>').join('');
 const bands=[[0,1500],[1500,3000],[3000,5000],[5000,Infinity]];
 $('opModernBands').innerHTML=bands.map(([lo,hi])=>{const b=rows.filter(x=>x.price!==null&&x.price>lo&&x.price<=hi);if(!b.length)return '';const avg=b.reduce((s,x)=>s+x.score,0)/b.length;return '<div class="pm-band"><span>'+fmt(lo)+' – '+(hi===Infinity?'5.000+':fmt(hi))+' TL</span><b>'+Math.round(avg)+' puan</b><small>'+b.length+' ürünün ortalaması</small></div>'}).join('');
 const max=Math.max(1,...all.slice(0,10).map(x=>x.cart||0));
 $('opModernChart').innerHTML=all.slice(0,10).map(x=>'<div class="pm-bar"><span title="'+esc(x.title)+'">'+esc(x.title)+'</span><i><em style="width:'+Math.max(1,Math.round((x.cart||0)/max*100))+'%"></em></i><b>'+fmt(x.cart)+'</b></div>').join('');
 const cols=[['#',''],['Ürün','title'],['Sepet · 3 gün','cart'],['Görüntüleme · 24 saat','view'],['Sepette','bask'],['Favori','fav'],['Fiyat','price'],['Puan / yorum','rating'],['Δ Sepet','delta'],['Popülerlik','score'],['Ürün değerlendirmesi','comment']];
 $('opModernHead').innerHTML=cols.map(c=>'<th data-sort="'+c[1]+'">'+c[0]+(c[1]===sortKey?(sortDir<0?' ↓':' ↑'):'')+'</th>').join('');
 $('opModernBody').innerHTML=all.length?all.map((x,i)=>{const productUrl=x.url||('https://www.trendyol.com/sr?q='+encodeURIComponent(x.id||x.title));const thumb=x.image?'<img class="pm-product-thumb" src="'+esc(x.image)+'" alt="" loading="lazy">':'<span class="pm-product-placeholder">▧</span>';return '<tr><td class="n">'+(i+1)+'</td><td class="pm-title"><div class="pm-product-cell">'+thumb+'<div class="pm-product-copy"><a href="'+esc(productUrl)+'" target="_blank" rel="noopener">'+esc(x.title)+'</a><small><button class="pm-star" data-star="'+esc(key(x))+'" aria-label="Takip listesine ekle">'+(stars[key(x)]?'★':'☆')+'</button> '+(x.code?'Kod: '+esc(x.code)+' · ':'')+'ID: '+esc(x.id||'—')+'</small></div></div></td><td class="n">'+fmt(x.cart)+'</td><td class="n">'+fmt(x.view)+'</td><td class="n">'+fmt(x.bask)+'</td><td class="n">'+(x.favText||fmt(x.fav))+'</td><td class="n">'+money(x.price)+'</td><td class="n">'+(x.rating===null?'—':Number(x.rating).toFixed(1)+' · '+fmt(x.comments))+'</td><td class="n">'+(x.delta===null?'—':(x.delta>0?'+':'')+fmt(x.delta))+'</td><td class="pm-score-cell"><span class="pm-score-pill">'+fmt(x.score)+'</span></td><td class="pm-comment">'+esc(productComment(x,rows))+'</td></tr>'}).join(''):'<tr><td class="pm-empty" colspan="11">'+(total?'Filtrelere uyan ürün yok.':'Henüz veri yok. Metni yapıştırıp Analiz et’e basın.')+'</td></tr>';
 $('opModernStatus').textContent=total?all.length+' ürün gösteriliyor (toplam okunan: '+total+')'+(readHistory().length?' · son kayıt: '+new Date(readHistory().at(-1).t).toLocaleString('tr-TR'):''):'Marka sayfasından kopyaladığın metni yukarıya yapıştır.';
 } catch(err) {
  console.error('[Fırsat Bulucu render]',err);
  const msg='Liste oluşturulurken hata: '+(err?.message||String(err));
  if($('opModernStatus')) $('opModernStatus').textContent=msg;
  if($('opModernBody')) $('opModernBody').innerHTML='<tr><td class="pm-empty" colspan="14">'+esc(msg)+'</td></tr>';
 }
}
function readLegacy(plain=[]){const a=mergePlainMetrics(legacyRows(),plain);if(a.length){rows=enrich(dedupe(a));try{localStorage.setItem('tyrows',JSON.stringify(rows))}catch{}render()}else{$('opModernStatus').textContent=$('opStatus')?.textContent||'Metin analiz edilemedi. Kaynak sayfadan kopyalanan metni kontrol et.'}}
function analyze(add){
 const input=$('opModernInput').value.trim();
 if(!input){$('opModernStatus').textContent='Önce Trendyol marka sayfasından kopyaladığın metni yapıştır.';return}
 const plain=plainMetricRows(input),fromHtml=parseHtmlCards(pastedHtml),direct=parsePlainProducts(input);
 let parsed=fromHtml.length?mergePlainMetrics(fromHtml,plain):direct;
 if(!parsed.length)parsed=legacyRows();
 if(!parsed.length){$('opModernStatus').textContent='Bu metinde ürün kartı bulunamadı. Trendyol sayfasında ürün listesini seçip kopyaladığından emin ol.';return}
 const merged=mergePlainMetrics(parsed,plain);
 rows=enrich(dedupe(add?[...rows,...merged]:merged));
 try{localStorage.setItem('tyrows',JSON.stringify(rows))}catch(err){console.warn('[ET Fırsat Bulucu kayıt]',err)}
 render();
 $('opModernStatus').textContent=rows.length+' ürün analiz edildi'+(fromHtml.length?' (HTML kaynağı)':' (yapıştırılan metin)')+'. Kaynakta bulunmayan metrikler boş bırakıldı.';
 pastedHtml='';
}

function saveSnap(){if(!rows.length){$('opModernStatus').textContent='Önce ürünleri analiz et.';return}const h=readHistory();h.push({t:Date.now(),items:rows.map(x=>({key:key(x),cart:x.cart,price:x.price,fav:x.fav,comments:x.comments}))});try{localStorage.setItem('tyhist',JSON.stringify(h.slice(-10)));localStorage.setItem('tyrows',JSON.stringify(rows));render();$('opModernStatus').textContent='Bugünkü kayıt saklandı. Sonraki analizde Δ Sepet farkı gösterilecek.'}catch(e){$('opModernStatus').textContent='Kayıt saklanamadı: '+e.message}}
function copyTable(){const a=filtered(),head=['#','Ürün','Ürün kodu','Sepet 3 gün','İnceleme 24 saat','Sepette','Favori','Fiyat','Puan','Trendyol no','İndirim','Sepet/yorum','Δ Sepet','Popülerlik','Yapay zekâ ürün yorumu'];const lines=[head,...a.map((x,i)=>[i+1,x.title,x.code,x.cart,x.view,x.bask,x.favText||x.fav,x.price,x.rating,x.id,x.disc,x.mom,x.delta,x.score,productComment(x,rows)])];navigator.clipboard.writeText(lines.map(r=>r.map(v=>String(v??'')).join('\t')).join('\n')).then(()=>$('opModernStatus').textContent='Tablo panoya kopyalandı.').catch(()=>$('opModernStatus').textContent='Pano erişimi engellendi.')}
function backup(){const data={ty:1,rows,history:readHistory(),stars};const s=JSON.stringify(data);navigator.clipboard.writeText(s).then(()=>$('opModernStatus').textContent='Yedek panoya kopyalandı.').catch(()=>prompt('Yedek verisi:',s))}
function restore(){const s=prompt('Yedek JSON verisini buraya yapıştır:');if(!s)return;try{const d=JSON.parse(s);if(!d.ty)throw Error();rows=d.rows||[];localStorage.setItem('tyrows',JSON.stringify(rows));localStorage.setItem('tyhist',JSON.stringify(d.history||[]));stars=d.stars||{};localStorage.setItem('tystar',JSON.stringify(stars));render();$('opModernStatus').textContent='Yedek yüklendi: '+rows.length+' ürün.'}catch{$('opModernStatus').textContent='Geçerli bir yedek bulunamadı.'}}
function init(){
 if(!$('opModernAnalyze')||!$('opModernInput')||!$('opModernBody'))return;
 $('opModernAnalyze').onclick=()=>{try{analyze(false)}catch(err){console.error('[ET Fırsat Bulucu analiz]',err);$('opModernStatus').textContent='Analiz sırasında hata: '+(err?.message||String(err))}};
 $('opModernAdd').onclick=()=>{try{analyze(true)}catch(err){console.error('[ET Fırsat Bulucu ekleme]',err);$('opModernStatus').textContent='Ürün eklenirken hata: '+(err?.message||String(err))}};
 $('opModernInput').addEventListener('paste',e=>{pastedHtml=e.clipboardData?.getData('text/html')||'';pastePending=true;setTimeout(()=>{pastePending=false},120)});$('opModernSort').addEventListener('change',()=>{sortKey=$('opModernSort').value;sortDir=-1;render()});$('opModernInput').addEventListener('input',()=>{if(!pastePending)pastedHtml=''});
 $('opModernClear').onclick=()=>{rows=[];$('opModernInput').value='';$('opSearchText').value='';try{localStorage.removeItem('tyrows')}catch{}render()};
 $('opModernSnap').onclick=saveSnap;$('opModernHistClear').onclick=()=>{localStorage.removeItem('tyhist');render();$('opModernStatus').textContent='Geçmiş kayıtları silindi.'};
 $('opModernBackup').onclick=backup;$('opModernRestore').onclick=restore;$('opModernCopy').onclick=copyTable;
 ['opModernSearch','opModernBrand','opModernSort','opModernMin','opModernMinFav','opModernMinView','opModernPmin','opModernPmax','opModernRise','opModernOnly','opModernDedupe','opModernWatch'].forEach(id=>$(id).addEventListener('input',render));
 $('opModernHead').onclick=e=>{const k=e.target.dataset.sort;if(!k)return;if(k===sortKey)sortDir*=-1;else{sortKey=k;sortDir=-1}if(['score','cart','bask','view','fav','price','delta','disc','mom'].includes(k))$('opModernSort').value=k;render()};
 $('opModernBody').onclick=e=>{const b=e.target.closest('[data-star]');if(!b)return;const k=b.dataset.star;if(stars[k])delete stars[k];else stars[k]=1;localStorage.setItem('tystar',JSON.stringify(stars));render()};
 const old=$('opResultsBody');if(old){const observer=new MutationObserver(()=>{if(!$('opResults')?.hidden)readLegacy()});observer.observe(old,{childList:true,subtree:true})}
 try{const saved=JSON.parse(localStorage.getItem('tyrows')||'[]');if(saved.length)rows=enrich(saved)}catch{}render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();