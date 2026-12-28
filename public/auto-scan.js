(()=>{'use strict';
const $=id=>document.getElementById(id);
const fmt=v=>v===null||v===undefined||v===''?'—':String(v);
const num=v=>{if(v===null||v===undefined)return null;if(typeof v==='number')return v;const s=String(v).trim().replace(/[^0-9.,]/g,'');if(!s)return null;let x=s;if(x.includes(',')&&x.includes('.'))x=x.lastIndexOf(',')>x.lastIndexOf('.')?x.replace(/\./g,'').replace(',','.'):x.replace(/,/g,'');else if(x.includes(','))x=x.replace(',','.');const n=Number(x);return Number.isFinite(n)?n:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const IMPORT_KEY='etAutoScanImportedProofs';
const PRODUCTS_KEY='etAutoScanLastProducts';
const APP_URL='https://trendyol.emretunaoglu.workers.dev/';
function readImported(){try{return JSON.parse(localStorage.getItem(IMPORT_KEY)||'{}')}catch{return {}}}
function mergeImported(items){
 const imported=readImported();
 return items.map(p=>({...p,proofs:[...(p.proofs||[]),...(imported[p.id]||[])].filter((x,i,a)=>a.findIndex(y=>String(y.key)===String(x.key)&&String(y.value)===String(x.value))===i)}));
}
function acceptBookmarkletImport(){
 const hash=location.hash;
 if(!hash.startsWith('#tyimport='))return;
 try{
  const payload=JSON.parse(decodeURIComponent(hash.slice(10)));
  const rows=Array.isArray(payload)?payload:(Array.isArray(payload.items)?payload.items:Object.values(payload));
  const imported=readImported();let count=0;
  for(const row of rows){
   const id=String(row.id||'').match(/\\d{6,}/)?.[0];if(!id)continue;
   const proofs=[];
   if(row.cart3)proofs.push({key:'basketCountLabel',value:String(row.cart3),description:'Trendyol sayfasında görünen 3 gün sepet metni'});
   if(row.views24)proofs.push({key:'viewCountLabel',value:String(row.views24),description:'Trendyol sayfasında görünen 24 saat görüntülenme metni'});
   if(row.sold3)proofs.push({key:'orderCountLabel',value:String(row.sold3),description:'Trendyol sayfasında görünen 3 gün satış metni'});
   if(!proofs.length)continue;
   imported[id]=[...(imported[id]||[]),...proofs].filter((x,i,a)=>a.findIndex(y=>y.key===x.key&&y.value===x.value)===i);
   count++;
  }
  localStorage.setItem(IMPORT_KEY,JSON.stringify(imported));
  const last=JSON.parse(localStorage.getItem(PRODUCTS_KEY)||'[]');
  if(last.length)render(mergeImported(last));
  const status=$('autoScanStatus');if(status)status.textContent=count+' ürün için Trendyol sayfasından veri alındı. Son tarama tablosuyla eşleştirmek için aynı aramayı yeniden tarayabilirsin.';
 }catch(e){const status=$('autoScanStatus');if(status)status.textContent='Yer imi verisi okunamadı: '+(e.message||e);}
 history.replaceState(null,'',location.pathname+location.search);
}
function buildBookmarklet(){const scraper="(()=>{const N='([0-9][0-9.,]*(?:\\\\s*(?:B|Bin|K|M|Mn))?\\\\+?)';const rx={cart3:[new RegExp('(?:son\\\\s*)?3\\\\s*g[uü]nde\\\\s*'+N+'\\\\s*(?:kişi|kullanıcı)?[^.!?]{0,120}?(?:sepete|sepetine)\\\\s*(?:ekledi|eklendi)','i'),new RegExp(N+'\\\\s*(?:kişi|kullanıcı)?[^.!?]{0,80}?(?:son\\\\s*)?3\\\\s*g[uü]nde[^.!?]{0,80}?(?:sepete|sepetine)','i')],views24:[new RegExp('(?:son\\\\s*)?24\\\\s*saat(?:te)?\\\\s*'+N+'\\\\s*(?:kişi|kullanıcı)?[^.!?]{0,120}?(?:görüntüledi|inceledi)','i'),new RegExp(N+'\\\\s*(?:kişi|kullanıcı)?[^.!?]{0,80}?(?:son\\\\s*)?24\\\\s*saat(?:te)?[^.!?]{0,80}?(?:görüntüledi|inceledi)','i')],sold3:[new RegExp('(?:son\\\\s*)?3\\\\s*g[uü]nde\\\\s*'+N+'\\\\s*(?:adet\\\\s*)?(?:ürün\\\\s*)?(?:satıldı|satildi)','i'),new RegExp(N+'\\\\s*adet\\\\s*(?:ürün\\\\s*)?(?:son\\\\s*)?3\\\\s*g[uü]nde[^.!?]{0,40}(?:satıldı|satildi)','i')]};const found={},raw=new Set(),seen=new Set();const productId=url=>(url.match(/-p-(\\\\d{6,})/)||[])[1]||null;const getProductLink=el=>{let n=el;for(let i=0;n&&i<22;i++,n=n.parentElement){const links=[...n.querySelectorAll('a[href*=\"-p-\"]')];const byId=new Map();for(const a of links){const id=productId(a.href);if(id&&!byId.has(id))byId.set(id,a)}if(byId.size===1)return byId.values().next().value}return null};const scan=()=>{for(const el of document.querySelectorAll('span,p,div,small,strong,b,li,article')){if(el.closest('#etTyScanPanel'))continue;const t=(el.innerText||el.textContent||'').replace(/\\\\s+/g,' ').trim();if(!t||t.length>900||!/kişi|kullanıcı|günde|saatte|görüntüledi|sepete|satıldı/i.test(t))continue;let a=getProductLink(el);let href=a?.href||'';let id=productId(href)||productId(location.href);if(!id){if(/\\\\d/.test(t)&&raw.size<100)raw.add(t.slice(0,240));continue}const sig=id+'|'+t;if(seen.has(sig))continue;seen.add(sig);const row=found[id]||{id,name:(a?.querySelector('img')?.alt||a?.innerText||document.querySelector('h1')?.innerText||'').trim().slice(0,100),url:href||location.href};let matched=false;for(const k of Object.keys(rx)){for(const re of rx[k]){const m=t.match(re);if(m){row[k]=m[1].trim();matched=true;break}}}if(matched)found[id]=row;else if(raw.size<100&&/\\\\d/.test(t))raw.add(t.slice(0,240))}};const panel=document.createElement('button');panel.id='etTyScanPanel';panel.style.cssText='position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:13px 17px;background:#f27a1a;color:#fff;border:0;border-radius:9px;font:600 14px system-ui;box-shadow:0 3px 18px #0003';document.body.appendChild(panel);let ticks=0,bottom=0,done=false;const finish=()=>{if(done)return;done=true;clearInterval(timer);panel.textContent=Object.keys(found).length?Object.keys(found).length+' ürünü sayfama gönder':'Veri yok · '+raw.size+' metin adayı'};const timer=setInterval(()=>{scan();panel.textContent='Taranıyor: '+Object.keys(found).length+' ürün';scrollBy(0,Math.max(300,innerHeight*.45));bottom=innerHeight+scrollY>=document.documentElement.scrollHeight-8?bottom+1:0;if(++ticks>=150||bottom>=8)finish()},800);panel.onclick=()=>{if(!done){finish();return}const rows=Object.values(found);if(rows.length){window.open('https://trendyol.emretunaoglu.workers.dev/#tyimport='+encodeURIComponent(JSON.stringify(rows)),'_blank');panel.textContent='Uygulama sekmesi açıldı'}else{prompt('Bulunamayan metin örnekleri:',[...raw].slice(0,40).join('\\\\n')||'Sayfada uygun metin yok')}setTimeout(()=>panel.remove(),1800)}})();";return 'javascript:'+encodeURIComponent(scraper);}
function normalizeProofs(value){
 if(!value)return [];
 if(Array.isArray(value))return value.map(x=>typeof x==='string'?{key:x,value:x}:x).filter(Boolean);
 if(typeof value==='object'){
  if(value.key!==undefined||value.type!==undefined||value.name!==undefined)return [value];
  return Object.entries(value).map(([key,v])=>typeof v==='object'&&v!==null?{key,...v}:{key,value:v});
 }
 return [];
}
function getProducts(root){
 const products=new Map(),social={};
 const walk=n=>{if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(walk);return}
  const shared=n.socialProofs??n.data?.socialProofs;
  if(shared&&typeof shared==='object'&&!Array.isArray(shared))Object.assign(social,shared);
  const id=n.id??n.productId??n.contentId,name=n.name??n.title;
  if(id!==undefined&&name&&((n.price!==undefined)||n.url||n.productUrl||n.ratingScore)){
   const p=n.price&&typeof n.price==='object'?n.price:{};
   const rating=n.ratingScore?.averageRating??n.averageRating??n.rating??null;
   const comments=n.ratingScore?.totalCount??n.ratingScore?.commentCount??n.commentCount??n.reviewCount??null;
   const localProofs=[...normalizeProofs(n.socialProof),...normalizeProofs(n.socialProofs)];
   products.set(String(id),{id:String(id),name:String(name),url:n.url||n.productUrl||'',image:n.image||n.bigImage||(Array.isArray(n.images)?(n.images[0]?.url||n.images[0]):'')||'',price:num(p.current??p.discountedPrice??n.currentPrice??n.price),rating:num(rating),comments:num(comments),proofs:localProofs});
  }
  Object.values(n).forEach(v=>{if(v&&typeof v==='object')walk(v)});
 };
 walk(root);
 for(const [id,p] of products){
  const global=normalizeProofs(social[id]);
  const merged=[...p.proofs,...global];
  p.proofs=merged.filter((x,i,a)=>a.findIndex(y=>String(y.key??y.type??y.name??'')===String(x.key??x.type??x.name??'')&&String(y.value??y.displayValue??y.description??'')===String(x.value??x.displayValue??x.description??''))===i);
 }
 return [...products.values()];
}
function proofValue(proofs,kind){
 const normalize=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const has3d=label=>/(?:3\s*g[uü]n|son\s*3\s*g[uü]n|last\s*3\s*days)/i.test(String(label??''));
 const has24h=label=>/(?:24\s*saat|son\s*24\s*saat|24\s*hours)/i.test(String(label??''));
 const matches={
  favorite:key=>/^(?:favoritecount|favoritecountlabel|favouritecount|favouritecountlabel|bookmarkcount|bookmarkcountlabel)$/.test(key),
  cart3:key=>/^(?:basketcountl3d|basketcount3d|addtobasketl3d|cartcountl3d|addtocartl3d)$/.test(key),
  views24:key=>/^(?:viewcount24h|viewcountl24h|pageviewcount24h|impressioncount24h)$/.test(key),
  inBasket:key=>/^(?:inbasket|incart|basketquantity|cartquantity|currentbasketcount|basketproductcount)$/.test(key),
  sold3:key=>/^(?:ordercountl3d|soldcountl3d|salescountl3d|ordercount3d|soldcount3d|salescount3d)$/.test(key)
 };
 for(const p of proofs){
  const key=normalize(p?.key??p?.type??p?.name);
  const label=[p?.description,p?.displayName,p?.label,p?.labelText].filter(Boolean).join(' ');
  const value=p?.value??p?.displayValue??p?.count??p?.countLabel??p?.labelText??null;
  if(value===null)continue;
  const evidenceLabel=[label,value,p?.key,p?.type,p?.name].filter(Boolean).join(' ');
  let ok=matches[kind]?.(key)===true;
  // Label-suffixed fields are accepted only when the source text explicitly states the requested period.
  if(!ok&&kind==='cart3'&&/^(?:basketcount|basketcountlabel|cartcount|cartcountlabel|addtobasketcount|addtobasketcountlabel|addtocartcount|addtocartcountlabel)$/.test(key))ok=has3d(evidenceLabel);
  if(!ok&&kind==='views24'&&/^(?:viewcount|viewcountlabel|pageviewcount|pageviewcountlabel|impressioncount|impressioncountlabel)$/.test(key))ok=has24h(evidenceLabel);
  if(!ok&&kind==='sold3'&&/^(?:ordercount|ordercountlabel|salescount|salescountlabel|soldcount|soldcountlabel)$/.test(key))ok=has3d(evidenceLabel);
  if(ok)return {value:String(value),label:label||String(p?.key??key)};
 }
 return null;
}
function render(items){
 const body=$('autoScanBody');if(!body)return;
 body.innerHTML=items.length?items.map(p=>{
  const fav=proofValue(p.proofs,'favorite');
  const snap=p.snapshot||{};
  const favorite=fav?.value||snap.current?.favorite_raw||'—';
  const metric=value=>'<span>'+esc(value??'Geçmiş birikiyor')+'</span>';
  const href=p.url?(p.url.startsWith('http')?p.url:'https://www.trendyol.com'+p.url):'https://www.trendyol.com/p-'+encodeURIComponent(p.id);
  const ratingText=p.rating===null?'—':p.rating.toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1});
  const commentsText=p.comments===null?'—':p.comments.toLocaleString('tr-TR');
  return '<tr><td class="as-product">'+(p.image?'<img src="'+esc(p.image)+'" loading="lazy" alt="">':'')+'<div><a href="'+esc(href)+'" target="_blank" rel="noopener">'+esc(p.name)+'</a><small>ID: '+esc(p.id)+'</small></div></td><td>'+fmt(p.price===null?null:p.price.toLocaleString('tr-TR')+' TL')+'</td><td>'+fmt(ratingText)+'</td><td>'+fmt(commentsText)+'</td><td>'+esc(favorite)+'</td><td>'+metric(snap.favorite_change)+'</td><td>'+metric(snap.review_change)+'</td><td>'+metric(snap.price_change)+'</td></tr>';
 }).join(''):'<tr><td colspan="8" class="as-empty">Henüz tarama yapılmadı.</td></tr>';
 $('autoScanCount').textContent=items.length+' ürün';
}
async function captureSnapshots(items){
 const products=items.map(p=>({id:p.id,price:p.price,comments:p.comments,favorite_raw:proofValue(p.proofs,'favorite')?.value??null})).filter(p=>/^\\d{6,}$/.test(String(p.id)));
 if(!products.length)return {saved:0,reason:'Tarayıcı ürün listesi boş'};
 try{
  const response=await fetch('/_api/snapshots/capture',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({products})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)return {saved:0,reason:data.detail||data.error||('HTTP '+response.status)};
  return {saved:Number(data.inserted)||0,reason:null};
 }catch(error){return {saved:0,reason:error.message||'Kayıt isteği başarısız'};}
}
async function fetchSnapshotMetrics(items){
 const ids=items.map(p=>p.id).filter(Boolean);
 if(!ids.length)return {metrics:{},error:'Ürün ID listesi boş.'};
 try{
  const response=await fetch('/_api/snapshots?ids='+encodeURIComponent(ids.join(',')),{credentials:'same-origin',headers:{Accept:'application/json'}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)return {metrics:{},error:data.error||('D1 geçmişi okunamadı (HTTP '+response.status+').')};
  return {metrics:data.metrics||{},error:null};
 }catch(error){return {metrics:{},error:'D1 bağlantı isteği başarısız: '+(error.message||error)}}
}
async function scan(){
 const input=$('autoScanUrl'),status=$('autoScanStatus'),btn=$('autoScanStart');
 const raw=(input?.value||'').trim();if(!raw){status.textContent='Önce Trendyol arama veya kategori bağlantısını yapıştır.';return}
 let page;try{page=new URL(raw)}catch{status.textContent='Geçerli bir bağlantı gir.';return}
 if(!/(^|\.)trendyol\.com$/i.test(page.hostname)){status.textContent='Yalnızca trendyol.com bağlantıları kabul edilir.';return}
 const q=page.searchParams.get('q')||page.searchParams.get('query')||'';
 const slug=page.pathname.split('/').filter(Boolean).pop()||'';
 const category=!q&&/-c\d+$/i.test(slug)?slug:'';
 if(!q&&!category){status.textContent='Bu ilk sürüm arama (?q=...) ve kategori (-c123) bağlantılarını destekliyor. Marka sayfası bağlantı desteğini sonraki aşamada ekleyebiliriz.';return}
 btn.disabled=true;status.textContent='Trendyol ürün listesi alınıyor…';
 try{
  const endpoint='/_api/trendyol-search?'+(category?'category='+encodeURIComponent(category):'q='+encodeURIComponent(q));
  const response=await fetch(endpoint,{credentials:'same-origin',headers:{Accept:'application/json'}});
  const rawBody=await response.text();let data;try{data=JSON.parse(rawBody)}catch{throw new Error('Sunucu geçerli JSON yanıtı döndürmedi (HTTP '+response.status+').')}
  if(!response.ok){const diagnostic=['HTTP '+response.status,data.error||data.detail||'Trendyol erişimi başarısız',data.upstreamStatus?'Trendyol yanıt kodu: '+data.upstreamStatus:'',data.contentType?'Yanıt türü: '+data.contentType:'',data.preview?'Yanıt önizlemesi: '+data.preview:''].filter(Boolean).join(' · ');throw new Error(diagnostic);}
  let items=getProducts(data);if(!items.length)throw new Error('Yanıt geldi ancak ürün listesi tanınamadı. Kaynak yanıtın yapısını incelememiz gerekiyor.');
  items=mergeImported(items);
  const captureResult=await captureSnapshots(items);
  data.scanDiagnostics=data.scanDiagnostics||{};
  data.scanDiagnostics.buildVersion='v1.3.4-browser-snapshot-capture';
  data.scanDiagnostics.snapshotCapture=captureResult;
  const snapshotResult=await fetchSnapshotMetrics(items);
  for(const product of items)product.snapshot=snapshotResult.metrics[product.id]||{};
  try{localStorage.setItem(PRODUCTS_KEY,JSON.stringify(items));}catch(_){}
  render(items);
  const available=items.reduce((n,p)=>n+p.proofs.length,0);
  const filled={cart:0,views:0,fav:0,sold:0,inBasket:0};
  for(const p of items){if(proofValue(p.proofs,'cart3'))filled.cart++;if(proofValue(p.proofs,'views24'))filled.views++;if(proofValue(p.proofs,'favorite'))filled.fav++;if(proofValue(p.proofs,'sold3'))filled.sold++;if(proofValue(p.proofs,'inBasket'))filled.inBasket++;}
  const diag=data.scanDiagnostics||{};
   const disabled=diag.htmlFetch==='disabled'&&diag.detailFetch==='disabled'&&diag.socialProofApi==='disabled';
   const htmlInfo=diag.htmlFetch==='ok'?' HTML kartı: '+(diag.htmlCards??'?')+' · HTML sosyal kanıtı: '+(diag.htmlProofItems??'?')+'.':diag.htmlFetch==='disabled'?' HTML incelemesi: bu sürümde kapalı (veri yokluğu anlamına gelmez).':' HTML ek veri durumu: '+(diag.htmlHttpStatus?'HTTP '+diag.htmlHttpStatus:diag.htmlFetch||'kontrol edilmedi')+'.';
   const detailInfo=diag.detailFetch==='disabled'?' Ürün detayı incelemesi: kapalı (veri yokluğu doğrulanmadı).':' Ürün detayı: '+(diag.detailProductsWithProof??0)+'/'+(diag.detailProducts??0)+' üründe sosyal veri ('+(diag.detailProofItems??0)+' alan).'+(diag.detailErrors?.length?' Detay hataları: '+diag.detailErrors.slice(0,3).join(' | '):'');
   const keys=(obj)=>{if(!obj)return 'kontrol edilmedi';const direct=Array.isArray(obj?.socialKeys)?obj.socialKeys.map(x=>[x.key,x.count]):[];const proofKeys=Object.entries(obj?.socialProofAcrossProducts?.keyCounts||{});const merged=new Map(direct);for(const [k,v] of proofKeys)merged.set(k,Math.max(Number(merged.get(k)||0),Number(v)||0));return [...merged].sort((x,y)=>y[1]-x[1]).slice(0,12).map(([k,v])=>k+(v>1?' ×'+v:'')).join(', ')||'kontrol edildi, eşleşme yok';};
  const detailKeys=diag.detailFetch==='disabled'?'inceleme kapalı':diag.detailProofKeys&&typeof diag.detailProofKeys==='object'?Object.keys(diag.detailProofKeys).slice(0,12).join(', ')||'kontrol edildi, eşleşme yok':'kontrol edilmedi';
  const socialApiInfo=diag.socialProofApi==='disabled'?' Sosyal kanıt API: bu sürümde kapalı (veri yokluğu anlamına gelmez).':diag.socialProofApi?(' Sosyal kanıt API: '+(diag.socialProofApiProductsWithData??0)+'/'+(diag.socialProofApiProducts??0)+' üründe veri · Alanlar: '+Object.keys(diag.socialProofApiKeys||{}).join(', ')+' · Hatalar: '+((diag.socialProofApiErrors||[]).join(' | ')||'yok')+'.'):' Sosyal kanıt API: kontrol edilmedi.';
  const stateNames=diag.htmlFetch==='disabled'?'HTML incelemesi kapalı':Array.isArray(diag.htmlSocialEvidence?.stateNames)?diag.htmlSocialEvidence.stateNames.join(', ')||'kontrol edildi, eşleşme yok':'kontrol edilmedi';
  const jsonPaths=(obj)=>!obj?'kontrol edilmedi':Array.isArray(obj?.jsonPaths)?obj.jsonPaths.slice(0,18).map(x=>x.path+(x.sample!==''?' = '+x.sample:'')).join(' ; ')||'kontrol edildi, eşleşme yok':'kontrol edilmedi';
  const productSchema=(obj)=>{if(!obj)return 'inceleme kapalı / kontrol edilmedi';const p=obj?.firstProductSchema;if(!p)return 'kontrol edildi, ürün nesnesi eşleşmedi';return 'Yol: '+p.path+' | ID: '+p.id+' | Alanlar: '+(p.keys||[]).join(', ')+' | Alt nesneler: '+Object.entries(p.nested||{}).map(([k,v])=>k+'{'+v.join(', ')+'}').join(' ; ')+' | HAM ROZET VERİLERİ: '+Object.entries(p.rawFields||{}).map(([k,v])=>k+'='+v).join(' ; ')};
  const proofSummary=(obj)=>{if(!obj)return 'inceleme kapalı / kontrol edilmedi';const p=obj?.socialProofAcrossProducts;if(!p)return 'kontrol edildi, toplu socialProof yok';return 'Ürünlerde socialProof: '+p.productCount+' | Anahtar sayıları: '+Object.entries(p.keyCounts||{}).map(([k,v])=>k+': '+v).join(', ')+' | Örnekler: '+(p.samples||[]).slice(0,8).map(x=>x.id+'='+x.value).join(' ; ')};
  const pageEvidence=Array.isArray(diag.productPageEvidence)?diag.productPageEvidence:[];
  const productPageInfo=diag.detailFetch==='disabled'?' | Ürün sayfası incelemesi: bu sürümde kapalı.':pageEvidence.length?' | Ürün sayfası kanıtı: '+pageEvidence.map(x=>'ID '+x.id+' HTTP '+x.status+' · '+(x.contentType||'')+' · HTML '+(x.htmlLength??'?')+' karakter · Eşleşmeler: '+(Object.entries(x.hits||{}).map(([k,v])=>k+'=['+String(v).slice(0,180)+']').join(' ; ')||'yok')+' · Scriptler: '+(x.scriptIds||[]).join(', ')).join(' || '):' | Ürün sayfası kanıtı: kontrol edilmedi.';
  const capture=diag.snapshotCapture||null;
  const captureInfo=capture?' · Bu taramada D1 kaydı: '+(capture.saved??0)+' ürün'+(capture.reason?' ('+capture.reason+')':''):'';
  const d1Info=(snapshotResult.error?' D1 geçmiş bağlantısı: HATA — '+snapshotResult.error:' D1 geçmiş bağlantısı: başarılı · Geçmişi bulunan ürün: '+items.filter(p=>p.snapshot?.current).length+'/'+items.length)+captureInfo+'.';
  const sourceInfo=disabled?'\nSürüm: '+(diag.buildVersion||'sürüm etiketi gelmedi')+' | Ek kaynak incelemeleri: kapalı (bu alanlarda veri bulunamadı sonucu çıkarılamaz).'+d1Info: '\\nSürüm: '+(diag.buildVersion||'sürüm etiketi gelmedi')+' | Kaynak teşhisi — Arama JSON anahtarları: '+keys(diag.searchJsonEvidence)+' | JSON alan yolları: '+jsonPaths(diag.searchJsonEvidence)+' | İlk ürün ham şeması: '+productSchema(diag.searchJsonEvidence)+' | TÜM ÜRÜNLER SOCIALPROOF: '+proofSummary(diag.searchJsonEvidence)+' | HTML anahtarları: '+keys(diag.htmlSocialEvidence)+' | Gömülü state: '+stateNames+' | Ürün detayı anahtarları: '+detailKeys+socialApiInfo+productPageInfo+d1Info+'.';
  status.textContent=items.length+' ürün bulundu. Veri bulunan ürün sayısı: Sepet 3 gün '+filled.cart+'/'+items.length+' · Favori '+filled.fav+'/'+items.length+' · Satış 3 gün '+filled.sold+'/'+items.length+' · Sepette '+filled.inBasket+'/'+items.length+' · Görüntüleme 24 saat '+filled.views+'/'+items.length+'.'+htmlInfo+detailInfo+sourceInfo;
 }catch(e){status.textContent='Tarama tamamlanamadı: '+(e.message||e)+'\nBu ayrıntı, sorunun Trendyol erişiminden mi yoksa yanıt biçiminden mi kaynaklandığını belirlememize yardımcı olacak.'}
 finally{btn.disabled=false}
}
function init(){if(!$('autoScanStart'))return;$('autoScanStart').addEventListener('click',scan);$('autoScanUrl').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();scan()}});const link=$('tyBookmarklet');if(link)link.href=buildBookmarklet();acceptBookmarkletImport();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();