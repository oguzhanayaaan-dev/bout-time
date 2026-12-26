export function Feed() {
  return (
    <>
      <h1>Akış</h1>
      <p className="muted">Haber ve SAP ajanı sonraki fazlarda buraya gelecek.</p>
      <div className="stack">
        <div className="card">
          <h3>🇹🇷 Türkiye — Faz 3</h3>
          <div className="muted small">
            Ekonomi ile siyaset/Cumhuriyet gündemi. Aynı olayı anlatan haberler tek başlıkta birleşecek; sabah ve akşam kısa
            özet gelecek.
          </div>
        </div>
        <div className="card">
          <h3>🧩 SAP — Faz 4</h3>
          <div className="muted small">
            MM, EWM, SD, PP, PM (iş modu) ve Fiori, Integration Suite, Ariba/SLP (gelişim modu). Önem skoru yüksek olanlar
            bildirim olarak gelecek.
          </div>
        </div>
      </div>
    </>
  )
}
