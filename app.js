"use strict";
/* HCG Web: page logic and language switching. */
const LANGS = ["en", "zh", "ja", "ko", "fr", "de", "es", "it", "pt", "nl"];
const HTML_LANG = {en: "en", zh: "zh-Hant-TW", ja: "ja", ko: "ko", fr: "fr", de: "de", es: "es", it: "it", pt: "pt", nl: "nl"};
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const store = {get: k => {try {return localStorage.getItem(k)} catch (e) {return null}},
               set: (k, v) => {try {localStorage.setItem(k, v)} catch (e) {}}};

function pickLang() {
  const saved = store.get("hcg-lang");
  if (saved && I18N[saved]) return saved;
  const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "en"];
  for (const p of prefs) {const two = p.toLowerCase().slice(0, 2); if (I18N[two]) return two}
  return "en";
}
let lang = pickLang();
const has = k => (I18N[lang] && I18N[lang][k] !== undefined) || I18N.en[k] !== undefined;
const raw = k => (I18N[lang] && I18N[lang][k] !== undefined) ? I18N[lang][k] : I18N.en[k];
function t(k, p = {}) {
  let s = raw(k);
  if (s === undefined) return k;
  return String(s).replace(/\{(\w+)\}/g, (m, x) => {
    if (!(x in p)) return m;
    const v = p[x];
    return esc(typeof v === "string" && I18N.en[v] !== undefined ? raw(v) : v);   // e.g. ctx: "c_link"
  });
}

/* ---------------- results ---------------- */
const VCOL = {DANGEROUS: "#b42318", SUSPICIOUS: "#b98900", OK: "#18794e"};
function banner(v, sc) {
  return `<div class="banner" style="background:${VCOL[v]}">${t("v_" + v)}<div class="sub">${t("risk", {s: sc})}</div></div>`;
}
/* "'1' (the number 1) pretends to be 'l' (small letter L)" — names each character, because in many fonts
   1 / l / I and 0 / O look the same. */
function charName(c) {
  if (c.length > 1) return /^[a-z]+$/.test(c) ? t("cn_smalls", {list: c.split("").join(" + ")}) : c.split("").map(charName).join(" + ");
  if (/[0-9]/.test(c)) return t("cn_num", {c});
  if (/[a-z]/.test(c)) return t("cn_small", {C: c.toUpperCase()});
  if (/[A-Z]/.test(c)) return t("cn_cap", {C: c});
  return c === "-" ? t("cn_hyphen") : t("cn_sign", {c});
}
function changesHtml(p) {
  const list = p.ops.map(o => {
    const L = x => new String(x);   // letters are never looked up as text keys ("no" stays "no")
    const s = t("ch_" + o.op, {f: L(o.f), r: L(o.r), fn: o.f ? charName(o.f) : "", rn: o.r ? charName(o.r) : ""});
    return s + (o.k > 1 ? t("ch_times", {k: o.k}) : "");
  }).join("; ");
  const marked = esc(p.marked).replace(/\[([^\]]*)\]/g, '<mark class="chg">$1</mark>');
  return t("ch_what", {list: "\u0001"}).replace("\u0001", list) + "<br>" +
         t("ch_cmp", {m: "\u0002", b: "\u0003"}).replace("\u0002", `<span class="cmp">${marked}</span>`)
                                            .replace("\u0003", `<span class="cmp">${esc(p.b)}</span>`);
}
function renderFindings(fs) {
  if (!fs.length) return "";
  return `<div class="card list">${fs.map(f => {
    let d = has(f.key + "_d") ? t(f.key + "_d", f.p) : "";
    if (f.key === "imitate") d += f.p.ops && f.p.ops.length ? " " + changesHtml(f.p) : (f.p.sk ? t("imitate_sk") : "");
    const r = has(f.key + "_r") ? t(f.key + "_r", f.p) : "";
    return `<div class="f"><span class="sev" style="background:${COLOR[f.severity]}">${t("sev_" + f.severity)}</span><span class="t">${t(f.key + "_t", f.p)}</span>
      ${d ? `<div class="d">${d}</div>` : ""}${r ? `<div class="rec">${r}</div>` : ""}
      ${f.evidence && f.evidence.length ? `<div class="ev">${f.evidence.slice(0, 6).map(esc).join("\n")}</div>` : ""}</div>`;
  }).join("")}</div>`;
}
const $ = id => document.getElementById(id);

