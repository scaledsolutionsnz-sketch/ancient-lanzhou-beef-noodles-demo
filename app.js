/* Ancient Lanzhou 上古金城: bilingual, two-location app */
(function () {
  "use strict";

  var LOCS = ["auckland", "christchurch"];
  var LANGS = ["en", "zh"];
  var LS_LOC = "al_loc", LS_LANG = "al_lang";
  // The real address: canonical, hreflang and structured data always point here.
  var SITE = "https://ancientlanzhou.co.nz";

  var cache = { ui: {}, locations: null, menus: {} };
  var state = { location: null, lang: "en" };

  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function getPath(obj, path) {
    return path.split(".").reduce(function (o, k) { return (o == null ? undefined : o[k]); }, obj);
  }
  function fetchJSON(url) { return fetch(url).then(function (r) { return r.json(); }); }

  /* ---------- routing ---------- */
  function parseRoute() {
    var parts = location.pathname.split("/").filter(Boolean); // e.g. ["auckland","en"]
    var loc = null, lang = null;
    parts.forEach(function (p) {
      if (LOCS.indexOf(p) !== -1) loc = p;
      if (LANGS.indexOf(p) !== -1) lang = p;
    });
    return { location: loc, lang: lang };
  }
  function savedLang() {
    var s = localStorage.getItem(LS_LANG);
    if (LANGS.indexOf(s) !== -1) return s;
    return (navigator.language || "").toLowerCase().indexOf("zh") === 0 ? "zh" : "en";
  }
  function routeUrl(loc, lang) { return "/" + loc + "/" + lang; }

  /* ---------- data ---------- */
  function loadCore() {
    return Promise.all([
      fetchJSON("/content/ui-en.json").then(function (d) { cache.ui.en = d; }),
      fetchJSON("/content/ui-zh.json").then(function (d) { cache.ui.zh = d; }),
      fetchJSON("/content/locations.json").then(function (d) { cache.locations = d; })
    ]);
  }
  function loadMenu(loc) {
    if (cache.menus[loc]) return Promise.resolve(cache.menus[loc]);
    return fetchJSON("/content/menu-" + loc + ".json").then(function (d) { cache.menus[loc] = d; return d; });
  }

  /* ---------- helpers ---------- */
  function ui() { return cache.ui[state.lang]; }
  function cityName(loc, lang) {
    var L = cache.locations[loc || state.location];
    return L ? (lang === "zh" || (!lang && state.lang === "zh") ? L.name_zh : L.name_en) : "";
  }
  function applyI18n(root) {
    var dict = ui();
    var city = cityName(state.location, state.lang);
    $all("[data-i18n]", root).forEach(function (el) {
      var v = getPath(dict, el.getAttribute("data-i18n"));
      if (v == null) return;
      if (typeof v === "string" && v.indexOf("{city}") !== -1) v = v.replace(/\{city\}/g, city);
      el.textContent = v;
    });
  }

  /* ---------- menu render ---------- */
  var placeholderSVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 13a8 8 0 0 1 16 0"/><path d="M2 13h20"/><path d="M6 13v5a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-5"/><path d="M12 2v3M9 4l0 2M15 4l0 2"/></svg>';
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }

  // A client photo: { base, w, h, alt_en, alt_zh } with base-480/-1080/-1920.webp beside it.
  function photoImg(p, sizes, cls) {
    var b = "/" + esc(p.base), long = Math.max(p.w, p.h);
    var wAt = function (n) { return Math.round(p.w * n / long); };
    var alt = state.lang === "zh" ? p.alt_zh : p.alt_en;
    return '<img class="' + cls + '" src="' + b + '-1080.webp" srcset="' + b + '-480.webp ' + wAt(480) + 'w, ' + b + '-1080.webp ' + wAt(1080) + 'w, ' + b + '-1920.webp ' + wAt(1920) + 'w"' +
      ' sizes="' + sizes + '" width="' + wAt(1080) + '" height="' + Math.round(p.h * 1080 / long) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async">';
  }
  var viewPhotos = [];
  function openPhotos(i) {
    var item = viewPhotos[i], dlg = $("#photoView");
    if (!item || !dlg || typeof dlg.showModal !== "function") return;
    $("#photoViewImgs").innerHTML = item.photos.map(function (p) {
      return photoImg(p, "(min-width: 900px) 820px, 92vw", "pv-img");
    }).join("");
    $("#photoViewCap").textContent = item.caption;
    dlg.showModal();
  }
  function priceText(cur, price) { return /^\d/.test(price) ? cur + price : (state.lang === "zh" && price === "Free" ? "免费" : price); }

  function renderNoodles(menu) {
    var box = $("#menuNoodles"), n = menu.noodles;
    if (!box) return;
    if (!n) { box.hidden = true; box.innerHTML = ""; return; }
    var zh = state.lang === "zh";
    viewPhotos.push({ photos: [n.photo], caption: zh ? n.title_zh : n.title_en });
    box.innerHTML =
      '<button type="button" class="noodles-media" data-photo="' + (viewPhotos.length - 1) + '" aria-label="' + esc(zh ? "查看大图" : "View larger") + '">' +
        photoImg(n.photo, "(min-width: 860px) 420px, 92vw", "noodles-img") + '</button>' +
      '<div class="noodles-copy"><h3>' + esc(zh ? n.title_zh : n.title_en) + '</h3>' +
        '<p>' + esc(zh ? n.text_zh : n.text_en) + '</p>' +
        '<ul class="noodle-shapes">' + n.shapes.map(function (s) {
          return '<li><b>' + esc(zh ? s.zh : s.en) + '</b><span>' + esc(zh ? s.en : s.zh) + '</span></li>';
        }).join("") + '</ul></div>';
    box.hidden = false;
  }

  function renderMenu(menu) {
    var lang = state.lang, cur = menu.currency || "$";
    var tabs = $("#menuTabs"), root = $("#menuRoot");
    tabs.innerHTML = ""; root.innerHTML = "";
    viewPhotos = [];
    renderNoodles(menu);
    var notes = lang === "zh" ? menu.notes_zh : menu.notes_en;
    var noteEl = $("#menuNote");
    if (noteEl) {
      if (notes && notes.length) noteEl.innerHTML = notes.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join("");
      else { noteEl.textContent = ui().menu.note; }
    }
    menu.categories.forEach(function (cat, i) {
      var catName = lang === "zh" ? cat.name_zh : cat.name_en;
      var tab = document.createElement("button");
      tab.className = "menu-tab" + (i === 0 ? " active" : "");
      tab.textContent = catName;
      tab.setAttribute("data-cat", cat.id);
      tab.addEventListener("click", function () {
        $all(".menu-tab").forEach(function (t) { t.classList.remove("active"); });
        tab.classList.add("active");
        var target = document.getElementById("cat-" + cat.id);
        if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - 80, behavior: "smooth" });
      });
      tabs.appendChild(tab);

      var note = lang === "zh" ? cat.note_zh : cat.note_en;
      var dishesHtml = cat.dishes.map(function (d) {
        var primary = lang === "zh" ? d.name_zh : d.name_en;
        var secondary = lang === "zh" ? d.name_en : d.name_zh;
        var desc = lang === "zh" ? d.description_zh : d.description_en;
        var tags = d.tags ? d.tags.map(function (t) { return lang === "zh" ? t.zh : t.en; }) : [];
        var tag = lang === "zh" ? d.tag_zh : d.tag_en;
        if (tag) tags.push(tag);
        var img = "";
        if (!cat.compact) {
          if (d.photos && d.photos.length) {
            viewPhotos.push({ photos: d.photos, caption: (d.code ? d.code + " " : "") + primary + " · " + secondary });
            img = '<button type="button" class="dish-photo" data-photo="' + (viewPhotos.length - 1) + '" aria-label="' + esc((lang === "zh" ? "查看大图：" : "View photo: ") + primary) + '">' +
              photoImg(d.photos[0], "88px", "dish-img") +
              (d.photos.length > 1 ? '<span class="dish-more">+' + (d.photos.length - 1) + '</span>' : '') + '</button>';
          } else if (d.image) {
            img = '<img class="dish-img" src="/' + esc(d.image) + '" alt="' + esc(primary) + '" loading="lazy">';
          } else {
            img = '<div class="dish-img placeholder">' + placeholderSVG + '</div>';
          }
        }
        return '<div class="dish' + (cat.compact ? ' dish-compact' : '') + '">' + img +
          '<div class="dish-body"><div class="dish-top">' +
            (d.code ? '<span class="dish-code">' + esc(d.code) + '</span>' : '') +
            '<span class="dish-name">' + esc(primary) + '</span>' +
            '<span class="dish-price">' + esc(priceText(cur, d.price)) + '</span>' +
          '</div>' +
          '<div class="dish-alt">' + esc(secondary) + '</div>' +
          (desc ? '<p class="dish-desc">' + esc(desc) + '</p>' : '') +
          tags.map(function (t) { return '<span class="dish-tag">' + esc(t) + '</span>'; }).join(" ") +
          '</div></div>';
      }).join("");

      var section = document.createElement("div");
      section.className = "menu-cat";
      section.id = "cat-" + cat.id;
      section.innerHTML =
        '<div class="menu-cat-head"><h3>' + esc(catName) + '</h3>' +
        (note ? '<span class="cat-note">' + esc(note) + '</span>' : '') + '</div>' +
        '<div class="dish-grid' + (cat.compact ? ' dish-grid-compact' : '') + '">' + dishesHtml + '</div>';
      root.appendChild(section);
    });
  }

  /* ---------- visit render ---------- */
  function renderVisit() {
    var lang = state.lang, L = cache.locations[state.location];
    var addr = lang === "zh" ? L.address_zh : L.address_en;
    var hours = lang === "zh" ? L.hours_zh : L.hours_en;
    $("#vAddress").textContent = addr;
    var phone = $("#vPhone"); phone.textContent = L.phone_display; phone.href = "tel:" + L.phone.replace(/\s/g, "");
    var hoursHtml = hours.map(function (h) { return '<div class="hours-row"><span>' + esc(h.days) + '</span><span>' + esc(h.time) + '</span></div>'; }).join("");
    $("#vHours").innerHTML = hoursHtml;
    var order = $("#vOrder"); order.innerHTML = "";
    L.order_links.forEach(function (o) {
      var a = document.createElement("a");
      a.className = "order-btn"; a.href = o.url; a.target = "_blank"; a.rel = "noopener";
      a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M5 3h14l-1 7H6zM6 10l-1 8h14l-1-8"/><circle cx="9" cy="21" r="1"/><circle cx="15" cy="21" r="1"/></svg>' + esc(o.label);
      order.appendChild(a);
    });
    var q = encodeURIComponent(L.maps_query);
    $("#vMap").src = "https://www.google.com/maps?q=" + q + "&output=embed";
    // footer
    $("#fAddress").textContent = addr;
    var fp = $("#fPhone"); fp.textContent = L.phone_display; fp.href = "tel:" + L.phone.replace(/\s/g, "");
    $("#fHours").innerHTML = hoursHtml;
  }


  /* ---------- FAQ (17 Dec 2026) ----------
     Questions live in ui-*.json (faq.items) with {city} {address} {area}
     {phone} {hours} filled from locations.json, so each location and language
     gets its own answers. The same answers go into the FAQPage structured data. */
  function hoursText(L, lang) {
    var hours = lang === "zh" ? L.hours_zh : L.hours_en;
    return hours.map(function (h) { return h.days + (lang === "zh" ? " " : ": ") + h.time; }).join(lang === "zh" ? "；" : "; ");
  }
  function faqItems() {
    var lang = state.lang, L = cache.locations[state.location], dict = ui();
    var vals = {
      city: cityName(state.location, lang),
      address: lang === "zh" ? L.address_zh : L.address_en,
      area: lang === "zh" ? L.area_zh : L.area_en,
      phone: L.phone_display,
      hours: hoursText(L, lang)
    };
    var fill = function (s) { return String(s).replace(/\{(\w+)\}/g, function (m, k) { return vals[k] != null ? vals[k] : m; }); };
    return { sub: fill(dict.faq.sub), items: dict.faq.items.map(function (it) { return { q: fill(it.q), a: fill(it.a) }; }) };
  }
  function renderFAQ() {
    var list = $("#faqList"); if (!list) return;
    var f = faqItems();
    if ($("#faqSub")) $("#faqSub").textContent = f.sub;
    list.innerHTML = f.items.map(function (it, i) {
      return '<details class="faq-item"' + (i === 0 ? " open" : "") + '><summary><span>' + esc(it.q) + '</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg></summary><p>' + esc(it.a) + '</p></details>';
    }).join("");
  }
  function structuredData() {
    var L = cache.locations[state.location], lang = state.lang, dict = ui();
    var url = SITE + routeUrl(state.location, lang);
    var rest = {
      "@type": "Restaurant",
      "@id": SITE + "/" + state.location + "#restaurant",
      "name": "Ancient Lanzhou Beef Noodles 上古金城 (" + L.name_en + ")",
      "url": url,
      "image": SITE + L.image,
      "logo": SITE + "/images/logo-emblem.png",
      "telephone": "+64" + L.phone.replace(/\s/g, "").replace(/^0/, ""),
      "servesCuisine": ["Chinese", "Lanzhou beef noodles", "Hand-pulled noodles"],
      "hasMenu": url + "#menu",
      "address": { "@type": "PostalAddress", "streetAddress": L.postal.street, "addressLocality": L.postal.locality, "addressRegion": L.postal.region, "postalCode": L.postal.code, "addressCountry": "NZ" },
      "geo": { "@type": "GeoCoordinates", "latitude": L.geo.lat, "longitude": L.geo.lng },
      "openingHoursSpecification": L.hours_spec.map(function (h) { return { "@type": "OpeningHoursSpecification", "dayOfWeek": h.days, "opens": h.opens, "closes": h.closes }; }),
      "sameAs": ["https://www.instagram.com/ancientlanzhoubeef/", "https://www.facebook.com/p/Ancient-Lanzhou-%E4%B8%8A%E5%8F%A4%E9%87%91%E5%9F%8E%E5%85%B0%E5%B7%9E%E7%89%9B%E8%82%89%E9%9D%A2-61585520755521/"]
    };
    var faq = { "@type": "FAQPage", "inLanguage": dict.html_lang, "mainEntity": faqItems().items.map(function (it) {
      return { "@type": "Question", "name": it.q, "acceptedAnswer": { "@type": "Answer", "text": it.a } };
    }) };
    var el = $("#ld");
    if (!el) { el = document.createElement("script"); el.type = "application/ld+json"; el.id = "ld"; document.head.appendChild(el); }
    el.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": [rest, faq] });
  }

  /* ---------- SEO ----------
     Each location and language is its own page (/auckland/en, /auckland/zh,
     /christchurch/en, /christchurch/zh) with its own title, description,
     canonical and hreflang pair. The location chooser (/) keeps the home
     values written in index.html. */
  var HOME = null;
  function setMeta(sel, attr, val) { var el = document.querySelector(sel); if (el) el.setAttribute(attr, val); }
  function setAlternates(loc) {
    $all('link[rel="alternate"][hreflang]').forEach(function (l) { l.parentNode.removeChild(l); });
    if (!loc) return;
    [["en", "en"], ["zh", "zh"], ["x-default", "en"]].forEach(function (p) {
      var l = document.createElement("link");
      l.rel = "alternate"; l.hreflang = p[0]; l.href = SITE + routeUrl(loc, p[1]);
      document.head.appendChild(l);
    });
  }
  // The home values live on <html data-home-*>, so a location page (whose head
  // carries its own title) can still put the home ones back on the chooser.
  function rememberHome() {
    if (HOME) return;
    var h = document.documentElement;
    HOME = { title: h.getAttribute("data-home-title") || document.title, desc: h.getAttribute("data-home-desc") || "", ogDesc: h.getAttribute("data-home-og-desc") || "" };
  }
  function homeSEO() {
    rememberHome();
    document.title = HOME.title;
    setMeta('meta[name="description"]', "content", HOME.desc);
    setMeta("#canonical", "href", SITE + "/");
    setMeta("#ogUrl", "content", SITE + "/");
    setMeta("#ogTitle", "content", HOME.title);
    setMeta("#ogDesc", "content", HOME.ogDesc);
    setAlternates(null);
    var ld = $("#ld"); if (ld) ld.parentNode.removeChild(ld);
  }
  function updateSEO() {
    rememberHome();
    var L = cache.locations[state.location], zh = state.lang === "zh";
    var title = zh ? L.seo_title_zh : L.seo_title_en, desc = zh ? L.seo_desc_zh : L.seo_desc_en;
    var url = SITE + routeUrl(state.location, state.lang);
    document.title = title;
    setMeta('meta[name="description"]', "content", desc);
    document.documentElement.lang = ui().html_lang;
    setMeta("#canonical", "href", url);
    setMeta("#ogUrl", "content", url);
    setMeta("#ogTitle", "content", title);
    setMeta("#ogDesc", "content", desc);
    setAlternates(state.location);
  }

  /* ---------- master render ---------- */
  function render() {
    document.body.className = state.lang === "zh" ? "lang-zh" : "lang-en";
    applyI18n(document);
    // lang buttons show the *target* language
    var target = state.lang === "en" ? "中文" : "EN";
    if ($("#langBtn")) $("#langBtn").textContent = target;
    markEntryLang();
    // location pill
    if ($("#locPillName")) $("#locPillName").textContent = cityName(state.location, state.lang);
    renderMenu(cache.menus[state.location]);
    renderVisit();
    renderFAQ();
    updateSEO();
    structuredData();
  }

  /* ---------- show / navigate ---------- */
  function markEntryLang() {
    $all("#entryLang button").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-lang") === state.lang);
    });
  }
  function showEntry() {
    document.body.className = state.lang === "zh" ? "lang-zh" : "lang-en";
    applyI18n($("#entry"));
    markEntryLang();
    $("#entry").classList.remove("hidden");
    $("#site").hidden = true;
    document.documentElement.lang = state.lang;
    homeSEO();
    window.scrollTo(0, 0);
  }
  function enterSite(loc, lang, push) {
    state.location = loc; state.lang = lang;
    localStorage.setItem(LS_LOC, loc); localStorage.setItem(LS_LANG, lang);
    if (push) history.pushState({ loc: loc, lang: lang }, "", routeUrl(loc, lang));
    loadMenu(loc).then(function () {
      $("#entry").classList.add("hidden");
      $("#site").hidden = false;
      render();
      initReveal();
      window.scrollTo(0, 0);
    });
  }
  function setLang(lang) {
    if (state.location) {
      state.lang = lang;
      localStorage.setItem(LS_LANG, lang);
      history.replaceState({ loc: state.location, lang: lang }, "", routeUrl(state.location, lang));
      render();
    } else {
      state.lang = lang;
      localStorage.setItem(LS_LANG, lang);
      showEntry();
    }
  }
  function switchLocation() {
    var other = state.location === "auckland" ? "christchurch" : "auckland";
    enterSite(other, state.lang, true);
  }

  /* ---------- reveal ---------- */
  var io;
  function initReveal() {
    if (!("IntersectionObserver" in window)) { $all(".reveal").forEach(function (e) { e.classList.add("in"); }); return; }
    if (io) io.disconnect();
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0.12 });
    $all(".reveal").forEach(function (e) { io.observe(e); });
  }

  /* ---------- wire events ---------- */
  function wire() {
    // entry location cards
    $all(".loc-card").forEach(function (card) {
      card.addEventListener("click", function () { enterSite(card.getAttribute("data-loc"), state.lang, true); });
    });
    $all("#entryLang button").forEach(function (b) {
      b.addEventListener("click", function () { setLang(b.getAttribute("data-lang")); });
    });
    $("#langBtn").addEventListener("click", function () { setLang(state.lang === "en" ? "zh" : "en"); });
    $("#locPill").addEventListener("click", switchLocation);
    $("#switchBtn").addEventListener("click", switchLocation);
    $("#fSwitch").addEventListener("click", function (e) { e.preventDefault(); switchLocation(); });
    $("#mobileSwitch").addEventListener("click", function (e) { e.preventDefault(); closeMobile(); switchLocation(); });
    // dish photos open full size (uncropped) in a dialog
    $("#menu").addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest("[data-photo]") : null;
      if (b) openPhotos(+b.getAttribute("data-photo"));
    });
    var pv = $("#photoView");
    if (pv) {
      $("#photoViewClose").addEventListener("click", function () { pv.close(); });
      pv.addEventListener("click", function (e) { if (e.target === pv) pv.close(); });
    }
    // burger
    var mm = $("#mobileMenu");
    $("#burger").addEventListener("click", function () { mm.classList.toggle("open"); });
    $all("#mobileMenu a").forEach(function (a) { a.addEventListener("click", closeMobile); });
    // back/forward
    window.addEventListener("popstate", function () {
      var r = parseRoute();
      if (r.location) enterSite(r.location, r.lang || state.lang || savedLang(), false);
      else showEntry();
    });
    $("#year").textContent = new Date().getFullYear();
  }
  function closeMobile() { var mm = $("#mobileMenu"); if (mm) mm.classList.remove("open"); }

  /* ---------- boot ---------- */
  loadCore().then(function () {
    wire();
    var r = parseRoute();
    // Language from the URL, then last choice, then browser. A location
    // address (/auckland/en) opens that restaurant's page straight away, so a
    // link from Google or a refresh lands where it should; the chooser is the
    // home page (/).
    state.lang = r.lang || savedLang();
    if (r.location) enterSite(r.location, state.lang, false);
    else showEntry();
  }).catch(function (err) {
    console.error(err);
  }).finally(function () {
    setTimeout(function () { var b = $("#boot"); if (b) b.classList.add("done"); }, 400);
  });
})();
