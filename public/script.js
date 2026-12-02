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
  var originalPages = bookEl.innerHTML;
  var tiltEl = document.getElementById("album-tilt");
  var coarse = window.matchMedia("(pointer: coarse)").matches; /* phones/tablets: our own swipe handling */
  var flip = null, isSpread = true, halfW = 0, lastFocus = null;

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

  function centreBook(i) {
    if (!flip || !isSpread) { bookEl.style.transform = ""; return; }
    var last = flip.getPageCount() - 1;
    var x = i === 0 ? -halfW : (i >= last ? halfW : 0);
    bookEl.style.transform = "translateX(" + x + "px)";
  }
  function updateControls(i) {
    var last = flip.getPageCount() - 1;
    prevBtn.disabled = i <= 0;
    nextBtn.disabled = i >= last;
    if (i === 0) countEl.textContent = "Cover";
    else if (i >= last) countEl.textContent = "The end";
    else if (isSpread) countEl.textContent = "Pages " + i + " to " + Math.min(i + 1, last - 1);
    else countEl.textContent = "Page " + i;
  }
  function turn(dir) {
    if (!flip || flip.getState() !== "read") return;
    if (dir > 0) flip.flipNext(); else flip.flipPrev();
  }

  function setSpread(i) {
    var last = flip.getPageCount() - 1;
    tiltEl.classList.toggle("is-spread", isSpread && i > 0 && i < last);
  }
  function buildAlbum() {
    if (typeof St === "undefined" || !St.PageFlip) { countEl.textContent = "The album could not load. Please refresh."; return; }
    try { if (flip) flip.destroy(); } catch (e) { /* already gone */ }
    bookEl.innerHTML = originalPages;
    bookEl.style.transform = "";
    var availW = stage.clientWidth, availH = stage.clientHeight;
    isSpread = availW >= 720;
    var ratio = isSpread ? 1.24 : 1.42, cols = isSpread ? 2 : 1;
    availH -= isSpread ? 40 : 10; availW -= isSpread ? 60 : 0;
    var pageH = availH, pageW = pageH / ratio;
    if (pageW * cols > availW) { pageW = availW / cols; pageH = pageW * ratio; }
    pageW = Math.floor(pageW); pageH = Math.floor(pageH);
    halfW = pageW / 2;
    stage.style.setProperty("--pw", pageW + "px");
    bookEl.style.width = (pageW * cols) + "px";
    bookEl.style.height = pageH + "px";
    tiltEl.style.width = (pageW * cols) + "px";
    tiltEl.style.height = pageH + "px";
    flip = new St.PageFlip(bookEl, {
      width: pageW, height: pageH, size: "fixed",
      showCover: true, usePortrait: !isSpread,
      drawShadow: true, maxShadowOpacity: 0.55, flippingTime: 1000,
      useMouseEvents: !coarse, showPageCorners: false, disableFlipByClick: true,
      mobileScrollSupport: false, swipeDistance: 30, startZIndex: 0
    });
    flip.loadFromHTML(bookEl.querySelectorAll(".page"));
    flip.on("flip", function (e) { centreBook(e.data); updateControls(e.data); setSpread(e.data); });
    flip.on("changeState", function (e) { tiltEl.classList.toggle("is-turning", e.data !== "read"); });
    centreBook(0); updateControls(0); setSpread(0);
  }

  /* touch: a clear sideways swipe turns the page */
  var tsx = 0, tsy = 0, tIdx = 0;
  stage.addEventListener("touchstart", function (e) {
    tsx = e.touches[0].clientX; tsy = e.touches[0].clientY; tIdx = flip ? flip.getCurrentPageIndex() : 0;
  }, { passive: true, capture: true });
  stage.addEventListener("touchend", function (e) {
    var dx = e.changedTouches[0].clientX - tsx, dy = e.changedTouches[0].clientY - tsy;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
    setTimeout(function () {
      if (flip && flip.getState() === "read" && flip.getCurrentPageIndex() === tIdx) turn(dx < 0 ? 1 : -1);
    }, 120);
  }, { passive: true, capture: true });

  function openViewer() {
    lastFocus = document.activeElement;
    viewer.hidden = false;
    document.body.classList.add("no-scroll");
    requestAnimationFrame(function () {
      buildAlbum();
      viewer.classList.add("is-open");
      closeBtn.focus();
      setTimeout(function () { if (flip && flip.getCurrentPageIndex() === 0) turn(1); }, 900);
    });
  }
  function closeViewer() {
    viewer.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
    setTimeout(function () {
      viewer.hidden = true;
      try { if (flip) flip.destroy(); } catch (e) { /* ignore */ }
      flip = null; bookEl.innerHTML = originalPages;
    }, 450);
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
  var lastW = window.innerWidth, t;
  window.addEventListener("resize", function () {
    if (viewer.hidden || Math.abs(window.innerWidth - lastW) < 40) return;
    lastW = window.innerWidth;
    clearTimeout(t); t = setTimeout(buildAlbum, 250);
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
