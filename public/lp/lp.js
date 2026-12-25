/* roasellrandevu.com /lpa /lpb /lpc — ortak form, takvim ve video mantığı.
 * Sayfa ayarları <body data-page="lpa" data-cal-bg="..." data-cal-text="..." data-cal-primary="...">.
 * Akış: ad + telefon + bütçe zorunlu → her kayıt RoaSell Leads tablosuna yazılır →
 * bütçe 1.001 $ ve üzeriyse Calendly takvimi açılır, değilse "seni arayacağız" mesajı. */
(function () {
  'use strict';
  var body = document.body;
  var PAGE = body.dataset.page || 'lp';
  // RoaSell Leads → Kayitlar (mentorluk sayfasıyla aynı Apps Script)
  var FORM_ENDPOINT = 'https://script.google.com/macros/s/AKfycbxnuHWit73LlDNLZxGem2zsiWc2US46cOjYh1OC8UCHdCN1lr44-vFqib_dlJYoL_3Vww/exec';
  var YM_ID = 109599095;
  var BUDGETS = ['0 – 1.000 $', '1.001 – 1.500 $', '1.501 – 2.500 $', '2.501 – 3.500 $', '3.500 $ +'];  // 19 Ara 2026: ilk teste (12 Ara) geri dönüldü (arada 18 Ara: 0 – 500 / 501 – 1.500, 19 Ara: altı aralık)
  var CAL_BASE = 'https://calendly.com/roasell/roasell-analiz-gorusmesi';
  // Takvim tamamen doluysa (kontenjan fonksiyonu dolu: true) takvim adımında WhatsApp butonu çıkar.
  // Telefonda wa.me uygulamayı açar, bilgisayarda WhatsApp Web açılır; sohbete "Merhaba" yazılı gelir.
  var WA_TEL = '902166068078', WA_METIN = 'Merhaba';
  var mobil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  var WA_URL = mobil
    ? 'https://wa.me/' + WA_TEL + '?text=' + encodeURIComponent(WA_METIN)
    : 'https://web.whatsapp.com/send?phone=' + WA_TEL + '&text=' + encodeURIComponent(WA_METIN);

  var qs = new URLSearchParams(location.search);
  var utm = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'].forEach(function (k) {
    if (qs.get(k)) utm[k] = qs.get(k);
  });

  var calUrl = function (name) {
    var p = new URLSearchParams({
      hide_event_type_details: '1',
      hide_gdpr_banner: '1',
      background_color: body.dataset.calBg || 'ffffff',
      text_color: body.dataset.calText || '111111',
      primary_color: body.dataset.calPrimary || '3f6df6',
      utm_source: utm.utm_source || 'roasellrandevu',
      utm_medium: utm.utm_medium || 'lp',
      utm_campaign: PAGE,
      utm_content: utm.utm_content || ''
    });
    if (name) p.set('name', name);
    return CAL_BASE + '?' + p.toString();
  };

  // Trafik kaynağı (utm_source / utm_medium / utm_campaign / utm_content) tabloya UA sütununun başında
  // "[kaynak: instagram / organik / lpb_insta]" olarak yazılır; LP ABC "Kaynak" sütunu buradan okur.
  // Sayfa sütunu bilerek değişmez: LP ABC ve analizler "lpa/lpb/lpc" değerine göre sayıyor.
  var kaynak = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']
    .map(function (k) { return (utm[k] || '').replace(/[\[\]]/g, '').slice(0, 60); })
    .filter(Boolean).join(' / ');
  var post = function (data, beacon) {
    var payload = JSON.stringify(Object.assign({
      email: '', experience: '', page: PAGE,
      ts: new Date().toISOString(), ua: (kaynak ? '[kaynak: ' + kaynak + '] ' : '') + navigator.userAgent
    }, data));
    try {
      if (beacon && navigator.sendBeacon) {
        navigator.sendBeacon(FORM_ENDPOINT, new Blob([payload], { type: 'text/plain;charset=utf-8' }));
        return Promise.resolve();
      }
      // text/plain → Apps Script'te CORS preflight tetiklemez; no-cors yanıtı okunamaz
      return fetch(FORM_ENDPOINT, {
        method: 'POST', mode: 'no-cors', keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: payload
      }).catch(function () {});
    } catch (_) { return Promise.resolve(); }
  };
  var goal = function (name) { if (window.ym) try { window.ym(YM_ID, 'reachGoal', name); } catch (_) {} };
  var fb = function (ev, params) {
    if (window.fbq) try {
      window.fbq('track', ev, params, { eventID: ev.toLowerCase() + '-' + Date.now() + '-' + Math.random().toString(16).slice(2) });
    } catch (_) {}
  };

  /* Bugünün tarihi (ziyaretçinin cihazından) */
  document.querySelectorAll('[data-bugun]').forEach(function (el) {
    el.textContent = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
  });

  /* Müşteri videoları: kapak → tıklayınca sesli Vimeo oynatıcı */
  document.querySelectorAll('[data-vimeo]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      if (a.dataset.playing) return;
      a.dataset.playing = '1';
      var f = document.createElement('iframe');
      f.src = 'https://player.vimeo.com/video/' + a.dataset.vimeo + '?autoplay=1&title=0&byline=0&portrait=0&dnt=1';
      f.allow = 'autoplay; fullscreen; picture-in-picture';
      f.title = a.getAttribute('aria-label') || 'Müşteri videosu';
      f.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;border:0');
      a.appendChild(f);
    });
  });

  /* B: "Seni en çok nerede bıraktırdı?" seçici */
  var tdata = window.LP_TAKILMALAR;
  if (tdata) {
    var tEt = document.getElementById('t-etiket'), tCo = document.getElementById('t-cozum'), tMa = document.getElementById('t-maddeler');
    var tpl = tMa && tMa.querySelector('template');
    var showT = function (id) {
      var t = tdata.filter(function (x) { return x.id === id; })[0] || tdata[0];
      document.querySelectorAll('[data-takilma]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.takilma === t.id)); });
      tEt.textContent = t.etiket; tCo.textContent = t.cozum;
      Array.prototype.slice.call(tMa.children).forEach(function (c) { if (c !== tpl) c.remove(); });
      t.maddeler.forEach(function (m) {
        var n = tpl.content.firstElementChild.cloneNode(true);
        n.querySelector('[data-m]').textContent = m;
        tMa.appendChild(n);
      });
    };
    document.querySelectorAll('[data-takilma]').forEach(function (b) {
      b.addEventListener('click', function () { showT(b.dataset.takilma); });
    });
    showT(tdata[0].id);
  }

  /* Takvim doluluğu: sayfa açılınca bir kez sorulur (CDN önbellekli). ?takvim=dolu yalnız görünümü denemek içindir. */
  var doluSoz = qs.get('takvim') === 'dolu'
    ? Promise.resolve(true)
    : fetch('/.netlify/functions/kontenjan').then(function (r) { return r.json(); })
        .then(function (d) { return d && d.dolu === true; }).catch(function () { return false; });
  var waGoster = function (cal) {
    doluSoz.then(function (dolu) {
      if (!dolu || cal.querySelector('.lp-wa')) return;
      if (!document.getElementById('lp-wa-css')) {
        var st = document.createElement('style');
        st.id = 'lp-wa-css';
        st.textContent = '.lp-wa{margin:0 0 16px;padding:16px;border-radius:12px;background:#e9f9ef;border:1px solid #b5e8c8;color:#123524;font-size:15px;line-height:1.5}' +
          '.lp-wa p{margin:0 0 12px}.lp-wa a{display:flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:12px 20px;border-radius:10px;background:#25D366;color:#0b2e1a;font-weight:700;font-size:17px;text-decoration:none}' +
          '.lp-wa a:hover{background:#1fbe5b}.lp-wa a:focus-visible{outline:3px solid #0b2e1a;outline-offset:3px}.lp-wa svg{width:22px;height:22px;flex:none}';
        document.head.appendChild(st);
      }
      var box = document.createElement('div');
      box.className = 'lp-wa';
      box.innerHTML = '<p><b>Görüşme saatlerinin hepsi şu an dolu.</b> Bize WhatsApp\u2019tan yazabilirsin.</p>' +
        '<a target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.2.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/></svg>WhatsApp\u2019tan Ulaş</a>';
      var a = box.querySelector('a');
      a.href = WA_URL;
      a.addEventListener('click', function () { goal('lp_whatsapp'); goal(PAGE + '_whatsapp'); fb('Contact', { content_name: PAGE }); });
      var mount = cal.querySelector('.lp-cal-mount');
      cal.insertBefore(box, mount);
    });
  };

  /* Form */
  var phoneOk = function (v) { return v.replace(/\D/g, '').length >= 10; };
  var pendingDrop = null, booked = false, dropSent = false;

  document.querySelectorAll('form.lp-form').forEach(function (form) {
    var card = form.closest('.lp-card');
    var err = form.querySelector('.lp-err');
    var btn = form.querySelector('button[type="submit"]');
    var budget = '';

    form.querySelectorAll('.bbtn').forEach(function (b) {
      b.addEventListener('click', function () {
        budget = b.dataset.value;
        form.querySelectorAll('.bbtn').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        err.hidden = true;
      });
    });
    form.querySelectorAll('input, textarea').forEach(function (i) { i.addEventListener('input', function () { err.hidden = true; }); i.addEventListener('change', function () { err.hidden = true; }); });

    var fail = function (text, field) {
      err.textContent = text; err.hidden = false;
      if (field) field.focus();
      return false;
    };

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.elements.name.value.trim();
      var phone = form.elements.phone.value.trim();
      if (name.length < 3) return fail('Lütfen adını soyadını yaz.', form.elements.name);
      if (!phoneOk(phone)) return fail('Telefon numaran eksik görünüyor.', form.elements.phone);
      if (!budget) return fail('Bir bütçe aralığı seç.', form.querySelector('.bbtn'));
      // İsteğe bağlı alanlar (yalnız sayfada varsa): "Şu an neredesin?" zorunlu, "engel" serbest → Deneyim sütunu
      var durumEls = form.querySelectorAll('input[name="durum"]');
      var durumSec = form.querySelector('input[name="durum"]:checked');
      if (durumEls.length && !durumSec) return fail('Şu an nerede olduğunu işaretle.', durumEls[0]);
      var engelEl = form.elements.engel;
      var experience = [durumSec ? durumSec.value : '', engelEl ? engelEl.value.trim() : ''].filter(Boolean).join(' | ');
      if (btn.disabled) return;
      btn.disabled = true;

      var bIdx = BUDGETS.indexOf(budget);
      // İlk test ayarı (12 Ara; 19 Ara 2026'da geri dönüldü): 1.001 $ ve üzeri → Meta nitelikli lead, Yandex lp_nitelikli ve Calendly.
      // Randevu reklam seti Meta'da Schedule olayına göre optimize edilir (Calendly'de randevu alınınca gider).
      var nitelikli = bIdx >= 1;
      var yandexNitelikli = bIdx >= 1;
      var qualified = bIdx >= 1;  // 1.001 $ ve üzeri → Calendly
      var lead = { name: name, phone: phone, budget: budget, experience: experience };
      card.querySelectorAll('[data-f="ad"]').forEach(function (el) { el.textContent = name.split(/\s+/)[0]; });
      card.querySelectorAll('[data-f="tel"]').forEach(function (el) { el.textContent = phone; });

      goal('lp_form'); goal(PAGE + '_form');
      fb('Lead', { content_name: PAGE });
      // 1.001 $ ve üzeri bütçe → Meta nitelikli lead (takvime gitsin gitmesin, randevu alsın almasın).
      // Meta'da bu olaydan "Nitelikli Lead" özel dönüşümü oluşturulur.
      if (yandexNitelikli) goal('lp_nitelikli');
      if (nitelikli) {
        // Standart olay: Meta yeni özel olayları "doğrulanmamış" sayıp engelleyebiliyor, bu engellenmez.
        fb('SubmitApplication', { content_name: PAGE });
        if (window.fbq) try {
          window.fbq('trackCustom', 'NitelikliLead', { content_name: PAGE },
            { eventID: 'nl-' + Date.now() + '-' + Math.random().toString(16).slice(2) });
        } catch (_) {}
      }

      post(Object.assign({}, lead, { status: qualified ? 'takvime yönlendirildi' : 'aranacak' }));

      card.querySelectorAll('[data-f="ad"]').forEach(function (el) { el.textContent = name.split(' ')[0]; });
      card.querySelectorAll('[data-f="tel"]').forEach(function (el) { el.textContent = phone; });
      form.hidden = true;
      document.querySelectorAll('.lp-sticky').forEach(function (s) { s.hidden = true; });

      if (qualified) {
        pendingDrop = Object.assign({}, lead, { status: 'takvim açıldı, randevu almadı' });
        var cal = card.querySelector('.lp-cal');
        cal.hidden = false;
        waGoster(cal);
        var mount = cal.querySelector('.lp-cal-mount');
        var url = calUrl(name);
        var tries = 0;
        (function init() {
          if (window.Calendly && window.Calendly.initInlineWidget) {
            window.Calendly.initInlineWidget({ url: url, parentElement: mount });
          } else if (tries++ < 100) {
            setTimeout(init, 80);
          } else {
            mount.innerHTML = '<p style="padding:16px">Takvim yüklenemedi. <a href="' + url + '" target="_blank" rel="noopener">Takvimi yeni sekmede aç</a></p>';
          }
        })();
        setTimeout(function () { cal.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120);
      } else {
        card.querySelector('.lp-done').hidden = false;
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  // Takvim açıldı ama randevu alınmadan sayfadan çıkıldı → tabloya ayrıca işaretle
  window.addEventListener('pagehide', function () {
    if (!pendingDrop || booked || dropSent) return;
    dropSent = true;
    post(pendingDrop, true);
  });

  // Calendly randevu tamamlandı → tabloya satır + Meta Schedule + Yandex hedefi
  window.addEventListener('message', function (e) {
    var host = ''; try { host = new URL(e.origin).hostname; } catch (_) {}
    if (!/(^|\.)calendly\.com$/.test(host)) return;
    if (!e.data || e.data.event !== 'calendly.event_scheduled' || booked) return;
    booked = true;
    var p = e.data.payload || {};
    goal('lp_randevu'); goal(PAGE + '_randevu');
    fb('Schedule', { content_name: PAGE });
    if (pendingDrop) {
      // beacon: Calendly kişiyi teşekkür sayfasına yönlendirirken kayıt yolda kaybolmasın
      post(Object.assign({}, pendingDrop, {
        status: 'randevu alındı (Calendly)',
        calendly: (p.invitee && p.invitee.uri) || (p.event && p.event.uri) || ''
      }), true);
    }
    pendingDrop = null;
  });
})();
