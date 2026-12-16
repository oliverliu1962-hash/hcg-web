"use strict";
/* HCG Web checking engine (language-independent). */
const PROTECTED = ["google.com","gmail.com","microsoft.com","outlook.com","office.com","live.com","apple.com","icloud.com",
"paypal.com","amazon.com","facebook.com","line.me","dhl.com","fedex.com","post.gov.tw","gov.tw","twcert.org.tw","ctbcbank.com",
"cathaybk.com.tw","esunbank.com.tw","fubon.com","taishinbank.com.tw","megabank.com.tw","firstbank.com.tw","landbank.com.tw",
"bot.com.tw","sinopac.com","momoshop.com.tw","shopee.tw","pchome.com.tw","ebwise.com","google.com.tw","googleapis.com",
"googleusercontent.com","gstatic.com","youtube.com","microsoftonline.com","office365.com","sharepoint.com","windows.net","msn.com",
"bing.com","apple.com.cn","paypal.me","amazon.co.jp","amazonaws.com","fb.com","line-apps.com","ctbcbank.com.tw","esunbank.com",
"fubon.com.tw","165.npa.gov.tw","t-cat.com.tw","fetc.net.tw","family.com.tw","7-11.com.tw","hct.com.tw","kerrytj.com","pelican.com.tw","ups.com","usps.com","tw-taxi.com","netflix.com","instagram.com","whatsapp.com","yahoo.com","chase.com","hsbc.com","citibank.com",
"japanpost.jp","kuronekoyamato.co.jp","sagawa-exp.co.jp","rakuten.co.jp","smbc.co.jp","mufg.jp","mizuhobank.co.jp","nta.go.jp",
"epost.go.kr","cjlogistics.com","kbstar.com","shinhan.com","wooribank.com","nts.go.kr","kakaobank.com",
"laposte.fr","colissimo.fr","chronopost.fr","ameli.fr","impots.gouv.fr","antai.gouv.fr","credit-agricole.fr","societegenerale.fr","bnpparibas.fr",
"dhl.de","deutschepost.de","hermesworld.com","myhermes.de","dpd.com","gls-group.com","sparkasse.de","deutsche-bank.de","commerzbank.de",
"correos.es","agenciatributaria.gob.es","dgt.es","santander.com","bbva.com","caixabank.es","bizum.es",
"poste.it","brt.it","agenziaentrate.gov.it","intesasanpaolo.com","unicredit.it",
"ctt.pt","correios.com.br","portaldasfinancas.gov.pt","gov.br","itau.com.br","bradesco.com.br","nubank.com.br","cgd.pt","millenniumbcp.pt",
"postnl.nl","belastingdienst.nl","cjib.nl","ing.nl","rabobank.nl","abnamro.nl","tikkie.me"];
const MULTI = new Set(["com.tw","org.tw","gov.tw","edu.tw","net.tw","idv.tw","co.uk","org.uk","ac.uk","gov.uk","com.au","net.au",
"org.au","co.jp","ne.jp","or.jp","ac.jp","com.cn","net.cn","org.cn","com.hk","org.hk","com.sg","com.my","co.kr","or.kr","com.br",
"co.nz","co.in","co.za","com.mx","com.es","co.th","com.vn","go.jp","go.kr","gouv.fr","gob.es","gov.it","gov.br","gov.pt","com.pt"]);
const SHORT = new Set(["bit.ly","tinyurl.com","t.co","goo.gl","reurl.cc","pse.is","lihi.cc","lihi1.cc","is.gd","ow.ly","cutt.ly",
"rebrand.ly","shorturl.at","tiny.cc","buff.ly","s.id","t.ly","rb.gy","lin.ee"]);
const RISKY_TLD = new Set(["top","xyz","click","tk","shop","buzz","icu","cyou","rest","monster","work","link","zip","mov","gq","ml",
"cf","ga","sbs","cfd","live","online"]);
const RISKY_ATT = new Set([".exe",".scr",".bat",".cmd",".com",".pif",".js",".jse",".vbs",".vbe",".wsf",".hta",".ps1",".lnk",".iso",
".img",".vhd",".msi",".jar",".docm",".xlsm",".pptm",".one",".html",".htm",".svg"]);
const URGENT = ["urgent","immediately","within 24 hours","account suspended","account will be closed","verify your account",
"unusual activity","password expires","confirm your identity","payment failed","invoice attached","wire transfer","gift card",
"緊急","立即","24小時內","24 小時內","帳戶即將凍結","帳戶凍結","停用","驗證您的帳戶","異常登入","密碼即將到期","請盡速","點擊連結",
"退款","中獎","補件","包裹無法投遞"];
/* ===================== punycode decode (RFC 3492) ===================== */
function punyDecode(label){
  const base=36,tmin=1,tmax=26,skew=38,damp=700;let n=128,i=0,bias=72;const out=[];
  let b=label.lastIndexOf("-");if(b<0)b=0;for(let j=0;j<b;j++)out.push(label.charCodeAt(j));
  const adapt=(d,np,first)=>{d=first?Math.floor(d/damp):d>>1;d+=Math.floor(d/np);let k=0;while(d>455){d=Math.floor(d/35);k+=base}return k+Math.floor(36*d/(d+skew))};
  for(let idx=b>0?b+1:0;idx<label.length;){const oldi=i;let w=1;
    for(let k=base;;k+=base){const c=label.charCodeAt(idx++);const dg=c-48<10?c-22:c-65<26?c-65:c-97<26?c-97:base;
      if(dg>=base)throw Error("bad");i+=dg*w;const t=k<=bias?tmin:k>=bias+tmax?tmax:k-bias;if(dg<t)break;w*=base-t}
    bias=adapt(i-oldi,out.length+1,oldi===0);n+=Math.floor(i/(out.length+1));i%=out.length+1;out.splice(i++,0,n)}
  return String.fromCodePoint(...out);
}
function toUnicodeHost(h){return h.split(".").map(l=>l.startsWith("xn--")?(()=>{try{return punyDecode(l.slice(4))}catch(e){return l}})():l).join(".")}


