const fs=require('fs'),path=require('path'),ts=require(process.env.TS||'typescript');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
function output(file,source){
 const result=ts.transpileModule(source,{reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2018,module:ts.ModuleKind.None,removeComments:true}});
 if(result.diagnostics.length)throw Error(JSON.stringify(result.diagnostics.map(d=>d.messageText)));
 new Function(result.outputText);
 fs.writeFileSync(path.join(__dirname,'../mobile/src/main/assets/lingtube/',file),result.outputText);
}
const common=read('parse.js')+'\n'+read('page.js')+'\n';
output('app.js',[read('bridge.js'),common,read('stage.js'),read('audio.js'),read('icons.js'),read('ambient.js'),read('ui.js'),
 'Page.videoId=()=>Lite.stream?.id||null;Page.media=()=>Lite.stream;Page.session=()=>Lite.account;',read('player.js')].join('\n;\n'));
const css=read('stage.css')+'html[data-lt-stage]{--lt-x:0;--lt-y:0;--lt-w:100vw;--lt-h:100vh;background:black!important;overflow:hidden!important}';
output('film.js','(window.__ltFilm=(()=>{\n'+read('page.js')+'\nconst LT={vid:s=>typeof s==="string"&&s.length===11};'+'const STYLES='+JSON.stringify(css)+';return '+read('film.js')+';})())(INPUT)');
output('extract.js','(()=>{\n'+common+`
const kind=INPUT;
const login=Page.session(document);
if(!kind)return {login};
if(kind==='related'){
 const box=document.querySelector('ytm-playlist-panel-renderer,ytd-playlist-panel-renderer,ytm-watch-next-secondary-results-renderer,#related');
 return box?LT.anchors(box,'search'):{rows:[]};
}
let best=LT.anchors(document,kind);
for(const s of document.querySelectorAll('script:not([src])')){
  if(!s.textContent.includes('ytInitialData'))continue;
  try{const r=LT.htmlResult(s.textContent,kind);if(r.rows.length>best.rows.length)best=r}catch{}
}
return {...best,login};
})()`);
