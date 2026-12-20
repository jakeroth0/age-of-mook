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
dialog:has(.rp){width:min(96vw,1120px);padding:0;max-height:96dvh;overflow:auto;background:radial-gradient(ellipse at 18% 0%,#254457 0%,transparent 55%),#0b1826}
.rp{display:flex;flex-direction:column;max-height:calc(96dvh - 2px);padding:0 26px;font-variant-numeric:tabular-nums}
.rp>header{display:flex;align-items:center;gap:16px;padding:21px 0 14px}
.rp>header>svg{width:44px;height:44px;color:var(--gold);flex:none}
.rp h2{margin:0;text-align:left;color:var(--gold);font-size:clamp(1.5rem,3.5vh,2.3rem)}
.rp>header p{margin:3px 0 0;font-size:.95rem}
.rp-stamp{margin-left:auto;text-align:right;white-space:nowrap}
.rp-stamp strong{font-size:1.35rem}
.rp small{display:block;color:var(--muted);font-weight:400;font-size:.8rem;text-transform:none;letter-spacing:normal}
.rp #rp-title:focus{outline:none}
.rp-nav{display:flex;flex:none;overflow:auto;border-bottom:1px solid var(--line);gap:10px}
.rp-nav button{padding:11px 14px;color:var(--muted);font-weight:700;border-bottom:3px solid transparent}
.rp-nav button[aria-pressed=true],.rp-nav button:hover{color:var(--gold);border-color:var(--gold);background:linear-gradient(0deg,#e8c27c1a,transparent)}
.rp-nav button:focus-visible,.rp-legend button:focus-visible{outline-offset:-3px}
#rp-body{overflow:auto;overscroll-behavior:contain;padding:4px 2px 10px;scrollbar-gutter:stable}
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
.rp-graph{margin:18px 12px 26px 62px;height:clamp(155px,36vh,350px);position:relative;background:linear-gradient(#080f171f,#080f1785)}
.rp-compact .rp-graph{height:clamp(70px,13vh,145px)}
.rp-graph input{opacity:0;position:absolute;inset:0;margin:0;width:100%;height:100%;cursor:crosshair}
.rp-graph:has(input:focus-visible){outline:2px solid var(--gold);outline-offset:4px}
.rp-lines,.rp-lines svg{position:absolute;inset:0;width:100%;height:100%}
.rp-lines svg{overflow:visible}
.rp-lines path{vector-effect:non-scaling-stroke;stroke:color-mix(in srgb,var(--ink) 81%,white);stroke-width:2.5px;fill:none;stroke-linejoin:round}
.rp-lines>div{position:absolute;left:0;right:0;border-top:1px solid #bdccdf33}
.rp-lines small{position:absolute;right:calc(100% + 9px);top:0;transform:translateY(-50%)}
.rp-lines>span{position:absolute;top:calc(100% + 5px);color:var(--muted);font-size:.76rem}
.rp-lines>span:last-child{right:0}
.rp-cursor{position:absolute;top:0;bottom:0;width:1px;background:#eee2c99c}
.rp-cursor i{position:absolute;width:9px;height:9px;background:var(--ink);border:1px solid var(--ivory);border-radius:50%;transform:translate(-50%,-50%)}
.rp-legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(144px,1fr));gap:4px}
.rp-legend button{padding:6px 8px;min-width:0;font-size:.87rem;justify-content:flex-start;gap:6px;border-radius:3px;background:#a6b6c112}
.rp-legend button:hover{background:#a6b6c12a}
.rp-legend button[aria-pressed=false]{opacity:.58;text-decoration:line-through}
.rp-legend button i{width:10px;height:10px;border-radius:50%;background:var(--ink);box-shadow:inset 0 0 0 1px #fff4;flex:none}
.rp-legend button span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rp-legend button b{margin-left:auto;color:var(--ivory)}
.rp footer{display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;padding:14px 0 18px;border-top:1px solid var(--line)}
.rp footer .action{font-size:.92rem;min-height:40px;padding:8px 13px}
.rp footer #final-deeds{margin-right:auto}
@media(max-height:780px){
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
  .rp-stamp small,.rp>header>svg{display:none}
  .rp-events{grid-template-columns:1fr}
}
@media(max-height:460px){.rp{max-height:none}#rp-body{overflow:visible}}
`