const WEIGHT = {CRITICAL:60,HIGH:30,MEDIUM:15,LOW:5,INFO:0};
const ORDER = {CRITICAL:0,HIGH:1,MEDIUM:2,LOW:3,INFO:4};
const COLOR = {CRITICAL:"#b42318",HIGH:"#d9480f",MEDIUM:"#b98900",LOW:"#3b6fb6",INFO:"#667085"};
// A finding stores a translation key + values; the text is produced in the chosen language when shown.
const F = (severity,key,p={},evidence=[]) => ({severity,key,p,evidence});
const score = fs => Math.min(100,fs.reduce((s,f)=>s+WEIGHT[f.severity],0));
const verdict = s => s>=60?"DANGEROUS":s>=15?"SUSPICIOUS":"OK";
const sortF = fs => fs.sort((a,b)=>ORDER[a.severity]-ORDER[b.severity]);

/* ===================== domain logic ===================== */
function registrable(host){const L=host.replace(/^\.+|\.+$/g,"").toLowerCase().split(".");
  if(L.length>=3&&MULTI.has(L.slice(-2).join(".")))return L.slice(-3).join(".");return L.slice(-2).join(".")}
const brand = d => registrable(d).split(".")[0];
const isOfficial = (h,p) => h===p || h.endsWith("."+p);
function skeleton(s){s=s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g,"");
  [["rn","m"],["vv","w"],["0","o"],["1","l"],["i","l"],["3","e"],["5","s"],["7","t"],["4","a"],["8","b"],["9","g"]].forEach(([a,b])=>{s=s.split(a).join(b)});
  return s.replace(/-/g,"")}
