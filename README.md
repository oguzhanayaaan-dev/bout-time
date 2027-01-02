# 'Bout Time

Kişisel kullanım için iPhone'a ana ekrandan kurulan bir PWA: harcamalar, kredi kartı takibi ve kitaplar. Veriler private bir GitHub reposunda senkronlanır.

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