function runMsg() {
  const v = $("msgIn").value, out = $("msgOut");
  if (!v.trim()) {out.innerHTML = ""; return}
  const r = analyzeMessage(v), sc = score(r.findings);
  out.innerHTML = banner(verdict(sc), sc) + renderFindings(r.findings) +
    (r.findings.length ? "" : `<div class="muted gap">${t("msg_clean")}</div>`) + `<div class="muted gap">${t("msg_help")}</div>`;
}
function runUrl() {
  const v = $("urlIn").value, out = $("urlOut");
  if (!v.trim()) {out.innerHTML = ""; return}
  const fs = sortF(checkUrl(v)), sc = score(fs);
  out.innerHTML = banner(verdict(sc), sc) + renderFindings(fs) + (fs.length ? "" : `<div class="muted gap">${t("link_safe_tip")}</div>`);
}
function runMail(text) {
  const out = $("mailOut");
  if (!text.trim()) {out.innerHTML = ""; return}
  const r = analyzeEmail(text);
  const kv = r.info.map(([k, v]) => `<tr><td>${has(k) ? t(k) : esc(k)}</td><td>${v === null ? t("none") : esc(v)}</td></tr>`).join("");
  out.innerHTML = banner(r.verdict, r.score) + (kv ? `<div class="card"><table class="kv">${kv}</table></div>` : "") + renderFindings(r.findings) +
    (r.links.length ? `<div class="card"><b>${t("mail_links")} (${r.links.length})</b><div class="ev">${r.links.slice(0, 40).map(l => esc((l.text ? l.text.slice(0, 50) + "  →  " : "") + l.url)).join("\n")}</div></div>` : "");
}

/* ---------------- question lists (self-check, phone) ---------------- */
const answers = {self: {}, ios: {}, android: {}};
let phoneOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? "ios" : "android";
function drawQuiz(boxId, outId, set, extraNote) {
  const Q = raw("q_" + set), A = answers[set];
  $(boxId).innerHTML = Q.map((q, i) => `<div class="q"><div class="txt">${i + 1}. ${esc(q[0])}</div>
    <div class="opts"><button data-set="${set}" data-i="${i}" data-a="1" class="${A[i] === 1 ? "yes" : ""}">${t("yes")}</button><button data-set="${set}" data-i="${i}" data-a="0" class="${A[i] === 0 ? "no" : ""}">${t("no")}</button></div></div>`).join("");
  const done = Object.keys(A).length, yes = Object.values(A).filter(v => v === 1).length, out = $(outId);
  if (done < Q.length) {out.innerHTML = `<div class="muted gap">${t("answered", {n: done, t: Q.length})} ${set === "self" ? "" : t("unsure")}</div>`; return}
  const msg = yes >= 9 ? ["#18794e", t("res_good", {y: yes})] : yes >= 6 ? ["#b98900", t("res_some", {y: yes})] : ["#b42318", t("res_high", {y: yes})];
  const todo = Q.map((q, i) => A[i] === 0 ? `<div class="f"><span class="t">${i + 1}. ${esc(q[0])}</span><div class="rec">${esc(q[1])}</div></div>` : "").join("");
  out.innerHTML = `<div class="banner" style="background:${msg[0]}">${msg[1]}</div>` +
    (todo ? `<div class="card list"><b class="lh">${t(set === "self" ? "improve" : "howfix")}</b>${todo}</div>` : "") + (extraNote ? `<div class="muted gap">${t(extraNote)}</div>` : "");
}
const drawSelf = () => drawQuiz("qs", "selfOut", "self");
function drawPhone() {
  document.querySelectorAll("#phoneBar button").forEach(b => b.classList.toggle("on", b.dataset.p === phoneOS));
  drawQuiz("pqs", "phoneOut", phoneOS, "phone_note");
}
document.addEventListener("click", e => {
  const b = e.target.closest("button[data-set]");
  if (!b) return;
  answers[b.dataset.set][b.dataset.i] = +b.dataset.a;
  b.dataset.set === "self" ? drawSelf() : drawPhone();
});

