# InstaTakip — Instagram Takipçi & Takipten Çıkanlar Analizi

Tarayıcıda çalışan, kurulum gerektirmeyen ve yeni özellikler eklemeye uygun modüler Instagram takip analiz uygulaması.

## Özellikler

1. **Beni Takip Edenler** (`followers`)
2. **Takip Ettiklerim** (`following`)
3. **Takipten Çıkanlar** (`unfollowers` — önceki kayıt ile karşılaştırarak otomatik tespit eder)
4. **Benim Takip Edip Beni Takip Etmeyenler** (`notFollowingBack`)
5. **Beni Takip Edip Benim Takip Etmediklerim** (`fans`)
6. **10 Dakikada Bir Otomatik Kontrol (Ping) Zamanlayıcısı:**
   - **Demo / Simülasyon Modu:** Her kontrolde örnek değişim üreterek takipten çıkanlar ve geçmiş kaydını canlı test etmenizi sağlar.
   - **Özel API / Endpoint Modu:** Kendi yerel sunucunuzdan veya API'nizden her 10 dakikada bir `GET` isteği ile `{ "followers": [...], "following": [...] }` JSON verisi çeker.
   - **Instagram Resmi JSON / ZIP Yükleme:** Instagram -> *Hareketlerin* -> *Bilgilerini İndir* (JSON formatı) ile aldığınız `.zip` veya `followers_1.json` / `following.json` dosyalarını sürükleyip bırakarak güvenli analiz yapabilirsiniz.
7. **Arama, Sıralama ve CSV İndirme**

## Nasıl Çalıştırılır?

Uygulama ES Modülleri (`type="module"`) kullandığı için doğrudan `file://` yerine basit bir yerel sunucu ile açmanız önerilir:

```powershell
python -m http.server 8080
```

Ardından tarayıcıda `http://localhost:8080` adresine gidin.

## Yeni Özellik Eklemek İçin Dosya Yapısı

- `index.html` — Arayüz ve modal yapısı
- `styles.css` — Tema ve responsive stiller
- `js/instagram-parser.js` — JSON ve ZIP dosya ayrıştırıcı
- `js/analyzer.js` — 5 listenin ve snapshot farklarının hesaplanması
- `js/sync-service.js` — 10 dakikalık zamanlayıcı, API ping ve `localStorage` yönetimi
- `js/app.js` — Arayüz olayları, filtreleme, sıralama ve CSV dışa aktarma