function osa(a,b){const d=[];for(let i=0;i<=a.length;i++){d[i]=[i]}for(let j=0;j<=b.length;j++)d[0][j]=j;
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){const c=a[i-1]===b[j-1]?0:1;
    d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);
    if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1)}return d[a.length][b.length]}

/* How a fake name differs from the real one, letter by letter (paypa1 vs paypal).
   Returns {ops:[{op,f,r,k}], marked:"paypa[1]"}; op = look | sub | swap | extra | missing */
const HOMO=[["rn","m"],["vv","w"],["0","o"],["1","l"],["i","l"],["l","i"],["3","e"],["5","s"],["7","t"],["4","a"],["8","b"],["9","g"],["1","i"],["0","q"]];
function letterChanges(fake,real){fake=fake.toLowerCase();real=real.toLowerCase();
  const n=fake.length,m=real.length,INF=1e9,d=[],bk=[];
  for(let i=0;i<=n;i++){d.push(new Array(m+1).fill(INF));bk.push(new Array(m+1).fill(null))}d[0][0]=0;
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){if(d[i][j]>=INF)continue;const c=[];
    if(i<n&&j<m)c.push([i+1,j+1,fake[i]===real[j]?0:1,fake[i]===real[j]?"same":"sub"]);
    for(const [a,b] of HOMO)if(fake.startsWith(a,i)&&real.startsWith(b,j))c.push([i+a.length,j+b.length,0.5,"look"]);
    if(i+1<n&&j+1<m&&fake[i]===real[j+1]&&fake[i+1]===real[j]&&fake[i]!==fake[i+1])c.push([i+2,j+2,1,"swap"]);
    if(i<n)c.push([i+1,j,1,"extra"]);if(j<m)c.push([i,j+1,1,"missing"]);
    for(const [ni,nj,cost,op] of c)if(d[i][j]+cost<=d[ni][nj]){d[ni][nj]=d[i][j]+cost;bk[ni][nj]=[i,j,op]}}
  const steps=[];let i=n,j=m;while(i||j){const [pi,pj,op]=bk[i][j];steps.unshift([op,fake.slice(pi,i),real.slice(pj,j)]);i=pi;j=pj}
  const ops=[];let marked="";
  for(const [op,f,r] of steps){if(op==="same"){marked+=f;continue}marked+="["+(f||"_")+"]";
    const same=ops.find(o=>o.op===op&&o.f===f&&o.r===r);if(same)same.k++;else ops.push({op,f,r,k:1})}
  return {ops,marked}}

function checkDomain(host,ctx="c_link"){
  const out=[];host=host.toLowerCase().replace(/^\.+|\.+$/g,"");if(!host)return out;
  let shown=host;
  if(host.includes("xn--")){shown=toUnicodeHost(host);out.push(F("HIGH","puny",{ctx,host,shown},[host]))}
  else if(/[^\x00-\x7f]/.test(host))out.push(F("HIGH","nonlatin",{ctx},[host]));
  for(const p of PROTECTED)if(isOfficial(host,p)||isOfficial(shown,p))return out;
  const reg=registrable(shown),label=reg.split(".")[0],tld=reg.split(".").pop(),tokens=new Set(shown.split(/[.\-_]/));
  for(const p of PROTECTED){const b=brand(p);if(b.length<3||["gov","com","org","post","165"].includes(b))continue;
    if(tokens.has(b)||(b.length>=5&&shown.includes(b))){out.push(F("HIGH","brandnot",{ctx,b,p,reg},[shown]));break}
    if(b.length>=5){let hit=null,dist=0,sk=false;
      // the whole name, and each part of a hyphenated name (rnicrosoft-support.com)
      for(const part of [label,...(label.includes("-")?label.split("-"):[])]){if(part.length<5||part===b)continue;
        const d2=osa(part,b),s2=skeleton(part)===skeleton(b);
        if(s2||d2===1||(d2===2&&b.length>=8)){hit=part;dist=d2;sk=s2;break}}
      if(hit){const lc=letterChanges(hit,b);
        out.push(F("CRITICAL","imitate",{ctx,p,reg,n:Math.max(dist,1),sk,b,ops:lc.ops,marked:lc.marked},[shown]));break}}}
  if(RISKY_TLD.has(tld)){out.forEach(f=>{if(f.key==="brandnot")f.severity="CRITICAL"});out.push(F("MEDIUM","risktld",{ctx,tld},[shown]))}
  if(SHORT.has(reg))out.push(F("MEDIUM","short",{ctx},[shown]));
  if(/(verify|secure|login|signin|account|update|confirm|wallet|unlock|support|service)[.\-]|[.\-](verify|secure|login|signin|account|update|confirm|wallet|unlock)/.test(shown))
    out.push(F("LOW","bait",{ctx},[shown]));
  if((shown.match(/\./g)||[]).length>=4)out.push(F("LOW","subs",{ctx},[shown]));
  return out}

