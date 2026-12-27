'use strict';
const template=`
<style>
:host{all:initial!important;position:fixed!important;top:0!important;bottom:0!important;left:0!important;right:0!important;inset:0!important;display:block!important;z-index:2147483647!important;pointer-events:none!important}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
[hidden]{display:none!important}
#frame{--red:#df2636;--pad:clamp(14px,4vw,34px);width:100%;height:100%;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;font:16px/1.32 "LingTube Roboto",Roboto,sans-serif;pointer-events:auto;color-scheme:light}
#frame.dark{--red:#ff7280;color-scheme:dark}
#frame.web{background:transparent;pointer-events:none}
.web header,.web main{display:none}
#return{display:none}
.web #return{display:flex;position:absolute;bottom:18px;right:14px;pointer-events:auto;background:#20232d;color:#fff;padding:0 16px;box-shadow:0 4px 12px #0004}
button,input{font:inherit;color:inherit;border:none;accent-color:var(--accent)}
button{display:flex;align-items:center;justify-content:center;gap:7px;padding:0 4px;min-width:46px;min-height:46px;border-radius:15px;background:none;font-weight:500;cursor:pointer}
button:active{background:var(--soft);transform:scale(.92)}
button.active{color:var(--red);background:var(--soft)}
button:disabled{opacity:.44}
svg{width:25px;height:25px;flex:none}
header,.line,nav,.buttons,.bar{display:flex;justify-content:space-between;align-items:center}
header{height:clamp(56px,9vh,84px);padding:0 var(--pad);flex:none}
#google{border-radius:26px;margin-right:auto}
#google b{color:#3676e2;font-weight:700}
#heading{overflow-wrap:anywhere;min-width:0}
main{display:flex;min-height:0;flex:1;position:relative}
#player,aside{flex:1;min-width:0;overflow:auto;padding:4px var(--pad) 12px;overscroll-behavior:contain}
#inner{display:flex;flex-direction:column;justify-content:space-between;min-height:100%;gap:8px}
#cover{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:clamp(124px,min(51vw,34vh),460px);overflow:hidden}
#cover img{position:absolute;width:100%;height:100%;object-fit:cover;top:0;left:0;inset:0}
#cover svg{width:54px;height:54px;color:white}
/* Reserve both title lines so the seek bar and transport never shift on a skip. */
.meta:before,.caption{grid-area:1/1;min-width:0}
.meta:before{content:"";font-size:var(--title-size);height:calc(var(--title-height,2.60em) + 1.45 * var(--artist-size) + 6px)}
.meta{display:grid;align-items:center;text-align:center;position:relative;padding-inline:clamp(35px,4vw,58px)}
#heart{position:absolute;top:calc(50% - 23px);right:-6px;color:var(--muted)}
#heart.active{color:#ff695d;background:none}
#heart.active svg{fill:currentColor}
h1,h2,p{margin:0}
.meta{--title-size:clamp(21px,5.9vw,34px)}h1{font-size:var(--title-size);line-height:1.30;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
p{font-size:15px;line-height:1.45;color:var(--muted);margin:6px 0;overflow-wrap:anywhere}
.meta{--artist-size:clamp(16px,4vw,21px)}.caption p{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#progress{width:100%;margin:0;height:28px;display:block}
.bar{color:var(--muted);font-size:14px;font-weight:500;font-variant-numeric:tabular-nums}
.buttons{justify-content:space-evenly}
.buttons button{width:clamp(54px,16vw,90px);height:clamp(54px,16vw,90px);border-radius:50%}
.buttons svg{width:clamp(29px,7vw,42px);height:clamp(29px,7vw,42px)}
#play{width:clamp(64px,19vw,100px);height:clamp(64px,19vw,100px)}
nav{padding:6px 0 0;border-top:1px solid var(--line)}
nav button{flex:1;flex-direction:column;gap:4px;font-size:clamp(14px,3.8vw,20px);min-height:55px}
nav svg{width:28px;height:28px}
aside{display:none}
.open aside{position:absolute;display:block;top:0;left:0;right:0;bottom:0;inset:0;z-index:4}
h2{font-size:22px}
.row,.entry{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)}
.entry{justify-content:space-between;min-height:59px}
.entry input{background:var(--soft);border-radius:12px;padding:10px;min-width:24px;min-height:24px}
form{display:flex;gap:6px;margin:12px 0}
form input{min-width:0;flex:1;padding:12px;border:1px solid var(--line);background:var(--soft);border-radius:13px;font-size:16px}
form button{color:white;background:#006967}
.item{flex:1;justify-content:flex-start;text-align:left;min-width:0;padding:0;gap:12px}
.item span{min-width:0;flex:1}
.item b{font-size:16px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
small{display:block;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:3px;font-size:14px;font-weight:400}
.item img{width:31%;max-width:210px;aspect-ratio:16/9;object-fit:cover;border-radius:9px;background:var(--soft)}
.action{width:100%;min-height:48px;background:var(--soft);margin:9px 0;padding:8px;font-size:15px}
#notice{position:absolute;left:50%;transform:translateX(-50%);top:8px;width:max-content;max-width:93%;padding:8px 14px;background:#262a34;color:#fff;border-radius:14px;pointer-events:none;font-size:15px;z-index:6}
@media(min-width:535px) and (min-aspect-ratio:1/1){
#frame{--pad:clamp(13px,2.4vw,38px)}
aside,.open aside{position:static;display:block;border-left:1px solid var(--line);flex:.93}
.meta{--title-size:clamp(21px,2.7vw,36px)}
#player,aside{padding-top:12px}
}
@media(max-height:560px) and (min-width:535px){
header{height:48px}
#inner{gap:2px}
#player,aside{padding-top:4px;padding-bottom:3px}
.meta{--title-height:1.30em}
.meta{--title-size:17px}h1{white-space:nowrap;text-overflow:ellipsis;display:block}
.meta{--artist-size:13px}.caption p{margin:2px 0}
.buttons button,#play{width:46px;height:46px}
.buttons svg{width:26px;height:26px}
nav{padding:2px 0 0}
nav button{font-size:13px;min-height:43px;gap:0}
nav svg{height:22px}
#progress{height:18px}
.bar{font-size:12px}
#google{min-height:40px}
}
@media(max-width:350px){#google{padding:0 9px;font-size:14px}header{gap:0}header button{min-width:40px}nav button{font-size:13px}}
@media(max-height:635px) and (max-width:534px){#cover{height:26vh}#inner{gap:5px}.meta{--title-size:19px}#play{height:60px;width:60px}nav{padding-top:3px}}

#frame{--bg:#eff8f7;--ink:#082c40;--muted:#37596a;--soft:#0c64720e;--line:#0c566628;--a:#000;--accent:var(--a);--glow:#000;--veil:#f2faf9;isolation:isolate;overflow:hidden}
#frame.dark{--bg:#051424;--ink:#f6fbff;--muted:#c0d2dd;--soft:#b8e9ff15;--line:#bbe0f334;--a:#fff;--glow:var(--a);--veil:#061827}
#sky{position:absolute;top:0;left:0;right:0;bottom:0;inset:0;pointer-events:none;overflow:hidden;z-index:-1;background:radial-gradient(ellipse at 17% 14%,#ffd7b9,transparent 48%),linear-gradient(136deg,#dcf5ef,#a1d4dd 48%,#e4f9f5)}
.dark #sky{background:radial-gradient(ellipse at 8% 12%,#815449,transparent 48%),linear-gradient(130deg,#253d54,#094859 58%,#07212a)}
#sky canvas{position:absolute;top:0;left:0;right:0;bottom:0;inset:0;width:100%;height:100%;object-fit:cover;opacity:0}
#sky:after{content:"";position:absolute;top:0;left:0;right:0;bottom:0;inset:0;background:linear-gradient(180deg,
  #f4fbfa76 0%,#f4fbfa45 13%,#f4fbfa4d 32%,#f4fbfaa6 43%,#f4fbfaa0 49%,
  #f4fbfa83 58%,#f4fbfa64 68%,#f4fbfa95 81%,#f4fbfaa4 100%)}
.dark #sky:after{background:linear-gradient(180deg,#03152487,#0315244d 23%,#031524b6 44%,#031524a6 56%,#03152471 69%,#0315249c 80%,#031524bd)}
#frame:not(.dark){--ink:#041e2d;--muted:#122f40;--line:#082c403d}
#frame.dark{--muted:#e1eef6}
#frame:not(.dark) .caption,#frame:not(.dark) .bar,#frame:not(.dark) #upnext,#frame:not(.dark) nav,#frame:not(.dark) #rows{text-shadow:0 1px 4px #ffffff91}
.dark .caption,.dark .bar,.dark #upnext,.dark nav,.dark #rows{text-shadow:0 1px 5px #001521}
#frame:not(.dark) #nextLabel{color:color-mix(in srgb,var(--a) 60%,#041e2d)}
#frame:not(.dark) #play{box-shadow:0 0 0 1px #fffa inset,0 0 0 6px #ffffff38,0 5px 24px #06263748}
#frame:not(.dark) .buttons button:not(#play) svg{filter:drop-shadow(0 1px 3px #ffffff99)}
.dark .buttons button:not(#play) svg{filter:drop-shadow(0 1px 3px #001521)}
/* The foreground stays sharp. Fade in the softer backdrop at the title baseline. */
#sky #skyB,#sky .soft{pointer-events:none;
  mask-image:linear-gradient(transparent calc(var(--end-title,47vh) - 4px),#0009 calc(var(--end-title,47vh) + 19px),black calc(var(--end-title,47vh) + 66px));
  }
#sky .soft{position:absolute;top:0;left:0;right:0;bottom:0;inset:0;z-index:1;background:linear-gradient(#eff8f77a,#eff8f790 68%,#eff8f7c5)}
.dark #sky .soft{background:linear-gradient(#04162566,#04162592 68%,#041625c4)}

.web #sky,.large #sky{display:none}
.screen #sky{clip-path:polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,var(--x) var(--y),var(--x) var(--bot),var(--end) var(--bot),var(--end) var(--y),var(--x) var(--y))}
header{position:relative;gap:clamp(4px,1.25vw,18px);background:linear-gradient(180deg,#ffffff69,#ffffff33);border:0}
.dark header{background:linear-gradient(180deg,#0615239c,#0a1d2c6b)}
header:after{content:"";position:absolute;bottom:0;left:0;right:0;height:1px;opacity:.87;background:linear-gradient(90deg,transparent,var(--glow) 20%,var(--glow) 82%,transparent);box-shadow:0 0 10px var(--glow)}
#rail{pointer-events:none;position:absolute;display:block}
#rail{top:0;left:0;right:0;bottom:0;inset:0;overflow:hidden}
#rail:after{content:'';position:absolute;left:11%;width:68%;bottom:7%;height:2px;background:linear-gradient(90deg,transparent,var(--glow) 45%,transparent);transform:rotate(-5deg);filter:drop-shadow(0 0 3px var(--glow));opacity:.6}
header button{z-index:1}
button{transition:transform .14s}
#google,#google.connected{color:var(--ink);font-size:clamp(15px,2.65vw,30px);font-weight:500;padding:0 3px;background:none}
#google.connected b{color:var(--a)}
#google b{font-size:1.33em}
#heading,#nextLabel{display:flex;align-items:center;gap:.66em}
#heading:before,#nextLabel:before{display:inline-block;content:'';margin-left:.2em;width:.85em;height:.72em;transform:skewX(-25deg);background:repeating-linear-gradient(90deg,var(--a) 0 15%,transparent 15% 34%)}
#cover{border-radius:clamp(12px,2vw,24px);box-shadow:0 9px 22px -10px #00233762,0 0 18px color-mix(in srgb,var(--glow) 19%,transparent);background:radial-gradient(ellipse at 15% 22%,#f5b37d,transparent 51%),linear-gradient(140deg,#316f80,#004851 63%,#062539)}
#cover:not(.screen #cover):after{content:'';position:absolute;top:0;left:0;right:0;bottom:0;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px #fff4;pointer-events:none}
#cover img{pointer-events:none}
#prior{z-index:1}
#shutter{position:absolute;top:0;left:0;right:0;bottom:0;inset:0;pointer-events:none;z-index:2;opacity:0;transform:skewX(-26deg);--h:205;--edge:hsl(var(--h) 100% 91%)}
#shutter.reverse{transform:skewX(26deg)}
#shutter i{position:absolute;inset-block:-2%;width:72%;background:linear-gradient(var(--angle,135deg),hsl(var(--h) 98% 82%),hsl(var(--h) 82% 55%) 36%,hsl(var(--h) 78% 34%) 82%,hsl(var(--h) 75% 23%));box-shadow:inset 2px 0 var(--edge),inset -2px 0 hsl(var(--h) 100% 81% / .78),0 0 15px hsl(var(--h) 95% 68% / .6)}
#shutter i:before{content:"";position:absolute;inset-block:0;width:11%;background:linear-gradient(90deg,#02151f88 40%,hsl(var(--h) 80% 57% / .38) 40%)}
#bladeL:before{left:100%}
#bladeR:before{right:100%;transform:scaleX(-1)}
#shutter i:after{content:"";position:absolute;inset-block:0;width:2px;background:#ffffff55}
#bladeL{--angle:225deg;right:calc(50% - .5px);transform-origin:right}
#bladeL:after{left:9%}
#bladeR:after{right:9%}
#bladeR{left:calc(50% - .5px);transform-origin:left}
h1{font-weight:700;letter-spacing:normal}
.caption p{font-size:var(--artist-size);margin:3px 0;font-weight:500}
#play{background:var(--a);color:var(--bg);box-shadow:0 0 0 1px #fff3 inset,0 0 0 6px color-mix(in srgb,var(--glow) 9%,transparent),0 4px 24px color-mix(in srgb,var(--glow) 36%,transparent);transition:transform .15s}
#shuffle[aria-pressed=true],#video[aria-pressed=true]{color:var(--a);background:color-mix(in srgb,var(--glow) 23%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--glow) 32%,transparent),0 0 16px color-mix(in srgb,var(--glow) 12%,transparent)}
#progress{appearance:none;background:transparent;cursor:pointer;--track:linear-gradient(90deg,var(--glow) var(--pct,0%),color-mix(in srgb,var(--muted) 33%,transparent) var(--pct,0%))}
#progress::-moz-range-track{height:5px;border-radius:5px;background:var(--track)}
#progress::-webkit-slider-runnable-track{height:5px;border-radius:5px;background:var(--track)}
#progress::-moz-range-thumb{border-radius:50%;background:var(--glow);width:16px;height:16px;border:0;box-shadow:0 0 10px color-mix(in srgb,var(--glow) 65%,transparent)}
#progress::-webkit-slider-thumb{appearance:none;border-radius:50%;background:var(--glow);width:16px;height:16px;margin-top:-5.5px;box-shadow:0 0 10px color-mix(in srgb,var(--glow) 65%,transparent)}
#upnext{width:100%;align-items:center;gap:14px;min-width:0;border-top:1px solid var(--line);border-radius:0;padding:10px 0;text-align:left;justify-content:flex-start}
#upnext img{width:26%;aspect-ratio:16/9;object-fit:cover;border-radius:10px}
#upnext span{flex:1;min-width:0}
#nextLabel{font-size:clamp(11px,2.6vw,17px);letter-spacing:.15em;text-transform:uppercase;color:var(--a);margin:0 0 4px;font-weight:700}
#nextTitle{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:clamp(15px,3.45vw,25px)}
time{font-variant-numeric:tabular-nums;font-weight:500;font-size:.92em;white-space:nowrap;color:var(--muted)}
.open aside{background:var(--veil)}
#query,.entry input,select,.action{background-color:color-mix(in srgb,var(--bg) 85%,var(--a) 7%)}
option{background:var(--bg);color:var(--ink)}
.row{content-visibility:auto;contain-intrinsic-size:auto 84px}
#rows{overflow:hidden}
#rows .window{position:relative;overflow-anchor:none}
#rows .window .row{position:absolute;inset-inline:0;content-visibility:visible;overflow:hidden;padding-block:6px}
#rows .window .item{height:100%}
#rows .window img{max-height:100%}
#rows .window b{font-size:clamp(16px,2.1vw,26px)}
@media(min-width:535px) and (min-aspect-ratio:1/1){
 #upnext{display:none}
 #player{flex:1.15}
 .open aside{background:color-mix(in srgb,var(--veil) 88%,transparent)}
 header{height:clamp(54px,8vh,100px)}
 header button{min-width:clamp(46px,6.3vw,94px);min-height:clamp(42px,5.3vh,76px)}
 header svg{width:clamp(24px,3.3vw,48px);height:clamp(24px,3.3vw,48px)}
 #frame:not(.open) aside{padding-top:clamp(15px,7.7vh,106px)}
 #cover{height:min(27vw,36vh,480px)}
 #heading{font-size:clamp(22px,3vw,42px)}
 .item b{font-size:clamp(16px,2.3vw,32px)}
 small,.row time{font-size:clamp(14px,1.9vw,26px)}
 .row{padding-block:clamp(10px,1.85vh,26px)}
 #frame:not(.open) #rows{margin-top:2.6vh}
 #frame:not(.open) .item img{width:36%}
}
@media(min-height:720px) and (min-width:535px){
 .buttons button,#play{width:min(9.5vh,12vw,136px);height:min(9.5vh,12vw,136px)}
 .buttons svg,#heart svg{width:clamp(33px,4vw,58px);height:clamp(33px,4vw,58px)}
 nav svg{height:clamp(28px,3.2vw,48px);width:clamp(28px,3.2vw,48px)}
 .meta{--title-size:clamp(30px,4vw,58px)}
 .meta{--artist-size:clamp(20px,2.3vw,33px)}
 .bar,nav button{font-size:clamp(17px,2vw,28px)}
 nav{padding-top:1.5vh}
 #player{padding-block:clamp(14px,3vh,64px) 2vh}
}
@media (min-width:535px) and (max-height:620px){
 header{height:48px}
 #cover{height:clamp(68px,calc(100vh - 250px),26vw)}
 nav{padding:2px 0 0}
 #frame:not(.open) aside{padding-top:12px}
 #frame:not(.open) #rows{margin-top:4px}
 .row{padding-block:7px}
 #heading{font-size:20px}
}
@media (max-aspect-ratio:1/1) and (min-height:636px){
 #cover{height:min(51.5vw,calc(100vh - 492px),34vh);min-height:132px}
 #inner{padding-top:clamp(0px,calc(12vh - 82px),55px)}
}
@media(max-aspect-ratio:1/1) and (min-height:900px){
 header{height:8vh}
 header button{min-height:6.1vh;min-width:8.3vh}
 header svg{height:4.4vh;width:4.4vh}
 #google,#google.connected{font-size:clamp(18px,4.1vw,31px)}
 #cover{height:min(53vw,32vh)}
 .meta{--title-size:clamp(29px,7.6vw,55px)}
 .meta{--artist-size:clamp(19px,4.4vw,29px)}
}
@media(max-height:690px){#upnext{display:none}}
@media(max-height:585px) and (max-width:534px){#inner{gap:2px}#cover{height:23vh}.meta{--title-size:18px}nav button{min-height:49px}}
#hole{display:none;position:fixed;pointer-events:none;border-radius:16px;box-shadow:0 0 0 220vmax var(--bg)}
#frame.screen{background:transparent;isolation:isolate}
.screen #hole{display:block;z-index:-1}
.screen #cover{background:none;filter:none;box-shadow:none}
.screen #cover>*,.large header,.large aside,.large #inner>:not(#cover){display:none}
.large #cover{position:fixed;z-index:6;top:0;left:0;right:0;bottom:0;inset:0;width:100%;height:100%;border-radius:0;transform:none}
.large #hole{border-radius:0}

select{font:inherit;font-size:15px;color:var(--ink);background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:10px;min-height:46px;max-width:59%}
#streamInfo{font-variant-numeric:tabular-nums;background:var(--soft);border-radius:12px;padding:12px}
#frame{font-synthesis:none}
.item b,#nextTitle{font-weight:500}
#settings .entry,#settings p,#settings select{font-weight:400}
#appVersion{font-variant-numeric:tabular-nums;text-align:center;padding:14px 0 6px;border-top:1px solid var(--line);color:var(--muted);font-size:14px;line-height:1.6}
#appVersion strong{display:block;font-weight:700;color:var(--ink);font-size:16px}
#frame.split #cover{box-shadow:0 3px 9px #00233732}
#frame.split #play{box-shadow:0 0 0 3px color-mix(in srgb,var(--glow) 12%,transparent)}
#frame.split .buttons button:not(#play) svg,#frame.split #rail:after{filter:none}
#frame.split header:after,#frame.split #shuffle,#frame.split #video{box-shadow:none}
#frame.split .caption,#frame.split .bar,#frame.split nav,#frame.split #rows,#frame.split #upnext{text-shadow:none}
#frame.split #shutter{display:none}
#frame.split button{transition:none}
@media(max-aspect-ratio:1/1){
 #frame.split #player{padding-top:clamp(16px,2.8vh,20px)}
 #frame.split #inner{padding-top:0}
 #frame.split #cover{height:min(51.75vw,calc(100vh - 420px),31vh);min-height:106px}
 #frame.split .meta{--title-size:clamp(18px,5.35vw,29px);--artist-size:clamp(14px,3.9vw,21px);padding-inline:34px}
 #frame.split #title{display:-webkit-box;-webkit-line-clamp:2;white-space:normal}
 #frame.split .meta:before{--title-height:2.6em}
}
@media(max-aspect-ratio:1/1) and (max-height:760px){
 #frame.split #upnext{display:none}
}
@media(max-aspect-ratio:1/1) and (max-height:540px){
 #frame.split #player{padding-top:16px;padding-bottom:5px}
 #frame.split #cover{height:min(46vw,25vh);min-height:76px}
 #frame.split #inner{gap:3px}
}
@media(max-aspect-ratio:1/1) and (max-height:455px){
 #frame.split #cover{height:clamp(50px,calc(100vh - 333px),106px);min-height:50px}
 #frame.split header{height:46px}
 #frame.split .buttons button{height:48px;width:48px}
 #frame.split .meta{--title-size:16px;--artist-size:13px}
}
/* Keep transport controls reachable when the launcher allocates a short pane. */
#frame.split #inner{height:100%}
#frame.split #inner>:not(#cover){flex-shrink:0}
#frame.split #cover{flex-shrink:1}
@media(min-width:535px) and (min-aspect-ratio:1/1) and (min-height:561px){
 #frame.split #player{padding-block:clamp(16px,2.6vh,20px) 8px}
 #frame.split #inner{gap:5px;padding-top:0}
 #frame.split #cover{height:min(26vw,34vh,480px);min-height:98px}
 #frame.split .meta{--title-size:clamp(20px,min(3vw,4.5vh),42px);--artist-size:clamp(15px,2.8vh,26px)}
 #frame.split .buttons button,#frame.split #play{width:clamp(60px,10vh,110px);height:clamp(60px,10vh,110px)}
}
@media(min-width:535px) and (min-aspect-ratio:1/1) and (max-height:560px){
 #frame.split #player{padding-top:clamp(6px,calc(10vh - 24px),16px)}
 #frame.split #cover{min-height:55px}
}
@media(max-width:534px) and (min-height:480px) and (max-height:760px){
 #frame.split:not(.large) #player{padding-top:4.7vh;padding-bottom:6px}
 #frame.split #inner{padding-top:0;height:100%;gap:6px}
 #frame.split:not(.large) #inner #cover{height:51.75vw;max-height:calc(100vh - 335px);min-height:65px;flex-shrink:1}
 #frame.split #upnext{display:none}
}
#frame.large #inner #cover{height:100%;max-height:none;width:100%}
.screen #cover{background:#10161b;color:white}
.screen #cover:before{content:'Đang tải video…';font-size:15px}
@supports not (width:clamp(1px,2vw,3px)){
#frame{--pad:4vw}header{height:54px}#cover{height:30vh}#frame .meta{--title-size:20px;--artist-size:15px}
#play{width:66px;height:66px}
}
#frame #prev,#frame #next{color:#000}
#frame.dark #prev,#frame.dark #next{color:#fff}
#frame #prev svg,#frame #next svg{filter:none}
#frame #eq{position:absolute;left:-7px;top:calc(50% - 23px);height:46px;width:46px;min-width:46px;z-index:2;font-size:13px;font-weight:700;letter-spacing:.45px;padding:0;color:var(--muted)}
#eq span{display:grid;place-items:center;border:1.5px solid currentColor;border-radius:10px;min-width:34px;height:30px}
#eq[aria-pressed=true] span{background:var(--a);color:var(--bg);border-color:transparent}
#eq:disabled{opacity:.46}
#frame .meta,#frame.split .meta{padding-left:clamp(40px,4vw,58px);padding-right:clamp(40px,4vw,58px)}
#frame #effects{width:44px;min-width:44px;height:25px;min-height:25px;appearance:none;-webkit-appearance:none;border:0;border-radius:20px;position:relative;background:#7c898e;cursor:pointer}
#frame #effects:checked{background:var(--a)}
#frame #effects:after{content:'';position:absolute;background:white;top:3px;left:3px;border-radius:50%;width:19px;height:19px;box-shadow:0 1px 4px #0003}
#frame #effects:checked:after{left:22px;background:var(--bg)}
#frame{--a:#000;--ink:#000;--muted:#252629;--glow:#000;--bg:#fff;--tint:#0000000e;--inverted:white;--line:#0002}
#frame:not(.dark){--ink:#000;--muted:#191c20}
#frame.dark{--a:white;--ink:white;--muted:#eef1f5;--glow:white;--bg:#0b1119;--tint:#ffffff19;--inverted:#000;--line:#fff3}
#frame header{gap:4px}
#frame header button{width:46px;height:46px;min-width:46px;padding:0}
#frame header #google{width:auto;flex-shrink:1;min-width:0;white-space:nowrap;gap:6px}
#frame header #google b{color:var(--ink)}
#frame #qual{width:52px}
#qual span{display:grid;place-items:center;font:750 14px/1 "LingTube Roboto",sans-serif;letter-spacing:.4px;width:42px;height:29px;border:1.7px solid currentColor;border-radius:9px}
#qual:disabled span{font-size:11px}
#frame #play,#frame #eq[aria-pressed=true] span{background:var(--ink);color:var(--inverted);border:0;box-shadow:none}
#frame #play{box-shadow:0 0 0 4px var(--tint)}
#frame #heart{color:var(--ink)}
#frame #heart.active{color:#d62c4d}
#frame #video[aria-pressed=true],#frame #shuffle[aria-pressed=true]{background:var(--tint);color:var(--ink);box-shadow:none}
#frame #rail:after{display:none}
#frame header:after{background:var(--line);box-shadow:none;height:1px}
#frame #progress::-webkit-slider-thumb{box-shadow:none}
#frame #cover{box-shadow:0 3px 10px #0002;background:#000}
#frame.dark #sky .soft{background:linear-gradient(180deg,#0a111928,#07111cb0 47%,#091321e5)}
#frame #sky canvas{object-fit:cover}
#frame .meta #artist{font-size:15px}
@media(max-width:350px){
#frame header{gap:0}#frame header button{min-width:44px;width:44px}
#frame header #google{font-size:13px}
#frame #qual{width:46px}
}
@media(max-width:308px){#frame header #google{font-size:0}#frame header #google b{font-size:22px}}
#frame:not(.dark) #sky:after{opacity:1;background:linear-gradient(180deg,#fff9 0%,#fff3 20%,#fff2 40%,#ffffffe0 52%,#ffffff77 68%,#fff7)}
#frame.dark #sky:after{opacity:1;background:linear-gradient(180deg,#081323aa 0%,#07101f38 20%,#07101f38 39%,#08111fbd 53%,#07101f77 68%,#07101f44)}
#frame:not(.dark) #sky .soft{background:linear-gradient(#ffffff15,#ffffff97 45%,#f8fafcca)}
#frame #qual[hidden]{display:none}
#frame #qual span{display:flex;align-items:center;justify-content:center}
#frame #qual:disabled{opacity:.7}
#frame #google b{color:var(--ink)}
#frame #eq[aria-pressed=false]{color:var(--ink)}
#frame #progress{--track:linear-gradient(90deg,var(--ink) var(--pct,0%),var(--empty) var(--pct,0%))}
#frame{--empty:#0003}
#frame.dark{--empty:#fff5}
#frame #cover:after{display:none}
#frame #video[aria-pressed=true],#frame #shuffle[aria-pressed=true]{color:var(--ink)}
@media(min-width:535px) and (min-aspect-ratio:1/1){
 #frame header button{width:clamp(46px,6.3vw,94px);height:clamp(44px,7vh,74px)}
 #frame header #qual{width:clamp(52px,6.5vw,90px)}
 #frame header #qual span{width:clamp(42px,5vw,70px);height:clamp(29px,4.4vh,46px);font-size:clamp(14px,1.75vw,22px)}
 #frame .meta #artist{font-size:var(--artist-size)}
}
</style>
<div id="frame"><div id="hole"></div>
<div id="sky" aria-hidden="true"><i class="soft"></i><canvas id="skyA" width="320" height="180"></canvas><canvas id="skyB" width="160" height="90"></canvas></div>
<header><div id="rail" aria-hidden="true"></div>
<button id="google" aria-label="Kết nối Google"><b>G</b> Kết nối</button>
<button id="qual" aria-label="Chất lượng video" hidden disabled><span>SD</span></button>
<button id="shuffle" data-i="shuffle" aria-label="Trộn bài"></button>
<button id="themeBtn" data-i="moon" aria-label="Đổi sáng tối"></button>
<button id="settingsBtn" data-i="gear" aria-label="Cài đặt"></button>
</header>
<main>
<section id="player"><div id="inner">
<button id="cover" data-i="headset" aria-label="Chọn bài"><img id="prior" alt="" hidden><img id="photo" alt="" hidden><span id="shutter" aria-hidden="true"><i id="bladeL"></i><i id="bladeR"></i></span></button>
<div class="meta"><div id="caption" class="caption"><h1 id="title">Chọn bài để nghe</h1><p id="artist">Tìm kiếm hoặc thêm danh sách phát</p></div><button id="eq" aria-label="EQ Bass và Treble" aria-pressed="true"><span>EQ</span></button><button id="heart" data-i="heart" aria-label="Yêu thích"></button></div>
<div><input type="range" min="0" max="100" value="0" step=".1" id="progress" aria-label="Tua"><div class="bar"><span id="elapsed">0:00</span><span id="duration">0:00</span></div></div>
<div class="buttons"><button id="prev" data-i="prev" aria-label="Bài trước"></button><button id="play" data-i="play" aria-label="Phát"></button><button id="next" data-i="next" aria-label="Bài tiếp"></button></div>
<button id="upnext" hidden><img id="nextArt" alt=""><span><small id="nextLabel">Tiếp theo</small><b id="nextTitle"></b></span><time id="nextTime"></time></button>
<nav><button id="libraryBtn" data-i="list">Danh sách</button><button id="searchBtn" data-i="search">Tìm kiếm</button><button id="video" data-i="video">Video</button></nav>
</div></section>
<aside><div class="line"><h2 id="heading">Tiếp theo</h2><button id="close" data-i="close" aria-label="Đóng"></button></div>
<section id="settings" hidden>
<label class="entry">Hiệu ứng chuyển bài<input id="effects" type="checkbox" role="switch" checked></label>
<label class="entry">Hẹn giờ sáng tối<input id="auto" type="checkbox"></label>
<label class="entry">Chuyển tối<input type="time" id="dusk"></label>
<label class="entry">Chuyển sáng<input type="time" id="dawn"></label>
<p id="note"></p><label class="entry">Trình phát nhạc<select id="engine"><option value="auto">Tự động</option><option value="exo">ExoPlayer</option><option value="web">WebView</option></select></label>
<label class="entry">Chất lượng<select id="quality"><option value="best">Cao nhất khả dụng</option><option value="opus">Ưu tiên Opus</option><option value="aac">Ưu tiên AAC</option><option value="low">Tiết kiệm dữ liệu</option></select></label>
<p id="engineNote"></p><p id="streamInfo"></p>
<button id="ubo" class="action">Bộ lọc Brave · Kiểm tra</button>
<button id="native" class="action">Mở trang YouTube</button>
<button id="outside" class="action">Mở thư viện ở ứng dụng ngoài</button>
<p>WebView vẫn có thể tải hình khi chỉ nghe. Mức kbps của ExoPlayer là ước tính từ thông tin luồng. Chỉ bật video trên màn hình trước khi xe đã đỗ.</p>
<footer id="appVersion"><strong>LingTube</strong><span id="versionText"></span></footer></section>
<section id="browse">
<form id="form" hidden><input id="query" autocomplete="off" type="search" aria-label="Từ khóa hoặc liên kết"><button data-i="search" aria-label="Tìm"></button></form>
<div id="actions"></div><div id="rows"></div>
</section></aside></main>
<button id="return" data-i="headset">Chỉ nghe</button><div id="notice" hidden role="status"></div></div>`;