/* ---------------- commands ---------------- */
const CMDS = {win: ["netstat -ano | findstr ESTABLISHED", "tasklist /fi \"PID eq 1234\"",
  "Get-Service | Where-Object { $_.DisplayName -match 'ManageEngine|AnyDesk|TeamViewer|ScreenConnect|RustDesk|Splashtop|LogMeIn|ToDesk' }",
  "Get-CimInstance Win32_StartupCommand | Select-Object Name, Command, Location",
  "Get-ScheduledTask | Where-Object { $_.TaskPath -notlike '\\Microsoft\\*' } | Select-Object TaskName, TaskPath, State",
  "Get-MpComputerStatus | Select-Object RealTimeProtectionEnabled, AntivirusSignatureAge\nGet-MpPreference | Select-Object ExclusionPath, ExclusionProcess",
  "net localgroup administrators", "qwinsta",
  "Get-WinEvent -FilterHashtable @{LogName='System';Id=7045;StartTime=(Get-Date).AddDays(-14)} | Format-List TimeCreated, Message",
  "Get-NetFirewallProfile | Select-Object Name, Enabled"],
 mac: ["lsof -nP -iTCP -sTCP:ESTABLISHED", "ls -la ~/Library/LaunchAgents /Library/LaunchAgents /Library/LaunchDaemons",
  "codesign -dv --verbose=2 /path/to/program", "dscl . -read /Groups/admin GroupMembership",
  "/usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate\nspctl --status\nfdesetup status\ncsrutil status",
  "sudo profiles list", "networksetup -getwebproxy Wi-Fi && networksetup -getsecurewebproxy Wi-Fi",
  "log show --predicate 'subsystem == \"com.apple.XProtectFramework.PluginAPI\"' --last 7d", "open https://objective-see.org/tools.html"],
 linux: ["sudo ss -tulnp", "sudo ss -tnp state established", "ps aux --sort=-%cpu | head -15",
  "sudo ls -l /proc/*/exe 2>/dev/null | grep -E '/tmp/|/dev/shm/|deleted'", "awk -F: '$3==0 {print $1}' /etc/passwd",
  "cat ~/.ssh/authorized_keys; sudo cat /root/.ssh/authorized_keys", "crontab -l; sudo ls -la /etc/cron.d", "sudo ufw status verbose",
  "sudo apt update && sudo apt install -y clamav rkhunter fail2ban", "sudo clamscan -r --infected /home /tmp\nsudo rkhunter --check --sk",
  "last -n 20\nsudo journalctl -u ssh --since -24h | grep -i 'failed' | tail"]};
let curOS = "win";
function drawCmds() {
  const labels = raw("cmd_" + curOS);
  $("cmdList").innerHTML = CMDS[curOS].map((c, i) => `<div class="cmd"><b>${esc(labels[i] || "")}</b>
    <code><button class="copy" data-c="${i}">${t("copy")}</button>${esc(c)}</code></div>`).join("") +
    `<div class="muted gap">${t(curOS === "win" ? "cmds_win_note" : "cmds_unix_note")}</div>`;
}
$("cmdList").addEventListener("click", e => {
  const b = e.target.closest(".copy"); if (!b) return;
  (navigator.clipboard ? navigator.clipboard.writeText(CMDS[curOS][+b.dataset.c]) : Promise.reject())
    .then(() => {b.textContent = t("copied"); setTimeout(() => b.textContent = t("copy"), 1500)}).catch(() => {});
});
$("osBar").addEventListener("click", e => {
  const b = e.target.closest("button[data-os]"); if (!b) return;
  curOS = b.dataset.os; document.querySelectorAll("#osBar button").forEach(x => x.classList.toggle("on", x === b)); drawCmds();
});

/* ---------------- full-version table ---------------- */
function drawAbout() {
  const rows = [["f_msg", 1, 1], ["f_link", 1, 1], ["f_mail", 1, 1], ["f_self", 1, 1], ["f_phone", 1, 1], ["f_health", 1, 0], ["f_scan", 0, 1], ["f_rat", 0, 1],
                ["f_start", 0, 1], ["f_net", 0, 1], ["f_av", 0, 1], ["f_report", 0, 1], ["f_fix", 0, 1]];
  $("cmp").innerHTML = `<tr><th></th><th>${t("col_web")}</th><th>${t("col_user")}</th></tr>` +
    rows.map(([k, w, u]) => `<tr><td>${t(k)}</td><td>${w ? "✅" : "–"}</td><td>${u ? "✅" : "–"}</td></tr>`).join("") +
    `<tr><td>${t("f_works")}</td><td>${t("works_web")}</td><td>Windows · macOS · Linux</td></tr>`;
  $("getD").innerHTML = t("get_d").replace("{mail}", '<b><a href="mailto:oliverliu.projects@gmail.com?subject=HCG">oliverliu.projects@gmail.com</a></b>');
}

