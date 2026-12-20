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
dialog:has(.rp){width:min(96vw,1210px);padding:0;max-height:96dvh;overflow:auto;background:radial-gradient(ellipse at 18% 0%,#203d50 0%,transparent 55%),#0b1929}
.rp{display:flex;flex-direction:column;max-height:calc(96dvh - 2px);padding:0 30px;font-variant-numeric:tabular-nums}
.rp>header{display:flex;align-items:center;gap:16px;padding:21px 0 14px}
.rp>header>svg{width:54px;height:54px;padding:10px;color:var(--gold);flex:none;border-radius:50%;border:1px solid var(--brass);outline:1px solid #bd9a5c66;outline-offset:3px;background:#0715216e}
.rp h2{margin:0;text-align:left;color:var(--gold);font-size:clamp(1.5rem,3.5vh,2.3rem)}
.rp>header p{margin:3px 0 0;font-size:.95rem}
.rp-stamp{margin-left:auto;text-align:right;white-space:nowrap}
.rp-stamp strong{font-size:1.35rem}
.rp small{display:block;color:var(--muted);font-weight:400;font-size:.8rem;text-transform:none;letter-spacing:normal}
.rp #rp-title:focus{outline:none}
.rp-nav{display:flex;flex:none;overflow:auto;border-bottom:1px solid var(--line);gap:10px}
.rp-nav button{padding:12px 20px;color:var(--muted);font-weight:700;border-bottom:3px solid transparent}
.rp-nav button[aria-pressed=true],.rp-nav button:hover{color:var(--gold);border-color:var(--gold);background:linear-gradient(0deg,#e8c27c1a,transparent)}
.rp-nav button:focus-visible,.rp-legend button:focus-visible{outline-offset:-3px}
#rp-body{overflow:auto;overscroll-behavior:contain;padding:4px 2px 10px}
.rp-table{overflow:auto}
.rp table{width:100%;border-collapse:collapse;font-size:.94rem;text-align:right}
.rp td,.rp th{padding:6px 10px;border-bottom:1px solid #b0cbe01a}
.rp tbody tr:hover{background-color:#88bbd10a}
.rp td{min-width:74px}
.rp th:first-child{text-align:left;width:26%;min-width:165px;padding-left:0}
.rp thead th{font-size:.83rem;color:var(--gold);padding-block:9px;line-height:1.15}
.rp-player{display:flex;gap:10px;align-items:center;padding-left:9px;border-left:3px solid var(--ink)}
.rp-player .badge{height:34px;width:32px;border-color:var(--ink)}
.rp-player>div{min-width:0}
.rp-player strong{display:block;overflow-wrap:anywhere;color:color-mix(in srgb,var(--ink) 45%,white)}
.rp p.rp-caption{font-size:.84rem;color:var(--muted);line-height:1.35}
.rp-tools{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:14px 0}
.rp-tools select{background:#14293b;color:var(--ivory);border:1px solid #b6976077;border-radius:3px;padding:7px 12px;font-weight:700;min-width:0;max-width:68%;font-size:.94rem;text-overflow:ellipsis}
.rp-tools label{font-size:.84rem;color:var(--muted);white-space:nowrap}
.rp-tools output{padding-left:6px;color:var(--gold);font-size:1rem;font-weight:700}
.rp-events{margin:0;display:grid;gap:4px 28px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));padding:0 4px}
.rp-events li{display:flex;align-items:center;gap:10px;padding:6px 0;font-size:.92rem}
.rp-events li::before{content:'';width:8px;height:8px;flex:none;background:var(--ink);transform:rotate(45deg);outline:1px solid #fff5}
.rp-events time{font-weight:700;color:var(--gold)}
.rp [data-time]{font-weight:700;color:var(--gold);padding:0;text-decoration:underline dotted #e8c27c77;text-underline-offset:3px}
.rp [data-time]:hover{text-decoration-style:solid}
.rp-graph{margin:16px 22px 29px 54px;height:clamp(190px,38vh,435px);position:relative;background:linear-gradient(#060e1880,#101d2b75)}
.rp-compact .rp-graph{height:clamp(70px,13vh,145px)}
.rp-graph input{opacity:0;position:absolute;inset:0;margin:0;width:100%;height:100%;cursor:crosshair}
.rp-graph:has(input:focus-visible){outline:2px solid var(--gold);outline-offset:4px}
.rp-lines,.rp-lines svg{position:absolute;inset:0;width:100%;height:100%}
.rp-lines svg{overflow:visible}
.rp-lines path{vector-effect:non-scaling-stroke;stroke:var(--ink);stroke-width:2.8px;fill:none;stroke-linejoin:round;filter:drop-shadow(0 1px 1px #020913)}
.rp-lines path[style*="183b78"]{filter:drop-shadow(0 0 1px #b3d6ff)}
.rp-lines>div{position:absolute;left:0;right:0;border-top:1px solid #bdccdf33}
.rp-lines small{position:absolute;right:calc(100% + 9px);top:0;transform:translateY(-50%)}
.rp-lines>span{position:absolute;top:0;bottom:0;border-left:1px solid #bdccdf1f}
.rp-lines time{position:absolute;top:calc(100% + 6px);transform:translateX(-50%);color:var(--muted);font-size:.8rem}
.rp-window{position:absolute;inset-block:0;min-width:1px;background:#e8c27c14;border-inline:1px dashed var(--brass)}
.rp button.rp-epoch{position:absolute;translate:-50% -50%;z-index:1;width:23px;height:19px;border:1.5px solid var(--ink);background:#091523;color:#fff7e4;font:bold 12px Georgia,serif;border-radius:4px}
.rp button.rp-epoch:hover{box-shadow:0 0 8px var(--ink)}
.rp-cursor{position:absolute;top:0;bottom:0;width:1px;background:#eee2c99c}
.rp-cursor i{position:absolute;width:9px;height:9px;background:var(--ink);border:1px solid var(--ivory);border-radius:50%;transform:translate(-50%,-50%)}
.rp-legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(144px,1fr));gap:4px}
.rp-legend button{padding:6px 8px;min-width:0;font-size:.87rem;justify-content:flex-start;gap:6px;background:#a6b6c112}
.rp-legend button:hover{background:#a6b6c12a}
.rp-legend button[aria-pressed=false]{opacity:.58;text-decoration:line-through}
.rp-legend button i{width:10px;height:10px;border-radius:50%;background:var(--ink);box-shadow:inset 0 0 0 1px #fff4;flex:none}
.rp-legend button span:not(.badge){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-legend button b{margin-left:auto;color:var(--ivory)}
.rp-options{display:flex;align-items:center;gap:7px 15px;flex-wrap:wrap;grid-column:1/-1}
.rp-legend label{display:flex;align-items:center;gap:5px;color:var(--muted);font-size:.81rem;padding:5px 0;cursor:pointer}
.rp-legend input{margin:0;accent-color:var(--brass)}
.rp-full .rp-plot{display:grid;grid-template-columns:minmax(0,1fr) minmax(202px,22%);align-items:center;gap:25px}
.rp-full .rp-legend{grid-template-columns:1fr;gap:7px}
.rp-full .rp-legend button{border-left:4px solid var(--ink);font-size:.96rem;text-align:left;gap:9px;padding:8px 10px}
.rp-full .rp-legend button i{display:none}
.rp-full .rp-legend .badge{height:39px;width:34px;border-color:var(--ink)}
.rp-full .rp-legend b{font-size:1.02rem}
.rp-full .rp-tools{justify-content:flex-start;flex-wrap:wrap}
.rp-full .rp-tools label{margin-left:auto}
.rp-quick,.rp-battle-strip,.rp-battle-strip span{display:flex;align-items:center;gap:6px}
.rp-quick button,.rp-battle-strip button,.rp-impact .rp-tools button{padding:8px 12px;border:1px solid #afbdd033;background:#ffffff04;font-size:.9rem;font-weight:600}
.rp-quick button[aria-pressed=true],.rp-battle-strip button[aria-pressed=true],.rp-quick button:hover,.rp-battle-strip button:hover,.rp-impact .rp-tools button:hover{border-color:var(--brass);background:#d7b16c16;color:var(--gold)}
.rp-battle-strip{margin:17px 0 6px;border-top:1px solid var(--line);padding-top:15px;flex-wrap:wrap}
.rp-battle-strip span{color:var(--gold);font:600 .91rem var(--title);margin-right:7px}
.rp-battle-strip button{flex:auto;font-size:.85rem;gap:9px}
.rp-battle-strip time{color:var(--gold)}
.rp-battle-strip b{color:var(--muted);font-weight:400}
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
.rp footer{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;padding:14px 0 18px;border-top:1px solid var(--line)}
.rp footer .action{font-size:.92rem;min-height:40px;padding:8px 13px}
.rp footer #final-deeds{margin-right:auto}
@media(max-height:820px){
  .rp-full .rp-legend .badge{height:28px;width:25px}
  .rp-full .rp-legend button{padding:6px 8px}
  .rp-impact .rp-tools{margin:0}
  .rp-impact h3{margin-top:10px}
  .rp-battle-totals{margin:7px 0}
  .rp-impact td,.rp-impact th{padding:4px 6px}
  .rp-bands{margin-top:9px;height:30px}
  .rp-battle-strip{margin:12px 0 5px;padding-top:12px}
  .rp-battles{padding-top:8px}
  .rp-graph{height:clamp(165px,36vh,300px)}
  .rp-legend{gap:4px}

  .rp>header{padding:14px 0 7px}
  .rp-tools{margin:7px 0}
  .rp footer{padding:10px 0 12px}
  .rp td,.rp th{padding-block:3px}
  .rp table,.rp small{line-height:1.12}
  .rp-player .badge{height:31px;width:30px}
  .rp-compact .rp-graph{height:clamp(68px,10vh,85px);margin-block:14px 22px}
  .rp-compact .rp-tools select{padding:5px 9px}
  .rp-legend button{padding-block:4px}
}
@media(max-width:1090px){
  .rp-quick button{font-size:.83rem;padding:8px}
  .rp-battle-strip span{display:none}
  .rp-battles{gap:2%;grid-template-columns:33% minmax(0,1fr)}
  .rp-impact td,.rp-impact th{padding-inline:4px}
  .rp-impact th:first-child{min-width:85px}
  .rp-impact strong{max-width:96px}
}
@media(max-width:950px){
  .rp-quick{display:none}
  .rp-nav button{padding-inline:12px}
  .rp-battles{display:flex;flex-direction:column;gap:15px}
  .rp-battles section{width:100%}
  .rp-battles section:first-child{max-width:390px}
  .rp-impact .rp-tools{flex-wrap:wrap}
  .rp-battle-strip button{font-size:.8rem;padding-inline:8px}
  .rp-full .rp-plot{display:block}
  .rp-full .rp-legend{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:760px){
  .rp{padding:0 12px}
  .rp>header{gap:9px}
  .rp>header>svg{width:28px;height:28px}
  .rp>header p,.rp-nav button{font-size:.84rem}
  .rp-nav{gap:2px}
  .rp-nav button{padding:9px}
  .rp-table th:first-child{position:sticky;left:0;background:#142737;min-width:130px}
  .rp td,.rp th{padding:6px}
  .rp-player{padding-left:6px}
  .rp-player .badge{display:none}
  .rp footer{display:grid;grid-template-columns:1fr 1fr;gap:5px}
  .rp footer .action{font-size:.8rem;padding:6px;min-height:36px}
  .rp footer #final-deeds{margin:0}
  .rp footer svg{display:none}
  .rp-legend{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:480px){
  .rp-stamp small,.rp>header>svg,.rp-full .rp-legend .badge{display:none}
  .rp-full .rp-legend button{font-size:.82rem;padding:6px}
  .rp-full .rp-legend label{grid-column:span 2}
  .rp-graph{margin-left:46px}
  .rp-battle-strip button{justify-content:space-between}
  .rp-battle-totals span{flex-direction:column;gap:1px;font-size:.76rem}
  .rp-impact .rp-tools .rp-view{width:100%}
  .rp-key{font-size:.73rem}
  .rp-events{grid-template-columns:1fr}
}
@media(max-height:460px){.rp{max-height:none}#rp-body{overflow:visible}}
`
