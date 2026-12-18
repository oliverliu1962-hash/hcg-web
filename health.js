"use strict";
/* HCG Web: Device health check — guided hardware tests that a web page is allowed to do.
   Everything runs on the phone itself: no sound, picture or position is uploaded or kept.
   A web page cannot read battery wear, temperature, storage or buttons; those are a guided checklist.
   Uses t(), raw(), esc(), $() from app.js. */

const H = {status: {}, note: {}, streams: []};
const HT = ["info", "loop", "mic", "spk", "cam", "touch", "screen", "motion", "gps", "vib", "batt"];
const ICON = {pass: "✅", warn: "⚠️", fail: "❌", na: "➖", info: "ℹ️"};
const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(navigator.userAgent);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function hSet(id, st, note) {
  H.status[id] = st; H.note[id] = note || "";
  const el = $("hs_" + id);
  if (el) el.innerHTML = `<span class="hst ${st}">${ICON[st]} ${t("hs_" + st)}</span>${note ? ` <span class="muted">${note}</span>` : ""}`;
  drawHealthSummary();
}
function stopStreams() {
  H.streams.forEach(s => s.getTracks().forEach(tr => tr.stop()));
  H.streams = [];
}
function answerRow(id, okNote, badNote) {
  return `<div class="row ans" data-h="${id}"><button class="btn ghost" data-a="pass" data-n="${esc(okNote || "")}">${t("h_works")}</button>
    <button class="btn ghost" data-a="fail" data-n="${esc(badNote || "")}">${t("h_problem")}</button></div>`;
}
function errText(e) {
  const n = e && e.name;
  if (n === "NotAllowedError" || n === "SecurityError" || n === "PERMISSION_DENIED") return t("h_denied");
  if (n === "NotFoundError" || n === "OverconstrainedError") return t("h_nodevice");
  return t("h_error", {e: (e && (e.message || e.name)) || String(e)});
}

