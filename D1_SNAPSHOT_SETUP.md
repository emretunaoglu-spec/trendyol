# D1 ürün snapshot kurulumu

Bu sürüm D1 tablo şemasını, Worker snapshot uç noktalarını ve bilgisayardan çalışan günlük tarama betiğini ekler.

## 1) D1 veritabanını oluştur

Cloudflare hesabına bağlı Wrangler CLI ile:

```bash
npx wrangler d1 create trendyol-snapshots
```

Komutun döndürdüğü `database_id` değerini `wrangler.jsonc` içindeki `d1_databases` binding'ine ekle:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "trendyol-snapshots",
    "database_id": "KOMUTUN_DONDURDUGU_ID"
  }
]
```

## 2) Şemayı uygula ve gizli anahtarı tanımla

```bash
npx wrangler d1 execute trendyol-snapshots --remote --file=migrations/0001_product_snapshots.sql
npx wrangler secret put SNAPSHOT_INGEST_TOKEN
```

Gizli anahtar olarak uzun, rastgele bir değer kullan. Aynı değeri bilgisayardaki `.snapshot-token` dosyasına tek satır olarak kaydet. Bu dosyayı GitHub'a yükleme.

## 3) Otomatik geçmiş kaydı\n\nArtık ayrı bir Node.js betiği, `.snapshot-token` dosyası veya bilgisayarda zamanlanmış görev gerekmez. Uygulamadaki **Otomatik Tarama** modülünde her arama yaptığında Worker, arama yanıtındaki ürün kimliği, mevcutsa favori, yorum ve fiyat alanlarını doğrudan D1'e kaydeder. Aynı ürünleri farklı günlerde yeniden taradıkça geçmiş karşılaştırmaları oluşur. İlk tarama yalnızca başlangıç kaydıdır; yaklaşık 3 günlük değişim için en az 60–84 saat sonra yeniden tarama gerekir.\n\nEski yerel betik aşağıdaki isteğe bağlı yöntem olarak kalmıştır.\n\n## 4) İsteğe bağlı yerel taramayı çalıştır

Node.js 20 veya üzeri gerekir:

```bash
node scripts/capture-snapshots.mjs "Nike ayakkabı"
```

Windows Görev Zamanlayıcı'da bu komutu günde 1–2 kez çalışacak şekilde tanımlayabilirsin. Her çalıştırma yeni snapshot satırları ekler; eski kayıtları silmez.

## Notlar

- Worker'daki detay ve sosyal kanıt zenginleştirme çağrıları `ENABLE_DETAIL_FETCH = false` ile kapalıdır.
- `favorite_raw` ham Trendyol metnini (ör. `38K`) korur; `favorite_num` yaklaşık sayısal karşılığını saklar.
- Yorum artışı, 60–84 saat aralığındaki en yakın geçmiş kaydıyla karşılaştırılır. Yeterli geçmiş yoksa `Geçmiş birikiyor` döner.
- Yuvarlanmış favori değerlerinde sıfır fark `Değişim eşiği altında` olarak gösterilir.
- Bu betik arama sorgusu başına Trendyol arama verisini çeker. Birden fazla sorgu için ayrı görevler tanımla.
- D1 binding ve secret eklenip Worker yeniden dağıtılmadan API uç noktaları çalışmaz.
