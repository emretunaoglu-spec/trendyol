(()=>{'use strict';
const $=id=>document.getElementById(id);
const fmt=v=>v===null||v===undefined||v===''?'—':String(v);
const num=v=>{if(v===null||v===undefined)return null;if(typeof v==='number')return v;const s=String(v).trim().replace(/[^0-9.,]/g,'');if(!s)return null;let x=s;if(x.includes(',')&&x.includes('.'))x=x.lastIndexOf(',')>x.lastIndexOf('.')?x.replace(/\./g,'').replace(',','.'):x.replace(/,/g,'');else if(x.includes(','))x=x.replace(',','.');const n=Number(x);return Number.isFinite(n)?n:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function getProducts(root){
 const products=new Map(),social={};
 const walk=n=>{if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(walk);return}
  if(n.socialProofs&&typeof n.socialProofs==='object')Object.assign(social,n.socialProofs);
  if(n.data?.socialProofs&&typeof n.data.socialProofs==='object')Object.assign(social,n.data.socialProofs);
  const id=n.id??n.productId??n.contentId,name=n.name??n.title;
  if(id!==undefined&&name&&((n.price!==undefined)||n.url||n.productUrl||n.ratingScore)){
   const p=n.price&&typeof n.price==='object'?n.price:{};
   const rating=n.ratingScore?.averageRating??n.averageRating??n.rating??null;
   const comments=n.ratingScore?.commentCount??n.commentCount??n.reviewCount??null;
   products.set(String(id),{id:String(id),name:String(name),url:n.url||n.productUrl||'',image:n.image||n.bigImage||(Array.isArray(n.images)?n.images[0]:'')||'',price:num(p.current??p.discountedPrice??n.currentPrice??n.price),rating:num(rating),comments:num(comments),proofs:[]});
  }
  Object.values(n).forEach(v=>{if(v&&typeof v==='object')walk(v)});
 };
 walk(root);
 for(const [id,p] of products){const list=social[id]||[];p.proofs=Array.isArray(list)?list:[];}
 return [...products.values()];
}
function proofValue(proofs,pattern){const p=proofs.find(x=>pattern.test(String(x?.key||'')));return p?{value:p.value??p.displayValue??p.count??null,label:p.description||p.displayName||p.label||p.text||''}:null}
function render(items){
 const body=$('autoScanBody');if(!body)return;
 body.innerHTML=items.length?items.map(p=>{
  const cart3=proofValue(p.proofs,/basket.*l3d|cart.*l3d|add.*basket.*l3d/i);
  const views24=proofValue(p.proofs,/view.*l24h|view.*24h|impression.*24h/i);
  const inBasket=proofValue(p.proofs,/basketcount(?!.*l3d)|inbasket|incart/i);
  const fav=proofValue(p.proofs,/favoritecount/i);
  const sold3=proofValue(p.proofs,/ordercountl3d|sold.*l3d/i);
  const metric=(m)=>m?'<span title="'+esc(m.label||'Kaynak alan: '+m.value)+'">'+esc(m.value)+'</span>':'—';
  const href=p.url?(p.url.startsWith('http')?p.url:'https://www.trendyol.com'+p.url):'https://www.trendyol.com/p-'+encodeURIComponent(p.id);
  return '<tr><td class="as-product">'+(p.image?'<img src="'+esc(p.image)+'" loading="lazy" alt="">':'')+'<div><a href="'+esc(href)+'" target="_blank" rel="noopener">'+esc(p.name)+'</a><small>ID: '+esc(p.id)+'</small></div></td><td>'+fmt(p.price===null?null:p.price.toLocaleString('tr-TR')+' TL')+'</td><td>'+fmt(p.rating)+'</td><td>'+fmt(p.comments)+'</td><td>'+metric(cart3)+'</td><td>'+metric(views24)+'</td><td>'+metric(inBasket)+'</td><td>'+metric(fav)+'</td><td>'+metric(sold3)+'</td></tr>';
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
  status.textContent=items.length+' ürün bulundu. '+available+' sosyal sinyal kaydı okundu. Kaynakta olmayan metrikler boş bırakıldı.';
 }catch(e){status.textContent='Tarama tamamlanamadı: '+(e.message||e)+'\nBu ayrıntı, sorunun Trendyol erişiminden mi yoksa yanıt biçiminden mi kaynaklandığını belirlememize yardımcı olacak.'}
 finally{btn.disabled=false}
}
function init(){if(!$('autoScanStart'))return;$('autoScanStart').addEventListener('click',scan);$('autoScanUrl').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();scan()}})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();