/* ---------------- 1. device information (automatic) ---------------- */
function deviceInfo() {
  const ua = navigator.userAgent;
  let os = t("h_unknown"), m;
  if ((m = ua.match(/OS (\d+)[_.](\d+)(?:[_.](\d+))? like Mac OS X/))) os = (/iPad/.test(ua) ? "iPadOS " : "iOS ") + m.slice(1).filter(Boolean).join(".");
  else if (isIOS) os = "iPadOS";
  else if ((m = ua.match(/Android ([\d.]+)/))) os = "Android " + m[1];
  else if (/Windows NT/.test(ua)) os = "Windows";
  else if (/Mac OS X/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";
  let br = "Browser";
  if ((m = ua.match(/EdgA?\/([\d.]+)/))) br = "Edge " + m[1].split(".")[0];
  else if ((m = ua.match(/SamsungBrowser\/([\d.]+)/))) br = "Samsung Internet " + m[1].split(".")[0];
  else if ((m = ua.match(/CriOS\/([\d.]+)/)) || (m = ua.match(/Chrome\/([\d.]+)/))) br = "Chrome " + m[1].split(".")[0];
  else if ((m = ua.match(/FxiOS\/([\d.]+)/)) || (m = ua.match(/Firefox\/([\d.]+)/))) br = "Firefox " + m[1].split(".")[0];
  else if ((m = ua.match(/Version\/([\d.]+).*Safari/))) br = "Safari " + m[1];
  // Since iOS 26 Safari reports a frozen "OS 18_x"; the real system version then equals the Safari version.
  const sv = ua.match(/Version\/(\d+)(?:\.(\d+))?.*Safari/);
  if (isIOS && sv && +sv[1] >= 26 && /OS 18[_.]/.test(ua)) os = (/iPad/.test(ua) ? "iPadOS " : "iOS ") + sv[1] + (sv[2] ? "." + sv[2] : "");
  const rows = [[t("h_os"), os], [t("h_browser"), br],
    [t("h_screen"), `${screen.width} × ${screen.height} (×${(window.devicePixelRatio || 1).toFixed(1)})`],
    [t("h_touch"), navigator.maxTouchPoints ? t("h_touch_n", {n: navigator.maxTouchPoints}) : t("none")],
    [t("h_cores"), navigator.hardwareConcurrency || t("h_hidden")],
    [t("h_mem"), navigator.deviceMemory ? `≈ ${navigator.deviceMemory} GB` : t("h_hidden")],
    [t("h_net"), navigator.onLine ? t("h_online") + (navigator.connection && navigator.connection.effectiveType ? ` (${navigator.connection.effectiveType})` : "") : t("h_offline")],
    [t("h_secure"), window.isSecureContext ? "HTTPS ✓" : "✗"]];
  // Old systems that no longer get security updates (Android 9: last patch January 2022; Chrome stopped at version 138).
  let warn = "", dead = false, m2;
  if ((m2 = os.match(/^Android (\d+)/))) {
    const v = +m2[1];
    // Firefox for Android always reports "Android 10", whatever the real version is.
    const ff = /Firefox\//.test(ua) && v === 10;
    if (ff) {os = "Android ≤ 10 (Firefox)"; warn = t("h_os_old", {v: "Android"}) + " " + t("h_ff_hidden")}
    else if (v <= 9) {warn = t("h_os_dead", {v: os}); dead = true}
    else if (v <= 12) warn = t("h_os_old", {v: os});
  } else if ((m2 = os.match(/^i(?:Pad)?OS (\d+)/)) && +m2[1] <= 16) warn = t("h_ios_old", {v: os});
  rows[0][1] = os;
  $("hb_info").innerHTML = `<table class="kv">${rows.map(r => `<tr><td>${r[0]}</td><td>${esc(r[1])}</td></tr>`).join("")}</table>
    ${warn ? `<div class="rec gap" style="border-color:var(--amber)">⚠️ ${warn}</div>` : ""}
    <div class="muted gap">${t("h_info_tip")}</div>`;
  hSet("info", warn ? "warn" : "info", warn ? t(dead ? "h_os_short" : "h_os_check", {v: os}) : "");
}

/* ---------------- 2. speaker + microphone together (automatic) ---------------- */
async function micStream() {
  const s = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false}});
  H.streams.push(s);
  return s;
}
async function loopTest() {
  const out = $("hr_loop");
  if (!navigator.mediaDevices || !window.AudioContext && !window.webkitAudioContext) {hSet("loop", "na", t("h_nosupport")); return}
  out.innerHTML = `<div class="muted">${t("h_loop_run")}</div>`;
  let ctx;
  try {
    const stream = await micStream();
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    await ctx.resume();
    const an = ctx.createAnalyser();
    an.fftSize = 4096; an.smoothingTimeConstant = 0;
    ctx.createMediaStreamSource(stream).connect(an);
    const fbuf = new Float32Array(an.frequencyBinCount), tbuf = new Float32Array(an.fftSize);
    const binOf = f => Math.round(f / (ctx.sampleRate / an.fftSize));
    let rmsMax = 0;
    async function measure(f, ms) {
      const b = binOf(f), vals = [], end = performance.now() + ms;
      while (performance.now() < end) {
        an.getFloatFrequencyData(fbuf);
        let mx = -200;
        for (let i = b - 2; i <= b + 2; i++) if (fbuf[i] > mx) mx = fbuf[i];
        vals.push(mx);
        an.getFloatTimeDomainData(tbuf);
        let s = 0; for (const x of tbuf) s += x * x;
        rmsMax = Math.max(rmsMax, Math.sqrt(s / tbuf.length));
        await sleep(40);
      }
      vals.sort((a, c) => a - c);
      return vals[Math.floor(vals.length / 2)];      // median: one bang does not spoil the test
    }
    const res = [];
    for (const f of [1000, 2000, 3000]) {
      const base = await measure(f, 450);
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.value = f; g.gain.value = 0.45;
      osc.connect(g).connect(ctx.destination); osc.start();
      await sleep(180);
      const on = await measure(f, 750);
      osc.stop(); osc.disconnect();
      res.push({f, diff: on - base});
      await sleep(150);
    }
    const heard = res.filter(r => r.diff >= 12).length;
    const detail = res.map(r => `${r.f} Hz: ${r.diff >= 0 ? "+" : ""}${r.diff.toFixed(0)} dB`).join(" · ");
    out.innerHTML = `<div class="ev">${detail}</div>`;
    if (rmsMax < 1e-5) hSet("loop", "fail", t("h_loop_nomic"));
    else if (heard >= 2) hSet("loop", "pass", t("h_loop_ok"));
    else hSet("loop", "warn", t("h_loop_quiet") + (isIOS ? " " + t("h_loop_ios") : ""));
  } catch (e) {
    hSet("loop", e && e.name === "NotAllowedError" ? "na" : "fail", errText(e));
  } finally {
    stopStreams();
    if (ctx) ctx.close().catch(() => {});
  }
}

