/*
 * WebPage.h
 *
 * Die komplette Steuerseite (HTML + CSS + JS + SVG) als eine einzige Datei.
 * Kommunikation per WebSocket auf Port 81 (siehe Protokoll in SnackTrain.ino).
 */
#pragma once

static const char INDEX_HTML[] PROGMEM = R"rawliteral(<!DOCTYPE html>
<html lang="de"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#0c1022">
<title>SnackTrain</title>
<style>
html,body{margin:0;height:100%;background:radial-gradient(circle at 50% 30%,#24325e,#0c1022 72%);color:#f6ecd4;
font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none;
-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;overscroll-behavior:none}
html{overflow-y:scroll;scrollbar-width:none}html::-webkit-scrollbar{display:none}
body{height:calc(100% + 8px)}
#w{position:fixed;top:0;right:0;bottom:0;left:0;box-sizing:border-box;padding:2.5vmin;padding:max(2.5vmin,env(safe-area-inset-top)) max(2.5vmin,env(safe-area-inset-right)) max(2.5vmin,env(safe-area-inset-bottom)) max(2.5vmin,env(safe-area-inset-left))}
#s{display:block;width:100%;height:100%;cursor:grab}
#s:active{cursor:grabbing}
text{font-weight:800;fill:#f6ecd4}
.lbl{font-size:10px;fill:#9aa3bd}
.dir{font-size:11px;letter-spacing:3px}
#num{font-size:30px;transition:fill .2s}
#sub{font-size:9px;letter-spacing:1.5px;fill:#9aa3bd}
.f #num{fill:#4ade80}.r #num{fill:#fb923c}
#lamp{fill:#ef4444;animation:bl 1s steps(2) infinite}
#lamp.on{fill:#4ade80;animation:none;filter:drop-shadow(0 0 4px #4ade80)}
@keyframes bl{50%{opacity:.25}}
#gear{cursor:pointer}
#gear:active{transform:scale(.9);transform-origin:166px 34px}
#gr{animation:sp 6s linear infinite paused;transform-origin:166px 34px}
.f #gr,.r #gr{animation-play-state:running}
@keyframes sp{to{transform:rotate(360deg)}}
#dlg{position:fixed;top:0;right:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;background:rgba(5,8,20,.6);
-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
[hidden]{display:none!important}
.card{width:88vw;max-width:340px;box-sizing:border-box;padding:18px 20px;border-radius:22px;background:#232a3e;border:2px solid #e9b949;
box-shadow:0 12px 40px #0008;animation:pop .2s ease-out}
@keyframes pop{from{transform:scale(.85);opacity:0}}
h2{margin:0 0 12px;font-size:20px}
.sec{font-size:12px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#e9b949;margin:0 0 8px}
.auto{border:2px dashed #3fb27f;border-radius:16px;padding:12px 14px 2px;margin:0 0 16px;background:#3fb27f14}
.auto .sec{color:#5fd39c}
.auto input[type=range]{accent-color:#3fb27f;margin-bottom:12px}
.note{margin:0 0 10px;font-size:12.5px;line-height:1.4;color:#b9c0d4}
.row{display:flex;align-items:center;justify-content:space-between;margin:0 0 14px;font-size:15px}
input[type=range]{width:100%;margin:0 0 16px;accent-color:#e9b949;height:28px}
.row input{display:none}
.row>b,.sw{margin-left:12px}
.sw{flex:none;width:48px;height:28px;border-radius:14px;background:#4b5470;position:relative;transition:background .2s}
.sw:after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#f6ecd4;transition:transform .2s}
.row input:checked+.sw{background:#e9b949}
.row input:checked+.sw:after{transform:translateX(20px)}
button{width:100%;padding:12px;border:0;border-radius:14px;background:#e63946;color:#fff;font:inherit;font-size:16px;font-weight:800}
button:active{transform:scale(.97)}
#fw{margin:14px 0 0;text-align:center;font-size:11px;color:#9aa3bd}
</style>
</head><body>
<div id="w">
<svg id="s" viewBox="0 0 200 400" preserveAspectRatio="xMidYMid meet">
<defs>
<linearGradient id="pl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f3750"/><stop offset="1" stop-color="#1a1f30"/></linearGradient>
<linearGradient id="br" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".5" stop-color="#e9b949"/><stop offset="1" stop-color="#9a6510"/></linearGradient>
<radialGradient id="ba" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#ff9a9a"/><stop offset=".45" stop-color="#e63946"/><stop offset="1" stop-color="#7f1020"/></radialGradient>
</defs>
<rect x="4" y="4" width="192" height="392" rx="30" fill="url(#pl)" stroke="url(#br)" stroke-width="4"/>
<circle cx="22" cy="22" r="2.5" fill="#e9b949"/><circle cx="178" cy="22" r="2.5" fill="#e9b949"/>
<circle cx="22" cy="378" r="2.5" fill="#e9b949"/><circle cx="178" cy="378" r="2.5" fill="#e9b949"/>
<circle id="lamp" cx="38" cy="34" r="7"/>
<text x="100" y="38" text-anchor="middle" style="font-size:11px;letter-spacing:2px">SNACKTRAIN</text>
<g id="gear">
<circle cx="166" cy="34" r="20" fill="transparent"/>
<g id="gr"><circle cx="166" cy="34" r="9" fill="none" stroke="#e9b949" stroke-width="5" stroke-dasharray="3.5 3.57"/>
<circle cx="166" cy="34" r="7.5" fill="#e9b949"/><circle cx="166" cy="34" r="3" fill="#232a3e"/></g>
</g>
<text class="dir" x="100" y="68" text-anchor="middle">▲ VOR</text>
<text class="dir" x="100" y="344" text-anchor="middle">▼ RÜCK</text>
<g id="tk" stroke="#6b7493" stroke-width="2" stroke-linecap="round"></g>
<rect x="14" y="84" width="8" height="232" rx="4" fill="#0b0e18"/>
<rect id="bf" x="14" y="200" width="8" height="0" fill="#4ade80"/>
<rect id="bv" x="14" y="200" width="8" height="0" fill="#fb923c"/>
<rect x="91" y="76" width="18" height="248" rx="9" fill="#0b0e18" stroke="#000" stroke-width="1"/>
<path d="M80 200l-7-5v10zM120 200l7-5v10z" fill="#e9b949"/>
<g id="hd" transform="translate(0 200)">
<rect x="94" y="-6" width="12" height="12" rx="3" fill="#3b4258"/>
<rect x="26" y="-15" width="136" height="30" rx="15" fill="url(#br)" stroke="#7a5512" stroke-width="2"/>
<rect x="40" y="-3" width="104" height="6" rx="3" fill="#00000030"/>
<circle cx="162" cy="0" r="19" fill="url(#ba)" stroke="#7f1020" stroke-width="2"/>
<circle cx="156" cy="-6" r="5" fill="#fff" opacity=".45"/>
</g>
<text id="num" x="100" y="374" text-anchor="middle">0</text>
<text id="sub" x="100" y="389" text-anchor="middle">HALT</text>
</svg>
</div>
<div id="dlg" hidden><div class="card">
<h2>⚙️ Einstellungen</h2>
<div class="sec">📱 WLAN-Steuerung</div>
<div class="row"><span>Max. Geschwindigkeit</span><b id="vt">60 %</b></div>
<input type="range" id="vm" min="10" max="100" step="5" value="60">
<label class="row"><span>Hebel springt auf 0 zurück</span><input type="checkbox" id="sp"><i class="sw"></i></label>
<div class="auto">
<div class="sec">🔁 Automatik-Modi 2 &amp; 3</div>
<p class="note">Gilt <b>nicht</b> für diese WLAN-Steuerung. Mit diesem Tempo fährt die Lok, wenn sie in Modus 2 (vorwärts) oder Modus 3 (rückwärts) eingeschaltet wird.</p>
<div class="row"><span>Automatik-Tempo</span><b id="at">50 %</b></div>
<input type="range" id="am" min="10" max="100" step="5" value="50">
</div>
<button id="ok">Fertig</button>
<p id="fw"></p>
</div></div>
<script>
(()=>{
const $=i=>document.getElementById(i),S=$('s'),H=$('hd'),BF=$('bf'),BV=$('bv'),N=$('num'),U=$('sub'),L=$('lamp'),D=$('dlg'),VM=$('vm'),VT=$('vt'),SP=$('sp'),AM=$('am'),AT=$('at');
const Z=200,R=116;
let pos=0,cfg={v:60,s:1,a:50},drag=null,ws=null,anim=0;
// Skala
let t='';for(let v=-100;v<=100;v+=10){const y=Z-v*R/100,m=v%50==0;
t+=`<line x1="${m?52:64}" y1="${y}" x2="84" y2="${y}"/><line x1="116" y1="${y}" x2="${m?148:136}" y2="${y}"/>`;
if(m)t+=`<text class="lbl" x="46" y="${y+3.5}" text-anchor="end" stroke="none">${Math.abs(v)}</text>`}
$('tk').innerHTML=t;
function draw(){
const y=Z-pos*R/100,e=Math.round(pos*cfg.v/100);
H.setAttribute('transform','translate(0 '+y.toFixed(1)+')');
BF.setAttribute('y',pos>0?y:Z);BF.setAttribute('height',pos>0?Z-y:0);
BV.setAttribute('height',pos<0?y-Z:0);
N.textContent=Math.abs(e)+'%';
U.textContent=(e>0?'VOR':e<0?'RÜCK':'HALT')+' · MAX '+cfg.v+'%';
S.setAttribute('class',e>0?'f':e<0?'r':'');
}
function svgY(ev){const p=S.createSVGPoint();p.x=ev.clientX;p.y=ev.clientY;return p.matrixTransform(S.getScreenCTM().inverse()).y}
function set(v){v=Math.max(-100,Math.min(100,v));if(Math.abs(v)<4)v=0;
if((v==0)!=(pos==0)&&navigator.vibrate)navigator.vibrate(12);pos=v;draw()}
function down(e){
if(e.target.closest&&e.target.closest('#gear')){openDlg();return}
const y=svgY(e),hy=Z-pos*R/100;
drag={id:e.pointerId,o:Math.abs(y-hy)<24?hy-y:0};
cancelAnimationFrame(anim);try{S.setPointerCapture(e.pointerId)}catch(x){}move(e);e.preventDefault()}
function move(e){if(drag&&e.pointerId==drag.id)set((Z-(svgY(e)+drag.o))*100/R)}
function up(e){if(!drag||e.pointerId!=drag.id)return;drag=null;if(cfg.s)spring()}
if(window.PointerEvent){
S.addEventListener('pointerdown',down);S.addEventListener('pointermove',move);
['pointerup','pointercancel','lostpointercapture'].forEach(n=>S.addEventListener(n,up));
}else{ // aeltere iOS-Versionen ohne Pointer Events
const tw=f=>e=>{const t=e.changedTouches[0];f({pointerId:1,clientX:t.clientX,clientY:t.clientY,target:e.target,preventDefault:()=>e.preventDefault()})};
S.addEventListener('touchstart',tw(down),{passive:false});S.addEventListener('touchmove',tw(move),{passive:false});
S.addEventListener('touchend',tw(up));S.addEventListener('touchcancel',tw(up));
S.addEventListener('mousedown',down);addEventListener('mousemove',move);addEventListener('mouseup',up);
}
function spring(){const s=pos,t0=performance.now();cancelAnimationFrame(anim);
const f=t=>{const k=Math.min(1,(t-t0)/380);pos=k<1?s*Math.pow(1-k,3):0;draw();if(k<1)anim=requestAnimationFrame(f)};
anim=requestAnimationFrame(f)}
function stop(){drag=null;cancelAnimationFrame(anim);pos=0;draw()}
// Einstellungen
function sync(){VM.value=cfg.v;VT.textContent=cfg.v+' %';SP.checked=!!cfg.s;AM.value=cfg.a;AT.textContent=cfg.a+' %'}
function save(){cfg.v=+VM.value;cfg.s=SP.checked?1:0;cfg.a=+AM.value;sync();draw();if(ws&&ws.readyState==1)ws.send('s:'+cfg.v+','+cfg.s+','+cfg.a)}
function openDlg(){sync();D.hidden=false}
VM.oninput=()=>{VT.textContent=VM.value+' %'};AM.oninput=()=>{AT.textContent=AM.value+' %'};VM.onchange=save;AM.onchange=save;SP.onchange=save;
$('ok').onclick=()=>{save();D.hidden=true;if(cfg.s&&!drag)spring()};
D.addEventListener('pointerdown',e=>{if(e.target==D)$('ok').onclick()});
// WebSocket
function conn(){
const w=ws=new WebSocket('ws://'+(location.hostname||'192.168.4.1')+':81/');
const guard=setTimeout(()=>{if(w.readyState!=1)w.close()},4000); // haengender Verbindungsaufbau
w.onopen=()=>{clearTimeout(guard);L.classList.add('on')};
w.onclose=()=>{clearTimeout(guard);L.classList.remove('on');if(ws==w)setTimeout(conn,1000)};
w.onerror=()=>w.close();
ws.onmessage=e=>{const m=String(e.data);if(m[0]=='c'){const a=m.slice(2).split(',');cfg.v=+a[0]||60;cfg.s=+a[1];
if(a.length>2&&!drag){cancelAnimationFrame(anim);pos=+a[2]||0}if(a[3])$('fw').textContent='Firmware v'+a[3];if(a[4])cfg.a=+a[4]||50;sync();draw()}};
}
setInterval(()=>{if(ws&&ws.readyState==1)ws.send('t:'+Math.round(pos))},100);
// Display aus / Tab im Hintergrund: mit Rueckfederung anhalten, sonst weiterfahren
document.addEventListener('visibilitychange',()=>{if(document.hidden&&cfg.s)stop()});
// Pull-to-Refresh verhindern: Chrome -> touchmove blockieren; Androids Captive-Portal-App
// (SwipeRefreshLayout) -> Seite immer 1px nach unten gescrollt halten, dann loest es nicht aus
const pin=()=>{if((window.pageYOffset||0)<1)window.scrollTo(0,1)};
window.addEventListener('scroll',pin);window.addEventListener('resize',pin);setTimeout(pin,50);
document.addEventListener('touchmove',e=>{if(e.target.tagName!='INPUT')e.preventDefault()},{passive:false});
document.addEventListener('contextmenu',e=>e.preventDefault());
pin();draw();conn();
})();
</script>
</body></html>)rawliteral";
