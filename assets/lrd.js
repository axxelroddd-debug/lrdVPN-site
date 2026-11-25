"use strict";
(function () {
  const ALPH = "x9#Kq@7$zR%2&wM", NB = " ";
  function scramble(len, rnd) { rnd = rnd || Math.random; let s = ""; for (let i = 0; i < len; i++) s += ALPH[Math.floor(rnd() * ALPH.length)]; return s; }
  function easeOutCubic(k) { return 1 - Math.pow(1 - k, 3); }
  function calcTable(perDevice, _discounts, maxDev) {
    const t = {}; for (const k of Object.keys(perDevice)) { t[k] = []; for (let n = 1; n <= maxDev; n++) t[k].push(Math.round(perDevice[k] * n)); } return t;
  }
  function formatRub(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + NB + "₽"; }
  if (typeof module !== "undefined" && module.exports) module.exports = { scramble, easeOutCubic, calcTable, formatRub };
  if (typeof document === "undefined") return;

  // Любой сбой в одном блоке не должен останавливать остальные. Класс js ставится
  // только если всё собралось: иначе страница остаётся полностью видимой.
  const doc = document.documentElement;
  let failed = false;
  const safe = (fn) => { try { fn(); } catch (err) { failed = true; console.warn("lrd:", err); } };
  const each = (sel, fn) => document.querySelectorAll(sel).forEach((el) => safe(() => fn(el)));
  const mq = (q) => { try { return matchMedia(q).matches; } catch (_) { return false; } };
  const reduce = mq("(prefers-reduced-motion: reduce)");
  const hover = mq("(hover: hover)");
  const ioOK = "IntersectionObserver" in window;
  // Без IntersectionObserver наблюдение не запускается (возвращает null).
  const watch = (el, cb, threshold) => {
    if (!ioOK) return null;
    const io = new IntersectionObserver((es) => es.forEach((e) => cb(e.isIntersecting, e)), { threshold: threshold || 0 });
    io.observe(el); return io;
  };

  // Туннель: SVG с <g class="pkt" data-word="…">; JS только меняет текст после щита.
  each("[data-tunnel]", (svg) => {
    if (reduce) { svg.classList.add("is-still"); return; }
    if (!ioOK) return;
    let visible = false, timer = 0;
    const pkts = [...svg.querySelectorAll(".pkt")].filter((p) => p.querySelector("text") && p.getAttribute("data-word"));
    const tick = () => {
      const box = svg.getBoundingClientRect(); const mid = box.left + box.width * 0.5;
      pkts.forEach((p) => {
        const past = p.getBoundingClientRect().left > mid;
        const t = p.querySelector("text"), w = p.getAttribute("data-word");
        p.classList.toggle("is-enc", past);
        t.textContent = past ? scramble(w.length + 1) : w;
      });
    };
    const sync = () => {
      const run = visible && !document.hidden;
      svg.classList.toggle("is-paused", !run);
      clearInterval(timer); if (run) timer = setInterval(tick, 120);
    };
    watch(svg, (v) => { visible = v; sync(); });
    document.addEventListener("visibilitychange", sync);
  });

  // Бегущая строка: пауза вне экрана.
  each(".marquee", (m) => watch(m, (v) => m.classList.toggle("is-paused", !v)));

  // История прокруткой: активный шаг по центру экрана.
  each("[data-story]", (st) => {
    [...st.querySelectorAll("[data-step]")].forEach((s) => watch(s, (v) => { if (v) st.setAttribute("data-active", s.getAttribute("data-step")); }, 0.6));
  });

  // Выпрыгивание. Без IntersectionObserver или при reduce элементы сразу видимы.
  each("[data-pop]", (el) => {
    if (reduce || !ioOK) { el.classList.add("is-in"); return; }
    const io = watch(el, (v) => { if (v) { el.classList.add("is-in"); io.disconnect(); } }, 0.2);
  });

  // Докручивание чисел: до появления остаётся значение из разметки.
  each("[data-count]", (el) => {
    const to = parseInt(el.getAttribute("data-count"), 10) || 0;
    if (reduce || to === 0) { el.textContent = String(to); return; }
    const io = watch(el, (v) => {
      if (!v) return; io.disconnect(); const t0 = performance.now();
      (function step(t) { const k = Math.min(1, (t - t0) / 900); el.textContent = String(Math.round(to * easeOutCubic(k))); if (k < 1) requestAnimationFrame(step); })(t0);
    }, 0.6);
  });

  // Магнитная кнопка.
  if (hover && !reduce) each("[data-magnet]", (b) => {
    const zone = b.parentElement; if (!zone) return;
    zone.addEventListener("pointermove", (e) => {
      const r = b.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      if (Math.hypot(dx, dy) > 140) { b.style.transform = ""; return; }
      b.style.transform = `translate(${dx * 0.22}px,${dy * 0.3}px)`;
    });
    zone.addEventListener("pointerleave", () => { b.style.transform = ""; });
  });

  // Подсветка за курсором.
  if (hover) each("[data-spot]", (el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--x", (e.clientX - r.left) + "px"); el.style.setProperty("--y", (e.clientY - r.top) + "px");
    });
  });

  // Калькулятор цен. Невалидный data-calc отключает только этот блок.
  each("[data-calc]", (box) => {
    const per = JSON.parse(box.getAttribute("data-calc"));
    const maxDev = parseInt(box.getAttribute("data-max") || "10", 10) || 10;
    const table = calcTable(per, {}, maxDev);
    const out = box.querySelector("[data-devices-out]"); if (!out) return;
    const rows = [...box.querySelectorAll("[data-plan]")].filter((row) => table[row.getAttribute("data-plan")] && row.querySelector("[data-plan-sum]"));
    let dev = Math.max(1, Math.min(maxDev, parseInt(out.textContent, 10) || 1));
    const shown = new Map();
    const paint = () => {
      out.textContent = String(dev);
      rows.forEach((row) => {
        const key = row.getAttribute("data-plan"), total = table[key][dev - 1];
        if (total === undefined) return;
        const sum = row.querySelector("[data-plan-sum]"), from = shown.get(key) || total;
        const m = { "1m": 1, "3m": 3, "6m": 6, "12m": 12 }[key];
        const pm = row.querySelector("[data-plan-month]"); if (pm && m) pm.textContent = formatRub(Math.round(total / m)) + " / мес";
        if (reduce) { sum.textContent = formatRub(total); shown.set(key, total); return; }
        const t0 = performance.now();
        (function step(t) { const k = Math.min(1, (t - t0) / 350); sum.textContent = formatRub(from + (total - from) * easeOutCubic(k)); if (k < 1) requestAnimationFrame(step); else shown.set(key, total); })(t0);
      });
    };
    box.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => {
      dev = Math.max(1, Math.min(maxDev, dev + parseInt(b.getAttribute("data-step"), 10))); paint();
    }));
    box.classList.add("is-live"); paint();
  });

  // Копирование (на витрине — ссылка на бота в подвале).
  // Нет clipboard или он отказал: выделяем текст (readonly-поле или временное поле),
  // «✓ Готово» показываем только при реальном успехе.
  const onCopy = (e) => {
    const c = e.target && e.target.closest ? e.target.closest("[data-copy]") : null; if (!c) return;
    const text = c.getAttribute("data-copy") || "", was = c.textContent;
    const done = () => { c.textContent = "✓ Готово"; setTimeout(() => { c.textContent = was; }, 1400); };
    const fallback = () => {
      let field = null;
      for (let n = c, i = 0; n && i < 3 && !field; n = n.parentElement, i++) field = n.querySelector("input[readonly]");
      let made = false;
      if (!field) {
        made = true;
        field = document.createElement("input");
        field.type = "text"; field.readOnly = true; field.value = text; field.tabIndex = -1;
        field.setAttribute("aria-hidden", "true");
        field.style.cssText = "position:absolute;opacity:0;width:1px;height:1px;pointer-events:none";
        c.insertAdjacentElement("afterend", field);
        setTimeout(() => field.remove(), 5000);
      }
      field.focus({ preventScroll: true }); field.select(); field.setSelectionRange(0, field.value.length);
      try { if (made && document.execCommand("copy")) done(); } catch (_) {}
    };
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("no clipboard");
      navigator.clipboard.writeText(text).then(done, fallback);
    } catch (_) { fallback(); }
  };
  document.addEventListener("click", (e) => safe(() => onCopy(e)));

  // Год в подвале.
  safe(() => { const y = document.getElementById("y"); if (y) y.textContent = String(new Date().getFullYear()); });

  // js только после успешной сборки всех блоков (иначе остаётся no-js: всё видно).
  if (!failed) { doc.classList.remove("no-js"); doc.classList.add("js"); }
})();