/* ---------------- 3. microphone: level meter, record, play back ---------------- */
async function micTest() {
  const out = $("hr_mic");
  if (!navigator.mediaDevices || !window.MediaRecorder) {hSet("mic", "na", t("h_nosupport")); return}
  let ctx;
  try {
    const stream = await micStream();
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    await ctx.resume();
    const an = ctx.createAnalyser(); an.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    const rec = new MediaRecorder(stream), chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.start();
    out.innerHTML = `<div class="muted">${t("h_mic_speak")}</div><div class="meter"><div id="hmeter"></div></div><div class="muted" id="hmicsec"></div>`;
    let peak = -100;
    const end = performance.now() + 5000;
    while (performance.now() < end) {
      an.getFloatTimeDomainData(buf);
      let s = 0; for (const x of buf) s += x * x;
      const db = 20 * Math.log10(Math.sqrt(s / buf.length) + 1e-9);
      peak = Math.max(peak, db);
      const bar = $("hmeter"); if (bar) bar.style.width = Math.max(0, Math.min(100, (db + 60) * 1.8)) + "%";
      const sec = $("hmicsec"); if (sec) sec.textContent = Math.ceil((end - performance.now()) / 1000) + " s";
      await sleep(60);
    }
    await new Promise(r => {rec.onstop = r; rec.stop()});
    stopStreams();
    const url = URL.createObjectURL(new Blob(chunks, {type: rec.mimeType || "audio/mp4"}));
    out.innerHTML = `<div class="ev">${t("h_peak", {d: peak.toFixed(0)})}</div>
      <div class="gap">${t("h_mic_listen")}</div><audio controls src="${url}" style="width:100%;margin-top:6px"></audio>` +
      answerRow("mic", "", t("h_mic_bad"));
    if (peak < -50) hSet("mic", "warn", t("h_mic_quiet"));
    else $("hs_mic").innerHTML = `<span class="muted">${t("h_answer")}</span>`;
  } catch (e) {
    stopStreams();
    hSet("mic", e && e.name === "NotAllowedError" ? "na" : "fail", errText(e));
  } finally {
    if (ctx) ctx.close().catch(() => {});
  }
}

/* ---------------- 4. speakers: left, right, sweep ---------------- */
let spkCtx = null;
function spkPlay(kind) {
  if (!window.AudioContext && !window.webkitAudioContext) {hSet("spk", "na", t("h_nosupport")); return}
  spkCtx = spkCtx || new (window.AudioContext || window.webkitAudioContext)();
  spkCtx.resume();
  const now = spkCtx.currentTime, osc = spkCtx.createOscillator(), g = spkCtx.createGain();
  let node = g;
  if (spkCtx.createStereoPanner && kind !== "sweep") {const p = spkCtx.createStereoPanner(); p.pan.value = kind === "left" ? -1 : 1; g.connect(p); node = p}
  node.connect(spkCtx.destination);
  osc.connect(g);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.4, now + 0.05);
  if (kind === "sweep") {
    osc.frequency.setValueAtTime(80, now);
    osc.frequency.exponentialRampToValueAtTime(12000, now + 6);
    g.gain.setValueAtTime(0.4, now + 5.9); g.gain.exponentialRampToValueAtTime(0.0001, now + 6);
    osc.start(now); osc.stop(now + 6.05);
  } else {
    osc.frequency.value = 660;
    g.gain.setValueAtTime(0.4, now + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
    osc.start(now); osc.stop(now + 1.35);
  }
  if (!$("hr_spk").querySelector(".ans")) $("hr_spk").insertAdjacentHTML("beforeend", answerRow("spk", "", t("h_spk_bad")));
}

