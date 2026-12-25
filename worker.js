const COOKIE_NAME = "ty_auth";
const SESSION_SECONDS = 12 * 60 * 60;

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
  return new Response(`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PazarPilot | Güvenli Giriş</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f5f8;font-family:system-ui,Arial;color:#182335}.card{width:min(92vw,390px);background:white;border:1px solid #e2e6ec;border-radius:18px;padding:30px;box-shadow:0 16px 42px #18223014}h1{font-size:23px;margin:0 0 8px}p{color:#667085;font-size:14px;margin:0 0 22px}label{display:block;font-size:13px;font-weight:650;margin-bottom:8px}input{width:100%;padding:13px;border:1px solid #cfd5df;border-radius:9px;font:inherit}button{width:100%;margin-top:14px;padding:13px;border:0;border-radius:9px;background:#f0781b;color:white;font-weight:700;font-size:15px;cursor:pointer}.error{color:#b42318;margin:12px 0 0;font-size:13px}</style><main class="card"><h1>PazarPilot</h1><p>Seller Studio çalışma alanına güvenli giriş yap.</p><form method="post" action="/_auth/login"><label for="password">Parola</label><input id="password" name="password" type="password" autocomplete="current-password" required autofocus><button type="submit">Giriş yap</button>${error ? '<div class="error">Parola hatalı. Tekrar dene.</div>' : ''}</form></main></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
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
    if (!(await validSession(request, secret))) return loginPage();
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
        return new Response(body, {
          status: upstream.status,
          headers: { "Content-Type": contentType || "application/json; charset=utf-8", "Cache-Control": "no-store" }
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
