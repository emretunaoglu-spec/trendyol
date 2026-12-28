import fs from "node:fs";
import path from "node:path";

const query = process.argv.slice(2).join(" ").trim();
if (!query) {
  console.error('Kullanım: node scripts/capture-snapshots.mjs "Nike ayakkabı"');
  process.exit(1);
}
const token = process.env.SNAPSHOT_INGEST_TOKEN || (fs.existsSync(".snapshot-token") ? fs.readFileSync(".snapshot-token", "utf8").trim() : "");
if (!token) {
  console.error("SNAPSHOT_INGEST_TOKEN ortam değişkenini ayarla veya proje köküne .snapshot-token dosyası koy.");
  process.exit(1);
}
const api = new URL("https://apigw.trendyol.com/discovery-sfint-search-service/api/search/v1/products/");
api.searchParams.set("channelId", "1");
api.searchParams.set("culture", "tr-TR");
api.searchParams.set("pathModel", "sr");
api.searchParams.set("q", query);

const response = await fetch(api, {
  headers: {
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7",
    "Cookie": "countryCode=TR; language=tr; storefrontId=1",
    "Origin": "https://www.trendyol.com",
    "Referer": "https://www.trendyol.com/sr?q=" + encodeURIComponent(query),
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
  },
  signal: AbortSignal.timeout(20000)
});
if (!response.ok) throw new Error("Trendyol araması HTTP " + response.status);
const payload = await response.json();
const products = Array.isArray(payload?.result?.products) ? payload.result.products : [];
const snapshots = products.map(p => {
  const proofs = Array.isArray(p.socialProof) ? p.socialProof : [];
  const favorite = proofs.find(x => /^(favoriteCount|favouriteCount|bookmarkCount)$/i.test(String(x?.key || "")));
  const price = p.price && typeof p.price === "object" ? p.price : {};
  const rating = p.ratingScore || {};
  const soldOut = p.isSoldOut === true || p.inStock === false || p.available === false;
  return {
    product_id: String(p.id ?? p.contentId ?? ""),
    favorite_raw: favorite?.value == null ? null : String(favorite.value),
    review_count: Number.isFinite(Number(rating.totalCount ?? rating.commentCount ?? p.commentCount ?? p.reviewCount))
      ? Number(rating.totalCount ?? rating.commentCount ?? p.commentCount ?? p.reviewCount) : null,
    price_num: Number.isFinite(Number(price.current ?? price.discountedPrice ?? p.currentPrice ?? p.price))
      ? Number(price.current ?? price.discountedPrice ?? p.currentPrice ?? p.price) : null,
    is_sold_out: soldOut
  };
}).filter(p => /^\d{6,}$/.test(p.product_id));

if (!snapshots.length) throw new Error("Arama yanıtında ürün bulunamadı veya veri yapısı değişti.");
const saved = await fetch("https://trendyol.emretunaoglu.workers.dev/_api/snapshots/ingest", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Ingest-Token": token },
  body: JSON.stringify({ products: snapshots })
});
const result = await saved.json();
if (!saved.ok) throw new Error(result.error || "Snapshot kaydı HTTP " + saved.status);
console.log("Kaydedildi:", result.inserted, "ürün ·", result.captured_at);