/* ---------------- 5. cameras ---------------- */
async function camTest(facing) {
  const out = $("hr_cam");
  stopStreams();
  if (!navigator.mediaDevices) {hSet("cam", "na", t("h_nosupport")); return}
  try {
    const s = await navigator.mediaDevices.getUserMedia({video: {facingMode: facing}, audio: false});
    H.streams.push(s);
    out.innerHTML = `<video id="hvid" playsinline autoplay muted style="width:100%;max-height:340px;background:#000;border-radius:8px"></video>
      <div id="hcamauto" class="muted gap"></div>
      <div class="row"><button class="btn ghost" id="hcamstop">${t("h_stop")}</button></div>` + answerRow("cam", "", t("h_cam_bad"));
    const v = $("hvid"); v.srcObject = s;
    $("hcamstop").onclick = () => {stopStreams(); v.srcObject = null};
    await sleep(1500);
    if (!v.videoWidth) return;
    const c = document.createElement("canvas"); c.width = 64; c.height = 48;
    const g = c.getContext("2d"); g.drawImage(v, 0, 0, 64, 48);
    const d = g.getImageData(0, 0, 64, 48).data;
    let sum = 0, sq = 0; const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; sum += y; sq += y * y}
    const mean = sum / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
    const msg = mean < 12 ? t("h_cam_black") : sd < 4 ? t("h_cam_flat") : t("h_cam_seen", {w: v.videoWidth, h: v.videoHeight});
    $("hcamauto").textContent = msg;
    if (mean < 12 || sd < 4) hSet("cam", "warn", msg);
  } catch (e) {
    hSet("cam", e && e.name === "NotAllowedError" ? "na" : "fail", errText(e));
  }
}

/* ---------------- 6. touchscreen grid ---------------- */
function touchTest() {
  const cols = 6, rows = Math.max(8, Math.round(6 * innerHeight / innerWidth));
  const ov = document.createElement("div");
  ov.className = "hov";
  ov.innerHTML = `<div class="hbar"><span id="hleft"></span><button class="btn" id="hdone">${t("h_done")}</button></div>
    <div class="hgrid" style="grid-template-columns:repeat(${cols},1fr);grid-template-rows:repeat(${rows},1fr)">${"<i></i>".repeat(cols * rows)}</div>`;
  document.body.appendChild(ov);
  const cells = [...ov.querySelectorAll(".hgrid i")];
  const left = () => cells.filter(c => !c.classList.contains("on")).length;
  const upd = () => {$("hleft").textContent = t("h_touch_left", {n: left()}); if (!left()) finish()};
  const mark = (x, y) => {const el = document.elementFromPoint(x, y); if (el && el.parentNode && el.parentNode.classList && el.parentNode.classList.contains("hgrid") && !el.classList.contains("on")) {el.classList.add("on"); upd()}};
  const grid = ov.querySelector(".hgrid");
  grid.addEventListener("touchmove", e => {e.preventDefault(); for (const tc of e.touches) mark(tc.clientX, tc.clientY)}, {passive: false});
  grid.addEventListener("touchstart", e => {e.preventDefault(); for (const tc of e.touches) mark(tc.clientX, tc.clientY)}, {passive: false});
  grid.addEventListener("pointermove", e => {if (e.pointerType === "mouse" && e.buttons) mark(e.clientX, e.clientY)});
  grid.addEventListener("pointerdown", e => mark(e.clientX, e.clientY));
  let done = false;
  function finish() {
    if (done) return; done = true;
    const n = left();
    ov.remove();
    if (!n) hSet("touch", "pass", t("h_touch_all", {n: cells.length}));
    else hSet("touch", "warn", t("h_touch_miss", {n, t: cells.length}));
  }
  $("hdone").onclick = finish;
  upd();
}

