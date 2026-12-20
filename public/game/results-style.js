// Installed only while the report owns the shared dialog. No extra stylesheet
// requests are needed when playing the single-file offline edition.
export const reportStyle=`
.rp-history>p{text-align:center;margin:14px auto 18px;color:var(--muted)}
.rp-game{display:flex;width:100%;text-align:left;gap:14px;border-top:1px solid var(--line);padding:10px 6px}
.rp-game:hover{background:#ffffff0a}
.rp-game .badge{height:48px;width:43px;border-color:var(--ink)}
.rp-game strong{color:var(--gold);font-size:1.05rem}
.rp-game small{display:block;font-size:.83rem;text-transform:none;letter-spacing:0;color:var(--muted);font-weight:400;margin-top:3px}
.rp-game time{margin-left:auto;font-variant-numeric:tabular-nums}
.rp-history .row{margin-top:16px}
dialog:has(.rp){width:100vw;height:100dvh;max-width:none;max-height:none;overflow:auto;border:0;padding:0;background:linear-gradient(#070d1a78,#00051045 52%,#03081290);box-shadow:none}
dialog:has(.rp)::backdrop{background:#02071273;backdrop-filter:blur(1.5px)}
.rp{--gold:#f0d797;--muted:#bbc7de;--pad:clamp(14px,1.9vw,42px);--edge:clamp(14px,2.2vw,68px);
  display:flex;flex-direction:column;width:100%;height:100%;padding:6.6dvh var(--edge) 4dvh;color:#f6f4ed;font-variant-numeric:tabular-nums}
.rp>header,.rp-nav,.rp-stamp,.rp footer{display:flex;align-items:center}
.rp>header{margin:0 calc(-1 * var(--edge)) 3.1dvh;padding:0 var(--edge);flex:none;gap:1.6vw;
  background:linear-gradient(102deg,#202d45,#273550 32%,#141d34);border-block:1px solid #caac67;box-shadow:0 3px 18px #0009;text-shadow:0 2px 3px #050813}
.rp #rp-title{margin:-.28em 0;min-width:17vw;flex:none;position:relative;isolation:isolate;text-align:center;font:600 clamp(26px,2.7vw,58px)/1.65 Georgia,serif;color:var(--gold);letter-spacing:.01em;outline:none}
.rp #rp-title:before{content:'';position:absolute;inset:0 -1vw;z-index:-1;background:radial-gradient(ellipse closest-side,#080e1e 60%,transparent 105%);transform:scale(1.1,1.35)}
.rp-nav{gap:1vw}
.rp-nav:has(button:nth-child(5)){gap:.5vw;flex-wrap:wrap}
.rp-nav button{color:var(--gold);font:700 clamp(12px,1.04vw,21px) var(--title);letter-spacing:.105em;text-transform:uppercase;padding:.68em 1.35vw;text-shadow:0 2px 3px #050813}
.rp-nav button:is([aria-pressed=true],:hover),.rp-categories button:is([aria-pressed=true],:hover){
  background:linear-gradient(90deg,transparent,#3170a58f 24%,#4074acaa 60%,transparent);color:#fff2c2;text-shadow:0 1px 3px #081024,0 0 9px #bfe3ff8f}
.rp-stamp{font-size:clamp(12px,1.04vw,18px);margin-left:auto;gap:1vw;color:#e1e6f2}
.rp-stamp time{border-left:1px solid #fbe1ac59;padding-left:1vw;font-weight:bold;color:var(--gold)}
.rp small{display:block;color:var(--muted);font-weight:400;font-size:.87em;text-transform:none;letter-spacing:normal}
.rp button:focus-visible{outline-offset:-2px}
.rp-frame{display:flex;min-height:0;flex:1;position:relative;border:1px solid #d0b264;
  background:repeating-linear-gradient(45deg,#cadcff03 0 1px,transparent 1px 3px),radial-gradient(ellipse at 27% 0%,#334560,#232e46 52%,#141c31);
  box-shadow:0 0 0 2px #19181b,0 8px 25px #01030a85,inset 0 0 0 2px #e7d69d27,inset 0 0 45px #010b1d40}
.rp-frame:before,.rp-frame:after{content:'';position:absolute;width:42%;left:6%;height:2px;top:-1px;pointer-events:none;background:linear-gradient(90deg,transparent,#ffe7a1,transparent)}
.rp-frame:after{top:auto;bottom:-1px;left:auto;right:6%}
#rp-body,.rp aside,.rp-log,.rp-chat,.rp-stats,.rp-mini,.rp-chart,.rp-table,.rp-legend button,.rp-player>div{min-width:0;min-height:0}
#rp-body{flex:1;padding:var(--pad);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
#rp-body[data-section=Overview]{display:flex;flex-direction:column;gap:1.8vh}
.rp aside{display:flex;flex-direction:column;flex:0 0 24%;background:linear-gradient(165deg,#18233b,#090f21 85%);border-left:1px solid #0e1529;box-shadow:-5px 0 10px #080e212e;padding:var(--pad) 0 12px}
.rp-side-head,.rp-log,.rp-chat{padding:0 1.35vw}
.rp-side-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.rp h3{font:600 clamp(15px,1.15vw,24px) var(--title);letter-spacing:.045em}
.rp-side-head button{font-weight:700;color:var(--muted);border-bottom:1px solid transparent}
.rp-side-head button:is([aria-pressed=true],:hover){color:var(--gold);border-color:currentColor}
.rp-log,.rp-chat{overflow:auto;scrollbar-width:thin;overscroll-behavior:contain}
.rp-log button,.rp-chat p,.rp-log p{font-size:clamp(12px,1.04vw,18px);line-height:1.45;text-align:left;color:#e2e7f2;overflow-wrap:anywhere;padding:.6em 0}
.rp-log button{display:flex;align-items:baseline;justify-content:start;gap:.76em;width:100%;border-top:1px solid #c1d4ff10}
.rp-log button:hover{background-color:#b9d7ff0e;color:#fff1ce}
.rp-log time,.rp-chat time{white-space:nowrap;flex:none;color:#b9c4d9;font-size:.93em}
.rp-log strong{font-weight:600;color:var(--gold)}
.rp-log .rp-ending{border-top:1px solid var(--line);color:var(--gold);padding-block:14px}
.rp-ending svg{width:16px;height:16px;vertical-align:-2px}
.rp .rp-caption{font-size:clamp(12px,1vw,17px);line-height:1.45;color:var(--muted)}
.rp>.rp-caption{padding:.4em 1em;background:#090f21}
.rp-table{overflow:auto;scrollbar-width:thin}
.rp-network .rp-tools{margin-top:0}
.rp-network td{white-space:nowrap}
.rp-network p{margin-top:.7em;max-width:90ch}
.rp-network details{margin-top:1.2em;border-top:1px solid #bfcef745}
.rp-network summary{cursor:pointer;padding:.9em 0;color:var(--gold)}
#rp-body[data-section=Overview] .rp-table{flex:none}
.rp table{width:100%;border-collapse:collapse;font-size:clamp(12px,1.08vw,20px);text-align:center}
.rp td,.rp th{padding:clamp(5px,.83vh,13px) .5vw;border-bottom:1px solid #bfcef725}
.rp th[scope=row],.rp thead th{font-weight:500}
.rp th[scope=row],.rp thead th:first-child,.rp thead:has(+tbody .rp-team) th:nth-child(2){text-align:left}
.rp thead th{font-size:.88em;line-height:1.25;color:var(--gold);letter-spacing:.045em;text-transform:uppercase;vertical-align:middle}
.rp tbody tr:hover{background-color:#88bbfc12}
.rp tr.rp-divider{border-top:1px solid #dfc9927a}
.rp-team{color:#d5e0f6}
.rp-score{background:linear-gradient(90deg,#9dcbff30 var(--score),#16213b33 var(--score));font-weight:700}
.rp-player{display:flex;gap:.64em;align-items:center;width:clamp(131px,13.4vw,285px)}
.rp-player .badge{height:2.39em;width:2.39em;border:1.5px solid var(--ink);border-radius:50%;box-shadow:0 1px 4px #05091b}
.rp-player strong,.rp-player small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rp-player strong,.rp-legend button span,.rp-log strong[style]{color:color-mix(in srgb,var(--ink) 72%,white);text-shadow:0 1px 2px #050920}
.rp-player strong svg{width:1em;height:1em;vertical-align:-.1em;color:var(--gold);margin-left:.4em}
.rp-player small{margin-top:1px;font-size:.8em}
.rp-statistics{height:100%;display:flex;gap:1.25vw}
.rp-categories{flex:none;display:flex;flex-direction:column;gap:.55em;align-items:flex-start;border-right:1px solid #beac795c;padding-right:1.15vw}
.rp-categories button{width:100%;text-align:left;justify-content:start;padding:.65em .77em;text-transform:uppercase;letter-spacing:.06em;font-size:clamp(11px,1.04vw,19px);color:#e2e7ed}
.rp-stats{flex:1}
.rp-stats .rp-table{overflow-x:auto}
.rp-stats table{font-size:clamp(12px,1.01vw,20px)}
.rp-stats td,.rp-stats th{padding-block:1.25vh;padding-inline:.4vw}
.rp-stats thead th{letter-spacing:.025em}
.rp-stats tbody td:not(.rp-team){padding-right:1.25em;position:relative}
.rp-stats .rp-player{width:clamp(112px,11.5vw,215px)}
.rp-star{position:absolute;top:50%;translate:0 -52%;font-size:.87em;margin-left:.27em;text-shadow:0 0 6px #f7b54366}
.rp-star,.rp-caption span{color:#ffe083}
.rp-stats p:first-of-type{margin-top:2.5vh}
.rp-tools{display:flex;align-items:center;gap:8px;margin:13px 0;justify-content:space-between}
.rp-tools select{color:#f1e4bb;border:1px solid #d8c38bba;background:#10182b;padding:.37em .72em;min-width:0;max-width:64%;font-size:clamp(12px,1.1vw,20px);text-overflow:ellipsis}
.rp-tools output{color:var(--gold);font-weight:bold;font-size:clamp(13px,1.18vw,23px)}
.rp-events{margin:0;display:grid;gap:4px 18px;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));padding:0 3px}
.rp-events li{display:flex;align-items:center;gap:10px;padding:5px 0;font-size:clamp(12px,1.03vw,18px)}
.rp-events li:before{content:'';width:7px;height:7px;flex:none;background:var(--ink);rotate:45deg;outline:1px solid #fff5}
.rp-events time,.rp [data-time]{font-weight:700;color:var(--gold);padding:0}
.rp [data-time]{text-decoration:underline dotted #e8c27c77;text-underline-offset:3px}
.rp [data-time]:hover{text-decoration-style:solid}
.rp-mini{flex:1}
.rp-chart{display:flex;flex-direction:column;height:100%;min-height:172px;font-size:clamp(12px,1.05vw,19px)}
.rp-full{min-height:360px}
.rp-chart .rp-tools{margin:0;gap:1.4vw}
.rp-chart select{min-width:15vw}
.rp-expand{margin-right:auto;color:var(--gold)}
.rp-expand svg{width:1.15em}
.rp-symbols,.rp-symbols span{display:flex;align-items:center;gap:1.8vw}
.rp-symbols{background:#0b1429a3;padding:.41em 1.45vw}
.rp-symbols span{gap:.4em}
.rp-symbols svg,.rp-symbols b{color:var(--gold);width:1.26em;height:1.26em}
.rp-symbols b{font:700 1.1em Georgia,serif}
.rp-graph{flex:1;min-height:72px;margin:2.5vh 1.8em 2.7em 4.45em;position:relative;background:linear-gradient(#121f331f,#0815333d)}
.rp-graph input{opacity:0;position:absolute;inset:0;margin:0;width:100%;height:100%;cursor:crosshair}
.rp-graph:has(input:focus-visible){outline:2px solid var(--gold);outline-offset:4px}
.rp-lines,.rp-lines svg,.rp-marks{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.rp-lines svg{overflow:visible}
.rp-lines path{vector-effect:non-scaling-stroke;stroke:var(--ink);stroke-width:2.4px;fill:none;stroke-linejoin:round;filter:drop-shadow(0 1px 1px #020913)}
.rp-lines path[style*="183b78"]{filter:drop-shadow(0 0 1px #c9e6ff)}
.rp-lines>div{position:absolute;left:0;right:0;border-top:1px solid #c4d3ed3b}
.rp-lines small{position:absolute;right:calc(100% + .67em);top:0;transform:translateY(-50%);font-size:.94em}
.rp-lines>span{position:absolute;top:0;bottom:0;border-left:1px solid #bdccdf33}
.rp-lines time{position:absolute;top:calc(100% + 5px);transform:translateX(-50%);color:var(--muted);font-size:.94em}
.rp-window{position:absolute;inset-block:0;min-width:2px;background:#f8d27c22;border-inline:1px dashed var(--brass)}
.rp-marks button{position:absolute;translate:-50% -50%;pointer-events:auto;width:23px;height:20px;border-radius:4px;color:color-mix(in srgb,var(--ink) 75%,white);font:bold 15px Georgia,serif;text-shadow:0 1px 2px #000,1px 0 3px #010615,-1px -1px 2px #000;background:#0b1527b0}
.rp-marks button svg{width:16px;height:16px;stroke-width:2.3;filter:drop-shadow(0 1px 1px #040a13)}
.rp-marks button:is(:hover,:focus-visible,[aria-pressed=true]){box-shadow:0 0 0 1px var(--gold),0 0 10px var(--ink);background:#0b1428;z-index:2}
.rp-cursor{position:absolute;top:0;bottom:0;width:1px;background:#eee2c99c}
.rp-cursor i{position:absolute;width:9px;height:9px;background:var(--ink);border:1px solid var(--ivory);border-radius:50%;transform:translate(-50%,-50%)}
.rp-filters{display:flex;gap:2vw;margin-top:1.3vh}
.rp-filters>div:first-child{flex:1;min-width:0}
.rp-filters h4{margin:0 0 .44em;color:#f1e4bf;text-transform:uppercase;font-size:.93em;letter-spacing:.09em;font-weight:500}
.rp-legend,.rp-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.35vh 1.5vw}
.rp-legend button{justify-content:start;gap:.65em;padding:.33em .2em;font-weight:600}
.rp-legend button:hover,.rp-options label:hover{background:#adc6fd17}
.rp-legend button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-legend button b{margin-left:auto;color:#f6f5ef}
.rp-legend button[aria-pressed=false]{opacity:.53}
.rp-legend button i,.rp-options input{margin:0;appearance:none;display:grid;place-items:center;width:1.16em;height:1.16em;flex:none;border:1px solid #d7c48f;background:#080f2270;cursor:pointer}
.rp-legend button[aria-pressed=true] i:after,.rp-options input:checked:after{content:'';margin-top:-.14em;width:.32em;height:.68em;rotate:45deg;border:solid var(--gold);border-width:0 2px 2px 0}
.rp-options{align-content:start;grid-template-columns:auto auto;column-gap:1.6vw;border-left:1px solid #cfb57673;padding-left:2vw}
.rp-options h4{grid-column:span 2}
.rp-options label{display:flex;align-items:center;gap:.58em;padding:.33em 0;cursor:pointer}
.rp-compact .rp-tools{border-top:1px solid #bdcce029;padding-top:1.5vh}
.rp-compact .rp-graph{margin-top:1.8vh;margin-bottom:2.25em}
.rp-compact .rp-legend{grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:.6vw;font-size:.95em}
.rp-compact .rp-filters{margin-top:0}
.rp-compact .rp-legend button{padding:.22em .28em;background:#94bbf608}
.rp-compact .rp-legend button i{width:.6em;height:.6em;border:none;border-radius:50%;background:var(--ink);box-shadow:0 0 0 1px #ffffff42}
.rp-compact .rp-legend button i:after{display:none}
.rp-impact .rp-tools button{border:1px solid #afbdd033;background:#ffffff04;font-size:.9rem;font-weight:600}
.rp-impact .rp-tools button:hover{border-color:var(--brass);background:#d7b16c16;color:var(--gold)}
.rp-battles{display:grid;grid-template-columns:minmax(275px, min(40%,51vh)) minmax(0,1fr);align-items:center;gap:3%;padding:13px 0 3px}
.rp-map{position:relative;isolation:isolate;border:1px solid var(--brass);margin:4px;outline:1px solid #b5905860;outline-offset:3px}
.rp-map canvas{display:block;width:100%;height:auto}
.rp-map button,.rp-town,.rp-site{position:absolute;translate:-50% -50%}
.rp-town{display:grid;place-content:center;width:28px;height:28px;background:#09151dee;border:2px solid var(--ink);color:var(--ink);box-shadow:0 2px 6px #0a171c}
.rp-map button{width:26px;height:26px;border-radius:50%;color:#ffdbc4;background:#451e15eb;border:1.5px solid #ffab6e;font-size:.86rem;font-weight:700;box-shadow:0 1px 6px #070e16a6}
.rp-map button[aria-pressed=true],.rp-map button:hover{background:var(--gold);color:#241913;border-color:#ffe6bc;outline:1px solid #fff2c9;outline-offset:4px;z-index:2;box-shadow:0 0 0 5px #482a11a3}
.rp-key,.rp-range{display:flex;align-items:center;gap:7px;font-size:.82rem;color:var(--muted);margin:11px 0 0;justify-content:center}
.rp-site,.rp-key i,.rp-key b{background:#f7e9b2;width:11px;height:11px;rotate:45deg;box-shadow:0 0 0 2px #352818}
.rp-key i,.rp-key b{margin-left:11px}
.rp-key b{background:#d36335;border:1px solid #fbad72;border-radius:50%}
.rp-impact .rp-tools{justify-content:flex-start;margin-top:0;gap:5px}
.rp-impact .rp-tools select{flex:auto;text-align:center}
.rp-impact .rp-tools button{padding:7px}
.rp-impact .rp-tools button.rp-view{padding-inline:12px;gap:2px;color:var(--gold);border-color:var(--brass)}
.rp-impact h3{margin-top:18px;font-size:1.15rem}
.rp-impact h3 time{float:right;font:700 1.12rem 'DM Sans',Arial,sans-serif;color:var(--ivory)}
.rp-battle-totals{margin:12px 0 9px;display:grid;grid-template-columns:repeat(3,1fr);background:#010a1470;border-block:1px solid #99b2d025}
.rp-battle-totals span{padding:7px;display:flex;align-items:center;justify-content:center;gap:9px;color:#d1d9e1;font-size:.85rem}
.rp-battle-totals b{color:var(--ivory);font-size:1.29rem}
.rp-impact th:first-child{min-width:103px;width:23%}
.rp-impact td,.rp-impact th{min-width:0;white-space:nowrap;padding:7px}
.rp-impact thead th{font-size:.79rem}
.rp-impact strong{display:block;border-left:3px solid var(--ink);padding-left:9px;max-width:155px;overflow:hidden;text-overflow:ellipsis}
.rp-gain{color:#87dfbe}.rp-loss{color:#ffa38d}
.rp-bands{height:40px;position:relative;margin:15px 7px 0;border-bottom:1px solid #a4b5c26b;background:repeating-linear-gradient(90deg,#9fb1bd29 0 1px,transparent 1px 10%)}
.rp-bands button{position:absolute;bottom:0;translate:-50%;width:8px;min-height:6px;padding:0;background:#8a9caa;border:1px solid #112334}
.rp-bands button[aria-pressed=true],.rp-bands button:hover{background:var(--gold);border-color:#fbe1b2;z-index:1}
.rp-range{justify-content:space-between;margin:4px 0 0}
.rp footer{gap:1vw;flex-wrap:wrap;margin-top:2.25vh}
.rp footer .action{background:linear-gradient(#27324f,#111931);border:1px solid #bba16a78;box-shadow:0 3px 8px #0008;border-radius:0;color:var(--gold);text-shadow:0 1px 2px #091021;text-transform:uppercase;font:600 clamp(12px,1.04vw,18px) 'DM Sans',Arial,sans-serif;letter-spacing:.04em;min-width:11vw;min-height:2.75em;padding:.53em 1.35em}
.rp footer .gold,.rp footer button:is(:hover,[aria-pressed=true]){background:linear-gradient(#335887,#1b3251);border-color:#c7b279b3}
.rp footer svg{width:1.15em;height:1.15em}
.rp footer #final-deeds{margin-left:auto}
@media(max-height:840px){
  .rp{padding-block:5dvh 3dvh}
  .rp>header{margin-bottom:2.7vh}
  #rp-body,.rp aside{padding-block:2.4vh}
  .rp-impact .rp-tools{margin:0}
  .rp-impact h3{margin-top:10px}
  .rp-battle-totals{margin:7px 0}
  .rp-impact td,.rp-impact th{padding:4px 6px}
  .rp-bands{margin-top:9px;height:30px}
  .rp-battles{padding-top:8px}
  .rp td,.rp th{padding-block:4px}
  .rp-stats td,.rp-stats th{padding-block:1.18vh}
  .rp-compact .rp-tools{padding-top:0;border:0}
}
@media(max-width:1190px){
  .rp{--pad:1.55vw}
  .rp-nav button{padding-inline:1.05vw}
  .rp-player{width:130px}
  .rp-player .badge{height:2.2em;width:2.2em}
  .rp-stats .rp-player{width:110px}
  .rp-stats .badge{width:1.9em;height:1.9em}
  .rp-stats thead th{font-size:10.5px}
  .rp-battles{gap:2%;grid-template-columns:33% minmax(0,1fr)}
  .rp-impact td,.rp-impact th{padding-inline:4px}
  .rp-impact th:first-child{min-width:85px}
  .rp-impact strong{max-width:96px}
}
@media(max-height:680px){
  .rp{padding-block:3.8dvh 2.6dvh}
  .rp>header{margin-bottom:2.4vh}
  .rp footer{margin-top:2vh}
  .rp-player .badge{height:29px;width:29px}
  .rp td,.rp th{padding-block:3px}
  .rp td,.rp th,.rp small{line-height:1.15}
  .rp-compact{min-height:160px}
  #rp-body[data-section=Overview]{gap:1.35vh}
}
@media(max-width:970px){
  .rp>header{gap:1vw}
  .rp-stamp{font-size:0}
  .rp-stamp time{border:0;font-size:13px}
  .rp-statistics{display:block}
  .rp-categories{border:0;padding:0;flex-direction:row;flex-wrap:wrap;gap:3px;margin-bottom:9px}
  .rp-categories button{width:auto}
  .rp-battles{display:flex;flex-direction:column;gap:15px}
  .rp-battles section{width:100%}
  .rp-battles section:first-child{max-width:390px}
  .rp-impact .rp-tools{flex-wrap:wrap}
  .rp-options{grid-template-columns:auto}
  .rp-options h4{grid-column:auto}
  .rp-symbols{gap:1vw}
  .rp-compact .rp-legend{grid-template-columns:repeat(3,minmax(0,1fr))}
  .rp-compact{min-height:187px}
  .rp th[scope=row]{position:sticky;left:0;background:#202d44;z-index:1}
  .rp thead th{letter-spacing:0}
}
@media(max-width:800px){
  .rp{--pad:14px;--edge:10px;padding-block:2vh}
  .rp>header{flex-wrap:wrap;justify-content:space-between;margin-bottom:2vh}
  .rp #rp-title{font-size:24px;margin:0;line-height:1.36}
  .rp-stamp{font-size:12px}
  .rp-nav{order:1;width:100%;justify-content:space-between}
  .rp-nav button{font-size:clamp(9px,2.6vw,13px);letter-spacing:.025em;flex:1;padding:.6em .18em}
  .rp-frame{display:block;overflow:auto}
  #rp-body{overflow:visible}
  .rp aside{padding:12px;max-height:260px}
  .rp-full{height:max(400px,52dvh)}
  .rp-mini{flex:none}
  .rp-compact{min-height:220px}
  .rp footer{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:8px}
  .rp footer .action{font-size:11px;padding:6px;min-height:30px}
  .rp footer #final-deeds{margin:0}
  .rp footer svg,.rp-symbols{display:none}
  .rp-graph{margin-inline:3.45em 1.35em}
  .rp-key{font-size:.73rem}
  .rp-impact .rp-tools .rp-view{width:100%}
  .rp-battle-totals span{flex-direction:column;gap:1px;font-size:.76rem}
}
@media(max-width:520px){
  .rp-filters{display:block}
  .rp-options{grid-template-columns:1fr 1fr;border:0;margin-top:8px;padding:0}
  .rp-options h4{grid-column:span 2}
  .rp-full{height:470px}
  .rp-compact .rp-legend{grid-template-columns:1fr 1fr}
  .rp-compact select{max-width:49%}
  .rp-legend button{gap:.35em}
  .rp-player{width:111px}
  .rp-player .badge{display:none}
}
@media(max-height:480px){.rp{height:auto;min-height:100%}.rp-frame{min-height:368px}.rp aside{max-height:440px}.rp-chart{min-height:390px}.rp-compact{min-height:200px}}
`
