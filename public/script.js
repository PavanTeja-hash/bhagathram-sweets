(function () {
  "use strict";
  var root = document.documentElement;
  root.classList.add("js");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* nav turns solid after the hero starts scrolling away */
  var nav = document.querySelector(".nav");
  function navState() { nav.classList.toggle("is-solid", window.scrollY > 60); }
  window.addEventListener("scroll", navState, { passive: true });
  navState();

  /* reveal on scroll */
  var reveals = document.querySelectorAll(".reveal");
  function showAll() { reveals.forEach(function (el) { el.classList.add("is-in"); }); }
  if (reduce || !("IntersectionObserver" in window)) { showAll(); }
  else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -10% 0px" });
    reveals.forEach(function (el) { io.observe(el); });
    setTimeout(showAll, 4000);
  }

  /* ---------- the album: 3D teaser + full-screen viewer ---------- */
  var album = document.getElementById("album");
  var viewer = document.getElementById("viewer");
  var stage = document.getElementById("album-stage");
  var bookEl = document.getElementById("book");
  var prevBtn = document.getElementById("album-prev");
  var nextBtn = document.getElementById("album-next");
  var countEl = document.getElementById("album-count");
  var openBtn = document.getElementById("open-album");
  var closeBtn = document.getElementById("viewer-close");
  var toast = document.getElementById("album-toast");
  var tiltEl = document.getElementById("album-tilt");
  var lastFocus = null;

  /* the 3D book leans toward the mouse */
  var teaser = document.getElementById("teaser");
  if (!reduce && window.matchMedia("(hover: hover)").matches) {
    teaser.addEventListener("mousemove", function (e) {
      var r = teaser.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      openBtn.style.setProperty("--ry", (-22 + x * 26).toFixed(1) + "deg");
      openBtn.style.setProperty("--rx", (12 - y * 16).toFixed(1) + "deg");
    });
    teaser.addEventListener("mouseleave", function () { openBtn.style.removeProperty("--ry"); openBtn.style.removeProperty("--rx"); });
  }

  /* "click to watch our legacy" prompt when the album scrolls into view */
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { toast.classList.toggle("is-on", e.isIntersecting); });
    }, { threshold: .55 }).observe(teaser);
  } else { toast.classList.add("is-on"); }

  /* ---- album: StPageFlip for the real hold-and-turn page curl ---- */
  var template = bookEl.innerHTML;             /* clean copy of the pages */
  var coarse = window.matchMedia("(pointer: coarse)").matches;
  var flip = null, holder = bookEl, isSpread = true, halfW = 0, builtFor = "", mode = "";

  /* ---- phones and portrait tablets: a clean one-page-at-a-time turner ---- */
  var sPages = [], sIdx = 0, sBusy = false, sW = 0;
  function buildSingle(availW, availH) {
    mode = "single";
    if (flip) { try { flip.destroy(); } catch (e) { /* ignore */ } flip = null; }
    tiltEl.querySelectorAll(".book").forEach(function (n) { n.remove(); });
    holder = document.createElement("div");
    holder.className = "book sbook";
    holder.innerHTML = template;
    tiltEl.appendChild(holder);
    var pageH = availH - 10, pageW = pageH / 1.42;
    if (pageW > availW) { pageW = availW; pageH = pageW * 1.42; }
    sW = pageW = Math.floor(pageW); pageH = Math.floor(pageH);
    stage.style.setProperty("--pw", pageW + "px");
    holder.style.width = tiltEl.style.width = pageW + "px";
    holder.style.height = tiltEl.style.height = pageH + "px";
    holder.style.transform = "";
    sPages = Array.prototype.slice.call(holder.querySelectorAll(":scope > .page")).map(function (pg) {
      var leaf = document.createElement("div");
      leaf.className = "sleaf";
      holder.insertBefore(leaf, pg);
      leaf.appendChild(pg);
      pg.insertAdjacentHTML("beforeend", '<span class="fb__shade" aria-hidden="true"></span>');
      leaf.insertAdjacentHTML("beforeend", '<div class="sleaf__back" aria-hidden="true"><span class="fb__shade"></span></div>');
      return leaf;
    });
    sIdx = 0; sLayout();
    builtFor = stage.clientWidth + "x" + stage.clientHeight;
  }
  function sSet(pg, a) {
    pg.style.transform = "rotateY(" + a + "deg)";
    pg.style.setProperty("--shade", Math.sin(Math.abs(a) * Math.PI / 180).toFixed(3));
  }
  function sLayout() {
    var n = sPages.length;
    sPages.forEach(function (pg, i) {
      sSet(pg, i < sIdx ? -180 : 0);
      pg.style.zIndex = i < sIdx ? i : n - i;
      pg.style.visibility = (i < sIdx || i > sIdx + 1) ? "hidden" : "visible"; /* only the page and the one under it */
    });
    var last = n - 1;
    prevBtn.disabled = sIdx <= 0; nextBtn.disabled = sIdx >= last;
    countEl.textContent = sIdx === 0 ? "Cover" : (sIdx >= last ? "The end" : "Page " + sIdx);
    tiltEl.classList.remove("is-spread");
  }
  var sEase = function (t) { return -(Math.cos(Math.PI * t) - 1) / 2; };
  function sAnimate(i, a0, a1, dur, done) {
    sBusy = true;
    var pg = sPages[i]; pg.style.zIndex = sPages.length + 2; pg.style.visibility = "visible";
    var under = a1 === 0 ? i + 1 : i + 1; if (sPages[under]) sPages[under].style.visibility = "visible";
    var st = null; if (reduce) dur = 1;
    function step(ts) {
      if (st === null) st = ts;
      var k = Math.min(1, (ts - st) / dur);
      sSet(pg, a0 + (a1 - a0) * sEase(k));
      if (k < 1) requestAnimationFrame(step); else { sBusy = false; done(); }
    }
    requestAnimationFrame(step);
  }
  function sNext() { if (sBusy || sIdx >= sPages.length - 1) return; var i = sIdx; sAnimate(i, 0, -180, 950, function () { sIdx = i + 1; sLayout(); }); }
  function sPrev() { if (sBusy || sIdx <= 0) return; var i = sIdx - 1; sAnimate(i, -180, 0, 950, function () { sIdx = i; sLayout(); }); }
  /* finger drag: left turns forward, right brings the previous page back */
  var sd = null;
  stage.addEventListener("pointerdown", function (e) {
    if (mode !== "single" || sBusy || e.target.closest("a,button")) return;
    sd = { x: e.clientX, y: e.clientY, moved: false, i: -1, dir: 0, a: 0 };
  });
  stage.addEventListener("pointermove", function (e) {
    if (!sd) return;
    var dx = e.clientX - sd.x, dy = e.clientY - sd.y;
    if (!sd.moved) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
      sd.moved = true; sd.dir = dx < 0 ? 1 : -1;
      sd.i = sd.dir > 0 ? sIdx : sIdx - 1;
      if (sd.i < 0 || sd.i >= sPages.length - (sd.dir > 0 ? 1 : 0)) { sd = null; return; }
      sPages[sd.i].style.zIndex = sPages.length + 2; sPages[sd.i].style.visibility = "visible";
      if (sPages[sd.i + 1]) sPages[sd.i + 1].style.visibility = "visible";
    }
    var k = Math.max(0, Math.min(1, Math.abs(dx) / (sW * 0.9)));
    sd.a = sd.dir > 0 ? -180 * k : -180 + 180 * k;
    sSet(sPages[sd.i], sd.a);
  });
  function sEnd() {
    if (!sd) return; var d = sd; sd = null;
    if (!d.moved) return;
    if (d.dir > 0) {
      if (d.a < -50) sAnimate(d.i, d.a, -180, 450, function () { sIdx = d.i + 1; sLayout(); });
      else sAnimate(d.i, d.a, 0, 350, sLayout);
    } else {
      if (d.a > -130) sAnimate(d.i, d.a, 0, 450, function () { sIdx = d.i; sLayout(); });
      else sAnimate(d.i, d.a, -180, 350, sLayout);
    }
  }
  stage.addEventListener("pointerup", sEnd);
  stage.addEventListener("pointercancel", sEnd);

  function centreBook(i) {
    if (!flip || !isSpread) { holder.style.transform = ""; return; }
    var last = flip.getPageCount() - 1;
    holder.style.transform = "translateX(" + (i === 0 ? -halfW : (i >= last ? halfW : 0)) + "px)";
  }
  function updateControls(i) {
    var last = flip.getPageCount() - 1;
    prevBtn.disabled = i <= 0;
    nextBtn.disabled = i >= last;
    if (i === 0) countEl.textContent = "Cover";
    else if (i >= last) countEl.textContent = "The end";
    else if (isSpread) countEl.textContent = "Pages " + i + " to " + Math.min(i + 1, last - 1);
    else countEl.textContent = "Page " + i;
    tiltEl.classList.toggle("is-spread", isSpread && i > 0 && i < last);
  }
  function turn(dir) {
    if (mode === "single") { if (dir > 0) sNext(); else sPrev(); return; }
    if (!flip || flip.getState() !== "read") return;
    if (dir > 0) flip.flipNext(); else flip.flipPrev();
  }
  function buildAlbum() {
    if (typeof St === "undefined" || !St.PageFlip) { countEl.textContent = "The album could not load. Please refresh."; return; }
    /* destroy() removes the book element, so always build into a fresh element */
    if (flip) { try { flip.destroy(); } catch (e) { /* ignore */ } flip = null; }
    tiltEl.querySelectorAll(".book").forEach(function (n) { n.remove(); });
    holder = document.createElement("div");
    holder.className = "book";
    holder.innerHTML = template;
    tiltEl.appendChild(holder);

    var availW = stage.clientWidth, availH = stage.clientHeight;
    isSpread = availW >= 720 && !coarse;   /* touch screens always get the swipe-friendly single-page album */
    if (!isSpread) { buildSingle(availW, availH); return; }
    mode = "spread";
    var ratio = isSpread ? 1.24 : 1.42, cols = isSpread ? 2 : 1;
    availH -= isSpread ? 40 : 10; availW -= isSpread ? 60 : 0;
    var pageH = availH, pageW = pageH / ratio;
    if (pageW * cols > availW) { pageW = availW / cols; pageH = pageW * ratio; }
    pageW = Math.floor(pageW); pageH = Math.floor(pageH);
    halfW = pageW / 2;
    stage.style.setProperty("--pw", pageW + "px");
    holder.style.width = tiltEl.style.width = (pageW * cols) + "px";
    holder.style.height = tiltEl.style.height = pageH + "px";

    flip = new St.PageFlip(holder, {
      width: pageW, height: pageH, size: "fixed",
      showCover: true, usePortrait: !isSpread,
      drawShadow: true, maxShadowOpacity: 0.45, flippingTime: 900,
      useMouseEvents: !coarse, showPageCorners: false, disableFlipByClick: true,
      mobileScrollSupport: false, swipeDistance: 30, startZIndex: 0
    });
    flip.loadFromHTML(holder.querySelectorAll(".page"));
    flip.on("flip", function (e) { centreBook(e.data); updateControls(e.data); });
    centreBook(0); updateControls(0);
    builtFor = stage.clientWidth + "x" + stage.clientHeight;
  }

  function openViewer() {
    lastFocus = document.activeElement;
    viewer.hidden = false;
    document.body.classList.add("no-scroll");
    var dims = stage.clientWidth + "x" + stage.clientHeight;
    if ((!flip && mode !== "single") || dims !== builtFor) buildAlbum();
    else if (mode === "single") { sIdx = 0; sLayout(); }
    else { flip.turnToPage(0); centreBook(0); updateControls(0); }
    requestAnimationFrame(function () { requestAnimationFrame(function () { viewer.classList.add("is-open"); }); });
    closeBtn.focus();
  }
  function closeViewer() {
    viewer.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
    setTimeout(function () { viewer.hidden = true; }, 400);
    if (lastFocus) lastFocus.focus();
  }
  openBtn.addEventListener("click", openViewer);
  closeBtn.addEventListener("click", closeViewer);
  viewer.querySelector(".viewer__bg").addEventListener("click", closeViewer);
  viewer.addEventListener("click", function (e) { if (e.target.closest(".leaf--end a")) closeViewer(); });
  prevBtn.addEventListener("click", function () { turn(-1); });
  nextBtn.addEventListener("click", function () { turn(1); });
  document.addEventListener("keydown", function (e) {
    if (viewer.hidden) return;
    if (e.key === "Escape") closeViewer();
    else if (e.key === "ArrowRight") turn(1);
    else if (e.key === "ArrowLeft") turn(-1);
    else if (e.key === "Tab") {
      var f = [closeBtn, prevBtn, nextBtn].filter(function (b) { return !b.disabled; });
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  var lastW = window.innerWidth, rt;
  window.addEventListener("resize", function () {
    if (viewer.hidden || Math.abs(window.innerWidth - lastW) < 40) return;
    lastW = window.innerWidth;
    clearTimeout(rt); rt = setTimeout(buildAlbum, 250);
  });

  /* photos tilt toward the cursor, with a soft glare */
  if (!reduce && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    document.querySelectorAll("[data-tilt]").forEach(function (el) {
      var img = el.querySelector("img");
      el.addEventListener("mousemove", function (e) {
        var r = el.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        el.style.transform = "perspective(1000px) rotateY(" + ((x - .5) * 8).toFixed(2) + "deg) rotateX(" + ((.5 - y) * 8).toFixed(2) + "deg)";
        el.style.setProperty("--gx", (x * 100).toFixed(1) + "%");
        el.style.setProperty("--gy", (y * 100).toFixed(1) + "%");
        if (img) { img.style.setProperty("--px", ((.5 - x) * 18).toFixed(1) + "px"); img.style.setProperty("--py", ((.5 - y) * 18).toFixed(1) + "px"); }
      });
      el.addEventListener("mouseleave", function () {
        el.style.transform = "";
        if (img) { img.style.removeProperty("--px"); img.style.removeProperty("--py"); }
      });
    });
  }

  /* sweet box: hover, focus or tap to open a sweet */
  var boxItems = document.querySelectorAll(".box__item");
  function openBox(item) { boxItems.forEach(function (b) { b.classList.toggle("is-open", b === item); }); }
  boxItems.forEach(function (item) {
    item.addEventListener("mouseenter", function () { openBox(item); });
    item.addEventListener("focus", function () { openBox(item); });
    item.addEventListener("click", function () { openBox(item); });
  });

  var yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
})();