/* ---------------- 7. screen colours ---------------- */
function screenTest() {
  const colours = ["#000", "#fff", "#f00", "#0f0", "#00f", "#808080"];
  let i = 0;
  const ov = document.createElement("div");
  ov.className = "hov";
  ov.style.background = colours[0];
  ov.innerHTML = `<div class="hhint">${t("h_scr_tap")}</div>`;
  document.body.appendChild(ov);
  if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {});
  ov.addEventListener("click", () => {
    i++;
    const hint = ov.querySelector(".hhint"); if (hint) hint.remove();
    if (i < colours.length) {ov.style.background = colours[i]; return}
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    ov.remove();
    $("hr_screen").innerHTML = `<div class="gap">${t("h_scr_q")}</div>` + answerRow("screen", "", t("h_scr_bad"));
  });
}

/* ---------------- 8. motion sensors and compass ---------------- */
async function motionTest() {
  const out = $("hr_motion");
  if (!window.DeviceMotionEvent && !window.DeviceOrientationEvent) {hSet("motion", "na", t("h_nosupport")); return}
  try {
    for (const E of [window.DeviceMotionEvent, window.DeviceOrientationEvent]) {
      if (E && typeof E.requestPermission === "function") {
        const p = await E.requestPermission();
        if (p !== "granted") {hSet("motion", "na", t("h_denied")); return}
      }
    }
  } catch (e) {hSet("motion", "na", errText(e)); return}
  out.innerHTML = `<div class="muted">${t("h_motion_do")}</div><div class="ev" id="hmv">…</div><div class="ev" id="hmv2"></div>`;
  const acc = {min: 1e9, max: -1e9, n: 0}, ori = {bmin: 1e9, bmax: -1e9, gmin: 1e9, gmax: -1e9, n: 0};
  let heading = null;
  const onM = e => {
    const a = e.accelerationIncludingGravity; if (!a || a.x === null) return;
    acc.n++; const v = a.x + a.y * 2 + a.z * 3; acc.min = Math.min(acc.min, v); acc.max = Math.max(acc.max, v);
  };
  const onO = e => {
    if (e.beta === null) return;
    ori.n++; ori.bmin = Math.min(ori.bmin, e.beta); ori.bmax = Math.max(ori.bmax, e.beta);
    ori.gmin = Math.min(ori.gmin, e.gamma); ori.gmax = Math.max(ori.gmax, e.gamma);
    if (typeof e.webkitCompassHeading === "number") heading = e.webkitCompassHeading;
    else if (e.absolute && e.alpha !== null) heading = (360 - e.alpha) % 360;
    const el = $("hmv"); if (el) el.textContent = `β ${e.beta.toFixed(0)}°  γ ${e.gamma.toFixed(0)}°` + (heading !== null ? `   🧭 ${heading.toFixed(0)}°` : "");
  };
  addEventListener("devicemotion", onM); addEventListener("deviceorientation", onO);
  addEventListener("deviceorientationabsolute", onO);
  // stop early once both movement and tilt were seen (up to 15 s)
  const end = performance.now() + 15000;
  while (performance.now() < end) {
    const mv = acc.n && acc.max - acc.min > 3, tl = ori.n && (ori.bmax - ori.bmin > 15 || ori.gmax - ori.gmin > 15);
    const el = $("hmv2"); if (el) el.textContent = `${t("h_accel")}: ${mv ? "✓" : "…"} · ${t("h_gyro")}: ${tl ? "✓" : "…"}`;
    if (mv && tl) break;
    await sleep(250);
  }
  removeEventListener("devicemotion", onM); removeEventListener("deviceorientation", onO);
  removeEventListener("deviceorientationabsolute", onO);
  const moved = acc.n && acc.max - acc.min > 3, turned = ori.n && (ori.bmax - ori.bmin > 15 || ori.gmax - ori.gmin > 15);
  const parts = [`${t("h_accel")}: ${acc.n ? (moved ? "✓" : "?") : "✗"}`, `${t("h_gyro")}: ${ori.n ? (turned ? "✓" : "?") : "✗"}`,
                 `${t("h_compass")}: ${heading !== null ? heading.toFixed(0) + "°" : "–"}`];
  out.innerHTML = `<div class="ev">${parts.join(" · ")}</div>`;
  if (!acc.n && !ori.n) hSet("motion", isIOS || isAndroid ? "fail" : "na", isIOS || isAndroid ? t("h_motion_none") : t("h_motion_pc"));
  else if (moved && turned) hSet("motion", "pass", heading === null ? t("h_nocompass") : "");
  else hSet("motion", "warn", t("h_motion_still"));
}