/* ---------------- language ---------------- */
function applyLang() {
  document.documentElement.lang = HTML_LANG[lang];
  document.querySelectorAll("[data-t]").forEach(el => {el.innerHTML = t(el.dataset.t)});
  document.querySelectorAll("[data-tph]").forEach(el => {el.placeholder = t(el.dataset.tph)});
  document.title = t("title");
  $("langSel").value = lang;
  drawAbout(); drawSelf(); drawPhone(); drawCmds();
  if (typeof drawHealth === "function") drawHealth();
  runMsg(); runUrl(); runMail($("mailIn").value);
}
$("langSel").innerHTML = LANGS.filter(l => I18N[l]).map(l => `<option value="${l}">${esc(I18N[l].name)}</option>`).join("");
$("langSel").addEventListener("change", e => {lang = e.target.value; store.set("hcg-lang", lang); demoI = -1; applyLang()});

/* ---------------- wiring ---------------- */
$("nav").addEventListener("click", e => {
  const b = e.target.closest("button[data-s]"); if (!b) return;
  document.querySelectorAll("#nav button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll("section").forEach(s => s.classList.toggle("on", s.id === b.dataset.s));
  if (b.dataset.s !== "health" && typeof stopStreams === "function") stopStreams();
});
$("phoneBar").addEventListener("click", e => {const b = e.target.closest("button[data-p]"); if (!b) return; phoneOS = b.dataset.p; drawPhone()});
$("msgBtn").onclick = runMsg;
$("msgPaste").onclick = () => {
  if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(x => {$("msgIn").value = x; runMsg()}).catch(() => $("msgIn").focus());
  else $("msgIn").focus();
};
let demoI = -1;
$("msgDemo").onclick = () => {
  const own = raw("demos") || [], all = own.concat(lang === "en" ? [] : I18N.en.demos);
  demoI = (demoI + 1) % all.length; $("msgIn").value = all[demoI]; runMsg();
};
$("urlBtn").onclick = runUrl;
$("urlIn").addEventListener("keydown", e => {if (e.key === "Enter") runUrl()});
const URL_DEMOS = ["https://twecrt.org.tw/report", "https://www.ctbcbank.com.verify-acct.xyz/login", "http://paypa1.com/signin", "https://xn--pple-43d.com"];
let urlI = -1;
$("urlDemo").onclick = () => {urlI = (urlI + 1) % URL_DEMOS.length; $("urlIn").value = URL_DEMOS[urlI]; runUrl()};
$("mailBtn").onclick = () => runMail($("mailIn").value);
function loadFile(file) {const r = new FileReader(); r.onload = () => {$("mailIn").value = r.result; runMail(r.result)}; r.readAsText(file)}
$("mailFile").addEventListener("change", e => {if (e.target.files[0]) loadFile(e.target.files[0])});
$("mailIn").addEventListener("dragover", e => e.preventDefault());
$("mailIn").addEventListener("drop", e => {e.preventDefault(); if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0])});
$("mailDemo").onclick = () => {$("mailIn").value = DEMO_MAIL; runMail(DEMO_MAIL)};
const DEMO_MAIL = `Return-Path: <bounce@ctbcbank-secure.top>
From: "CTBC Bank 中國信託" <service@ctbcbank-secure.top>
Reply-To: refund.dept@mail-support-center.xyz
To: customer@example.com
Subject: =?utf-8?B?44CQ57eK5oCl44CR5oKo55qE5biz5oi25Y2z5bCH5YeN57WQ?=
Authentication-Results: mx.example.com; spf=fail smtp.mailfrom=ctbcbank-secure.top; dkim=none; dmarc=fail
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="XYZ"

--XYZ
Content-Type: text/html; charset=utf-8

<p>系統偵測到異常登入，請於24小時內驗證您的帳戶：
<a href="http://ctbcbank.com.verify-acct.xyz/login">https://www.ctbcbank.com</a></p>
--XYZ
Content-Type: application/octet-stream; name="invoice_2026.pdf.exe"
Content-Disposition: attachment; filename="invoice_2026.pdf.exe"

TVqQAAMAAAAEAAAA
--XYZ--`;

applyLang();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
