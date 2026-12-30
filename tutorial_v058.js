/* Aula de Sabta · Guided UI. Normal modes and original engine remain unchanged. */
(function(){
'use strict';
const T=window.SFRWTutorial,TKEY='sfrw_v02_tutorial:v1',C=T.chapters;
const inTutorial=()=>!!state?.tutorial;
const activeStep=()=>T.current(state);
const progress=()=>state.tutorial;
function label(el){return [el.getAttribute('aria-label'),el.getAttribute('title'),el.textContent?.trim()].filter(Boolean).join(' | ')}
function matches(el,q=activeStep()){if(!q)return false;const names=[el.getAttribute('aria-label'),el.getAttribute('title'),el.textContent?.trim()].filter(Boolean);return q.aim.some(r=>names.some(n=>new RegExp(r,'i').test(n)))}
const css=`
body.tutActive main{padding-bottom:150px}#tutStart{background:#d9b36b;color:#15262d;font-weight:750;border-color:#f5dc9a;min-height:44px}
#tutGuide{border:1px solid #dcb96b;background:#182f36;padding:13px;border-radius:10px;margin-bottom:10px;color:#faefd6;display:grid;gap:7px}
#tutGuide[hidden],#tutFloat[hidden],#tutPanelHint[hidden],#tutModal[hidden]{display:none!important}
#tutGuide h3{margin:0;color:#edd095;font-family:Georgia,serif;font-size:19px}#tutGuide p{margin:0;line-height:1.45}
.tutMeta{font-size:12px;color:#ecd5a3;font-weight:650}.tutMeter{height:5px;border-radius:4px;background:#33494d;overflow:hidden}.tutMeter i{display:block;height:100%;background:#dfbf75}
.tutControls{display:flex;flex-wrap:wrap;gap:6px}.tutControls button{min-height:40px}
#tutFloat{position:fixed;right:9px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:9;max-width:min(310px,calc(100vw - 18px));border:1px solid #e6c778;background:#1f373c;color:#fff4d8;box-shadow:0 6px 20px #0009;border-radius:10px;padding:8px;display:grid;gap:4px}
#tutFloat .tutMeta{font-size:11px}#tutFloat strong{font-size:13px;line-height:1.3}#tutFloat button{min-height:37px;padding:6px 9px;font-size:12px}
#tutPanelHint{padding:9px;margin:6px 0;background:#243a3c;border-left:3px solid #f4d38b;font-size:13px;color:#f5e4bd;line-height:1.35;display:grid;gap:5px}#tutPanelHint button{justify-self:start;min-height:36px;font-size:12px}
.tutTarget{outline:2px solid #ffe794!important;outline-offset:3px!important;box-shadow:0 0 0 2px #a5642e,0 0 14px #f4d38aaa!important;animation:tutPulse 1.65s ease-in-out infinite alternate}
#mapOverlay .tutTarget{outline:none!important;box-shadow:none!important;stroke:#fff1a8!important;stroke-width:6!important;filter:drop-shadow(0 0 6px #b96c05);animation:none!important}#mapOverlay .roadhit.tutTarget{stroke:#ffdd73!important;stroke-width:22!important;stroke-opacity:1}
@keyframes tutPulse{to{box-shadow:0 0 0 3px #dca35b,0 0 18px #fbe2a9aa}}@media(prefers-reduced-motion:reduce){.tutTarget{animation:none}}
#tutModal{position:fixed;inset:0;display:grid;place-items:center;z-index:11000;background:#000b;padding:15px;overscroll-behavior:contain}
#tutModal .tutDialog{width:min(100%,500px);max-height:85vh;max-height:85dvh;overflow:auto;background:#182e35;color:#f5e7cc;border:1px solid #dcb96b;border-radius:13px;padding:17px;box-shadow:0 12px 40px #0009}
#tutModal h2{color:#f3d28d;margin:0 0 10px;font:700 23px Georgia,serif}#tutModal p{line-height:1.5;margin:8px 0}#tutModal button{min-height:44px}#tutModal .tutorialWarning{color:#ffd3a2}
.tutChapterButton{display:flex;width:100%;text-align:left;white-space:normal;gap:8px;justify-content:space-between;margin:5px 0}.tutChapterButton:disabled{opacity:.5}
`;
const style=create('style',css);document.head.append(style);
const guide=create('section',null);guide.id='tutGuide';guide.hidden=true;$('game').insertBefore(guide,$('status'));
const floating=create('aside',null);floating.id='tutFloat';floating.hidden=true;document.body.append(floating);
const panelHint=create('div');panelHint.id='tutPanelHint';panelHint.hidden=true;$('content').before(panelHint);
const modal=create('div');modal.id='tutModal';modal.hidden=true;modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','tutTitle');document.body.append(modal);
const modalContent=create('section',null,'tutDialog');modal.append(modalContent);
const startBtn=b('Tutorial guiado',()=>tutorialHome());startBtn.id='tutStart';$('newgame').after(startBtn);
let warningVisible=false,uiSig=null,refreshId=0;
function dismiss(){modal.hidden=true;warningVisible=false;requestRefresh()}
function showModal(title,body,buttons=[],warn=false){modalContent.replaceChildren();let hh=create('h2',title);hh.id='tutTitle';if(warn)hh.className='tutorialWarning';modalContent.append(hh,create('p',body));const row=create('div',null,'tutControls');buttons.forEach(([caption,fn])=>row.append(b(caption,fn)));modalContent.append(row);modal.hidden=false;warningVisible=warn;row.firstElementChild?.focus?.()}
function warning(){if(!inTutorial()||warningVisible)return;const q=activeStep();showModal('Acción no prevista',q?'En este paso debes '+q.title.toLocaleLowerCase('es')+'. '+q.body:'Has terminado este capítulo. Continúa al siguiente o consulta las hojas.',[['Volver a intentarlo',dismiss],['Mostrar dónde pulsar',()=>{dismiss();goToStep()}]],true)}
function route(route){
 // All links open the existing components; never execute the action for the learner.
 if(!state)return;const currentPanel=$('panel').classList.contains('open');
 if(currentPanel){const local=[...$('content').querySelectorAll('button:not(:disabled),[role=button]')].find(x=>matches(x));if(local){local.scrollIntoView({block:'center',behavior:'smooth'});return}}
 if($('detail').classList.contains('open'))close('detail');
 if(route==='workers'){workersPanel();return}if(route==='missions'){missionsPanel();return}if(route==='ports'){portPanel();return}if(route==='historicals'){historicalPanel();return}if(route==='pool'){poolPanel();return}if(route==='board'){board();return}if(route==='threats'){if(state.threatPhase?.pending)threatResult();else threatPanel();return}
 close('panel');if(route==='status'){$('status').scrollIntoView({block:'start',behavior:'smooth'});return}if(route==='sheet1'||route==='sheet2'||route==='sheet3'){selectSheet(Number(route.at(-1))-1);$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'});return}
 // If the action's target is already selected on a sheet, point there rather than back to the dice.
 if(selected!==null){let q=activeStep();if(q?.aim.some(x=>x.startsWith('Ampliar almacén')))selectSheet(2);if(q?.aim.some(x=>x.startsWith('Expandir: habilitar')))selectSheet(1);const x=[...$('mapOverlay').querySelectorAll('[role=button]')].find(x=>matches(x));if(x){$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'});return}}
 showDice();
}
function goToStep(){if(!inTutorial())return;const q=activeStep();if(q)route(q.route);else if(state.phase==='finished')showFinished();else showGuide();requestRefresh()}
function showGuide(){if(!inTutorial())return;const q=activeStep(),ch=C[progress().chapter];if(q)showModal(`Capítulo ${progress().chapter+1} · ${q.title}`,q.body,[['Ir al componente',()=>{dismiss();goToStep()}],['Cerrar',dismiss],['Índice',()=>{dismiss();tutorialHome()}]]);else completedModal()}
function nextChapter(){if(!inTutorial())return;let p=progress();if(activeStep())return;if(p.chapter+1<C.length)startChapter(p.chapter+1,p.unlocked,true);else{dismiss();close('panel');showFinished()}}
function completedModal(){let p=progress(),last=p.completed;showModal(last?'¡Tutorial completado!':'¡Capítulo completado!',last?'Has practicado las acciones, fases y puntuación de Sabta. Esta puntuación es de ejercicio; tus partidas normales no han cambiado.':'Has realizado todas las acciones de «'+C[p.chapter].title+'». El siguiente ejercicio carga una situación preparada para aprender otra mecánica.',[[last?'Ver puntuación de ejemplo':'Siguiente capítulo',nextChapter],['Índice de capítulos',()=>{dismiss();tutorialHome()}],['Seguir consultando',dismiss]])}
function renderGuide(){
 document.body.classList.toggle('tutActive',inTutorial());if(!inTutorial()){guide.hidden=true;floating.hidden=true;panelHint.hidden=true;uiSig=null;return}
 let p=progress(),ch=C[p.chapter],q=activeStep(),done=!q,sig=[p.chapter,p.step,p.unlocked,p.completed].join(':');
 if(sig!==uiSig){uiSig=sig;const title=q?q.title:p.completed?'¡Tutorial completado!':'Capítulo completado';const meta=`TUTORIAL · ${p.chapter+1}/${C.length} · Paso ${Math.min(p.step+1,ch.steps.length)}/${ch.steps.length}`;
  guide.replaceChildren(create('div',meta,'tutMeta'),create('h3',title));let meter=create('div',null,'tutMeter'),fill=create('i');fill.style.width=`${100*p.step/ch.steps.length}%`;meter.append(fill);guide.append(meter,create('p',q?q.body:p.completed?'Has terminado todos los ejercicios. Puedes revisar cualquier capítulo o empezar una partida de verdad.':'¡Bien hecho! Continúa cuando hayas revisado la anotación en las hojas.'));
  if(p.step===0)guide.append(create('p',ch.intro,'tutMeta'));
  const buttons=create('div',null,'tutControls');buttons.append(b(done?(p.completed?'Ver conclusión':'Siguiente capítulo'):'Mostrar dónde pulsar',done?completedModal:goToStep),b('Índice / repetir',tutorialHome));guide.append(buttons);
  floating.replaceChildren(create('div',meta,'tutMeta'),create('strong',title));let row=create('div',null,'tutControls');row.append(b(done?'Continuar':'Ver explicación',showGuide),b(done?'Índice':'Ir al paso',done?tutorialHome:goToStep));floating.append(row);
  panelHint.replaceChildren(create('div',meta),create('strong',title),b('Ver indicación',showGuide));
 }
 guide.hidden=false;const dialog=$('panel').classList.contains('open'),detail=$('detail').classList.contains('open'),bonus=!$('automaticBonusOverlay').hidden;
 panelHint.hidden=!dialog;floating.hidden=dialog||detail||bonus||!modal.hidden;
 if(!floating.hidden){let d=$('actionDock');floating.style.bottom=d.hidden?'calc(10px + env(safe-area-inset-bottom))':(d.getBoundingClientRect().height+8)+'px'}
}
function refresh(){refreshId=0;renderGuide();let q=activeStep();for(const el of document.querySelectorAll('.tutTarget'))el.classList.remove('tutTarget');if(!inTutorial()||!q)return;
 const container=$('detail').classList.contains('open')?$('detail'):$('panel').classList.contains('open')?$('content'):document;
 for(const el of container.querySelectorAll('button:not(:disabled),[role=button]')){if(!el.closest('#tutGuide,#tutFloat,#tutModal,#tutPanelHint')&&matches(el,q))el.classList.add('tutTarget')}
}
function requestRefresh(){if(!refreshId)refreshId=requestAnimationFrame(refresh)}
function startChapter(n,unlocked,internal=false){
 if(n<0||n>=C.length||n>unlocked)return;if(!internal&&inTutorial()&&!confirm('¿Reiniciar este capítulo? La práctica actual se sustituirá; las partidas normales no cambian.'))return;
 let next=T.make(n,unlocked);
 if(internal||inTutorial()){try{localStorage.setItem(TKEY,JSON.stringify({...next,savedAt:new Date().toISOString()}))}catch(err){alert('No se pudo guardar el tutorial.');return}state=next;activeSaveKey=TKEY;resetBonusNotices(next);resetTransient();close('panel');close('detail');dismiss();selectSheet(0);redraw();saveStatus('✓ Tutorial guardado.');}
 else {if(!startNewState(next))return;dismiss()}
 uiSig=null;requestRefresh();showModal('Capítulo '+(n+1)+' · '+C[n].title,C[n].intro,[['Comenzar ejercicio',()=>{dismiss();goToStep()}]])
}
function tutorialHome(){
 const prior=inTutorial()?state:load(TKEY),unlocked=prior?.tutorial?.unlocked??0;let e=panel('Aula de Sabta · Tutorial guiado');text(e,`${C.length} capítulos · ${C.reduce((n,x)=>n+x.steps.length,0)} pasos interactivos. Aprende con las hojas y cartas originales. Los ejercicios avanzados usan posiciones preparadas, dados fijos y el motor de reglas real. Tu progreso está separado de los modos A, B y C.`);
 if(prior?.tutorial){e.append(phasePrimary('Continuar tutorial · capítulo '+(prior.tutorial.chapter+1),()=>{if(inTutorial()){close('panel');goToStep()}else{resumeSaved(TKEY);showGuide()}}))}
 for(let [i,c] of C.entries()){const item=b(`${i+1}. ${c.title} · ${c.steps.length} pasos`+(i>unlocked?' · bloqueado':i<unlocked?' · completado':''),()=>startChapter(i,unlocked));item.className='tutChapterButton';item.disabled=i>unlocked;e.append(item)}
 e.append(b('Volver',()=>close('panel')));requestRefresh()
}
// Isolated save slot, with previous-copy support through the original UI.
const oldKey=canonicalKey;canonicalKey=s=>s?.tutorial?TKEY:oldKey(s);
const oldSlots=saveSlots;saveSlots=()=>[...oldSlots(),[TKEY,'Tutorial guiado'],[TKEY+':previous','Tutorial guiado · copia anterior']];
const oldResume=resumeSaved;resumeSaved=function(key){oldResume(key);if(state?.tutorial){uiSig=null;requestRefresh()}};
const oldOpening=chooseOpening;chooseOpening=function(name,identifier){oldOpening(name,identifier);let g=$('content').querySelector('.openingChoices');if(g){let card=create('div',null,'openingChoice');card.append(create('h3','Tutorial guiado'),create('p','Aprende paso a paso con las tres hojas reales y ejercicios interactivos.'),phasePrimary('Abrir tutorial',tutorialHome));g.append(card)}};
// Core guards: only mutations explicitly specified for the current exercise can succeed.
// A successful engine transaction advances tutorial progress BEFORE original save/redraw.
const methods=['objectiveChoose','chooseSource','chooseRoad','hireWorker','finishHiring','roll','wallCombo','wallBuild','wallModify','workerWallBuild','transact','closeRound','prepareNextRound','openOpportunities','swapTiles','claimMission','portClaim','portPass','historicalRecruit','historicalClose','historicalEffect','historicalFinishOrder','beginThreatEntry','beginThreatPhase','threatPass','resolveThreat','threatRoll','threatHazard','finishThreatOutcome','finishThreatPhase','poolEffect','hallazgo','hallazgoStep','effect','workerEffect','finishCycle','undo','refillLab'];
for(const method of methods){if(typeof A[method]!=='function')continue;const original=A[method];A[method]=function(s,...args){if(s!==state||!s?.tutorial)return original(s,...args);if(!T.allowed(s,method,args)){warning();return null}const prev={...s.tutorial};let out=original(s,...args);if(!out){warning();return out}T.advance(out===true?s:out,prev);requestRefresh();return out}}
// On a non-interactive or wrong part of the actual sheet/dice, show a pedagogical warning.
// Reading, panning, sheet tabs, card enlargement and closing dialogs remain available.
document.addEventListener('click',ev=>{if(!inTutorial()||!modal.hidden||!activeStep())return;const el=ev.target.closest?.('button,[role=button]');if(ev.target.closest('#tutGuide,#tutFloat,#tutPanelHint,#automaticBonusOverlay,#detail'))return;
 if(ev.target.closest('#mapOverlay,#sheet')&&!ev.target.closest('[role=button]')){ev.stopImmediatePropagation();ev.preventDefault();warning();return}
 if(el&&(el.closest('#mapOverlay')||el.classList.contains('die')||el.classList.contains('sac'))&&!matches(el)){ev.stopImmediatePropagation();ev.preventDefault();warning();return}
 // On the action page, tapping a disabled die also explains the expected action.
},true);
// Clarify the independent learning session without changing normal mode UI.
const originalRedraw=redraw;redraw=function(){originalRedraw();if(inTutorial()){const h=$('status').querySelector('h2');if(h)h.textContent=h.textContent.replace('Laboratorio · ','Aula · ');for(const el of $('diceArea').querySelectorAll('p.notice')){if(el.textContent.startsWith('Laboratorio ·'))el.textContent=el.textContent.replace('Laboratorio ·','Tutorial ·')}}requestRefresh()};
// Update highlights after original UI rebuilds, including nested choice panels and responsive layout.
const observer=new MutationObserver(records=>{if(records.some(r=>!r.target.closest?.('#tutGuide,#tutFloat,#tutPanelHint,#tutModal')))requestRefresh()});observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open','disabled']});
window.addEventListener('resize',requestRefresh);document.addEventListener('click',requestRefresh,false);updateResume();requestRefresh();
})();