/* ---------------- 9. GPS ---------------- */
function gpsTest() {
  if (!navigator.geolocation) {hSet("gps", "na", t("h_nosupport")); return}
  $("hr_gps").innerHTML = `<div class="muted">${t("h_gps_wait")}</div>`;
  const t0 = performance.now();
  navigator.geolocation.getCurrentPosition(p => {
    const s = ((performance.now() - t0) / 1000).toFixed(1), acc = Math.round(p.coords.accuracy);
    $("hr_gps").innerHTML = `<div class="ev">${t("h_gps_res", {s, a: acc})}</div><div class="muted gap">${t("h_gps_private")}</div>`;
    if (acc <= 50) hSet("gps", "pass", "");
    else hSet("gps", "warn", t("h_gps_rough"));
  }, e => {
    $("hr_gps").innerHTML = "";
    if (e.code === 1) hSet("gps", "na", t("h_denied"));
    else hSet("gps", "fail", e.code === 3 ? t("h_gps_timeout") : t("h_gps_err"));
  }, {enableHighAccuracy: true, timeout: 30000, maximumAge: 0});
}

/* ---------------- 10. vibration ---------------- */
function vibTest() {
  if (!navigator.vibrate) {hSet("vib", "na", isIOS ? t("h_vib_ios") : t("h_nosupport")); return}
  navigator.vibrate([400, 200, 400]);
  $("hr_vib").innerHTML = `<div class="gap">${t("h_vib_q")}</div>` + answerRow("vib", "", t("h_vib_bad"));
}

/* ---------------- 11. battery ---------------- */
async function battTest() {
  const out = $("hr_batt");
  let live = "";
  if (navigator.getBattery) {
    try {
      const b = await navigator.getBattery();
      const mins = s => isFinite(s) && s > 0 ? Math.round(s / 60) + " min" : "–";
      live = `<div class="ev">${t("h_batt_live", {l: Math.round(b.level * 100), c: b.charging ? t("yes") : t("no")})}` +
             (b.charging ? ` · ${t("h_batt_full")}: ${mins(b.chargingTime)}` : ` · ${t("h_batt_left")}: ${mins(b.dischargingTime)}`) + "</div>";
    } catch (e) {live = ""}
  }
  const where = isIOS ? t("h_batt_ios") : isAndroid ? t("h_batt_android") : t("h_batt_other");
  out.innerHTML = (live || `<div class="muted">${t("h_batt_nolive")}</div>`) +
    `<div class="rec gap">${where}</div><div class="gap">${t("h_batt_q")}</div>` + answerRow("batt", "", t("h_batt_bad"));
}

/* ---------------- guided checklist (things no web page can measure) ---------------- */
const hq = {};
function drawHealthChecklist() {
  const Q = raw("hq");
  $("hqs").innerHTML = Q.map((q, i) => `<div class="q"><div class="txt">${i + 1}. ${esc(q[0])}</div>
    <div class="opts"><button data-hq="${i}" data-a="1" class="${hq[i] === 1 ? "yes" : ""}">${t("yes")}</button><button data-hq="${i}" data-a="0" class="${hq[i] === 0 ? "no" : ""}">${t("no")}</button></div></div>`).join("");
  const todo = Q.map((q, i) => hq[i] === 0 ? `<div class="f"><span class="t">${i + 1}. ${esc(q[0])}</span><div class="rec">${q[1]}</div></div>` : "").join("");
  $("hqOut").innerHTML = todo ? `<div class="card list"><b class="lh">${t("howfix")}</b>${todo}</div>` : "";
}