function checkUrl(raw){
  const out=[];raw=raw.trim();if(!raw)return out;
  const scheme=(raw.match(/^([a-z][a-z0-9+.\-]*):/i)||[])[1];
  if(scheme&&!/^https?$/i.test(scheme)){if(/^(javascript|data|vbscript|file)$/i.test(scheme))out.push(F("HIGH","scheme",{s:scheme},[raw.slice(0,200)]));return out}
  let u;try{u=new URL(/^https?:\/\//i.test(raw)?raw:"http://"+raw)}catch(e){return[F("MEDIUM","invalid",{},[raw.slice(0,200)])]}
  const authority=(raw.replace(/^https?:\/\//i,"").split(/[\/?#]/)[0]);
  if(authority.includes("@"))out.push(F("CRITICAL","at",{},[raw.slice(0,200)]));
  const host=u.hostname.replace(/^\[|\]$/g,"");
  if(/^\d{1,3}(\.\d{1,3}){3}$/.test(host)||host.includes(":")){out.push(F("HIGH","ip",{},[raw.slice(0,200)]));return out}
  out.push(...checkDomain(host));
  const path=(u.pathname+u.search).toLowerCase();
  if(u.protocol==="http:"&&/login|signin|sign-in|password|verify|account|bank|pay/.test(path+host))out.push(F("MEDIUM","nohttps",{},[raw.slice(0,200)]));
  if(/\.(exe|scr|zip|rar|7z|iso|apk|msi|js|vbs|hta|lnk)$/.test(u.pathname.toLowerCase()))out.push(F("HIGH","download",{},[raw.slice(0,200)]));
  return out}
/* ===================== email parsing ===================== */
function decodeWords(s){return (s||"").replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g,(m,cs,enc,txt)=>{
  try{let bytes;if(enc.toUpperCase()==="B")bytes=Uint8Array.from(atob(txt),c=>c.charCodeAt(0));
    else{const t=txt.replace(/_/g," ");const arr=[];for(let i=0;i<t.length;i++){if(t[i]==="="&&/^[0-9a-f]{2}$/i.test(t.substr(i+1,2))){arr.push(parseInt(t.substr(i+1,2),16));i+=2}else arr.push(t.charCodeAt(i))}bytes=Uint8Array.from(arr)}
    return new TextDecoder(cs.toLowerCase()).decode(bytes)}catch(e){return m}}).replace(/\?=\s+=\?/g,"?==?")}
function splitHead(text){const i=text.search(/\n\s*\n/);return i<0?[text,""]:[text.slice(0,i),text.slice(i).replace(/^\s*\n/,"")]}
function parseHeaders(block){const h={};block.replace(/\n[ \t]+/g," ").split("\n").forEach(l=>{const m=l.match(/^([\w-]+):\s*(.*)$/);if(m){const k=m[1].toLowerCase();(h[k]=h[k]||[]).push(m[2])}});return h}
const hv = (h,k) => (h[k]||[])[0]||"";
function param(v,name){const m=v.match(new RegExp(name+'\\*?=\\s*"?([^";]+)"?',"i"));return m?decodeWords(decodeURIComponent(m[1].replace(/^utf-8''/i,""))):""}
function decodeBody(body,cte,charset){cte=(cte||"").toLowerCase();let bytes;
  if(cte.includes("base64")){try{bytes=Uint8Array.from(atob(body.replace(/\s+/g,"")),c=>c.charCodeAt(0))}catch(e){return body}}
  else if(cte.includes("quoted-printable")){const t=body.replace(/=\n/g,"");const arr=[];for(let i=0;i<t.length;i++){if(t[i]==="="&&/^[0-9a-f]{2}$/i.test(t.substr(i+1,2))){arr.push(parseInt(t.substr(i+1,2),16));i+=2}else{const c=t.charCodeAt(i);if(c<256)arr.push(c);else return t}}bytes=Uint8Array.from(arr)}
  else return body;
  try{return new TextDecoder((charset||"utf-8").toLowerCase()).decode(bytes)}catch(e){return new TextDecoder().decode(bytes)}}
function walk(head,body,acc,depth=0){
  const ct=hv(head,"content-type")||"text/plain",type=ct.split(";")[0].trim().toLowerCase(),disp=hv(head,"content-disposition");
  const fname=param(disp,"filename")||param(ct,"name");
  if(type.startsWith("multipart/")&&depth<8){const bd=param(ct,"boundary");if(!bd)return;
    body.split("--"+bd).slice(1).forEach(part=>{if(part.startsWith("--"))return;const [hb,bb]=splitHead(part.replace(/^\n/,""));walk(parseHeaders(hb),bb,acc,depth+1)});return}
  if(fname||/attachment/i.test(disp)){acc.att.push(fname||"(unnamed)");return}
  if(type==="message/rfc822"){const [hb,bb]=splitHead(body);walk(parseHeaders(hb),bb,acc,depth+1);return}
  const text=decodeBody(body,hv(head,"content-transfer-encoding"),param(ct,"charset"));
  if(type==="text/html")acc.html.push(text);else if(type.startsWith("text/"))acc.text.push(text)}
function parseAddr(v){v=decodeWords(v||"").trim();const m=v.match(/^(.*?)<([^>]+)>/);
  return m?{name:m[1].replace(/^["'\s]+|["'\s]+$/g,""),addr:m[2].trim()}:{name:"",addr:v.replace(/[<>]/g,"").trim()}}
const domOf = a => a.includes("@")?a.split("@").pop().toLowerCase():"";


function analyzeEmail(raw){
  raw=raw.replace(/\r\n?/g,"\n");const f=[],info=[];
  const looksHeaders=/^(?:[\w-]+:.*\n)+/m.test(raw.slice(0,3000))&&/^(from|received|subject|return-path|delivered-to|mime-version):/im.test(raw.slice(0,5000));
  let head={},acc={html:[],text:[],att:[]};
  if(looksHeaders){const [hb,bb]=splitHead(raw);head=parseHeaders(hb);walk(head,bb,acc)}
  else{(/<a\s|<html|<p[\s>]/i.test(raw)?acc.html:acc.text).push(raw);f.push(F("INFO","textonly"))}
  const from=parseAddr(hv(head,"from")),fromDom=domOf(from.addr),reply=parseAddr(hv(head,"reply-to")),replyDom=domOf(reply.addr),
        ret=parseAddr(hv(head,"return-path")),retDom=domOf(ret.addr),subject=decodeWords(hv(head,"subject"));
  const fromShown=(from.name?from.name+" ":"")+"<"+from.addr+">";
  if(looksHeaders){info.push(["i_from",fromShown]);if(reply.addr)info.push(["i_reply",reply.addr]);
    if(ret.addr)info.push(["Return-Path",ret.addr]);info.push(["i_subject",subject]);info.push(["i_date",hv(head,"date")])}
  if(fromDom)f.push(...checkDomain(fromDom,"c_sender"));
  const em=(from.name||"").match(/[\w.+-]+@([\w-]+\.)+[\w-]+/);
  if(em&&domOf(em[0])!==fromDom)f.push(F("HIGH","dispaddr",{name:from.name,addr:from.addr},[fromShown]));
  const own=new Set(PROTECTED.filter(p=>isOfficial(fromDom,p)).map(brand));
  for(const p of PROTECTED){const b=brand(p);if(b.length>=5&&!own.has(b)&&(from.name||"").toLowerCase().replace(/\s/g,"").includes(b)){
    f.push(F("HIGH","namebrand",{b,dom:fromDom||"?"},[fromShown]));break}}
  if(replyDom&&fromDom&&registrable(replyDom)!==registrable(fromDom))f.push(F("HIGH","replyto",{from:fromDom,reply:replyDom},[reply.addr]));
  if(retDom&&fromDom&&registrable(retDom)!==registrable(fromDom))f.push(F("LOW","retpath",{},[ret.addr]));
  const auth=(head["authentication-results"]||[]).join(" ").toLowerCase();
  if(auth){const r={};["spf","dkim","dmarc"].forEach(k=>{const m=auth.match(new RegExp("\\b"+k+"=(\\w+)"));r[k]=m?m[1]:"none"});
    info.push(["SPF / DKIM / DMARC",`spf=${r.spf} / dkim=${r.dkim} / dmarc=${r.dmarc}`]);
    const failed=Object.entries(r).filter(([k,v])=>["fail","softfail","permerror"].includes(v)).map(([k,v])=>k+"="+v);
    if(r.dmarc==="fail"||failed.length>=2)f.push(F("CRITICAL","authfail",{},failed));
    else if(failed.length)f.push(F("HIGH","authpart",{},failed));
    else if(Object.values(r).every(v=>v==="none"))f.push(F("MEDIUM","noauth"))}
  else if(looksHeaders)f.push(F("INFO","noauthhdr"));
  const links=[],forms=[];const known=new Set();let bodyText=acc.text.join(" ");
  acc.html.forEach(h=>{const doc=new DOMParser().parseFromString(h,"text/html");
    doc.querySelectorAll("a[href]").forEach(a=>{const href=a.getAttribute("href").trim();links.push({url:href,text:(a.textContent||"").replace(/\s+/g," ").trim()});known.add(href)});
    doc.querySelectorAll("form").forEach(fm=>forms.push(fm.getAttribute("action")||"(no action)"));bodyText+=" "+(doc.body?doc.body.textContent:"")});
  (acc.text.join(" ").match(/https?:\/\/[^\s<>"')\]]+/gi)||[]).forEach(u=>{u=u.replace(/[.,]+$/,"");if(!known.has(u)){known.add(u);links.push({url:u,text:""})}});
  const seen=new Set();
  links.forEach(l=>{if(/^(mailto:|tel:|#|cid:)/i.test(l.url))return;
    checkUrl(l.url).forEach(x=>{const k=x.key+"|"+l.url;if(!seen.has(k)){seen.add(k);if(!x.evidence.includes(l.url))x.evidence.push(l.url);f.push(x)}});
    if(l.text&&/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(l.text)){
      const sh=l.text.replace(/^https?:\/\//i,"").split("/")[0].toLowerCase();
      const rh=l.url.replace(/^https?:\/\//i,"").split(/[\/?#]/)[0].split("@").pop().split(":")[0].toLowerCase();
      if(rh&&registrable(sh)!==registrable(rh))f.push(F("CRITICAL","linktext",{text:l.text,real:rh},[`${l.text} → ${l.url}`]))}});
  if(forms.length)f.push(F("HIGH","form",{},forms));
  const hay=(subject+" "+bodyText).normalize("NFKC");const low=hay.toLowerCase();
  const words=[...new Set(URGENT.filter(w=>low.includes(w.toLowerCase())))];
  const hm=hay.match(MSG_RULES.find(r=>r[1]==="m_hurry")[2]);if(hm&&!words.some(w=>w.toLowerCase()===hm[0].toLowerCase()))words.push(hm[0]);
  if(words.length)f.push(F(words.length<3?"MEDIUM":"HIGH","urgency",{},words));
  acc.att.forEach(a=>{const lw=a.toLowerCase(),ext=lw.includes(".")?"."+lw.split(".").pop():"";
    if(/\.(pdf|docx?|xlsx?|jpg|png|txt)\.(exe|scr|js|vbs|bat|cmd|com|lnk|hta)$/.test(lw))f.push(F("CRITICAL","dblext",{a},[a]));
    else if(RISKY_ATT.has(ext))f.push(F("HIGH","riskatt",{a},[a]))});
  if(acc.att.length&&/password|密碼|パスワード|비밀번호|mot de passe|passwort|contraseña|password|senha|wachtwoord/i.test(hay)&&acc.att.some(a=>/\.(zip|rar|7z)$/i.test(a)))
    f.push(F("HIGH","pwzip",{},acc.att));
  if(looksHeaders)info.push(["i_att",acc.att.join(", ")||null]);
  sortF(f);const sc=score(f);return {verdict:verdict(sc),score:sc,info,findings:f,links}}

/* ===================== message (SMS / chat) checker ===================== */
const URL_RE=/\b(?:https?:\/\/[^\s<>"'，。、）)]+|(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|tw|top|xyz|shop|vip|cc|me|info|link|click|icu|cyou|life|site|online|live|store|fun|club|app|io|co|us|cn|hk|ph|sbs|cfd|buzz|rest|monster|jp|kr|fr|de|es|it|pt|nl|br|eu|uk)(?:\/[^\s<>"'，。、）)]*)?)/gi;
function analyzeMessage(text){
  const fs=[],t=text.normalize("NFKC");
  const urls=[...new Set((t.match(URL_RE)||[]).map(u=>u.replace(/[.,;:!?]+$/,"")))];
  urls.forEach(u=>{checkUrl(u).forEach(f=>{if(!f.evidence.length)f.evidence=[u];fs.push(f)})});
  MSG_RULES.forEach(([sev,key,re])=>{const m=t.match(re);if(m)fs.push(F(sev,key,{},["…"+m[0].slice(0,60)+"…"]))});
  const officialLink=u=>{try{const h=new URL(/^https?:\/\//i.test(u)?u:"http://"+u).hostname.toLowerCase();
      return isOfficial(h,"gov.tw")||PROTECTED.some(p=>isOfficial(h,p))}catch(e){return false}};
  const allOfficial=urls.length>0&&urls.every(officialLink);
  const topics=fs.filter(f=>TOPIC_KEYS.has(f.key));
  if(allOfficial){topics.forEach(f=>{f.severity="LOW"});fs.push(F("INFO","m_official",{},urls.slice(0,4)))}
  if(fs.some(f=>f.key==="m_family")&&fs.some(f=>f.key==="m_money"))fs.push(F("HIGH","m_famcombo"));
  if(urls.length&&topics.length&&!allOfficial)fs.push(F("HIGH","m_combo",{},urls.slice(0,4)));
  if(GOV_RE.test(t))fs.push(F("LOW","m_gov"));
  const phones=t.match(/\+(?!886)\d{1,3}[\s-]?\d{3,}[\d\s-]{4,}/g);
  if(phones)fs.push(F("LOW","m_foreign",{},phones.slice(0,3)));
  return {findings:sortF(fs),urls}}
