const COOKIE_NAME = "ty_auth";
const SESSION_SECONDS = 12 * 60 * 60;
const ENABLE_DETAIL_FETCH = false;

function b64url(bytes) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromB64url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function sign(value, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  return b64url(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
}
async function validSession(request, secret) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(new RegExp("(?:^|;\\s*)" + COOKIE_NAME + "=([^;]+)"));
  if (!match) return false;
  const parts = match[1].split(".");
  if (parts.length !== 2) return false;
  const expires = Number(parts[0]);
  if (!Number.isFinite(expires) || expires < Math.floor(Date.now() / 1000)) return false;
  const expected = await sign(parts[0], secret);
  try {
    const a = fromB64url(parts[1]), b = fromB64url(expected);
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  } catch { return false; }
}
function loginPage(error = "") {
  return new Response(`<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#f7f6f2">
<title>ET | Güvenli Giriş</title>
<style>
*{box-sizing:border-box}
:root{color-scheme:light}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f6f5f2;color:#22231f;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
main{width:min(100%,370px);padding:8px 0}
.brand{display:flex;align-items:center;margin-bottom:58px}
.brand-name{font-family:Georgia,"Times New Roman",serif;font-size:34px;font-weight:400;letter-spacing:2px;color:#29271f;line-height:1}

.eyebrow{margin:0 0 11px;color:#8c8068;font-size:9px;letter-spacing:1.8px;text-transform:uppercase}
h1{margin:0 0 9px;font-family:Georgia,"Times New Roman",serif;font-size:29px;font-weight:400;letter-spacing:-.5px}
.intro{margin:0 0 31px;color:#77766f;font-size:13px;line-height:1.65}
label{display:block;margin-bottom:9px;font-size:10px;letter-spacing:1px;color:#57564f}
input{display:block;width:100%;height:47px;padding:0 12px;border:1px solid #d9d7d0;border-radius:2px;background:#fff;color:#222;font:14px inherit;outline:none;transition:border-color .18s}
input:focus{border-color:#9d8c6c}
button{width:100%;height:46px;margin-top:12px;border:1px solid #282821;border-radius:2px;background:#282821;color:#fff;font-size:10px;font-weight:600;letter-spacing:1.25px;text-transform:uppercase;cursor:pointer;transition:background .18s}
button:hover{background:#464439}
.error{margin:12px 0 0;color:#9b4038;font-size:12px}
.foot{margin-top:48px;color:#a09b8f;font-size:9px;letter-spacing:1.25px}
@media(max-width:480px){.brand{margin-bottom:48px}h1{font-size:27px}}
</style>
</head>
<body>
<main>
  <div class="brand"><div class="brand-name" aria-label="ET">ET</div></div>
  <p class="eyebrow">SELLER INTELLIGENCE</p>
  <h1>Welcome</h1>
  <p class="intro">Devam etmek için parolanızı girin.</p>
  <form method="post" action="/_auth/login">
    <label for="password">PAROLA</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required autofocus>
    <button type="submit">Giriş yap</button>
    ${error ? '<div class="error">Parola hatalı. Lütfen tekrar deneyin.</div>' : ''}
  </form>
  
</main>
</body>
</html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
function htmlText(value) {
  return decodeHtml(String(value || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}
function extractCardProofs(html) {
  const source = String(html || "");
  const result = {};
  const cards = source.match(/<a\b(?=[^>]*data-testid=["']product-card["'])[^>]*>[\s\S]*?<\/a>/gi) || [];
  let proofCount = 0;
  const keys = {};
  for (const card of cards) {
    const opening = card.match(/^<a\b[^>]*>/i)?.[0] || "";
    const id = opening.match(/\bid=["'](\d+)["']/i)?.[1];
    if (!id) continue;
    const proofs = [];
    const re = /<div\b[^>]*data-testid=["']social-proof-content-([^"']+)["'][^>]*>([\s\S]*?)<\/div><\/div>/gi;
    let match;
    while ((match = re.exec(card))) {
      const key = match[1], value = htmlText(match[2]);
      if (value) { proofs.push({ key, value, description: value }); proofCount++; keys[key] = (keys[key] || 0) + 1; }
    }
    if (proofs.length) result[id] = proofs;
  }
  return { byId: result, diagnostics: { htmlCards: cards.length, htmlCardsWithId: Object.keys(result).length, htmlProofItems: proofCount, htmlProofKeys: keys } };
}
function inspectSocialEvidence(source) {
  const raw = String(source || "");
  const counts = {};
  const tokens = raw.match(/[A-Za-z_$][\w$.-]{2,89}/g) || [];
  for (const token of tokens) {
    if (/(?:social.?proof|basket|cart|order|favorite|favourite|bookmark|viewcount|pageview|impression|stamp|badge)/i.test(token)) counts[token]=(counts[token]||0)+1;
  }
  const states = [...new Set([...raw.matchAll(/(?:window\.)?([A-Za-z_$][\w$]*(?:INITIAL_STATE|APP_STATE|PAGE_STATE|INITIAL_DATA|APP_DATA)[\w$]*)/gi)].map(x=>x[1]))].slice(0,20);
  let parsed=null;
  try { parsed=JSON.parse(raw); } catch (_) {}
  const paths={}, samples={};
  let firstProductSchema=null;
  const findProduct=(node,path,depth)=>{
    if(!node||typeof node!=="object"||depth>18||firstProductSchema)return;
    if(Array.isArray(node)){for(let i=0;i<Math.min(node.length,250);i++)findProduct(node[i],path+"["+i+"]",depth+1);return;}
    const id=node.id??node.productId??node.contentId;
    const name=node.name??node.title;
    if(id!==undefined&&name&&(node.price!==undefined||node.url||node.productUrl||node.ratingScore)){
      const rawFields={};
      for(const key of ["socialProof","stamps","badges","simplifiedBadges","stripBadge","tagDetails"]){
        if(Object.prototype.hasOwnProperty.call(node,key)){
          try { rawFields[key]=JSON.stringify(node[key]).slice(0,1800); }
          catch (_) { rawFields[key]=String(node[key]).slice(0,1800); }
        }
      }
      const shape={path,id:String(id),name:String(name).slice(0,100),keys:Object.keys(node),nested:{},rawFields};
      for(const [key,value] of Object.entries(node)){
        if(value&&typeof value==="object"&&!Array.isArray(value))shape.nested[key]=Object.keys(value).slice(0,45);
        else if(Array.isArray(value)&&value.length&&value[0]&&typeof value[0]==="object")shape.nested[key+"[]"]=Object.keys(value[0]).slice(0,35);
      }
      firstProductSchema=shape;return;
    }
    for(const [key,value] of Object.entries(node))if(value&&typeof value==="object")findProduct(value,path?path+"."+key:key,depth+1);
  };
  const walk=(node,path,depth)=>{
    if(!node||typeof node!=="object"||depth>18)return;
    if(Array.isArray(node)){node.slice(0,250).forEach((v,i)=>walk(v,path+"["+i+"]",depth+1));return;}
    for(const [key,value] of Object.entries(node)){
      const next=path?path+"."+key:key;
      if(/social.?proof|basket|cart|order|favorite|favourite|bookmark|viewcount|pageview|impression|stamp|badge/i.test(key)){
        paths[next]=(paths[next]||0)+1;
        if(samples[next]===undefined && (typeof value!=="object"||value===null)) samples[next]=String(value).slice(0,80);
      }
      if(value&&typeof value==="object")walk(value,next,depth+1);
    }
  };
  const socialProofProducts=[];
  const collectSocial=(node,path,depth)=>{
    if(!node||typeof node!=="object"||depth>18)return;
    if(Array.isArray(node)){node.slice(0,250).forEach((v,i)=>collectSocial(v,path+"["+i+"]",depth+1));return;}
    if(Object.prototype.hasOwnProperty.call(node,"socialProof")){
      let proof=node.socialProof;
      let serialized="";
      try{serialized=JSON.stringify(proof).slice(0,900);}catch(_){serialized=String(proof).slice(0,900);}
      socialProofProducts.push({id:String(node.id??node.productId??node.contentId??""),name:String(node.name??node.title??"").slice(0,80),path:path+".socialProof",value:serialized});
    }
    for(const [key,value] of Object.entries(node))if(value&&typeof value==="object")collectSocial(value,path?path+"."+key:key,depth+1);
  };
  if(parsed){walk(parsed,"",0);findProduct(parsed,"",0);collectSocial(parsed,"",0);}
  const proofKeyCounts={};
  for(const item of socialProofProducts){
    try{const parsedProof=JSON.parse(item.value);if(Array.isArray(parsedProof))for(const entry of parsedProof){if(entry&&entry.key)proofKeyCounts[entry.key]=(proofKeyCounts[entry.key]||0)+1;}}
    catch(_){}
  }
  return {
    socialProofAcrossProducts:{productCount:socialProofProducts.length,keyCounts:proofKeyCounts,samples:socialProofProducts.slice(0,12)},
    socialKeys:Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,35).map(([key,count])=>({key,count})),
    stateNames:states,
    jsonPaths:Object.entries(paths).sort((a,b)=>b[1]-a[1]).slice(0,45).map(([path,count])=>({path,count,sample:samples[path]??""})),
    firstProductSchema
  };
}
async function inspectProductPageEvidence(products) {
  const terms = ["basket_count_label","basketCountLabel","order_count_label","orderCountLabel","view_count_label","viewCountLabel","socialProof","favoriteCount","sepete ekle","kişinin sepetinde","görüntülenme"];
  const targets = (Array.isArray(products) ? products : []).slice(0, 3);
  const results = await Promise.all(targets.map(async product => {
    const id = String(product.id ?? product.contentId ?? "");
    const path = String(product.url || product.productUrl || "");
    if (!path) return { id, status: "no_product_url" };
    const targetUrl = path.startsWith("http") ? path : "https://www.trendyol.com" + (path.startsWith("/") ? path : "/" + path);
    try {
      const response = await fetch(targetUrl, {
        redirect: "follow",
        signal: AbortSignal.timeout(12000),
        headers: {
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
          "Cookie": "countryCode=TR; language=tr; storefrontId=1",
          "Referer": "https://www.trendyol.com/",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
        }
      });
      const html = await response.text();
      const lower = html.toLowerCase();
      const hits = {};
      for (const term of terms) {
        const index = lower.indexOf(term.toLowerCase());
        if (index >= 0) hits[term] = html.slice(Math.max(0, index - 180), Math.min(html.length, index + term.length + 260)).replace(/\s+/g, " ").slice(0, 460);
      }
      const scripts = [...html.matchAll(/<script\b[^>]*\bid=["']([^"']+)["'][^>]*>/gi)].slice(0, 30).map(x => x[1]);
      return { id, status: response.status, contentType: response.headers.get("Content-Type") || "", htmlLength: html.length, hits, scriptIds: scripts };
    } catch (error) {
      return { id, error: String(error).slice(0, 180) };
    }
  }));
  return results;
}
function collectProductIds(root) {
  const ids = new Set();
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    const id = node.id ?? node.productId ?? node.contentId;
    if (id !== undefined && /^\d{6,}$/.test(String(id)) && (node.name || node.title)) ids.add(String(id));
    Object.values(node).forEach(v => { if (v && typeof v === 'object') walk(v); });
  };
  walk(root); return [...ids].slice(0, 40);
}
function extractDetailProofs(root) {
  const out = [], seen = new Set();
  const wanted = /(?:basket|favorite|favourite|bookmark|order|sales|sold|page[_-]?view|view|impression)[_-]?count/i;
  const add = (key, value, description) => {
    if (key === undefined || value === undefined || value === null || typeof value === 'object') return;
    out.push({ key: String(key), value: String(value), description: String(description ?? value) });
  };
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (item && typeof item === 'object' && (item.key !== undefined || item.type !== undefined || item.name !== undefined)) {
          const key = item.key ?? item.type ?? item.name;
          const value = item.value ?? item.displayValue ?? item.countLabel ?? item.count;
          if (value !== undefined) add(key, value, item.description ?? item.displayName ?? item.label ?? value);
        }
        walk(item);
      }
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (wanted.test(key) && (typeof value !== 'object' || value === null)) add(key, value, value);
      if (value && typeof value === 'object') walk(value);
    }
  };
  walk(root);
  return out.filter(p=>{const k=p.key+'|'+p.value;if(seen.has(k))return false;seen.add(k);return true;});
}
async function fetchSocialProofApi(ids) {
  const byId = {}, errors = [], clients = ["PRODUCT_DETAIL", "WEB", "FAVORITES"];
  const batches = [];
  for (let i = 0; i < ids.length; i += 20) batches.push(ids.slice(i, i + 20));
  for (const batch of batches) {
    let batchDone = false;
    for (const client of clients) {
      try {
        const api = new URL("https://apigw.trendyol.com/discovery-storefront-trproductgw-service/api/social-proof/");
        api.searchParams.set("contentIds", batch.join(","));
        api.searchParams.set("channelId", "1");
        api.searchParams.set("client", client);
        api.searchParams.set("storefrontId", "1");
        api.searchParams.set("language", "tr");
        api.searchParams.set("countryCode", "TR");
        const response = await fetch(api.toString(), {
          method: "GET", redirect: "follow", signal: AbortSignal.timeout(10000),
          headers: {
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
            "Cookie": "countryCode=TR; language=tr; storefrontId=1",
            "Origin": "https://www.trendyol.com", "Referer": "https://www.trendyol.com/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
          }
        });
        const body = await response.text();
        if (!response.ok) {
          if (errors.length < 8) errors.push(client + " HTTP " + response.status);
          continue;
        }
        let payload;
        try { payload = JSON.parse(body); } catch (_) {
          if (errors.length < 8) errors.push(client + " geçersiz JSON");
          continue;
        }
        const walk = (node, inheritedId) => {
          if (!node || typeof node !== "object") return;
          if (Array.isArray(node)) { node.forEach(item => walk(item, inheritedId)); return; }
          const id = String(node.contentId ?? node.productId ?? node.id ?? inheritedId ?? "");
          if (id && batch.includes(id)) {
            const proofs = extractDetailProofs(node);
            if (proofs.length) byId[id] = [...(byId[id] || []), ...proofs];
          }
          for (const [key, value] of Object.entries(node)) {
            if (/^\d{6,}$/.test(key) && batch.includes(key)) walk(value, key);
            else if (value && typeof value === "object") walk(value, id || inheritedId);
          }
        };
        walk(payload, "");
        batchDone = true;
        if (batch.some(id => byId[id]?.length)) break;
      } catch (error) {
        if (errors.length < 8) errors.push(client + " " + String(error).slice(0, 100));
      }
    }
    if (!batchDone && errors.length === 0) errors.push("Sosyal kanıt servisi yanıt vermedi");
  }
  for (const id of Object.keys(byId)) {
    const seen = new Set();
    byId[id] = byId[id].filter(p => { const key = p.key + "|" + p.value; if (seen.has(key)) return false; seen.add(key); return true; });
  }
  const keys = {};
  Object.values(byId).flat().forEach(p => { keys[p.key] = (keys[p.key] || 0) + 1; });
  return { byId, diagnostics: { socialProofApi: "attempted", socialProofApiProducts: ids.length, socialProofApiProductsWithData: Object.keys(byId).length, socialProofApiKeys: keys, socialProofApiErrors: errors } };
}
async function fetchProductDetailProofs(ids) {
  const byId={}, errors=[], keys={}; let proofItems=0;
  for(let i=0;i<ids.length;i+=4){
    const batch=ids.slice(i,i+4);
    const results=await Promise.all(batch.map(async id=>{
      try {
        const path='/discovery-web-productgw-service/api/productDetail/'+encodeURIComponent(id)+'?sav=false&storefrontId=1&culture=tr-TR&linearVariants=true&isLegalRequirementConfirmed=false';
        // The API gateway is tried first; public aliases are fallbacks because they can return edge HTTP 530.
        const hosts=['https://apigw.trendyol.com','https://public.trendyol.com','https://public-mdc.trendyol.com','https://public-sdc.trendyol.com'];
        const failures=[];
        for(const host of hosts){
          const paths=host==='https://apigw.trendyol.com'?[path,'/discovery-web-productgw-service/api/productDetail/'+encodeURIComponent(id)]:[path];
          let succeeded=false;
          for(const candidatePath of paths){
            try{
              const response=await fetch(host+candidatePath,{signal:AbortSignal.timeout(10000),headers:{'Accept':'application/json, text/plain, */*','Accept-Language':'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7','Cookie':'countryCode=TR; language=tr; storefrontId=1','Origin':'https://www.trendyol.com','Referer':'https://www.trendyol.com/','User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'}});
              if(!response.ok){failures.push(host.replace('https://','')+' HTTP '+response.status+(candidatePath===path?'':' (minimal URL)'));continue;}
              const payload=await response.json();
              return {id,proofs:extractDetailProofs(payload),source:host+(candidatePath===path?'':' (minimal URL)')};
            }catch(error){failures.push(host.replace('https://','')+' '+String(error).slice(0,70));}
          }
        }
        return {id,error:failures.join(' | ')||'Ürün detayı alınamadı'};
      } catch(e){return {id,error:String(e).slice(0,120)};}
    }));
    for(const item of results){
      if(item.error){if(errors.length<8)errors.push(item.id+': '+item.error);continue;}
      if(item.proofs.length){byId[item.id]=item.proofs;proofItems+=item.proofs.length;item.proofs.forEach(p=>keys[p.key]=(keys[p.key]||0)+1);}
    }
  }
  return {byId,diagnostics:{detailFetch:'completed',detailProducts:ids.length,detailProductsWithProof:Object.keys(byId).length,detailProofItems:proofItems,detailProofKeys:keys,detailErrors:errors}};
}

function parseFavoriteRaw(raw) {
  if (raw === null || raw === undefined || raw === "") return { raw: null, num: null };
  const text = String(raw).trim().replace(/\s/g, "");
  const match = text.match(/^([0-9.,]+)(k|m|mn|bin)?\+?$/i);
  if (!match) return { raw: text, num: null };
  let value = match[1];
  if (value.includes(",") && value.includes(".")) value = value.lastIndexOf(",") > value.lastIndexOf(".") ? value.replace(/\./g, "").replace(",", ".") : value.replace(/,/g, "");
  else if (value.includes(",")) value = value.replace(",", ".");
  const n = Number(value);
  if (!Number.isFinite(n)) return { raw: text, num: null };
  const suffix = (match[2] || "").toLowerCase();
  const multiplier = suffix === "k" || suffix === "bin" ? 1000 : suffix === "m" || suffix === "mn" ? 1000000 : 1;
  return { raw: text, num: Math.round(n * multiplier), rounded: !!suffix };
}
function snapshotMetrics(rows) {
  const byId = new Map();
  for (const row of rows) {
    if (!byId.has(row.product_id)) byId.set(row.product_id, []);
    byId.get(row.product_id).push(row);
  }
  const result = {};
  for (const [id, list] of byId) {
    list.sort((a,b) => String(b.captured_at).localeCompare(String(a.captured_at)));
    const current = list[0], previous = list[1] || null;
    const now = Date.parse(String(current.captured_at).replace(" ", "T") + (String(current.captured_at).endsWith("Z") ? "" : "Z"));
    const candidates = list.slice(1).map(r => ({r, age: now - Date.parse(String(r.captured_at).replace(" ", "T") + (String(r.captured_at).endsWith("Z") ? "" : "Z"))}))
      .filter(x => x.age >= 60*3600000 && x.age <= 84*3600000)
      .sort((a,b) => Math.abs(a.age-72*3600000)-Math.abs(b.age-72*3600000));
    const threeDay = candidates[0]?.r || null;
    const favDelta = previous && current.favorite_num !== null && previous.favorite_num !== null ? current.favorite_num - previous.favorite_num : null;
    const roundedRaw = /(?:k|m|mn|bin)\+?$/i.test(String(current.favorite_raw || "")) || /(?:k|m|mn|bin)\+?$/i.test(String(previous?.favorite_raw || ""));
    const reviewDelta = threeDay && current.review_count !== null && threeDay.review_count !== null ? current.review_count - threeDay.review_count : null;
    const priceDelta = previous && current.price_num !== null && previous.price_num !== null ? current.price_num - previous.price_num : null;
    result[id] = {
      current, favorite_change: favDelta === null ? "Geçmiş birikiyor" : roundedRaw && favDelta === 0 ? "Değişim eşiği altında" : (favDelta > 0 ? "+" : "") + favDelta,
      favorite_delta: roundedRaw && favDelta === 0 ? null : favDelta,
      review_change: reviewDelta === null ? "Geçmiş birikiyor" : (reviewDelta > 0 ? "+" : "") + reviewDelta,
      review_delta: reviewDelta,
      price_change: priceDelta === null ? "Geçmiş birikiyor" : (priceDelta > 0 ? "+" : "") + priceDelta.toFixed(2) + " TL",
      price_delta: priceDelta,
      baseline_at: threeDay?.captured_at || null,
      previous_at: previous?.captured_at || null
    };
  }
  return result;
}
async function captureSearchSnapshots(db, parsed) {
  if (!db) return { saved: 0, reason: "D1 DB binding yok" };
  // Match the same recursive product discovery used by public/auto-scan.js.
  // Trendyol does not guarantee that products live at result.products.
  const found = new Map();
  const sharedProofs = {};
  const walk = node => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { for (const item of node) walk(item); return; }
    const shared = node.socialProofs ?? node.data?.socialProofs;
    if (shared && typeof shared === "object" && !Array.isArray(shared)) Object.assign(sharedProofs, shared);
    const id = node.id ?? node.productId ?? node.contentId;
    const name = node.name ?? node.title;
    if (id !== undefined && name && (node.price !== undefined || node.url || node.productUrl || node.ratingScore)) {
      const key = String(id);
      if (/^\\d{6,}$/.test(key)) found.set(key, node);
    }
    for (const value of Object.values(node)) if (value && typeof value === "object") walk(value);
  };
  walk(parsed);
  const statements = [];
  const readFavorite = product => {
    let foundValue = null;
    const inspect = node => {
      if (!node || typeof node !== "object" || foundValue !== null) return;
      if (Array.isArray(node)) { for (const item of node) inspect(item); return; }
      const key = String(node.key ?? node.type ?? node.name ?? "");
      if (/^(favoriteCount|favoriteCountLabel|favouriteCount|favouriteCountLabel|bookmarkCount)$/i.test(key)) {
        const value = node.value ?? node.displayValue ?? node.countLabel ?? node.count;
        if (value !== undefined && value !== null && typeof value !== "object") { foundValue = String(value); return; }
      }
      for (const [keyName, value] of Object.entries(node)) {
        if (/^(favoriteCount|favoriteCountLabel|favouriteCount|favouriteCountLabel|bookmarkCount)$/i.test(keyName) && value !== null && typeof value !== "object") { foundValue = String(value); return; }
      }
      for (const value of Object.values(node)) inspect(value);
    };
    inspect(product.socialProof);
    if (foundValue === null) inspect(product.socialProofs);
    if (foundValue === null) inspect(sharedProofs[String(product.id ?? product.productId ?? product.contentId)]);
    if (foundValue === null) inspect(product);
    return foundValue;
  };
  for (const [id, p] of found) {
    const favorite = parseFavoriteRaw(readFavorite(p));
    const rating = p.ratingScore || p.rating || {};
    const price = p.price && typeof p.price === "object" ? p.price : {};
    const reviewRaw = rating.totalCount ?? rating.commentCount ?? p.commentCount ?? p.reviewCount;
    const priceRaw = price.current ?? price.discountedPrice ?? p.currentPrice ?? (typeof p.price === "number" ? p.price : null);
    const review = reviewRaw === null || reviewRaw === undefined || reviewRaw === "" ? null : Number(reviewRaw);
    const priceNum = priceRaw === null || priceRaw === undefined || priceRaw === "" ? null : Number(priceRaw);
    const soldOut = p.isSoldOut === true || p.inStock === false || p.available === false;
    statements.push(db.prepare("INSERT INTO product_snapshots (product_id,captured_at,favorite_raw,favorite_num,review_count,price_num,is_sold_out) VALUES (?,?,?,?,?,?,?)")
      .bind(id,new Date().toISOString(),favorite.raw,favorite.num,Number.isFinite(review)?Math.max(0,Math.trunc(review)):null,Number.isFinite(priceNum)?priceNum:null,soldOut?1:0));
  }
  if (!statements.length) return { saved: 0, reason: "Arayüzün bulduğu ürün yapısı sunucu tarafında eşleştirilemedi" };
  for (let i=0;i<statements.length;i+=40) await db.batch(statements.slice(i,i+40));
  return { saved: statements.length, reason: null };
}

async function readSnapshotMetrics(db, ids) {
  if (!db) throw new Error("D1 veritabanı bağlantısı (DB) henüz yapılandırılmadı.");
  if (!ids.length) return {};
  const placeholders = ids.map(() => "?").join(",");
  const rows = await db.prepare("SELECT product_id,captured_at,favorite_raw,favorite_num,review_count,price_num,is_sold_out FROM product_snapshots WHERE product_id IN ("+placeholders+") AND captured_at >= datetime('now','-8 days') ORDER BY product_id,captured_at DESC")
    .bind(...ids).all();
  return snapshotMetrics(rows.results || []);
}

export default {
  async fetch(request, env) {
    if (!env.APP_PASSWORD) return new Response("Kurulum eksik: Cloudflare ayarlarından APP_PASSWORD gizli değişkenini ekleyin.", { status: 503 });
    const secret = env.APP_PASSWORD;
    const url = new URL(request.url);
    if (url.pathname === "/_auth/login" && request.method === "POST") {
      const form = await request.formData();
      const supplied = String(form.get("password") || "");
      if (supplied !== secret) return loginPage(true);
      const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
      const signature = await sign(String(expires), secret);
      return new Response(null, { status: 303, headers: {
        "Location": "/",
        "Set-Cookie": COOKIE_NAME + "=" + expires + "." + signature + "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=" + SESSION_SECONDS,
        "Cache-Control": "no-store"
      }});
    }
    if (url.pathname === "/_auth/logout") {
      return new Response(null, { status: 303, headers: {
        "Location": "/",
        "Set-Cookie": COOKIE_NAME + "=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0"
      }});
    }

    if (url.pathname === "/_api/snapshots/ingest" && request.method === "POST") {
      const expected = env.SNAPSHOT_INGEST_TOKEN || "";
      const supplied = request.headers.get("X-Ingest-Token") || "";
      if (!expected || supplied.length !== expected.length || supplied !== expected) {
        return Response.json({ error: "Yetkisiz veri aktarımı." }, { status: 401, headers: { "Cache-Control": "no-store" } });
      }
      if (!env.DB) return Response.json({ error: "D1 DB binding yapılandırılmamış." }, { status: 503 });
      try {
        const payload = await request.json();
        const products = Array.isArray(payload.products) ? payload.products : [];
        if (!products.length || products.length > 500) return Response.json({ error: "1–500 ürün içeren products dizisi gerekli." }, { status: 400 });
        const capturedAt = new Date().toISOString();
        const statements = [];
        for (const p of products) {
          const id = String(p.product_id ?? p.id ?? "").trim();
          if (!/^\d{6,}$/.test(id)) continue;
          const favorite = parseFavoriteRaw(p.favorite_raw ?? p.favorite_count ?? null);
          const review = p.review_count === null || p.review_count === undefined || p.review_count === "" ? null : Number(p.review_count);
          const price = p.price_num === null || p.price_num === undefined || p.price_num === "" ? null : Number(p.price_num);
          statements.push(env.DB.prepare("INSERT INTO product_snapshots (product_id,captured_at,favorite_raw,favorite_num,review_count,price_num,is_sold_out) VALUES (?,?,?,?,?,?,?)")
            .bind(id,capturedAt,favorite.raw,favorite.num,Number.isFinite(review)?Math.max(0,Math.trunc(review)):null,Number.isFinite(price)?price:null,p.is_sold_out?1:0));
        }
        if (!statements.length) return Response.json({ error: "Geçerli ürün ID'si bulunamadı." }, { status: 400 });
        for (let i=0;i<statements.length;i+=40) await env.DB.batch(statements.slice(i,i+40));
        return Response.json({ ok: true, inserted: statements.length, captured_at: capturedAt }, { headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        return Response.json({ error: "Snapshot kaydı başarısız.", detail: String(error).slice(0,180) }, { status: 400 });
      }
    }
    if (!(await validSession(request, secret))) return loginPage();
    if (url.pathname === "/_api/snapshots/capture" && request.method === "POST") {
      if (!env.DB) return Response.json({ error: "D1 DB binding yapılandırılmamış." }, { status: 503 });
      try {
        const payload = await request.json();
        const products = Array.isArray(payload.products) ? payload.products : [];
        if (!products.length || products.length > 500) return Response.json({ error: "Ürün listesi boş veya sınırı aşıyor." }, { status: 400 });
        const capturedAt = new Date().toISOString();
        const statements = [];
        for (const p of products) {
          const id = String(p.id ?? "").trim();
          if (!/^\\d{6,}$/.test(id)) continue;
          const favorite = parseFavoriteRaw(p.favorite_raw ?? null);
          const review = p.comments === null || p.comments === undefined || p.comments === "" ? null : Number(p.comments);
          const price = p.price === null || p.price === undefined || p.price === "" ? null : Number(p.price);
          statements.push(env.DB.prepare("INSERT INTO product_snapshots (product_id,captured_at,favorite_raw,favorite_num,review_count,price_num,is_sold_out) VALUES (?,?,?,?,?,?,?)")
            .bind(id,capturedAt,favorite.raw,favorite.num,Number.isFinite(review)?Math.max(0,Math.trunc(review)):null,Number.isFinite(price)?price:null,0));
        }
        if (!statements.length) return Response.json({ error: "Geçerli ürün ID'si bulunamadı." }, { status: 400 });
        for (let i=0;i<statements.length;i+=40) await env.DB.batch(statements.slice(i,i+40));
        return Response.json({ ok: true, inserted: statements.length, captured_at: capturedAt }, { headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        return Response.json({ error: "D1 kayıt hatası.", detail: String(error).slice(0,180) }, { status: 400 });
      }
    }
    if (url.pathname === "/_api/social-probe") {
      if (request.method !== "GET") {
        return Response.json({ error: "Yalnızca GET isteği desteklenir." }, { status: 405, headers: { "Cache-Control": "no-store" } });
      }
      const allowedIds = new Set(["1262998089", "1149285364", "1149285073"]);
      const requestedIds = (url.searchParams.get("ids") || "1262998089,1149285364,1149285073")
        .split(",").map(id => id.trim()).filter(Boolean);
      if (!requestedIds.length || requestedIds.length > 3 || requestedIds.some(id => !allowedIds.has(id)) || new Set(requestedIds).size !== requestedIds.length) {
        return Response.json({ error: "Yalnızca izin verilen üç ürün ID'si, en fazla birer kez sorgulanabilir.", allowedIds: [...allowedIds] }, { status: 400, headers: { "Cache-Control": "no-store" } });
      }
      const requestedClient = (url.searchParams.get("client") || "FAVORITES").toUpperCase();
      const allowedClients = new Set(["FAVORITES", "PRODUCT_DETAIL", "WEB"]);
      if (!allowedClients.has(requestedClient)) {
        return Response.json({ error: "Desteklenmeyen client değeri.", allowedClients: [...allowedClients] }, { status: 400, headers: { "Cache-Control": "no-store" } });
      }
      const api = new URL("https://apigw.trendyol.com/discovery-storefront-trproductgw-service/api/social-proof/");
      api.searchParams.set("contentIds", requestedIds.join(","));
      api.searchParams.set("channelId", "1");
      api.searchParams.set("client", requestedClient);
      api.searchParams.set("storefrontId", "1");
      api.searchParams.set("language", "tr");
      api.searchParams.set("countryCode", "TR");
      try {
        const upstream = await fetch(api.toString(), {
          method: "GET",
          redirect: "follow",
          signal: AbortSignal.timeout(10000),
          headers: {
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
            "Cookie": "countryCode=TR; language=tr; storefrontId=1",
            "Origin": "https://www.trendyol.com",
            "Referer": "https://www.trendyol.com/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
          }
        });
        const body = await upstream.text();
        let parsed = null;
        let isJson = false;
        try { parsed = JSON.parse(body); isJson = true; } catch (_) {}
        return Response.json({
          probe: "social-proof",
          upstreamStatus: upstream.status,
          upstreamOk: upstream.ok,
          contentType: upstream.headers.get("Content-Type") || "",
          clientUsed: requestedClient,
          productIds: requestedIds,
          responseLength: body.length,
          isJson,
          response: isJson ? parsed : undefined,
          preview: isJson ? undefined : body.slice(0, 5000)
        }, { status: 200, headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        return Response.json({
          probe: "social-proof",
          productIds: requestedIds,
          clientUsed: requestedClient,
          error: "Trendyol sosyal kanıt servisine istek gönderilemedi.",
          detail: String(error).slice(0, 240)
        }, { status: 502, headers: { "Cache-Control": "no-store" } });
      }
    }

    if (url.pathname === "/_api/snapshots" && request.method === "GET") {
      if (!env.DB) return Response.json({ error: "D1 DB binding yapılandırılmamış." }, { status: 503 });
      const ids = [...new Set((url.searchParams.get("ids") || "").split(",").map(x=>x.trim()).filter(x=>/^\\d{6,}$/.test(x)))].slice(0,200);
      try {
        const metrics = await readSnapshotMetrics(env.DB, ids);
        return Response.json({ metrics }, { headers: { "Cache-Control": "no-store" } });
      } catch (error) {
        return Response.json({ error: "Snapshot geçmişi okunamadı.", detail: String(error).slice(0,180) }, { status: 500 });
      }
    }
    if (url.pathname === "/_api/trendyol-search" && request.method === "GET") {
      const q = (url.searchParams.get("q") || "").trim();
      const category = (url.searchParams.get("category") || "").trim();
      if ((!q && !/-c\d+$/i.test(category)) || (q && category)) {
        return Response.json({ error: "Geçerli arama kelimesi veya kategori bağlantısı gerekli." }, { status: 400 });
      }
      const api = new URL("https://apigw.trendyol.com/discovery-sfint-search-service/api/search/v1/products/");
      api.searchParams.set("channelId", "1");
      api.searchParams.set("culture", "tr-TR");
      api.searchParams.set("pathModel", category || "sr");
      if (q) api.searchParams.set("q", q);
      try {
        const upstream = await fetch(api.toString(), {
          method: "GET",
          redirect: "follow",
          headers: {
            "Accept": "application/json, text/plain, */*",
            "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
            "Cookie": "countryCode=TR; language=tr; storefrontId=1",
            "Origin": "https://www.trendyol.com",
            "Referer": category ? "https://www.trendyol.com/" + category : "https://www.trendyol.com/sr?q=" + encodeURIComponent(q),
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
          }
        });
        const body = await upstream.text();
        const contentType = upstream.headers.get("Content-Type") || "";
        const looksJson = /json/i.test(contentType) || /^[\s\uFEFF]*[\[{]/.test(body);
        if (!upstream.ok || !looksJson) {
          const preview = body.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
          return Response.json({
            error: "Trendyol sunucusu ürün verisi yerine engelleme veya farklı bir yanıt döndürdü.",
            upstreamStatus: upstream.status,
            contentType,
            preview
          }, { status: 502, headers: { "Cache-Control": "no-store" } });
        }
        // Enrich search results with public social-proof labels and expose safe diagnostics.
        let enrichedBody = body;
        if (ENABLE_DETAIL_FETCH) {
        const scanDiagnostics = { buildVersion: "v1.2.0-social-proof-api-and-snake-case", htmlFetch: "not_attempted", htmlCards: 0, htmlCardsWithId: 0, htmlProofItems: 0, htmlProofKeys: {}, htmlHttpStatus: null, htmlContentType: "", htmlSocialEvidence: { socialKeys: [], stateNames: [], jsonPaths: [] }, searchJsonEvidence: { socialKeys: [], stateNames: [], jsonPaths: [] } };
        try {
          const pageUrl = category ? "https://www.trendyol.com/" + category : "https://www.trendyol.com/sr?q=" + encodeURIComponent(q);
          const page = await fetch(pageUrl, {
            method: "GET", redirect: "follow",
            headers: {
              "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
              "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
              "Cookie": "countryCode=TR; language=tr; storefrontId=1",
              "Referer": "https://www.trendyol.com/",
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
            }
          });
          scanDiagnostics.htmlHttpStatus = page.status;
          scanDiagnostics.htmlContentType = page.headers.get("Content-Type") || "";
          if (page.ok && /html/i.test(scanDiagnostics.htmlContentType)) {
            const htmlSource = await page.text();
            scanDiagnostics.htmlSocialEvidence = inspectSocialEvidence(htmlSource);
            const extracted = extractCardProofs(htmlSource);
            Object.assign(scanDiagnostics, extracted.diagnostics);
            scanDiagnostics.htmlFetch = "ok";
            const parsed = JSON.parse(body);
            parsed.socialProofs = { ...(parsed.socialProofs || {}), ...extracted.byId };
            parsed.scanDiagnostics = scanDiagnostics;
            enrichedBody = JSON.stringify(parsed);
          } else {
            scanDiagnostics.htmlFetch = "unexpected_response";
          }
        } catch (error) {
          scanDiagnostics.htmlFetch = "failed";
          scanDiagnostics.htmlError = String(error).slice(0, 180);
        }
        if (scanDiagnostics.htmlFetch !== "ok") {
          try { const parsed = JSON.parse(enrichedBody); parsed.scanDiagnostics = scanDiagnostics; enrichedBody = JSON.stringify(parsed); } catch (_) {}
        }
        try {
          const parsed = JSON.parse(enrichedBody);
          parsed.scanDiagnostics = { ...(parsed.scanDiagnostics || {}), searchJsonEvidence: inspectSocialEvidence(body) };
          const pageProducts = Array.isArray(parsed?.result?.products) ? parsed.result.products : [];
          parsed.scanDiagnostics.productPageEvidence = await inspectProductPageEvidence(pageProducts);
          const productIds = collectProductIds(parsed);
          const social = await fetchSocialProofApi(productIds);
          parsed.socialProofs = { ...(parsed.socialProofs || {}), ...social.byId };
          parsed.scanDiagnostics = { ...(parsed.scanDiagnostics || scanDiagnostics), ...social.diagnostics };
          const detail = await fetchProductDetailProofs(productIds);
          parsed.socialProofs = { ...(parsed.socialProofs || {}), ...detail.byId };
          parsed.scanDiagnostics = { ...(parsed.scanDiagnostics || scanDiagnostics), ...detail.diagnostics };
          enrichedBody = JSON.stringify(parsed);
        } catch (error) {
          try { const parsed = JSON.parse(enrichedBody); parsed.scanDiagnostics = { ...(parsed.scanDiagnostics || scanDiagnostics), detailFetch: 'failed', detailError: String(error).slice(0,160) }; enrichedBody = JSON.stringify(parsed); } catch (_) {}
        }
        } else {
          const parsed = JSON.parse(body);
          const snapshotCapture = { saved: 0, reason: "Tarayıcıdan doğrulanmış ürün verisi bekleniyor" };
          parsed.scanDiagnostics = {
            buildVersion: "v1.3.4-browser-snapshot-capture",
            detailFetch: "disabled",
            socialProofApi: "disabled",
            htmlFetch: "disabled",
            searchJsonInspection: "disabled",
            snapshotCapture,
            diagnosticsNote: "Her aramada ürün geçmişi otomatik olarak D1'e kaydedilir. HTML, ürün detayı ve sosyal kanıt incelemeleri kapalıdır."
          };
          enrichedBody = JSON.stringify(parsed);
        }
        return new Response(enrichedBody, {
          status: upstream.status,
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
        });
      } catch (error) {
        return Response.json({ error: "Trendyol servisine sunucu üzerinden erişilemedi.", detail: String(error) }, { status: 502 });
      }
    }
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "no-referrer");
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
};