/* ---------------- summary ---------------- */
function drawHealthSummary() {
  const box = $("hsum"); if (!box) return;
  const done = HT.filter(id => H.status[id]);
  const fails = HT.filter(id => H.status[id] === "fail").length, warns = HT.filter(id => H.status[id] === "warn").length;
  box.innerHTML = `<div class="muted">${t("h_sum_n", {n: done.length, t: HT.length})}` +
    (done.length ? ` · ✅ ${HT.filter(id => H.status[id] === "pass").length} · ⚠️ ${warns} · ❌ ${fails}` : "") + "</div>" +
    (done.length ? `<div class="row"><button class="btn ghost" id="hcopy">${t("h_copy")}</button></div>` : "");
  const c = $("hcopy");
  if (c) c.onclick = () => {
    const txt = ["HCG Web · " + t("tab_health"), new Date().toLocaleString()].concat(
      HT.map(id => `${H.status[id] ? ICON[H.status[id]] : "⬜"} ${t("h_" + id + "_t")}${H.status[id] ? " — " + t("hs_" + H.status[id]) : ""}${H.note[id] ? " (" + H.note[id].replace(/<[^>]+>/g, "") + ")" : ""}`)).join("\n");
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => {c.textContent = t("copied")}).catch(() => {});
  };
}

/* ---------------- drawing ---------------- */
const HBTN = {loop: [["loopTest", "h_start"]], mic: [["micTest", "h_rec"]], spk: [["spkPlay:left", "h_left"], ["spkPlay:right", "h_right"], ["spkPlay:sweep", "h_sweep"]],
  cam: [["camTest:environment", "h_back"], ["camTest:user", "h_front"]], touch: [["touchTest", "h_start"]], screen: [["screenTest", "h_start"]],
  motion: [["motionTest", "h_start"]], gps: [["gpsTest", "h_start"]], vib: [["vibTest", "h_start"]], batt: [["battTest", "h_show"]]};
const HFN = {loopTest, micTest, spkPlay, camTest, touchTest, screenTest, motionTest, gpsTest, vibTest, battTest};
function drawHealth() {
  stopStreams();
  $("hcards").innerHTML = HT.map(id => `<div class="card hcard" id="hc_${id}"><h3>${t("h_" + id + "_t")}</h3>
    <div class="muted">${t("h_" + id + "_d")}</div>
    ${id === "info" ? `<div id="hb_info" class="gap"></div>` : `<div class="row">${HBTN[id].map(([fn, k]) => `<button class="btn" data-hfn="${fn}">${t(k)}</button>`).join("")}</div>`}
    <div id="hr_${id}" class="gap"></div><div id="hs_${id}" class="gap"></div></div>`).join("");
  HT.forEach(id => {if (H.status[id]) hSet(id, H.status[id], H.note[id])});
  deviceInfo();
  drawHealthChecklist();
  drawHealthSummary();
}
document.addEventListener("click", e => {
  const b = e.target.closest("button[data-hfn]");
  if (b) {const [fn, arg] = b.dataset.hfn.split(":"); HFN[fn](arg); return}
  const a = e.target.closest(".ans button");
  if (a) {
    const row = a.closest(".ans");
    row.querySelectorAll("button").forEach(x => x.classList.toggle(x.dataset.a === "pass" ? "yes" : "no", x === a));
    hSet(row.dataset.h, a.dataset.a, a.dataset.n);
    return;
  }
  const q = e.target.closest("button[data-hq]");
  if (q) {hq[q.dataset.hq] = +q.dataset.a; drawHealthChecklist()}
});

drawHealth();
