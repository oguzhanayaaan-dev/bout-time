import type { LearnItem, LearnTrack } from './types'

export const TRACKS: { key: LearnTrack; label: string; module: string; icon: string }[] = [
  { key: 'fiori', label: 'Fiori', module: 'Fiori', icon: '📱' },
  { key: 'is', label: 'Integration Suite', module: 'Integration Suite', icon: '🔗' },
  { key: 'ariba', label: 'Ariba / SLP / Sourcing', module: 'Ariba', icon: '🤝' },
]

type Seed = Omit<LearnItem, 'updatedAt' | 'status'>

const t = (track: LearnTrack, titles: string[]): Seed[] =>
  titles.map((title, i) => ({ id: `lp-${track}-${i + 1}`, track, title, order: i + 1 }))

// Başlangıç müfredatı. Konular düzenlenebilir, silinebilir; yenileri eklenebilir.
export const LEARNING_SEED: Seed[] = [
  ...t('fiori', [
    'Fiori temelleri: Launchpad, spaces & pages, katalog ve roller',
    'Fiori Apps Reference Library ile MM uygulamalarını bulmak',
    'MM Fiori uygulamaları: Manage Purchase Orders, Create PO (Advanced), Monitor Material Coverage',
    'Key user extensibility: Custom Fields ve Custom Logic',
    'Fiori Elements: List Report ve Object Page',
    'CDS view ve OData temelleri',
    'RAP (ABAP RESTful Application Programming) giriş',
    'SAP Business Application Studio ile basit bir SAPUI5 uygulaması',
    'Launchpad içerik yönetimi ve rol tasarımı',
  ]),
  ...t('is', [
    'BTP temelleri: global account, subaccount, entitlement',
    'Integration Suite trial kurulumu ve capability’ler',
    'Cloud Integration: ilk iFlow',
    'Adapter’lar: SOAP, OData, IDoc, SFTP, REST',
    'Mapping: message mapping, XSLT, Groovy script',
    'Hata yönetimi ve monitoring: exception subprocess, message processing log',
    'API Management: API proxy ve policy’ler',
    'Event Mesh ve S/4HANA business event’leri',
    'Integration Advisor ve B2B / EDI senaryoları',
    'S/4HANA ↔ Ariba entegrasyon senaryosu (Cloud Integration Gateway)',
  ]),
  ...t('ariba', [
    'Çözüm haritası: Sourcing, Contracts, Buying, SLP, Business Network',
    'SLP: tedarikçi kaydı, yeterlilik (qualification) ve anketler',
    'Sourcing: sourcing project, RFx ve auction event’leri',
    'Contracts: contract workspace ve şablonlar',
    'Guided Buying ve Buying & Invoicing',
    'Business Network: supplier enablement, PO ve fatura akışı',
    'S/4HANA entegrasyonu: master data, PR → sourcing, PO → Network',
    'Ariba yol haritası: yeni nesil özellikler ve BTP üzerindeki gelişmeler',
  ]),
]
