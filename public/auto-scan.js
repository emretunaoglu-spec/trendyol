(()=>{'use strict';
const $=id=>document.getElementById(id);
const fmt=v=>v===null||v===undefined||v===''?'—':String(v);
const num=v=>{if(v===null||v===undefined)return null;if(typeof v==='number')return v;const s=String(v).trim().replace(/[^0-9.,]/g,'');if(!s)return null;let x=s;if(x.includes(',')&&x.includes('.'))x=x.lastIndexOf(',')>x.lastIndexOf('.')?x.replace(/\./g,'').replace(',','.'):x.replace(/,/g,'');else if(x.includes(','))x=x.replace(',','.');const n=Number(x);return Number.isFinite(n)?n:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function normalizeProofs(value){
 if(!value)return [];
 if(Array.isArray(value))return value.map(x=>typeof x==='string'?{key:x,value:x}:x).filter(Boolean);
 if(typeof value==='object')return Object.entries(value).map(([key,v])=>typeof v==='object'&&v!==null?{key,...v}:{key,value:v});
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
   const localProofs=normalizeProofs(n.socialProofs??n.socialProof);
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
function proofValue(proofs,pattern){
 const p=proofs.find(x=>{
  const key=String(x?.key??x?.type??x?.name??'').toLowerCase().replace(/[^a-z0-9]/g,'');
  if(!key)return false;
  const value=String(x?.value??x?.displayValue??x?.count??x?.countLabel??x?.labelText??'');
  const text=(String(x?.description??x?.displayName??x?.label??'')+' '+value).toLocaleLowerCase('tr');
  if(pattern.test('favoritecount'))return /(?:^|favoritecount|favouritecount|bookmarkcount)/.test(key);
  if(pattern.test('basketcount')&&/basketcountl3d|addtobasketl3d|cartcountl3d/.test(key))return true;
  if(pattern.test('viewcount24h'))return /viewcount24h|viewcountl24h|impressioncount24h/.test(key)||(/pageviewcountlabel|viewcountlabel/.test(key)&&/24\s*saat/.test(text));
  if(pattern.test('inbasket'))return /inbasket|incart|basketquantity|cartquantity|currentbasketcount|basketcountlabel/.test(key);
  if(pattern.test('ordercountl3d'))return /ordercountl3d|soldcountl3d|salescountl3d/.test(key)||(/ordercountlabel|ordercount|salescount|soldcount/.test(key)&&/3\s*g[uü]n/.test(text));
  return false;
 });
 if(!p)return null;
 const value=p.value??p.displayValue??p.count??p.countLabel??p.labelText??null;
 return value===null?null:{value:String(value),label:p.description||p.displayName||p.label||p.key||''};
}
function render(items){
 const body=$('autoScanBody');if(!body)return;
 body.innerHTML=items.length?items.map(p=>{
  const cart3=proofValue(p.proofs,/basketcount|basket.*l3d|cart.*l3d|add.*basket.*l3d/i);
  const views24=proofValue(p.proofs,/view.*l24h|view.*24h|impression.*24h/i);
  const inBasket=proofValue(p.proofs,/inbasket|incart|basketquantity|cartquantity|basketproductcount|currentbasketcount|basketcountlabel/i);
  const fav=proofValue(p.proofs,/favoritecount|favouritecount|bookmarkcount/i);
  const sold3=proofValue(p.proofs,/ordercountl3d|order.*l3d|sold.*l3d/i);
  const metric=(m)=>m?'<span title="'+esc(m.label||'Kaynak alan: '+m.value)+'">'+esc(m.value)+'</span>':'—';
  const href=p.url?(p.url.startsWith('http')?p.url:'https://www.trendyol.com'+p.url):'https://www.trendyol.com/p-'+encodeURIComponent(p.id);
  const ratingText=p.rating===null?'—':p.rating.toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1});
   const commentsText=p.comments===null?'—':p.comments.toLocaleString('tr-TR');
   return '<tr><td class="as-product">'+(p.image?'<img src="'+esc(p.image)+'" loading="lazy" alt="">':'')+'<div><a href="'+esc(href)+'" target="_blank" rel="noopener">'+esc(p.name)+'</a><small>ID: '+esc(p.id)+'</small></div></td><td>'+fmt(p.price===null?null:p.price.toLocaleString('tr-TR')+' TL')+'</td><td>'+fmt(ratingText)+'</td><td>'+fmt(commentsText)+'</td><td>'+metric(cart3)+'</td><td>'+metric(views24)+'</td><td>'+metric(inBasket)+'</td><td>'+metric(fav)+'</td><td>'+metric(sold3)+'</td></tr>';
 }).join(''):'<tr><td colspan="9" class="as-empty">Henüz tarama yapılmadı.</td></tr>';
 $('autoScanCount').textContent=items.length+' ürün';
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
  const items=getProducts(data);if(!items.length)throw new Error('Yanıt geldi ancak ürün listesi tanınamadı. Kaynak yanıtın yapısını incelememiz gerekiyor.');
  render(items);
  const available=items.reduce((n,p)=>n+p.proofs.length,0);
  const filled={cart:0,views:0,fav:0,sold:0,inBasket:0};
  for(const p of items){if(proofValue(p.proofs,/basketcount|basket.*l3d|cart.*l3d|add.*basket.*l3d/i))filled.cart++;if(proofValue(p.proofs,/viewcount24h|view.*24h|impression.*24h/i))filled.views++;if(proofValue(p.proofs,/favoritecount|favouritecount|bookmarkcount/i))filled.fav++;if(proofValue(p.proofs,/ordercountl3d|order.*l3d|sold.*l3d/i))filled.sold++;if(proofValue(p.proofs,/inbasket|incart|basketquantity|cartquantity|basketproductcount|currentbasketcount/i))filled.inBasket++;}
  const diag=data.scanDiagnostics||{};
   const htmlInfo=diag.htmlFetch==='ok'?' HTML kartı: '+(diag.htmlCards??'?')+' · HTML sosyal kanıtı: '+(diag.htmlProofItems??'?')+'.':' HTML ek veri durumu: '+(diag.htmlHttpStatus?'HTTP '+diag.htmlHttpStatus:diag.htmlFetch||'bilinmiyor')+'.'; const detailInfo=' Ürün detayı: '+(diag.detailProductsWithProof??0)+'/'+(diag.detailProducts??0)+' üründe sosyal veri ('+(diag.detailProofItems??0)+' alan).'+(diag.detailErrors?.length?' Detay hataları: '+diag.detailErrors.slice(0,3).join(' | '):'');
   const keys=(obj)=>Array.isArray(obj?.socialKeys)?obj.socialKeys.slice(0,12).map(x=>x.key+(x.count>1?' ×'+x.count:'')).join(', ')||'bulunamadı':'—';
  const detailKeys=diag.detailProofKeys&&typeof diag.detailProofKeys==='object'?Object.keys(diag.detailProofKeys).slice(0,12).join(', ')||'bulunamadı':'—';
  const stateNames=Array.isArray(diag.htmlSocialEvidence?.stateNames)?diag.htmlSocialEvidence.stateNames.join(', ')||'bulunamadı':'—';
  const jsonPaths=(obj)=>Array.isArray(obj?.jsonPaths)?obj.jsonPaths.slice(0,18).map(x=>x.path+(x.sample!==''?' = '+x.sample:'')).join(' ; ')||'bulunamadı':'—';
  const productSchema=(obj)=>{const p=obj?.firstProductSchema;if(!p)return 'ürün nesnesi bulunamadı';return 'Yol: '+p.path+' | ID: '+p.id+' | Alanlar: '+(p.keys||[]).join(', ')+' | Alt nesneler: '+Object.entries(p.nested||{}).map(([k,v])=>k+'{'+v.join(', ')+'}').join(' ; ')+' | HAM ROZET VERİLERİ: '+Object.entries(p.rawFields||{}).map(([k,v])=>k+'='+v).join(' ; ')};
  const proofSummary=(obj)=>{const p=obj?.socialProofAcrossProducts;if(!p)return 'toplu sosyal veri yok';return 'Ürünlerde socialProof: '+p.productCount+' | Anahtar sayıları: '+Object.entries(p.keyCounts||{}).map(([k,v])=>k+': '+v).join(', ')+' | Örnekler: '+(p.samples||[]).slice(0,8).map(x=>x.id+'='+x.value).join(' ; ')};
  const sourceInfo='\\nSürüm: '+(diag.buildVersion||'sürüm etiketi gelmedi')+' | Kaynak teşhisi — Arama JSON anahtarları: '+keys(diag.searchJsonEvidence)+' | JSON alan yolları: '+jsonPaths(diag.searchJsonEvidence)+' | İlk ürün ham şeması: '+productSchema(diag.searchJsonEvidence)+' | TÜM ÜRÜNLER SOCIALPROOF: '+proofSummary(diag.searchJsonEvidence)+' | HTML anahtarları: '+keys(diag.htmlSocialEvidence)+' | Gömülü state: '+stateNames+' | Ürün detayı anahtarları: '+detailKeys+'.';
  status.textContent=items.length+' ürün bulundu. Veri bulunan ürün sayısı: Sepet 3 gün '+filled.cart+'/'+items.length+' · Favori '+filled.fav+'/'+items.length+' · Satış 3 gün '+filled.sold+'/'+items.length+' · Sepette '+filled.inBasket+'/'+items.length+' · Görüntüleme 24 saat '+filled.views+'/'+items.length+'.'+htmlInfo+detailInfo+sourceInfo;
 }catch(e){status.textContent='Tarama tamamlanamadı: '+(e.message||e)+'\nBu ayrıntı, sorunun Trendyol erişiminden mi yoksa yanıt biçiminden mi kaynaklandığını belirlememize yardımcı olacak.'}
 finally{btn.disabled=false}
}
function init(){if(!$('autoScanStart'))return;$('autoScanStart').addEventListener('click',scan);$('autoScanUrl').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();scan()}})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();