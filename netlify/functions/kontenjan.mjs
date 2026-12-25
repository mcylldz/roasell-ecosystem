// /.netlify/functions/kontenjan → { kalan: <sayı|null>, dolu: <true|false>, bitis: <ISO> }
// "Roasell Analiz Görüşmesi" için önümüzdeki 7 gündeki boş Calendly saatlerini sayar.
// Anahtar Netlify ortam değişkeninde (CALENDLY_TOKEN, gizli); sayfaya yalnızca sayı döner.
const API = 'https://api.calendly.com';
const SLUG = 'roasell-analiz-gorusmesi';
const ONBELLEK_MS = 5 * 60 * 1000;
let onbellek = null; // { t, govde } — sıcak fonksiyon örneğinde 5 dk tutulur
let etkinlikUri = null;

const cevap = (govde) => new Response(JSON.stringify(govde), {
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=60',
    // Netlify CDN'i yanıtı 5 dk saklar → Calendly'ye en çok 5 dk'da bir istek gider
    'Netlify-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=120'
  }
});

const cal = async (yol, token) => {
  const r = await fetch(API + yol, { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch (_) {} throw new Error('Calendly ' + r.status + ' ' + yol.split('?')[0] + ' ' + m); }
  return r.json();
};

export default async () => {
  const token = process.env.CALENDLY_TOKEN;
  if (!token) return cevap({ kalan: null, hata: 'anahtar yok' });
  if (onbellek && Date.now() - onbellek.t < ONBELLEK_MS) return cevap(onbellek.govde);
  try {
    if (!etkinlikUri) {
      const me = await cal('/users/me', token);
      const eslesir = (e) => e.slug === SLUG || String(e.scheduling_url || '').replace(/\/$/, '').endsWith('/' + SLUG);
      // Önce kullanıcının, bulunamazsa organizasyonun tüm etkinliklerine bak (etkinlik başka bir üyeye ait olabilir)
      let liste = (await cal('/event_types?count=100&user=' + encodeURIComponent(me.resource.uri), token)).collection || [];
      let bul = liste.find(eslesir);
      if (!bul && me.resource.current_organization) {
        liste = (await cal('/event_types?count=100&organization=' + encodeURIComponent(me.resource.current_organization), token)).collection || [];
        bul = liste.find(eslesir);
      }
      if (!bul) throw new Error('etkinlik bulunamadı; görülenler: ' + liste.map((e) => e.slug).join(', '));
      etkinlikUri = bul.uri;
    }
    // Calendly en çok 7 günlük aralık kabul ediyor; başlangıç gelecekte olmalı
    const bas = new Date(Date.now() + 2 * 60 * 1000);
    const bit = new Date(bas.getTime() + 7 * 24 * 3600 * 1000 - 60 * 1000);
    const q = '/event_type_available_times?event_type=' + encodeURIComponent(etkinlikUri) +
      '&start_time=' + bas.toISOString() + '&end_time=' + bit.toISOString();
    const bos = (r) => (r.collection || []).filter((s) => !s.status || s.status === 'available');
    const kalan = bos(await cal(q, token)).length;
    // dolu: takvimde hiç boş saat yok mu? İlk 7 gün boşsa sonraki haftalara da bakılır (en çok 8 hafta).
    // Sayfalar "WhatsApp'tan ulaş" butonunu yalnız dolu === true iken gösterir; hata olursa dolu null kalır.
    let dolu = kalan === 0;
    for (let h = 1; dolu && h < 8; h++) {
      const b2 = new Date(bas.getTime() + h * 7 * 24 * 3600 * 1000);
      const e2 = new Date(b2.getTime() + 7 * 24 * 3600 * 1000 - 60 * 1000);
      const q2 = '/event_type_available_times?event_type=' + encodeURIComponent(etkinlikUri) +
        '&start_time=' + b2.toISOString() + '&end_time=' + e2.toISOString();
      if (bos(await cal(q2, token)).length) dolu = false;
    }
    const govde = { kalan, dolu, bitis: bit.toISOString() };
    onbellek = { t: Date.now(), govde };
    return cevap(govde);
  } catch (e) {
    console.error('kontenjan:', e.message);
    return cevap({ kalan: null, hata: String(e.message || e).slice(0, 160) });
  }
};
