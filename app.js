/* بابا وماما — Xtream client, everything on the device */
(function () {
  "use strict";

  var SKEY = "bm.server.v1";
  var LKEY = "bm.lib.v1";
  var PKEY = "bm.progress.v1";

  var HOSTS = ["http://xtvip.net", "http://cafott.com", "http://vipxtv.net", "http://mobotx.org"];

  var $ = function (id) { return document.getElementById(id); };

  var state = {
    server: null,
    lib: null,
    tab: "series",
    series: null,
    queue: [],
    index: -1,
    hls: null,
    nextTimer: null,
    probed: false
  };

  /* ---------------- storage ---------------- */

  function read(k) {
    try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; }
  }
  function write(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
  }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) {} }

  /* ---------------- panel api ---------------- */

  function cleanBase(b) {
    b = (b || "").trim();
    if (!b) return "";
    if (!/^https?:\/\//i.test(b)) b = "http://" + b;
    return b.replace(/\/+$/, "");
  }

  function apiUrl(s, action, extra) {
    var u = s.base + "/player_api.php?username=" + encodeURIComponent(s.user) +
            "&password=" + encodeURIComponent(s.pass);
    if (action) u += "&action=" + encodeURIComponent(action);
    if (extra) u += "&" + extra;
    return u;
  }

  function getJSON(url, ms) {
    var ctl = ("AbortController" in window) ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 25000);
    return fetch(url, ctl ? { signal: ctl.signal, cache: "no-store" } : { cache: "no-store" })
      .then(function (r) {
        clearTimeout(timer);
        if (!r.ok) {
          var e = new Error("http " + r.status);
          e.status = r.status;
          throw e;
        }
        return r.json();
      })
      .catch(function (e) {
        clearTimeout(timer);
        throw e;
      });
  }

  /* ---------------- setup ---------------- */

  function mixedBlocked(base) {
    return location.protocol === "https:" && /^http:/i.test(base);
  }

  function renderHosts() {
    var box = $("hosts");
    box.innerHTML = "";
    HOSTS.forEach(function (h) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "host";
      b.textContent = h.replace(/^https?:\/\//, "");
      b.addEventListener("click", function () {
        $("fBase").value = h;
        [].forEach.call(box.children, function (c) { c.classList.toggle("is-on", c === b); });
      });
      box.appendChild(b);
    });
  }

  function showSetup(prefill) {
    show("setup");
    var s = prefill || state.server || {};
    $("fBase").value = s.base || "";
    $("fUser").value = s.user || "";
    $("fPass").value = s.pass || "";
    $("setupMsg").hidden = true;
    $("saveBtn").hidden = true;
    $("clearBtn").hidden = !state.server;
    $("testBtn").disabled = false;
    [].forEach.call($("hosts").children, function (c) {
      c.classList.toggle("is-on", c.textContent === (s.base || "").replace(/^https?:\/\//, ""));
    });
  }

  function msg(kind, text) {
    var m = $("setupMsg");
    m.className = "msg " + kind;
    m.textContent = text;
    m.hidden = false;
  }

  function testConnection() {
    var base = cleanBase($("fBase").value);
    var user = $("fUser").value.trim();
    var pass = $("fPass").value;

    if (!base) return msg("bad", "اكتب عنوان السيرفر الأول.");
    if (!user || !pass) return msg("bad", "اليوزر والباسورد لازم يكونوا مكتوبين.");

    if (mixedBlocked(base)) {
      return msg("bad",
        "الصفحة دي شغالة على HTTPS وسيرفرك شغال على HTTP، والمتصفح مش بيسمح للصفحة الآمنة إنها تكلم سيرفر غير آمن. " +
        "ده مش عيب في البيانات ولا في السيرفر، ده قفل من المتصفح نفسه. قول ليّاسين وهو يظبطها.");
    }

    $("testBtn").disabled = true;
    msg("wait", "بيجرّب يتصل…");

    getJSON(apiUrl({ base: base, user: user, pass: pass }), 20000)
      .then(function (j) {
        var ui = (j && j.user_info) || {};
        if (ui.auth === 0 || ui.auth === "0") {
          msg("bad", "السيرفر رد إن اليوزر أو الباسورد مش مظبوطين.");
          $("testBtn").disabled = false;
          return;
        }
        var when = "";
        if (ui.exp_date) {
          var d = new Date(Number(ui.exp_date) * 1000);
          if (!isNaN(d.getTime())) when = "، الاشتراك لحد " + d.toLocaleDateString("ar-EG");
        }
        msg("ok", "تمام، السيرفر قبل البيانات" + when + ".");
        state.probed = true;
        state.server = { base: base, user: user, pass: pass };
        $("saveBtn").hidden = false;
        $("testBtn").disabled = false;
      })
      .catch(function (e) {
        $("testBtn").disabled = false;
        if (e.status === 401) {
          msg("bad", "السيرفر رفض اليوزر والباسورد (401). لو متأكد إنهم صح، يبقى السيرفر قافل الخط على شبكة معينة.");
        } else if (e.status === 404) {
          msg("bad", "مفيش لاين بالبيانات دي على السيرفر (404). راجع اليوزر والباسورد أو العنوان.");
        } else if (e.name === "AbortError") {
          msg("bad", "السيرفر مش بيرد. اتأكد من النت أو من العنوان.");
        } else if (/http \d+/.test(e.message || "")) {
          msg("bad", "السيرفر رد بخطأ: " + e.message + ".");
        } else {
          msg("bad", "مش قادر أوصل للسيرفر من هنا. يا العنوان غلط، يا إما المتصفح منع الاتصال.");
        }
      });
  }

  function saveServer() {
    var base = cleanBase($("fBase").value);
    var user = $("fUser").value.trim();
    var pass = $("fPass").value;
    state.server = { base: base, user: user, pass: pass };
    write(SKEY, state.server);
    drop(LKEY);
    state.lib = null;
    openHome(true);
  }

  /* ---------------- library ---------------- */

  function packList(arr, kind) {
    var out = [];
    (arr || []).forEach(function (x) {
      if (!x) return;
      if (kind === "movies") {
        out.push([String(x.stream_id || ""), x.name || "", x.stream_icon || "", (x.container_extension || "mp4"), x.year || ""]);
      } else if (kind === "live") {
        out.push([String(x.stream_id || ""), x.name || "", x.stream_icon || ""]);
      } else {
        out.push([String(x.series_id || ""), x.name || "", x.cover || x.stream_icon || ""]);
      }
    });
    return out.filter(function (r) { return r[0]; });
  }

  function loadLibrary(force) {
    var s = state.server;
    if (!s) return;

    if (!force) {
      var c = read(LKEY);
      if (c && c.t && c.base === s.base && (Date.now() - c.t) < 12 * 3600 * 1000) {
        state.lib = c;
        renderTab();
        renderResume();
        $("loading").hidden = true;
        return;
      }
    }

    $("loading").hidden = false;
    $("loading").textContent = "بيتم تحميل القائمة…";

    Promise.all([
      getJSON(apiUrl(s, "get_series")).catch(function () { return []; }),
      getJSON(apiUrl(s, "get_vod_streams")).catch(function () { return []; }),
      getJSON(apiUrl(s, "get_live_streams")).catch(function () { return []; })
    ]).then(function (res) {
      var lib = {
        t: Date.now(),
        base: s.base,
        series: packList(res[0], "series"),
        movies: packList(res[1], "movies"),
        live: packList(res[2], "live")
      };
      state.lib = lib;
      if (!write(LKEY, lib)) {
        // too big to cache: keep in memory only
      }
      $("loading").hidden = true;
      renderTab();
      renderResume();
      var n = lib.series.length + lib.movies.length + lib.live.length;
      $("foot").textContent = n ? "" : "السيرفر رد بس مفيش محتوى.";
      if (!n) {
        $("loading").hidden = false;
        $("loading").textContent = "السيرفر مردش بأي محتوى. جرّب تحديث من الإعدادات.";
      }
    }).catch(function () {
      $("loading").hidden = false;
      $("loading").textContent = "مش قادر أحمّل القائمة من السيرفر. بص على النت وجرّب تاني.";
    });
  }

  function posterUrl(icon) {
    if (!icon) return "";
    if (/^https?:/i.test(icon)) return icon;
    if (icon.charAt(0) === "/") return state.server.base + icon;
    return state.server.base + "/" + icon;
  }

  /* ---------------- home ---------------- */

  function items() {
    if (!state.lib) return [];
    var list = state.lib[state.tab] || [];
    var q = ($("q").value || "").trim().toLowerCase();
    if (!q) return list;
    return list.filter(function (it) { return (it[1] || "").toLowerCase().indexOf(q) !== -1; });
  }

  function renderTab() {
    var grid = $("grid");
    var list = items();
    grid.innerHTML = "";
    grid.className = "grid" + (state.tab === "live" ? " live" : "");
    $("empty").hidden = list.length > 0 || !state.lib;

    var frag = document.createDocumentFragment();
    list.forEach(function (it) {
      var card = document.createElement("button");
      card.type = "button";
      card.className = "card";

      var art = document.createElement("div");
      art.className = "art";
      var ph = document.createElement("div");
      ph.className = "ph";
      ph.textContent = (it[1] || "?").trim().charAt(0);
      art.appendChild(ph);
      var icon = posterUrl(it[2]);
      if (icon) {
        var img = document.createElement("img");
        img.loading = "lazy";
        img.alt = "";
        img.src = icon;
        img.onerror = function () { img.remove(); };
        art.appendChild(img);
      }

      var nm = document.createElement("span");
      nm.className = "nm";
      nm.textContent = it[1] || "";

      card.appendChild(art);
      card.appendChild(nm);
      if (state.tab === "movies" && it[4]) {
        var y = document.createElement("span");
        y.className = "sub";
        y.textContent = it[4];
        card.appendChild(y);
      }

      card.addEventListener("click", function () {
        if (state.tab === "series") openSeries(it);
        else play([{ title: it[1], url: streamUrl(it) }], 0, null);
      });

      frag.appendChild(card);
    });
    grid.appendChild(frag);
  }

  function streamUrl(it) {
    var s = state.server;
    var cred = encodeURIComponent(s.user) + "/" + encodeURIComponent(s.pass);
    if (state.tab === "live") return s.base + "/live/" + cred + "/" + it[0] + ".m3u8";
    if (state.tab === "movies") return s.base + "/movie/" + cred + "/" + it[0] + "." + (it[3] || "mp4");
    return "";
  }

  function renderResume() {
    var box = $("resume");
    var s = read(PKEY);
    if (!s || !s.title) { box.hidden = true; return; }
    box.hidden = false;
    $("resumeTitle").textContent = s.title;
    box.onclick = function () {
      if (s.seriesId) {
        var it = (state.lib.series || []).filter(function (x) { return x[0] === s.seriesId; })[0];
        if (it) { openSeries(it, s.epIndex || 0); return; }
      }
      if (s.url) play([{ title: s.title, url: s.url }], 0, null);
    };
  }

  /* ---------------- series ---------------- */

  function openSeries(item, startAt) {
    if (startAt === undefined) startAt = null;
    show("series");
    state.series = { id: item[0], name: item[1] };
    $("seriesTitle").textContent = item[1] || "";
    $("seriesPlot").textContent = "";
    $("eps").innerHTML = "";
    var poster = $("seriesPoster");
    if (item[2]) poster.src = posterUrl(item[2]); else poster.removeAttribute("src");

    $("epsLoading").hidden = false;
    var s = state.server;
    getJSON(apiUrl(s, "get_series_info", "series_id=" + encodeURIComponent(item[0])))
      .then(function (d) {
        $("epsLoading").hidden = true;
        if (d && d.info && d.info.plot) $("seriesPlot").textContent = d.info.plot;

        var cred = encodeURIComponent(s.user) + "/" + encodeURIComponent(s.pass);
        var eps = [];
        var seasons = (d && d.episodes) || {};
        Object.keys(seasons).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (k) {
          (seasons[k] || []).forEach(function (ep, i) {
            var n = Number(ep.episode_num || (eps.length + 1));
            var ext = (ep.container_extension || "mp4").replace(/^\./, "");
            eps.push({
              n: n,
              title: (ep.title || "").trim() || ("الحلقة " + n),
              url: s.base + "/series/" + cred + "/" + ep.id + "." + ext
            });
          });
        });
        state.queue = eps;
        var wrap = $("eps");
        wrap.innerHTML = "";
        eps.forEach(function (ep, i) {
          var row = document.createElement("button");
          row.type = "button";
          row.className = "ep";
          var num = document.createElement("span");
          num.className = "n"; num.textContent = String(ep.n);
          var t = document.createElement("span");
          t.className = "t"; t.textContent = ep.title;
          var pl = document.createElement("span");
          pl.className = "play"; pl.textContent = "▶";
          row.appendChild(num); row.appendChild(t); row.appendChild(pl);
          row.addEventListener("click", function () { play(eps, i, state.series); });
          wrap.appendChild(row);
        });
        if (!eps.length) {
          $("epsLoading").hidden = false;
          $("epsLoading").textContent = "مفيش حلقات ظاهرة للمسلسل ده.";
        }
        if (startAt != null) play(eps, startAt, state.series);
      })
      .catch(function () {
        $("epsLoading").hidden = false;
        $("epsLoading").textContent = "مش قادر أجيب حلقات المسلسل.";
      });
  }

  /* ---------------- player ---------------- */

  function play(queue, i, series) {
    if (!queue || !queue.length || i < 0 || i >= queue.length) return;
    state.queue = queue;
    state.index = i;
    state.series = series || null;
    var ep = queue[i];

    show("player");
    $("pTitle").textContent = ep.title || "";
    $("pErr").hidden = true;
    $("pNext").hidden = true;
    clearInterval(state.nextTimer);
    updateNav();

    var v = $("video");
    stopPlayback();
    $("pSpin").hidden = false;

    var src = ep.url;
    if (!src) { fail("مفيش رابط للحلقة دي."); return; }

    var isHls = /\.m3u8(\?|$)/i.test(src);
    var nativeHls = v.canPlayType("application/vnd.apple.mpegurl");

    if (isHls && !nativeHls && window.Hls && window.Hls.isSupported()) {
      state.hls = new window.Hls({ maxBufferLength: 30 });
      state.hls.loadSource(src);
      state.hls.attachMedia(v);
      state.hls.on(window.Hls.Events.MANIFEST_PARSED, tryPlay);
      state.hls.on(window.Hls.Events.ERROR, function (_, d) {
        if (d && d.fatal) fail("الرابط مش راضي يشتغل.");
      });
    } else {
      v.src = src;
      v.addEventListener("loadedmetadata", tryPlay, { once: true });
      tryPlay();
    }
    saveProgress(ep);
  }

  function tryPlay() {
    var v = $("video");
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
    $("pSpin").hidden = true;
  }

  function stopPlayback() {
    var v = $("video");
    try { v.pause(); } catch (e) {}
    if (state.hls) { try { state.hls.destroy(); } catch (e) {} state.hls = null; }
    v.removeAttribute("src");
    try { v.load(); } catch (e) {}
    $("pSpin").hidden = true;
  }

  function fail(text) {
    stopPlayback();
    $("pErrT").textContent = "الحلقة مش راضية تشتغل";
    $("pErrS").textContent = text || "";
    $("pErr").hidden = false;
  }

  function updateNav() {
    $("pPrev").disabled = state.index <= 0;
    $("pNextBtn").disabled = state.index >= state.queue.length - 1;
  }

  function saveProgress(ep) {
    write(PKEY, {
      seriesId: state.series ? state.series.id : null,
      epIndex: state.index,
      title: (state.series ? state.series.name + " · " : "") + (ep.title || ""),
      url: ep.url || "",
      at: Date.now()
    });
  }

  function askNext() {
    if (state.index >= state.queue.length - 1) return;
    var nxt = state.queue[state.index + 1];
    $("pNextName").textContent = nxt.title || "";
    $("pNext").hidden = false;
    var left = 7;
    var go = $("pNextGo");
    go.textContent = "شغّلها (" + left + ")";
    clearInterval(state.nextTimer);
    state.nextTimer = setInterval(function () {
      left -= 1;
      if (left <= 0) {
        clearInterval(state.nextTimer);
        $("pNext").hidden = true;
        play(state.queue, state.index + 1, state.series);
      } else {
        go.textContent = "شغّلها (" + left + ")";
      }
    }, 1000);
  }

  /* ---------------- views ---------------- */

  function show(name) {
    ["setup", "home", "series", "player"].forEach(function (v) {
      $("view-" + v).hidden = (v !== name);
    });
    window.scrollTo(0, 0);
  }

  function openHome(reload) {
    show("home");
    if (!state.server) { showSetup(); return; }
    $("loading").hidden = false;
    renderResume();
    loadLibrary(reload);
  }

  /* ---------------- events ---------------- */

  function bind() {
    $("testBtn").addEventListener("click", testConnection);
    $("saveBtn").addEventListener("click", saveServer);
    $("clearBtn").addEventListener("click", function () {
      drop(SKEY); drop(LKEY); drop(PKEY);
      state.server = null; state.lib = null;
      showSetup({});
      $("clearBtn").hidden = true;
    });
    $("gear").addEventListener("click", function () { showSetup(); });

    $("tabs").addEventListener("click", function (e) {
      var b = e.target.closest(".tab");
      if (!b) return;
      [].forEach.call(this.querySelectorAll(".tab"), function (t) {
        t.classList.toggle("is-on", t === b);
      });
      state.tab = b.dataset.tab;
      renderTab();
    });

    var qt;
    $("q").addEventListener("input", function () {
      clearTimeout(qt);
      qt = setTimeout(renderTab, 120);
    });

    $("seriesBack").addEventListener("click", function () { openHome(false); });

    $("pBack").addEventListener("click", function () {
      stopPlayback();
      clearInterval(state.nextTimer);
      $("pNext").hidden = true;
      if (state.series) show("series"); else openHome(false);
    });

    $("pRetry").addEventListener("click", function () { play(state.queue, state.index, state.series); });
    $("pPrev").addEventListener("click", function () { if (state.index > 0) play(state.queue, state.index - 1, state.series); });
    $("pNextBtn").addEventListener("click", function () {
      if (state.index < state.queue.length - 1) play(state.queue, state.index + 1, state.series);
    });
    $("pNextGo").addEventListener("click", function () {
      clearInterval(state.nextTimer);
      $("pNext").hidden = true;
      play(state.queue, state.index + 1, state.series);
    });
    $("pNextStay").addEventListener("click", function () {
      clearInterval(state.nextTimer);
      $("pNext").hidden = true;
    });

    $("pFull").addEventListener("click", function () {
      var v = $("video");
      if (v.webkitEnterFullscreen) { v.webkitEnterFullscreen(); return; }
      var st = $("pStage");
      if (st.requestFullscreen) st.requestFullscreen().catch(function () {});
      else if (v.requestFullscreen) v.requestFullscreen().catch(function () {});
    });

    var v = $("video");
    v.addEventListener("waiting", function () { $("pSpin").hidden = false; });
    v.addEventListener("playing", function () { $("pSpin").hidden = true; $("pErr").hidden = true; });
    v.addEventListener("ended", askNext);
    v.addEventListener("error", function () {
      if (v.getAttribute("src") || state.hls) fail("الرابط مش راضي يشتغل.");
    });

    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js").catch(function () {});
      });
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    bind();
    renderHosts();
    state.server = read(SKEY);
    if (state.server) openHome(false); else showSetup({});
  });
})();
