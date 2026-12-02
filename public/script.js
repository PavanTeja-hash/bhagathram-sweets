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

  /* ---- our own 3D flip book: opaque pages, shadows tied to the page, nothing moves unless you move it ---- */
  var srcPages = Array.prototype.slice.call(bookEl.querySelectorAll(":scope > .page"));
  var pageHTML = srcPages.map(function (pg) { return { cls: pg.className, html: pg.innerHTML }; });
  var nLeaves = Math.ceil(pageHTML.length / 2);
  var leaves = [], turned = 0, pageW = 0, pageH = 0, single = false, view = 0, busy = false, built = false;

  function face(p, side) {
    var f = document.createElement("div");
    var data = pageHTML[p] || { cls: "page", html: "" };
    f.className = data.cls + " fb__face fb__" + side;
    f.innerHTML = data.html + '<span class="fb__shade" aria-hidden="true"></span>';
    return f;
  }
  function buildBook() {
    bookEl.innerHTML = "";
    var fb = document.createElement("div");
    fb.className = "fb";
    leaves = [];
    for (var i = 0; i < nLeaves; i++) {
      var leaf = document.createElement("div");
      leaf.className = "fb__leaf";
      leaf.appendChild(face(i * 2, "front"));
      leaf.appendChild(face(i * 2 + 1, "back"));
      fb.appendChild(leaf);
      leaves.push(leaf);
    }
    bookEl.appendChild(fb);
    built = true;
  }
  function size() {
    single = window.innerWidth < 720;
    var availW = stage.clientWidth - (single ? 0 : 60), availH = stage.clientHeight - (single ? 10 : 40);
    var ratio = single ? 1.42 : 1.24, cols = single ? 1 : 2;
    pageH = availH; pageW = pageH / ratio;
    if (pageW * cols > availW) { pageW = availW / cols; pageH = pageW * ratio; }
    pageW = Math.floor(pageW); pageH = Math.floor(pageH);
    stage.style.setProperty("--pw", pageW + "px");
    tiltEl.style.width = (single ? pageW : pageW * 2) + "px";
    tiltEl.style.height = pageH + "px";
    bookEl.style.width = (pageW * 2) + "px";
    bookEl.style.height = pageH + "px";
  }
  /* where the book sits horizontally: closed covers are centred, phones show one side at a time */
  function shiftFor(t, v) {
    if (single) return (v % 2 === 1) ? 0 : -pageW;
    if (t === 0) return -pageW / 2;
    if (t === nLeaves) return pageW / 2;
    return 0;
  }
  function setLeaf(i, angle) {
    var leaf = leaves[i];
    leaf.style.transform = "rotateY(" + angle + "deg)";
    var k = Math.sin(Math.abs(angle) * Math.PI / 180); /* 0 flat, 1 standing up */
    leaf.style.setProperty("--shade", k.toFixed(3));
    leaf.style.setProperty("--lift", (k * 30).toFixed(1) + "px");
  }
  function layout() {
    leaves.forEach(function (leaf, i) {
      var isTurned = i < turned;
      setLeaf(i, isTurned ? -180 : 0);
      leaf.style.zIndex = isTurned ? i + 1 : nLeaves - i;
      leaf.classList.toggle("is-turned", isTurned);
    });
    bookEl.style.transform = "translateX(" + shiftFor(turned, view) + "px)";
    tiltEl.classList.toggle("is-spread", !single && turned > 0 && turned < nLeaves);
    updateControls();
  }
  function updateControls() {
    var maxView = single ? pageHTML.length - 1 : nLeaves;
    var cur = single ? view : turned;
    prevBtn.disabled = cur <= 0 || busy;
    nextBtn.disabled = cur >= maxView || busy;
    if (cur === 0) countEl.textContent = "Cover";
    else if (cur >= maxView) countEl.textContent = "The end";
    else if (single) countEl.textContent = "Page " + view;
    else countEl.textContent = "Pages " + (turned * 2 - 1) + " to " + (turned * 2);
  }
  var ease = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  /* animate one leaf from angle a0 to a1; the shadow and the book's slide follow the same frame */
  function animateLeaf(i, a0, a1, dur, shift0, shift1, done) {
    busy = true; updateControls();
    var leaf = leaves[i];
    leaf.style.zIndex = nLeaves + 2;
    leaf.classList.add("is-moving");
    var start = null;
    if (reduce) dur = 1;
    function step(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / dur), e = ease(p);
      setLeaf(i, a0 + (a1 - a0) * e);
      bookEl.style.transform = "translateX(" + (shift0 + (shift1 - shift0) * e).toFixed(1) + "px)";
      if (p < 1) requestAnimationFrame(step);
      else { leaf.classList.remove("is-moving"); busy = false; done(); }
    }
    requestAnimationFrame(step);
  }
  function next() {
    if (busy) return;
    if (single) {
      if (view >= pageHTML.length - 1) return;
      if (view % 2 === 0) { /* right page showing: turn its leaf */
        var i = view / 2, s0 = shiftFor(turned, view);
        animateLeaf(i, 0, -180, 900, s0, 0, function () { turned = i + 1; view++; layout(); });
      } else { view++; slideTo(); }
      return;
    }
    if (turned >= nLeaves) return;
    var idx = turned;
    animateLeaf(idx, 0, -180, 1000, shiftFor(turned), shiftFor(turned + 1), function () { turned++; layout(); });
  }
  function prev() {
    if (busy) return;
    if (single) {
      if (view <= 0) return;
      if (view % 2 === 1) { var i = (view - 1) / 2; animateLeaf(i, -180, 0, 900, 0, -pageW, function () { turned = i; view--; layout(); }); }
      else { view--; slideTo(); }
      return;
    }
    if (turned <= 0) return;
    var idx = turned - 1;
    animateLeaf(idx, -180, 0, 1000, shiftFor(turned), shiftFor(turned - 1), function () { turned--; layout(); });
  }
  function slideTo() {
    busy = true; updateControls();
    bookEl.classList.add("is-sliding");
    bookEl.style.transform = "translateX(" + shiftFor(turned, view) + "px)";
    setTimeout(function () { bookEl.classList.remove("is-sliding"); busy = false; layout(); }, 520);
  }

  /* drag a page to turn it. A plain click or hover does nothing. */
  var drag = null;
  bookEl.addEventListener("pointerdown", function (e) {
    if (busy || e.button !== 0 || e.target.closest("a")) return;
    var r = tiltEl.getBoundingClientRect();
    var onRight = single ? (view % 2 === 0) : (e.clientX > r.left + r.width / 2 || turned === 0);
    if (turned === nLeaves && !single) onRight = false;
    var i = onRight ? turned : turned - 1;
    if (i < 0 || i >= nLeaves) return;
    if (single && !onRight && view % 2 === 0) return;
    drag = { i: i, x: e.clientX, right: onRight, moved: false, angle: onRight ? 0 : -180, shift0: shiftFor(turned, view) };
    bookEl.setPointerCapture(e.pointerId);
  });
  bookEl.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 8) return;
    if (!drag.moved) { drag.moved = true; leaves[drag.i].style.zIndex = nLeaves + 2; leaves[drag.i].classList.add("is-moving"); }
    var span = pageW * 1.6;
    var a = drag.right ? Math.max(-180, Math.min(0, dx / span * 180)) : Math.max(-180, Math.min(0, -180 + dx / span * 180));
    drag.angle = a;
    setLeaf(drag.i, a);
  });
  function endDrag() {
    if (!drag) return;
    var d = drag; drag = null;
    if (!d.moved) return;
    var a = d.angle, i = d.i;
    if (d.right) {
      if (a < -60) {
        var s1 = single ? 0 : shiftFor(turned + 1);
        animateLeaf(i, a, -180, 600, d.shift0, s1, function () { turned = i + 1; if (single) view++; layout(); });
      } else animateLeaf(i, a, 0, 450, d.shift0, d.shift0, function () { layout(); });
    } else {
      if (a > -120) {
        var s2 = single ? -pageW : shiftFor(turned - 1);
        animateLeaf(i, a, 0, 600, d.shift0, s2, function () { turned = i; if (single) view--; layout(); });
      } else animateLeaf(i, a, -180, 450, d.shift0, d.shift0, function () { layout(); });
    }
  }
  bookEl.addEventListener("pointerup", endDrag);
  bookEl.addEventListener("pointercancel", endDrag);

  function prepare() {
    size();
    if (!built) buildBook();
    layout();
  }
  function openViewer() {
    lastFocus = document.activeElement;
    viewer.hidden = false;
    document.body.classList.add("no-scroll");
    turned = 0; view = 0;
    prepare();
    requestAnimationFrame(function () { requestAnimationFrame(function () { viewer.classList.add("is-open"); }); });
    closeBtn.focus();
  }
  function closeViewer() {
    viewer.classList.remove("is-open");
    document.body.classList.remove("no-scroll");
    setTimeout(function () { viewer.hidden = true; }, 500);
    if (lastFocus) lastFocus.focus();
  }
  openBtn.addEventListener("click", openViewer);
  closeBtn.addEventListener("click", closeViewer);
  viewer.querySelector(".viewer__bg").addEventListener("click", closeViewer);
  viewer.addEventListener("click", function (e) { if (e.target.closest(".leaf--end a")) closeViewer(); });
  prevBtn.addEventListener("click", prev);
  nextBtn.addEventListener("click", next);
  document.addEventListener("keydown", function (e) {
    if (viewer.hidden) return;
    if (e.key === "Escape") closeViewer();
    else if (e.key === "ArrowRight") next();
    else if (e.key === "ArrowLeft") prev();
    else if (e.key === "Tab") {
      var f = [closeBtn, prevBtn, nextBtn].filter(function (b) { return !b.disabled; });
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  var rt;
  window.addEventListener("resize", function () {
    if (viewer.hidden) return;
    clearTimeout(rt);
    rt = setTimeout(function () {
      var wasSingle = single; size();
      if (wasSingle !== single) { view = single ? turned * 2 - (turned > 0 ? 1 : 0) : view; }
      layout();
    }, 200);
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
