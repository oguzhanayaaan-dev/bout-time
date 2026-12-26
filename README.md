# 'Bout Time

Kişisel kullanım için iPhone'a ana ekrandan kurulan bir PWA: spor/çalışma takibi, kitap notları ve (ileride) haber ile SAP ajanı.

## Geliştirme

```bash
npm install
npm run dev      # http://localhost:5173 (aynı Wi-Fi'deki telefondan PC'nin IP'si ile de açılır)
npm run build    # dist/ klasörüne üretim çıktısı
npm run icons    # public/icon.svg'den uygulama ikonlarını üretir
```

## Mimari

- **Ön yüz:** React + Vite + vite-plugin-pwa. Veriler önce cihazda (IndexedDB) tutulur, çevrimdışı çalışır.
- **Senkron:** Veriler private bir GitHub reposunda `data/app.json` dosyasına yazılır (GitHub Contents API).
  Her kayıt `id` + `updatedAt` taşır; silinenler `deleted: true` ile işaretlenir. Birleştirmede her kayıt için daha yeni olan kazanır.
- **Token:** Fine-grained, yalnızca veri reposuna erişimli, `Contents: Read and write`. Sadece cihazda saklanır, senkronize edilmez.

## Yol haritası

1. ✅ Faz 1: PWA iskeleti, Tracker (kayıt, program, aktiviteler), Kitap notları, GitHub senkronu
2. Faz 2: Web push hatırlatmaları (GitHub Actions, saatlik)
3. Faz 3: Türkiye haber akışı ve günlük özet
4. Faz 4: SAP ajanı
