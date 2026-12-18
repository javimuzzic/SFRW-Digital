const M=window.SFRW,A=window.ACC,KEY='sfrw_v02_partida',LABKEY='sfrw_v02_laboratorio';let state=null,selected=null,animating=false,picks=[],pending=null,blanks=[];const cap=t=>t?t.replaceAll('_',' / ').replace(/^./,x=>x.toUpperCase()):'Blanco';const cardsById=new Map(I.cartas.map(c=>[c.id,c]));const svgNS='http://www.w3.org/2000/svg';const originalSelect=selectSheet;
const LABS=[['cartas','Escenario cartas del pool'],['trabajadores','Escenario trabajadores'],['ciclo','Ciclo de 12 rondas'],['base','Escenario base'],['avanzado','Escenario avanzado'],['muralla','Escenario Muralla']];
let activeSaveKey=KEY,saveFailed=false;
function canonicalKey(s){
 if(s.mode!=='lab')return KEY;
 const id=String(s.identifier||'').toUpperCase();
 return LABKEY+':'+(s.labPool||id.includes('CARTAS')?'cartas':s.labWorkers||id.includes('TRABAJADORES')?'trabajadores':s.labCycle||id.includes('CICLO')?'ciclo':id.includes('MURALLA')?'muralla':id.includes('AVANZADO')?'avanzado':'base')
}
function saveStatus(message,error=false){
 saveFailed=error;
 for(let id of ['welcomeStatus','saveIndicator']){let el=$(id);el.textContent=message;el.classList.toggle('saveError',error)}
}
function save(){
 if(!state)return false;
 try{
  localStorage.setItem(activeSaveKey,JSON.stringify({...state,savedAt:new Date().toISOString()}));
  saveStatus('✓ Guardado en este navegador · '+new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit',second:'2-digit'}));return true
 }catch(e){saveStatus('⚠ No se ha guardado. Conserva esta pantalla y exporta el JSON antes de salir. '+e.message,true);return false}
}
function load(key=KEY){try{let s=JSON.parse(localStorage.getItem(key));return s?.version==='0.2'?A.init(s):null}catch{return null}}
function startNewState(s){
 if(s.mode!=='lab'&&!s.poolManaged)A.setupPool(s,I.cartas);
 const key=canonicalKey(s);
 try{
  const raw=localStorage.getItem(key);
  if(raw!==null){
   const previous=localStorage.getItem(key+':previous');
   if(!confirm('¿Iniciar una nueva partida en esta ranura? Se conservará la partida actual como copia anterior.'+(previous!==null?' La copia anterior más antigua se sustituirá.':'')))return false;
   localStorage.setItem(key+':previous',raw)
  }
  // Store successfully before opening or modifying the active game.
  localStorage.setItem(key,JSON.stringify({...s,savedAt:new Date().toISOString()}))
 }catch(e){alert('No se pudo guardar la nueva partida. No se ha sustituido la partida actual. '+e.message);return false}
 state=s;activeSaveKey=key;resetTransient();close('panel');selectSheet(0);redraw();saveStatus('✓ Nueva partida guardada en este navegador.');return true
}
function resumeSaved(key){
 let s=load(key);if(!s){alert('No se encuentra una partida compatible en esta ranura.');return}
 if(state&&saveFailed&&!confirm('Hay cambios sin guardar. ¿Salir sin conservarlos? Exporta antes el JSON si necesitas conservarlos.'))return;
 let migrated=A.migratePool(s,I.cartas);state=s;activeSaveKey=key;resetTransient();close('panel');selectSheet(0);redraw();if(migrated)save();else saveStatus('✓ Partida recuperada del guardado local.')
}
function saveSlots(){
 const primary=[[KEY,'Partida normal'],...LABS.map(([id,n])=>[LABKEY+':'+id,n])];
 return [...primary,[LABKEY,'Laboratorio de versiones anteriores'],...primary.map(([key,n])=>[key+':previous',n+' · copia anterior'])]
}
function savedGames(){
 let e=panel('Partidas guardadas');text(e,'Los guardados son locales a este navegador. Las partidas normales, cada escenario del Laboratorio y sus copias anteriores son independientes.');
 let count=0;for(let [key,label] of saveSlots()){
  const s=load(key);if(!s)continue;count++;
  let row=create('div',null,'saveSlot'),date=s.savedAt?new Date(s.savedAt).toLocaleString('es-ES'):'Fecha no registrada';
  row.append(create('strong',label),create('span',s.name+' · '+s.identifier+' · Ronda '+s.round+' · '+date),b('Continuar',()=>resumeSaved(key)));e.append(row)
 }
 if(!count)text(e,'No se han encontrado partidas guardadas en este navegador.');
 text(e,'Si una partida se sustituyó antes de esta actualización o se borraron los datos del navegador, no puede recuperarse desde aquí.')
}
function create(tag,txt,cls){let a=document.createElement(tag);if(txt!=null)a.textContent=txt;if(cls)a.className=cls;return a}
function addStat(parent,k,v){let a=create('div',null,'stat');a.append(create('span',k+' '),create('strong',v));parent.append(a)}
function resetSelection(){selected=null;picks=[];pending=null;blanks=[]}
function active(){return selected===null||!state?null:A.action(state,selected)}
function feedback(t){if($('actionMessage'))$('actionMessage').textContent=t;if($('dockMessage'))$('dockMessage').textContent=t;if(state?.dice&&selected!==null){$('actionDock').hidden=false;document.body.classList.add('dockOpen')}}
function commit(kind,data={},indices=[selected]){
 if(kind==='sell'&&A.workerReady(state,'J06')&&data.workerExempt===undefined){
  let e=panel('Corredor del Zoco · elige manufactura'),products=[...new Set(data.slots.map(i=>state.bodega[i]))],g=create('div',null,'productGrid');
  products.forEach(j=>{let item=b('',()=>{close('panel');commit(kind,{...data,workerExempt:j},indices)});item.append(img('assets/iconos/manufactura_'+A.goods[j][1]+'.png',A.goods[j][0]),create('small',A.goods[j][0]));g.append(item)});e.append(g,b('No aplicar beneficio',()=>{close('panel');commit(kind,{...data,workerExempt:null},indices)}));return false
 }
 if(data.workerUses===undefined&&A.baseCost(state,kind,data)!==null){
  let variants=A.paymentVariants(state,kind,data);
  if(variants.length>1&&variants.some(v=>v.uses.length)){
   let e=panel('Pagar coste · cartas y trabajadores');text(e,'Elige los recursos a pagar y los beneficios que quieres aplicar.');
   variants.forEach(v=>e.append(b((v.label.length?v.label.map(t=>{let code=t.split(' ')[0];return t.replace(code,(A.workerDef(code)?.[1]||code))}).join(' · '):'Sin descuento')+' · '+(v.cost.length?v.cost.map(cap).join(' + '):'Gratis'),()=>{close('panel');commit(kind,{...data,workerUses:v.uses},indices)})));return false
  }
  if(variants.length===1)data={...data,workerUses:variants[0].uses}
 }
 let next=A.transact(state,indices,kind,data);if(!next){feedback('No se puede realizar: comprueba los requisitos, costes y dados disponibles.');return false}state=next;resetSelection();commonNode=null;wallSelecting=false;wallPick=[];bonusMode=null;save();redraw();feedback('Acción anotada correctamente.');return true
}
function phaseStrip(){
 let el=create('div',null,'phaseStrip');
 let activePhase=({closing:0,source:1,road:1,preparation:1,opportunities:2,dice:3})[state.phase];
 for(let [i,label] of ['Cierre','Preparación','Oportunidades','Ronda'].entries()){let x=create('div',label,'phaseStep'+(activePhase===i?' current':''));if(activePhase===i)x.setAttribute('aria-current','step');el.append(x)}
 return el
}
function resetTransient(){hallazgoRoadMode=false;resetSelection();commonNode=null;wallSelecting=false;wallPick=[];bonusMode=null}
function applyPhase(next){if(!next)return false;state=next;resetTransient();save();redraw();return true}
function endRound(protectedProduct=undefined){
 if(animating||!A.isCycle(state)||state.phase!=='dice')return;
 if(state.hallazgoPending){hallazgoResult();return}
 if(A.workerArrivalPending(state)){workerDetail(A.workerOf(state,'PE11').id,true);return}
 if(state.workerWallPending){feedback('Anota primero los avances directos en la hoja 2.');selectSheet(1);return}
 if(protectedProduct===undefined&&A.workerReady(state,'PE06')&&state.sold.length){
  let e=panel('Almotacén Mayor · reajuste del mercado'),g=create('div',null,'productGrid');
  for(let j of state.sold){let item=b('',()=>{close('panel');endRound(j)});item.append(img('assets/iconos/manufactura_'+A.goods[j][1]+'.png',A.goods[j][0]),create('small',A.goods[j][0]));g.append(item)}e.append(g,b('No proteger precio',()=>{close('panel');endRound(null)}));return
 }
 let unused=6-state.used.length,extra=unused?' Quedan '+unused+' dados sin utilizar; se renuncia a ellos.':'';
 if(state.wallRemaining>0)extra+=' Se perderán '+state.wallRemaining+' avances de Muralla no anotados.';
 if(!confirm('¿Cerrar definitivamente la ronda '+state.round+'?'+extra+' Se ajustará el mercado y no se podrá deshacer esta transición. Las cartas de ronda caducan. La resolución de amenazas aún está pendiente.'))return;
 applyPhase(A.closeRound(state,protectedProduct??null));showDice()
}
function marketCloseRows(summary){
 let g=create('div',null,'marketClose');A.goods.forEach((item,i)=>{let a=create('div',null,'marketCloseRow'),v=create('div');let before=summary.pricesBefore[i],after=summary.pricesAfter[i];v.append(create('small',item[0]),create('strong',before+' → '+after+' C'),create('small',summary.protectedProduct===i?'Precio protegido por trabajador':summary.sold.includes(i)?'Vendido · −1 (mín. 1)':'Sin venta · +1 (máx. 4)'));a.append(img('assets/iconos/manufactura_'+item[1]+'.png',item[0]),v);g.append(a)});return g
}
function phasePrimary(label,fn){let btn=b(label,fn);btn.classList.add('phasePrimary');return btn}
function drawNonDice(el){
 if(state.phase==='source'||state.phase==='road'){el.append(create('p','Completa la preparación inicial directamente en el mapa.','notice'));return}
 if(state.phase==='finished'){
  let card=create('div',null,'phaseCard');card.append(create('h3','12 rondas completadas'),create('p','Ciclo de prueba finalizado. Las hojas conservan todas las anotaciones. Las amenazas, destinos y el recuento final de PV siguen pendientes.'),b('Exportar registro JSON',exportState));el.append(card);return
 }
 if(state.phase==='closing'){
  let r=state.roundSummary,card=create('div',null,'phaseCard');card.append(create('h3','Cierre de la ronda '+state.round),create('p','Dados utilizados: '+(6-r.unused)+'/6 · Mercado reajustado · Marcadores retirados.'),marketCloseRows(r));
  if(r.wallAdvancesLost>0)card.append(create('p',r.wallAdvancesLost+' avances de Muralla no anotados se han perdido.','notice'));
  let bar=create('div',null,'bar');bar.append(state.round===12?phasePrimary('Concluir ciclo de 12 rondas',()=>{applyPhase(A.finishCycle(state));showDice()}):phasePrimary('Preparar ronda '+(state.round+1),()=>{applyPhase(A.prepareNextRound(state));showDice()}));card.append(bar);el.append(card);return
 }
 if(state.phase==='preparation'){
  let card=create('div',null,'phaseCard'),change=state.roundSummary?.era!==state.era;card.append(create('h3','Preparación · Ronda '+state.round));
  if(change)card.append(create('p','Nueva Era: '+A.eraNames[state.era-1]+'. Se renuevan los efectos comunes y de trabajadores de uso 1/Era.'));
  card.append(create('p','Dados y combinaciones restablecidos. Recursos, construcciones, tracks y bonos acumulados se conservan.'),create('p',change?'Se incorpora el paquete de cartas de la nueva Era.':'Pool común preparado con las cartas vigentes.','notice'),phasePrimary('Ir a Oportunidades',()=>{applyPhase(A.openOpportunities(state));showDice()}));el.append(card);return
 }
 if(state.phase==='opportunities'){
  let card=create('div',null,'phaseCard');card.append(create('h3','Oportunidades antes de la tirada'),create('p','Contratación de trabajadores antes de tirar. Las Primas y el reclutamiento aún están en consulta.'));
  card.append(b('Trabajadores · '+(state.workerClosedRound===state.round?'Consultarlos':state.workerHireRound===state.round?'Contratación realizada':'Contratar o pasar'),workersPanel));
  if(state.workerWallPending)card.append(b('Anotar avance directo de Muralla',()=>{selectSheet(1);$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'})}));
  if(state.round===1)card.append(create('p','Primera ronda: no está permitido intercambiar losetas.'));
  else if(A.canSwap(state))card.append(create('p','Puedes intercambiar dos posiciones de una sola fila del tablero central, o tirar sin intercambiar.'),b('Intercambiar losetas en el tablero',()=>board()));
  else if(state.swapUsedRound===state.round)card.append(create('p','Intercambio realizado. No puedes realizar otro esta ronda.'));
  card.append(create('p',(state.labWorkers||state.labPool)?'Laboratorio · tirada fija de prueba: 1, 2, 3, 4, 5, 6.':state.labCycle?'Laboratorio · tirada fija de prueba: 1, 1, 1, 4, 5, 6.':'Partida normal · tirada aleatoria.','notice'));let btn=phasePrimary('Tirar los seis dados',startRoll);btn.disabled=animating||!!state.workerWallPending;card.append(btn);el.append(card);
  if(animating){let grid=create('div',null,'dice rolling');for(let i=0;i<6;i++){let wrap=create('div',null,'rollDie');wrap.append(dieFace(i+1));grid.append(wrap)}el.append(grid)}
 }
}
function redraw(){
 if(!state)return;A.init(state);$('welcome').hidden=true;$('game').hidden=false;
 let h=$('status'),roman=['I','II','III','IV'][state.era-1];
 h.replaceChildren(create('h2',state.name+' · '+(state.mode==='lab'?'Laboratorio · ':'')+'Ronda '+state.round+' / 12 · Era '+roman+' · '+A.eraNames[state.era-1]+(state.mode==='lab'&&!state.labCycle?' · Lote '+(state.labBatch||1):'')));
 if(A.isCycle(state))h.append(phaseStrip());
 let ss=create('div',null,'stats');for(let [k,v] of Object.entries(state.stock))addStat(ss,cap(k),v);
 addStat(ss,'PV anotados',state.pvEdificios+state.pvEnvios+state.pvCronica);addStat(ss,'Muralla',state.wall.built+'/'+state.wall.enabled);addStat(ss,'Permisos',state.permits);h.append(ss);
 let ts=create('div',null,'stats');for(let [k,v] of Object.entries(state.tracks))addStat(ts,k,v);h.append(ts);
 let status={source:'Pulsa una fuente productiva inicial en el mapa.',road:'Pulsa directamente una carretera adyacente a tu fuente: será gratuita.',opportunities:'Consulta el tablero central antes de tirar.',dice:state.used.length===6?(state.mode==='lab'&&!state.labCycle?'Seis dados agotados. Repón dados de prueba para continuar.':'Has utilizado los seis dados. Puedes cerrar la ronda.'):'Pulsa un dado para realizar su acción sobre los componentes originales.',closing:'Cierre aplicado una sola vez.',preparation:'Preparación de la nueva ronda.',finished:'Ciclo de prueba completo.'}[state.phase];
 h.append(create('p',status));
 let ctr=create('div',null,'bar'),u=b('Deshacer',()=>{let prev=A.undo(state);if(prev){state=prev;resetTransient();save();redraw()}});u.disabled=!state.history.length||animating;
 ctr.append(u,b('Tablero',()=>board()),b('Pool común',()=>activeCards('pool','Pool común')),b('Trabajadores (2) · míos '+state.hiredWorkers.length,workersPanel),b('Exportar prueba',exportState),b('Volver a bienvenida',()=>{if(saveFailed&&!confirm('Hay cambios sin guardar. ¿Salir sin conservarlos?'))return;$('welcome').hidden=false;$('game').hidden=true;state=null;resetTransient();drawDock();drawMap();updateResume()}));
 if(state.mode==='lab'&&!state.labCycle&&state.phase==='dice')ctr.append(b('Reponer dados de prueba',refillLab));
 h.append(ctr);drawDice();drawMap()
}
function refillLab(){if(!state||state.mode!=='lab'||state.labCycle||animating)return;commonNode=null;wallSelecting=false;wallPick=[];bonusMode=null;if(!confirm('Reponer los seis dados de prueba. Se conservan recursos, anotaciones y registro; Deshacer se reinicia y se simula una nueva oportunidad de entrada en Muralla (1 Ceitil si avanzas). No se avanza de ronda. ¿Continuar?'))return;let next=A.refillLab(state);if(!next)return;state=next;resetSelection();save();redraw();feedback('Dados de prueba disponibles. Nueva oportunidad de entrada en Muralla. No se ha avanzado de ronda.');showDice()}
function chooseDie(i){if(state.hallazgoPending){hallazgoResult();return}if(hallazgoRoadMode)return;if(!A.available(state,i))return;if(A.workerArrivalPending(state)&&bonusMode!=='worker:PE11:arrival'){workerDetail(A.workerOf(state,'PE11').id,true);return}if(bonusMode){let mode=bonusMode;if(mode.startsWith('pool:')){let code=mode.split(':')[1],e=panel('Carta '+code+' · modificar dado');let opts=A.poolDiceOptions(state,code,i);for(let delta of opts)e.append(b(delta===1?'+1':'−1',()=>{close('panel');applyExtra(A.poolEffect(state,code,{i,delta}))}));if(!opts.length)text(e,'Este dado no puede modificarse con esta carta.');return}if(mode.startsWith('worker:')){let [,code,arrival]=mode.split(':');let e=panel('Modificar dado · '+(A.workerDef(code)?.[1]||code));for(let d of [-1,1])if(state.dice[i]+d>=1&&state.dice[i]+d<=6)e.append(b(d===1?'+1':'−1',()=>{close('panel');applyExtra(A.workerEffect(state,code,{i,delta:d,arrival:arrival==='arrival'}))}));return}let apply=delta=>applyExtra(mode==='banos'?A.effect(state,'banos',{i,delta}):A.wallModify(state,mode,i,delta));if(mode==='reroll'&&!confirm('Repetir este dado. Se conservará el nuevo resultado y se cerrará el historial de Deshacer anterior a esta tirada. ¿Continuar?'))return;if(mode==='adjust'||mode==='banos'){let e=panel('Modificar dado');for(let d of [-1,1])if(state.dice[i]+d>=1&&state.dice[i]+d<=6)e.append(b(d===1?'+1':'−1',()=>{close('panel');apply(d)}))}else apply();return}if(wallSelecting){if(state.wallUsed.includes(i))return;if(wallPick.includes(i))wallPick=wallPick.filter(j=>j!==i);else if(wallPick.length<3)wallPick.push(i);drawDice();return}if(selected===i){commonNode=null;resetSelection();drawDice();drawMap();return}commonNode=null;let keep=blanks.length===1&&A.resource(state,i)===null&&!blanks.includes(i)?[...blanks]:[];resetSelection();blanks=keep;selected=i;const a=active();if(['producir','expandir','construir'].includes(a))selectSheet(0);else selectSheet(2);drawDice();drawMap();if(!$('mapOverlay').querySelectorAll('[role=button]').length){let alt=a==='construir'?' Consulta hoja 3 para ampliaciones.':a==='expandir'?' Consulta hoja 2 para habilitar Muralla.':'';feedback('No hay objetivos habilitados en esta hoja.'+alt+' Puedes sacrificar el dado o elegir otro.')}}
function showDice(){ $('diceArea').scrollIntoView({block:'start',behavior:'smooth'}) }
function drawDock(){let dock=$('actionDock');let visible=!!state?.dice&&(selected!==null||blanks.length>0);dock.hidden=!visible;document.body.classList.toggle('dockOpen',visible);if(!visible)return;let buttons=$('dockButtons');buttons.replaceChildren();let msg=$('dockMessage');if(selected===null){$('dockTitle').textContent='Sacrificio · 1 de 2 blancos';msg.textContent='Pulsa un dado del otro valor con recurso en blanco y luego Sacrificar.';}else{let a=active(),r=A.resource(state,selected);$('dockTitle').textContent=`Dado ${selected+1} · ${state.dice[selected]} · ${cap(a)}`;msg.textContent=blanks.length?'Hay un blanco reservado. Sacrifica este dado para obtener 1 Sabiduría.':hints[a];if(r||r===null)buttons.append(b(r?'Sacrificar · '+cap(r):'Sacrificar · blanco',()=>sacrifice(selected)));buttons.append(b('Ir a la hoja',()=>$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'})));if(a==='producir'&&picks.length)buttons.append(b('Producir ('+picks.length+')',()=>commit('produce',{ids:picks})));if(a==='vender_enviar'&&picks.length){buttons.append(b('Vender '+picks.length,()=>commit('sell',{slots:picks})));if(picks.length===1&&A.count(state,'puerto'))buttons.append(b('Envío libre · 2 PV',()=>commit('free_send',{slots:picks})));}}buttons.append(b('Dados',showDice),b('Cancelar',()=>{resetSelection();drawDice();drawMap()}));}

function sacrifice(i){if(!A.available(state,i))return;if(A.workerArrivalPending(state)){workerDetail(A.workerOf(state,'PE11').id,true);return}let r=A.resource(state,i);if(r){if(state.stock[r]>=state.capacityBy[r]){feedback('Almacén de '+cap(r)+' lleno. El dado no se ha consumido.');return}commit('sacrifice',{},[i]);return}selected=null;picks=[];pending=null;if(blanks.includes(i))blanks=blanks.filter(j=>j!==i);else if(blanks.length&&state.dice[blanks[0]]===state.dice[i]){drawDice();drawMap();feedback('Para Sabiduría debes sacrificar un dado de cada uno de los dos valores en blanco.');return}else blanks.push(i);if(blanks.length===2){commit('wisdom',{},blanks);return}drawDice();drawMap();feedback(blanks.length?'Selecciona otro dado con recurso en blanco para obtener 1 Sabiduría.':'Selección de sacrificio cancelada.')}
const hints={producir:'Pulsa hasta dos fuentes propias (tres con ECO8). Confirma la selección.',expandir:'Pulsa un tramo disponible, un nodo vacío accesible para infraestructura o la casilla EXPANDIR +5 Muralla de la hoja 2.',construir:'Pulsa un emplazamiento permitido, una fuente mejorable o una ampliación de almacén en hoja 3. Pulsa un edificio común en la hoja 2; emblemáticos pendientes.',manufacturar:'Pulsa un espacio libre de la Bodega de la hoja 3 y elige sus manufacturas mediante los iconos.',vender_enviar:'Pulsa las fichas de tu Bodega (hasta tres para vender). Si tienes Puerto puedes enviar una ficha libre; los Puertos de Destino todavía no ejecutan efectos.',avanzar:'Pulsa la siguiente casilla de uno de los cinco tracks de la hoja 3.'};
let wallSelecting=false;
const PIP_POSITIONS=[[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
function dieFace(v){let el=create('span',null,'face');el.setAttribute('aria-hidden','true');setPips(el,v);return el}
function setPips(el,v){el.replaceChildren();let lit=PIP_POSITIONS[v-1]||[];for(let p=0;p<9;p++)el.append(create('span',null,'pip'+(lit.includes(p)?' on':'')))}
function originalTile(type,key){let el=create('img',null,'tile');el.src='assets/losetas/'+type+'_'+key+'.png';el.alt='';el.setAttribute('aria-hidden','true');el.addEventListener('error',()=>{el.hidden=true;});return el}
function wallFundsWarning(){return state.wallRemaining>0&&!A.wallEntryPaid(state)&&state.stock.ceitiles<1}
function wallInfo(){let funds=state.stock.ceitiles,remaining=state.wallRemaining,paid=A.wallEntryPaid(state);let msg=(state.workerWallPending?'Avances directos gratuitos (sin pagar): '+state.workerWallPending+' · ':'')+'Muralla: '+state.wall.built+'/'+state.wall.enabled+' construidos · '+remaining+' avances disponibles · '+funds+' Ceitiles. ';if(paid)msg+='Entrada pagada: los avances restantes de este turno son gratuitos.';else msg+='Entrada: 1 Ceitil al realizar el primer avance del turno. Los siguientes son gratuitos.';if(wallFundsWarning())msg+=' Necesitas 1 Ceitil para entrar.';return msg}
function drawDice(){
 drawDock();let el=$('diceArea');el.replaceChildren(create('h2','Dados comunes'));
 if(state.phase!=='dice'||!state.dice){drawNonDice(el);return}
 if(state.saleReservation!=null)el.append(create('p','Marea favorable: dado '+(state.saleReservation+1)+' reservado para VENDER / ENVIAR.','notice'));if(state.hallazgoPending)el.append(b('Continuar Hallazgo en curso',hallazgoResult));if(hallazgoRoadMode)el.append(create('p','Hallazgo H04: pulsa una carretera resaltada en la Hoja 1.','notice'),b('Cancelar selección de carretera',()=>{hallazgoRoadMode=false;drawDice();drawMap()}));
 if(state.hiredWorkers.length)el.append(b('Mis trabajadores ('+state.hiredWorkers.length+')',workersPanel));let astronomer=A.workerOf(state,'PE11');if(A.workerArrivalPending(state))el.append(create('p','Antes de utilizar dados o combinarlos, aplica el ajuste de Llegada del Astrónomo.','notice'),b('Astrónomo · aplicar Llegada ±1',()=>workerDetail(astronomer.id,true)));
 if(state.workerWallPending)el.append(b('Anotar '+state.workerWallPending+' avance(s) directo(s) de Muralla',()=>{selectSheet(1);$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'})}));
 if(state.mode==='lab')el.append(create('p','Laboratorio · dados de prueba predeterminados. Los bonos pueden modificar sus valores.','notice'));
 let grid=create('div',null,'dice');
 state.dice.forEach((v,i)=>{
  let wrap=create('div',null,'dieWrap'),e=b('',()=>chooseDie(i)),used=state.used.includes(i),wallUsed=state.wallUsed.includes(i),locked=wallSelecting&&wallUsed,chosen=selected===i||wallPick.includes(i),action=state.actions[v-1],resource=state.resources[v-1];
  e.className='die'+(chosen?' active':'')+(used?' used':'')+(locked?' wallLocked':'');
  e.disabled=used||locked;e.setAttribute('aria-pressed',String(chosen));e.setAttribute('aria-label',`Dado ${i+1}, valor ${v}, ${cap(action)}${used?', agotado':wallUsed?', registrado en Muralla':''}`);
  e.append(dieFace(v),originalTile('accion',action),create('span',cap(action),'tileLabel'),create('span',used?'Agotado':(wallUsed?'Muralla ✓ · ':'')+'Dado '+(i+1),'dieMeta'));
  let s=b('',()=>sacrifice(i));s.className='sac'+(blanks.includes(i)?' active':'');s.disabled=used||wallSelecting||!!bonusMode;s.setAttribute('aria-pressed',String(blanks.includes(i)));s.setAttribute('aria-label',resource?'Sacrificar dado '+(i+1)+': '+cap(resource):'Sacrificar dado '+(i+1)+': blanco');
  if(resource)s.append(originalTile('recurso',resource));else s.append(create('span',null,'blankTile'));
  s.append(create('span',cap(resource),'tileLabel'),create('span','Sacrificar','sacLabel'));
  wrap.append(e,s);grid.append(wrap)
 });
 el.append(grid,create('p',`${state.used.length}/6 dados agotados`,'tiny'));
 if(!state.used.length){
  let bar=create('div',null,'bar');let toggle=b(wallSelecting?'Cancelar combinación':'Combinar dados · Muralla',()=>{wallSelecting=!wallSelecting;wallPick=[];bonusMode=null;resetSelection();drawDice();drawMap()});toggle.disabled=A.workerArrivalPending(state);bar.append(toggle);
  if(wallSelecting){
   let v=A.comboValue(wallPick.map(i=>state.dice[i]));
   let cb=b('Registrar combinación · '+v+' avances',()=>{let next=A.wallCombo(state,wallPick);wallSelecting=false;if(applyExtra(next)){selectSheet(1);$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'})}});cb.disabled=!v;bar.append(cb);
  }
  bar.append(b('Muralla · '+state.wallRemaining+' avances disponibles',()=>{selectSheet(1);$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'})}));
  el.append(bar,create('p',wallInfo(),'wallInfo'+(wallFundsWarning()?' warning':'')));
  if(wallSelecting)el.append(create('p','Pulsa los dados disponibles. Los ya registrados en Muralla no pueden reutilizarse en otra combinación de este lote.','actionHint'));
 }
 if(bonusMode)el.append(create('p','Pulsa el dado que deseas modificar.','actionHint'),b('Cancelar bono',()=>{bonusMode=null;drawDice()}));
 if(state.mode==='lab'&&!state.labCycle)el.append(b('Reponer dados de prueba',refillLab));
 let msg=create('p',active()?hints[active()]:wallSelecting?'':bonusMode?'':'Pulsa un dado para su acción o su loseta de recurso para sacrificarlo.','actionHint');msg.id='actionMessage';el.append(msg);
 if(active()==='producir'&&picks.length){let bar=create('div',null,'bar');bar.append(b('Producir ('+picks.length+(picks.length===1?' fuente)':' fuentes)'),()=>commit('produce',{ids:picks})));el.append(bar)}
 if(active()==='vender_enviar'&&picks.length){let bar=create('div',null,'bar');bar.append(b('Vender '+picks.length,()=>commit('sell',{slots:picks})));if(picks.length===1&&A.count(state,'puerto'))bar.append(b('Envío libre · 2 PV',()=>commit('free_send',{slots:picks})));el.append(bar)}
 if(A.isCycle(state)){let end=create('div',null,'bar');end.append(phasePrimary('Cerrar ronda '+state.round,()=>endRound()));el.append(end)}
}
function startRoll(){if(animating||!state||state.phase!=='opportunities'||state.workerWallPending)return;if(state.workerClosedRound!==state.round){let closed=A.finishHiring(state);if(!closed)return;state=closed;save()}let target=state;animating=true;drawDice();let frame=0,timer=setInterval(()=>{frame++;$('diceArea').querySelectorAll('.rolling .face').forEach((el,i)=>setPips(el,1+(i*3+frame*(i+1))%6))},95);setTimeout(()=>{clearInterval(timer);animating=false;if(state===target&&A.roll(state)){save();redraw()}else if(state)drawDice()},650)}
function svg(tag,attrs){let e=document.createElementNS(svgNS,tag);for(let [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e}
function clickable(el,label,fn){el.setAttribute('aria-label',label);el.setAttribute('role','button');el.setAttribute('tabindex','0');el.onclick=fn;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fn()}};let t=svg('title',{});t.textContent=label;el.append(t);return el}
function circle(o,x,y,r,cls,label,fn){let e=svg('circle',{cx:x,cy:y,r,class:cls});if(fn)clickable(e,label,fn);o.append(e);return e}
function rect(o,x,y,w,h,cls,label,fn){let e=svg('rect',{x,y,width:w,height:h,rx:3,class:cls});if(fn)clickable(e,label,fn);o.append(e);return e}
function mark(o,x,y,t,size=13){let e=svg('text',{x,y,'text-anchor':'middle',class:'markText',style:'font-size:'+size+'px'});e.textContent=t;o.append(e)}
function drawMap(){let cr=$('chronicleInfo');if(cr){cr.hidden=!(state&&current===1&&state.cronica.length);if(!cr.hidden)cr.textContent='Crónica · '+state.cronica.map(x=>x.code+' +'+x.pv+' PV (R'+x.round+')').join(' · ')}let info=$('wallSheetInfo');info.hidden=!(state&&current===1&&(state.phase==='dice'||state.workerWallPending));if(!info.hidden){info.textContent=wallInfo();info.className='wallInfo'+(wallFundsWarning()?' warning':'')}let overlay=$('mapOverlay');overlay.replaceChildren();overlay.style.display=state?'block':'none';$('sheetWrap').classList.toggle('portrait',current!==0);if(!state)return;if(current===1){overlay.setAttribute('viewBox','0 0 778 1100');drawSheet2(overlay);return}if(current===2){overlay.setAttribute('viewBox','0 0 778 1100');drawSheet3(overlay);return}overlay.setAttribute('viewBox','0 0 1536 1024');let a=active();for(let edge of state.roads){let [x,y]=edge.map(M.node);overlay.append(svg('line',{x1:x.x,y1:x.y,x2:y.x,y2:y.y,stroke:'#111b22','stroke-width':14,'stroke-linecap':'round'}),svg('line',{x1:x.x,y1:x.y,x2:y.x,y2:y.y,stroke:'#6ce7ff','stroke-width':8,'stroke-linecap':'round'}))}
let edges=hallazgoRoadMode?A.roads(state):state.phase==='road'?M.edges.filter(e=>e.includes(state.source)):a==='expandir'&&!pending&&(A.freeRoad(state)?A.workerCanPay(state,'road',{}):['madera','piedra'].some(cost=>A.workerCanPay(state,'road',{cost})))?A.roads(state):[];for(let edge of edges){let [x,y]=edge.map(M.node);let dx=(y.x-x.x)*.22,dy=(y.y-x.y)*.22;let l=svg('line',{x1:x.x+dx,y1:x.y+dy,x2:y.x-dx,y2:y.y-dy,class:'roadhit','data-edge':edge.join('-')});overlay.append(clickable(l,`Carretera ${x.id}–${y.id}`,()=>{if(hallazgoRoadMode){hallazgoRoad(edge);return}if(state.phase==='road'){if(A.chooseRoad(state,edge.find(j=>j!==state.source))){save();redraw()}}else if(A.freeRoad(state))commit('road',{edge});else chooseExpansionCost('road',{edge},'Coste de carretera')}))}
for(let n of M.nodes){let fn=null;let cls=state.presence.includes(n.id)?'owned':state.access.includes(n.id)?'access':'disabled';if(state.phase==='source'&&n.source)fn=()=>{if(A.chooseSource(state,n.id)){save();redraw()}};if(a==='producir'&&n.source&&state.presence.includes(n.id))fn=()=>{if(picks.includes(n.id))picks=picks.filter(j=>j!==n.id);else if(picks.length<A.workerProductionLimit(state)&& (picks.length<(state.tracks.ECO>=8?3:2)||[...picks,n.id].some(id=>M.node(id).type==='piedra')))picks.push(n.id);drawDice();drawMap()};if(a==='expandir'&&A.infraSources(state,n.id).length&&['madera','piedra'].some(cost=>A.workerCanPay(state,'infra',{cost})))fn=()=>{pending={id:n.id};drawMap();feedback('Pulsa sobre la fuente propia a la que deseas vincular la infraestructura.');};if(a==='expandir'&&pending){fn=null;if(A.infraSources(state,pending.id).includes(n.id))fn=()=>{let id=pending.id;chooseExpansionCost('infra',{id,source:n.id},'Coste de infraestructura')}};if(a==='construir'){if(A.canImprove(state,n.id))fn=()=>commit('improve',{id:n.id});let types=Object.keys(A.costs).filter(t=>A.canBuild(state,n.id,t));if(types.length)fn=()=>{if(types.length===1)commit('build',{id:n.id,type:types[0]});else{let e=panel('Tipo de construcción');for(let t of types)e.append(b(cap(t),()=>{close('panel');commit('build',{id:n.id,type:t})}))}};if(A.commonNodes(state).includes(n.id)&&A.common.some(c=>A.commonAvailable(state,c[0]))){let previous=fn;fn=()=>{if(previous){let e=panel('Construcción en nodo '+n.id);e.append(b('Edificio común',()=>{close('panel');chooseCommonNode(n.id)}),b('Otro emplazamiento',()=>{close('panel');previous()}))}else chooseCommonNode(n.id)}};if(state.buildings[n.id]==='taller'&&!state.workshopImproved&&A.workerCanPay(state,'workshop',{id:n.id}))fn=()=>commit('workshop',{id:n.id})}let g=circle(overlay,n.x,n.y,n.type==='vacio'?17:24,'node '+(fn?'allowed':cls),`${n.territory} · ${cap(n.type)} · nodo ${n.id}`,fn);if(pending?.id===n.id)g.style.fill='#20b7d5aa';if(picks.includes(n.id))g.style.fill='#20b7d5aa';if(state.infra[n.id])mark(overlay,n.x,n.y+5,A.labels[M.node(state.infra[n.id]).type],18);if(state.improved.includes(n.id))mark(overlay,n.x+24,n.y-19,'+1',20);if(state.buildings[n.id])mark(overlay,n.x,n.y+7,({taller:'T',puerto:'P',fortificacion:'F',cultura:'C',edificio:'E'})[state.buildings[n.id]],20);if(n.id===state.workshopNode)mark(overlay,n.x+22,n.y-22,'+1',20)}}
function chooseCost(title,n,options,fn,free=false,valid=null){let e=panel(title);let chosen=[];let info=create('p','Selecciona '+n+' material(es) '+(free?'de recompensa':'para pagar')+'.');e.append(info);let bar=create('div',null,'bar');for(let k of options){let bt=b(cap(k)+(free?'':' ('+state.stock[k]+')'),()=>{if(chosen.includes(k))chosen=chosen.filter(x=>x!==k);else if(chosen.length<n)chosen.push(k);[...bar.children].forEach((el,j)=>el.classList.toggle('active',chosen.includes(options[j])));ok.disabled=chosen.length!==n||!!valid&&!valid(chosen)});bt.disabled=!free&&!valid&&state.stock[k]===0;bar.append(bt)}let ok=b('Confirmar',()=>{close('panel');fn(chosen)});ok.disabled=true;e.append(bar,ok)}
let commonNode=null,wallPick=[],bonusMode=null;
function applyExtra(next){if(!next){feedback('No se puede realizar este efecto en este momento.');return false}state=next;resetSelection();commonNode=null;wallPick=[];bonusMode=null;save();redraw();return true}
function chooseCommonNode(id){commonNode=id;selectSheet(1);$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'});feedback('Pulsa el edificio común que quieres construir en la Hoja 2.')}
function buildCommon(key){if(!A.commonAvailable(state,key))return;let run=id=>{let done=choices=>{if(commit('common',{building:key,id,choices})){commonNode=null;selectSheet(1)}};if(key==='alhondiga')chooseCost('Alhóndiga: dos materiales diferentes',2,A.materials,done,true);else done([])};if(commonNode!==null&&A.commonNodes(state).includes(commonNode)){run(commonNode);return}let e=panel('Elige emplazamiento para '+A.common.find(c=>c[0]===key)[1]);text(e,'Pulsa un nodo resaltado en el mapa.');close('panel');selectSheet(0);let o=$('mapOverlay');for(let id of A.commonNodes(state)){let n=M.node(id);circle(o,n.x,n.y,27,'hot','Construir edificio en nodo '+id,()=>run(id))} $('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'});}
function buildingEffect(key){if(key==='alhondiga')chooseCost('Material que entregas',1,A.materials,ks=>chooseCost('Material que recibes',1,A.materials.filter(k=>k!==ks[0]),to=>applyExtra(A.effect(state,key,{from:ks[0],to:to[0]})),true));else if(key==='cisterna'){let e=panel('Cisterna · Reactivar fuente');for(let id of state.lastProduced||[])e.append(b(cap(M.node(id).type)+' · '+M.node(id).territory,()=>{close('panel');applyExtra(A.effect(state,key,{id}))}))}else if(key==='mercaderes')applyExtra(A.effect(state,key));else if(key==='banos'){bonusMode='banos';selectSheet(2);showDice();drawDice()}else feedback('Efecto automático o reservado a la fase de Amenazas.')}
function drawSheet2(o){for(let i=0;i<state.wall.enabled;i++){let x=39+i*19.98;rect(o,x,746,19,25,i<state.wall.built?'builtWall':'wallEnabled');if(i===state.wall.built&&(A.workerWallCanBuild(state)||A.wallCanBuild(state)))rect(o,x,746,19,25,'hot','Construir espacio de Muralla '+(i+1),()=>{if((i+1)%5===0){let e=panel('Bono de Muralla');for(let [k,label] of [['reroll','Repetir tirada'],['opposite','Cara opuesta'],['adjust','+1 / −1']])if(state.wallEarned[k]<4)e.append(b(label,()=>{close('panel');applyExtra((A.workerWallCanBuild(state)?A.workerWallBuild(state,k):A.wallBuild(state,k)))}))}else applyExtra((A.workerWallCanBuild(state)?A.workerWallBuild(state):A.wallBuild(state)))})}if(state.wallOpened)mark(o,594,957,'✓',22);if(active()==='expandir'&&!state.wallOpened&&state.wall.enabled<35)rect(o,566,919,55,60,'hot','Expandir: habilitar cinco espacios de Muralla',()=>commit('wall'));for(let [type,x] of [['puerto',94],['fortificacion',263],['cultura',438],['taller',611]])for(let i=0;i<A.count(state,type);i++)mark(o,x+i*39,626,'✓',22);circle(o,61+44*state.damage,848,11,'selectedMark');state.envios.slice(0,10).forEach((e,i)=>mark(o,415+(i%5)*30,970+Math.floor(i/5)*35,e.pv,14));A.common.forEach((c,i)=>{let x=70+(i%4)*161,y=69+Math.floor(i/4)*195;let k=c[0];if(state.common[k]){rect(o,x+2,y+2,155,190,'builtCommon');mark(o,x+142,y+19,'✓',22);if(state.phase==='dice'&&state.eraUses[k]!==state.era&&(['alhondiga','banos'].includes(k)||(k==='cisterna'&&state.lastAction==='produce')||(k==='mercaderes'&&state.lastAction==='sell'&&state.lastSoldTypes?.length>=2)))rect(o,x,y,157,191,'hot','Activar '+c[1],()=>buildingEffect(k))}else if(active()==='construir'&&A.commonAvailable(state,k))rect(o,x,y,157,191,'hot','Construir '+c[1],()=>buildCommon(k))});}
const tracksCoords={INF:{y:71,x:[185,233,283,333,384,437,487,540,595,650,713]},ECO:{y:169,x:[185,233,283,333,384,437,487,540,595,650,713]},CON:{y:263,x:[185,233,283,333,384,437,487,540,595,650,713]},AT:{y:370,x:[149,194,244,298,357,416,473,529,590,650,710]},DF:{y:488,x:[149,194,244,298,357,416,473,529,590,650,710]}};
function drawSheet3(o){for(let [k,{x,y}] of Object.entries(tracksCoords)){circle(o,x[state.tracks[k]],y,13,'selectedMark');let n=state.tracks[k]+1;if(active()==='avanzar'&&n<=10&&A.workerCanPay(state,'advance',{track:k}))circle(o,x[n],y,17,'hot',`Avanzar ${k} a ${n}`,()=>{if(k==='ECO'&&[2,7].includes(n))chooseCost('Recompensa de Economía',n===2?1:2,A.materials,ks=>commit('advance',{track:k,choices:ks}),true);else commit('advance',{track:k})})}
for(let [k,x] of [['alimento',54.5],['madera',231],['sal',405],['piedra',578]]){let l=state.ledger[k];for(let j=0;j<Math.min(l.gained,24);j++){let xx=x+(j%12)*(k==='madera'?12.75:k==='alimento'?13.05:k==='sal'?12.85:13.25),yy=708.5+Math.floor(j/12)*24;circle(o,xx,yy,4.7,'selectedMark');if(j<l.spent)mark(o,xx,yy+3,'×',11)}let cap=state.capacityBy[k];if(cap>5)mark(o,x+119,690,'✓',14);if(cap>7)mark(o,x+145,690,'✓',14);if(active()==='construir'&&state.tracks.ECO>=6&&cap<9)rect(o,x+84,672,72,25,'hot','Ampliar almacén de '+capName(k),()=>chooseCost('Ampliación de '+capName(k),cap===5?1:2,A.materials,ks=>commit('storage',{material:k,choices:ks}),false,ks=>A.workerCanPay(state,'storage',{material:k,choices:ks})))}
for(let [k,x,y,step,columns] of [['sabiduria',47.5,791.5,10.45,12],['ceitiles',229.5,786.5,8.9,15]]){let l=state.ledger[k];for(let j=0;j<Math.min(l.gained,k==='sabiduria'?24:columns*2);j++){let xx=x+(j%columns)*step,yy=y+Math.floor(j/columns)*(k==='sabiduria'?18:23);circle(o,xx,yy,3.8,'selectedMark');if(j<l.spent)mark(o,xx,yy+3,'×',9)}}for(let j=0;j<Math.min(state.permits,10);j++)circle(o,612.5+j*13.4,802,4.7,'selectedMark');for(let j=0;j<4;j++){let x=372+j*33,y=787;let g=state.bodega[j];if(g!==undefined){let image=svg('image',{x:x+2,y:y+2,width:29,height:29,href:'assets/iconos/manufactura_'+A.goods[g][1]+'.png'});o.append(image);if(active()==='vender_enviar')rect(o,x,y,32,33,picks.includes(j)?'hot selectedMark':'hot',`Seleccionar ${A.goods[g][0]} de la Bodega`,()=>{if(picks.includes(j))picks=picks.filter(k=>k!==j);else if(picks.length<A.sellLimit(state))picks.push(j);drawDice();drawMap()})}else if(active()==='manufacturar')rect(o,x,y,32,33,'hot','Fabricar en Bodega',manufacturePicker)}mark(o,552,797,String(A.manufactureCapacity(state)),14);for(let [k,x] of [['reroll',218],['opposite',351],['adjust',493]]){for(let j=0;j<4;j++){let xx=x+j*23;if(j<state.wallEarned[k])mark(o,xx,1016,j<state.wallEarned[k]-state.wallBonuses[k]?'×':'✓',15);if(state.wallBonuses[k]>0&&j>=state.wallEarned[k]-state.wallBonuses[k]&&j<state.wallEarned[k]&&state.phase==='dice')rect(o,xx-10,1000,20,20,'hot','Usar bono '+k,()=>{bonusMode=k;wallSelecting=false;wallPick=[];resetSelection();showDice();drawDice()})}}}
function capName(k){return cap(k)}
function canSelectManufacture(ids,max){if(A.workerCanPay(state,'manufacture',{goods:ids}))return true;if(ids.length>=max||!A.workerReady(state,'PE05'))return false;return A.goods.some((_,k)=>canSelectManufacture([...ids,k],max))}
function manufacturePicker(){let e=panel('Manufacturar · Bodega'),chosen=[];let info=create('p','Pulsa los iconos de los productos. Puedes repetir un tipo.');e.append(info);let grid=create('div',null,'productGrid');let max=Math.min(A.workerManufactureLimit(state),4-state.bodega.length);let ok=b('Fabricar',()=>{close('panel');commit('manufacture',{goods:chosen})});let clear=b('Quitar última elección',()=>{chosen.pop();update()});function update(){info.textContent=`Seleccionados ${chosen.length}/${max}: ${chosen.map(j=>A.goods[j][0]).join(', ')||'ninguno'}`;[...grid.children].forEach((el,j)=>el.disabled=chosen.length>=max||!canSelectManufacture([...chosen,j],max));ok.disabled=!chosen.length||!A.workerCanPay(state,'manufacture',{goods:chosen});clear.disabled=!chosen.length}for(let [j,g] of A.goods.entries()){let el=b('',()=>{chosen.push(j);update()});el.append(img('assets/iconos/manufactura_'+g[1]+'.png',g[0]),create('small',g[0]),create('small',g[2].map(cap).join(' + ')));grid.append(el)}e.append(grid,clear,ok);update()}
selectSheet=function(i){originalSelect(i);drawMap();if(state?.dice&&selected!==null){let hits=$('mapOverlay').querySelectorAll('[role=button]').length;if(!hits){let a=active();let alt=a==='construir'?' Consulta hoja 2 para edificios y hoja 3 para ampliaciones.':a==='expandir'?' Puedes consultar la hoja 2 para habilitar Muralla.':'';feedback('No hay objetivos habilitados en esta hoja para este dado.'+alt+' Puedes sacrificarlo o elegir otro.')}}};[...$('sheetnav').children].forEach((el,i)=>el.onclick=()=>selectSheet(i));$('zoomSheet').onclick=()=>{let z=$('sheetScroll').classList.toggle('zoom');$('zoomSheet').textContent=z?'Ajustar hoja':'Ampliar hoja'};
let hallazgoRoadMode=false;
function poolPanel(){
 let e=panel('Pool común · Ronda '+state.round);
 text(e,state.poolManaged?'Pulsa una carta original para ampliarla y consultar o activar su efecto. Las tres plazas se vacían al cierre de ronda.':'Oferta de consulta de un escenario anterior.');
 let grid=create('div',null,'workerGrid');
 for(let id of state.pool){let c=cardsById.get(id),code=A.poolCode(id),def=A.poolDef(id),tile=b('',()=>poolDetail(id));tile.className='workerCard';
 if(c)tile.append(img(c.imagen,code));tile.append(create('strong',def?.name||code),create('small',state.poolUses[code]==='usado'?'✓ Resuelta':state.poolUses[code]==='anterior'?'Efecto desde próxima ronda':def?'Consultar / activar':'En consulta'));grid.append(tile)}
 e.append(grid);if(!state.pool.length)text(e,'No hay cartas disponibles en este momento.');
 if(state.hallazgoPending)e.append(b('Continuar Hallazgo en curso',hallazgoResult));
 if(state.lastHallazgo)e.append(b('Último Hallazgo · '+state.lastHallazgo.code,hallazgoResult));
 if(state.temporaryPermits)text(e,'Permisos temporales disponibles: '+state.temporaryPermits);
 if(state.cardDefense)text(e,'Defensa efectiva adicional esta ronda: +'+state.cardDefense);
 if(state.cronica.length)text(e,'Crónica: '+state.pvCronica+' PV · '+state.cronica.map(x=>x.code+' (R'+x.round+')').join(' · '));
 text(e,'Mazo: '+state.deck.length+' · Descarte: '+state.poolDiscard.length+' · Misiones: '+state.missions.length+' · Amenazas: '+state.threats.length);
}
function poolDetail(id){
 let c=cardsById.get(id),code=A.poolCode(id),def=A.poolDef(id);
 if(!def){if(c)openCard(c);return}
 let e=panel(code+' · '+def.name);if(c){let picture=img(c.imagen,code);picture.className='workerLarge';picture.onclick=()=>openCard(c);e.append(picture)}
 text(e,def.description);let ready=A.poolReady(state,code),can=ready&&state.phase==='dice'&&!state.hallazgoPending&&!A.workerArrivalPending(state);
 if(!ready)text(e,state.poolUses[code]==='anterior'?'Carta de una partida anterior: sin efecto retroactivo.':'Efecto ya aplicado o carta no activa.');
 if(/^H(?:E)?\d+$/.test(code)){
  let btn=b('Activar Hallazgo',()=>startHallazgo(code));btn.disabled=!can;e.append(btn);
 }else if(['E01','E12'].includes(code)){
  let btn=b('Elegir dado · ±1',()=>{close('panel');resetTransient();bonusMode='pool:'+code;drawDice();showDice()});btn.disabled=!can||!state.dice?.some((_,i)=>A.poolDiceOptions(state,code,i).length);e.append(btn)
 }else if(code==='E08'){
  let btn=b('Realizar trueque',()=>chooseCost('Material entregado (2 unidades)',1,A.materials.filter(k=>state.stock[k]>=2),from=>chooseCost('Material recibido (1 unidad)',1,A.materials.filter(k=>k!==from[0]),to=>{if(applyExtra(A.poolEffect(state,code,{from:from[0],to:to[0]})))poolDetail(id)},true),true));
  btn.disabled=!can||!A.materials.some(k=>state.stock[k]>=2);e.append(btn)
 }else if(ready)text(e,['AC01','AC02'].includes(code)?'Se conserva su disponibilidad; la resolución de amenazas se incorporará en el siguiente módulo.':code.startsWith('L')?'Sin acción asociada.':'El efecto se aplica automáticamente cuando corresponde.');
 if(state.hallazgoPending)e.append(b('Continuar Hallazgo en curso',hallazgoResult));
 e.append(b('Volver al pool común',poolPanel))
}
function runHallazgo(code,data={}){
 let next=A.hallazgo(state,code,data);if(!next){alert('No se puede activar este hallazgo: comprueba los costes y requisitos.');return}
 hallazgoRoadMode=false;presentHallazgo(next)
}
function startHallazgo(code){
 if(code==='H04'){if(!A.roads(state).length||state.stock.alimento<1||state.stock.madera<1){alert('Necesitas una carretera disponible, 1 Alimento y 1 Madera.');return}close('panel');resetTransient();hallazgoRoadMode=true;selectSheet(0);drawDice();drawMap();$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'});return}
 if(code==='H09'){let e=panel('Hallazgo · entrega una manufactura de la Bodega'),g=create('div',null,'productGrid');state.bodega.forEach((v,i)=>{let item=b('',()=>runHallazgo(code,{slot:i}));item.append(img('assets/iconos/manufactura_'+A.goods[v][1]+'.png',A.goods[v][0]),create('small',A.goods[v][0]));g.append(item)});e.append(g);if(!state.bodega.length)text(e,'Bodega vacía.');return}
 if(['H05','H06','H07','H08','H10','H11','H12','HE01','HE02'].includes(code)&&!confirm('¿Activar esta carta y tirar los dados auxiliares? El resultado se guarda y no puede repetirse mediante Deshacer.'))return;
 runHallazgo(code)
}
function hallazgoRoad(edge){
 if(A.poolReady(state,'E05')){let e=panel('Carretera · material adicional (E05)');for(let k of A.materials){let btn=b(cap(k),()=>runHallazgo('H04',{edge,extra:k}));btn.disabled=state.stock[k]<(k==='alimento'||k==='madera'?2:1);e.append(btn)}}else runHallazgo('H04',{edge})
}
// The engine resolves and stores every roll once, before showing the animation.
// Visual intermediate faces never alter the real roll, the log or the six common dice.
function presentHallazgo(next){
 let roll=next.log.slice(state.log.length).reverse().find(e=>e.event==='hallazgo_tirada');
 if(!applyExtra(next))return;
 if(roll?.dice?.length)animateHallazgoRoll(roll.dice);else hallazgoResult()
}
function hallazgoImage(e,code){
 let c=cardsById.get(state.pool.find(id=>A.poolCode(id)===code))||[...cardsById.values()].find(c=>A.poolCode(c.id)===code);
 if(c){let picture=img(c.imagen,code);picture.className='workerLarge';picture.onclick=()=>openCard(c);e.append(picture)}
}
function auxDie(v,rolling=false){
 let cell=create('div',null,'auxDie'),face=dieFace(v),caption=create('span',rolling?'—':String(v),'auxValue');
 cell.append(face,caption);cell.setAttribute('aria-label',rolling?'Dado en movimiento':'Dado: '+v);return {cell,face,caption}
}
function animateHallazgoRoll(results){
 let target=state,code=target.hallazgoPending?.code||target.lastHallazgo?.code,e=panel('Hallazgo · '+code),heading=create('p',results.length===1?'Tirando el dado…':'Tirando '+results.length+' dados…','auxStatus');
 heading.setAttribute('role','status');e.append(heading);
 let row=create('div',null,'auxDice rolling'),faces=results.map((_,i)=>auxDie((i*2)%6+1,true));row.setAttribute('aria-label','Tirada auxiliar');
 for(let d of faces)row.append(d.cell);e.append(row);hallazgoImage(e,code);
 // No use of game RNG: intermediate pips are decorative.
 let frame=0,timer=setInterval(()=>{frame++;faces.forEach((d,i)=>setPips(d.face,1+(frame*(i+1)+i*2)%6))},95);
 setTimeout(()=>{
  clearInterval(timer);row.classList.remove('rolling');
  faces.forEach((d,i)=>{setPips(d.face,results[i]);d.caption.textContent=String(results[i]);d.cell.setAttribute('aria-label','Dado: '+results[i])});
  heading.textContent='Resultado: '+results.join(' · ');
  // If the player left the panel or switched games, don't open it again.
  if(state!==target||![...e.children].includes(row))return;
  // In the browser, don't reopen a closed modal. The result remains saved.
  if($('panel')?.classList&&!$('panel').classList.contains('open')&&$('panel').querySelector?.('.modal'))return;
  hallazgoResult(results.length)
 },window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?120:850)
}
function hallazgoResult(latestCount=0){
 const p=state.hallazgoPending,last=state.lastHallazgo;if(!p&&!last){poolPanel();return}
 let code=p?.code||last.code,e=panel('Hallazgo · '+code);
 let values=p?.dice||last.dice||[],row=create('div',null,'auxDice');
 if(values.length){row.setAttribute('aria-label','Dados auxiliares: '+values.join(', '));values.forEach((v,i)=>{let {cell}=auxDie(v);if(Number.isInteger(latestCount)&&latestCount>0&&i>=values.length-latestCount)cell.classList.add('latest');row.append(cell)});e.append(row)}
 if(values.length)text(e,'Resultados: '+values.join(' · ')+' · Suma: '+values.reduce((a,b)=>a+b,0));
 function step(choice,material){let next=A.hallazgoStep(state,choice,material);if(!next){alert('Elección no válida.');return}presentHallazgo(next)}
 if(p){
  if(code==='H11'){text(e,'No hay pareja. Puedes pagar una Sabiduría por un Permiso de Obra.');let buy=b('Pagar 1 Sabiduría',()=>step('pay'));buy.disabled=state.stock.sabiduria<1;e.append(buy,b('Renunciar',()=>step('stop')))}
  else if(p.awaitMaterial){text(e,'Elige un material de recompensa.');for(let k of A.materials)e.append(b(cap(k),()=>step('material',k)))}
  else {text(e,code==='HE01'?'Estratos distintos: '+p.dice.length+' · Puedes retirarte o arriesgar otro dado.':'Etapas superadas: '+p.dice.length+' · Ceitiles acumulados: '+p.coins+' · Un 1 o un 2 hace perder todo.');e.append(b('Tirar otro dado',()=>step('roll')),b('Retirarme y cobrar',()=>step('stop')))}
 }else{ text(e,last.result||'Hallazgo resuelto.');if(state.workerWallPending)e.append(b('Anotar avances en Muralla',()=>{close('panel');selectSheet(1);$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'})}));e.append(b('Volver al pool común',poolPanel))}
 hallazgoImage(e,code)
}
function choosePoolTest(){
 let e=panel('Laboratorio · elige tres cartas del pool'),chosen=[],g=create('div',null,'workerGrid labWorkerGrid'),info=create('p','Pulsa tres cartas originales del pool común. La Era inicial se ajusta a las elegidas; Puertos, Personajes y Emblemáticos se pueden probar para comprobar su caducidad.'),aux=create('select');
 for(let [v,t] of [['','Dados auxiliares aleatorios'],['6,5,4,3,6,6,5,4','Resultados altos / estratos distintos'],['5,1,2,2,3,4','Resultados de riesgo / bajos'],['4,4,4,6,6,6','Parejas, tríos y repetidos']]){let opt=create('option',t);opt.value=v;aux.append(opt)}
 let go=b('Iniciar escenario de cartas',()=>labPoolScenario(chosen,aux.value?aux.value.split(',').map(Number):[]));go.disabled=true;e.append(info,aux,go,g);
 for(let c of I.cartas.filter(c=>A.poolDef(c.id)||['puertos','personajes','emblematicos'].includes(c.categoria))){let item=b('',()=>{if(chosen.includes(c.id))chosen=chosen.filter(x=>x!==c.id);else if(chosen.length<3)chosen.push(c.id);item.classList.toggle('active',chosen.includes(c.id));go.disabled=chosen.length!==3;info.textContent='Elegidas: '+chosen.map(A.poolCode).join(' · ')});item.className='workerCard';item.append(img(c.imagen,c.codigo),create('strong',c.codigo));g.append(item)}
}
function labPoolScenario(ids,aux){
 let s=A.prepare('Laboratorio · Pool común','LAB-V041-CARTAS',I.cartas);
 if(!A.chooseSource(s,3)||!A.chooseRoad(s,2)){alert('No se pudo preparar el escenario.');return}
 s.mode='lab';s.labCycle=true;s.labPool=true;s.labAux=aux;s.actions=[...M.actions];s.resources=['alimento','madera','sal','piedra',null,null];s.dice=null;s.history=[];
 A.setupPool(s,I.cartas);s.era=Math.max(...ids.map(A.cardEra));s.round=(s.era-1)*3+1;
 s.pool=[...ids];s.deck=s.deck.filter(id=>!ids.includes(id));for(let e=2;e<=4;e++){s.eraPackets[e]=s.eraPackets[e].filter(id=>!ids.includes(id));if(e<s.era){s.deck.push(...s.eraPackets[e]);delete s.eraPackets[e]}}
 // Laboratory only: provide attainable construction, storage and production.
 for(let k of A.materials){s.stock[k]=4;s.ledger[k]={gained:4,spent:0};s.capacityBy[k]=7} s.stock.sabiduria=4;s.ledger.sabiduria={gained:4,spent:0};s.stock.ceitiles=12;s.ledger.ceitiles={gained:12,spent:0};s.wall.enabled=20;s.bodega=[0,1,2];s.tracks.CON=4;s.tracks.ECO=6;s.tracks.INF=8;s.permits=2;s.damage=2;
 for(let k of [...A.materials,'sabiduria']){let n=M.nodes.find(n=>n.source&&n.type===k);if(n&&!s.presence.includes(n.id)){s.presence.push(n.id);s.access=s.access.filter(x=>x!==n.id)}}
 s.dice=null;s.phase='opportunities';s.workerClosedRound=null;s.workerHireRound=null;s.poolPreparedRound=null;s.history=[];A.poolPrepare(s);s.log.push({event:'laboratorio_pool',round:s.round,pool:ids,aux:[...aux]});startNewState(s)
}

function activeCards(key,title){if(key==='pool'&&state){poolPanel();return}if(key==='workers'&&state){workersPanel();return}if(!state){showCards(key==='workers'?'trabajadores':key==='missions'?'misiones':key==='threats'?'amenazas':'');return}let el=panel(title);text(el,'Oferta de prueba. Pulsa una carta original para ampliarla; sus efectos aún no son ejecutables.');let g=create('div',null,'cards');for(let id of state[key]){let c=cardsById.get(id);if(!c)continue;let e=b('',()=>openCard(c));e.append(img(c.imagen,c.codigo),create('span',c.codigo,'code'));g.append(e)}if(!state[key].length)text(el,'No hay cartas en esta zona.');el.append(g)}
function workerCard(id,fn,subtitle=''){
 let def=A.workerDef(id),c=cardsById.get(id),card=b('',fn);
 card.className='workerCard';
 if(c)card.append(img(c.imagen,def?.[1]||c.codigo));
 card.append(create('strong',def?.[1]||id),create('span',A.workerCode(id)+(subtitle?' · '+subtitle:''),'tiny'));
 return card
}
function workerDuration(def){return def[2]===1?'Ronda actual':def[2]===3?'Hasta final de Era':'Hasta final de partida'}
function workerPayAndHire(id){
 if(animating||!A.workerCanHire(state,id)){workersPanel();return}
 let def=A.workerDef(id),c=def[0];
 function done(data={}){
  const next=A.hireWorker(state,id,data);if(!next){alert('Contratación no válida.');return}
  applyExtra(next);workersPanel()
 }
 if(['ES05','ES08','PE05','PE07','PE02'].includes(c)){chooseCost('Al contratar · elige '+(c==='PE02'?'dos materiales diferentes':'un material'),c==='PE02'?2:1,A.materials,choices=>done({choices}),true);return}
 if(c==='ES06'){
  let e=panel(def[1]+' · elige una manufactura'),g=create('div',null,'productGrid');
  A.goods.forEach((v,i)=>{let item=b('',()=>chooseCost('Elige un recurso de su receta',1,v[2],choices=>done({good:i,resource:choices[0]}),true));item.append(img('assets/iconos/manufactura_'+v[1]+'.png',v[0]),create('small',v[0]));g.append(item)});e.append(g);return
 }
 done()
}
function workerDetail(id,owned=false){
 let def=A.workerDef(id);if(!def)return;
 let e=panel(def[1]),c=cardsById.get(id),k=def[0],w=A.workerOf(state,k);
 if(c){let picture=img(c.imagen,def[1]);picture.className='workerLarge';e.append(picture)}
 e.append(create('p',k+' · '+(owned?def[2]:A.workerPrice(state,id))+' Ceitiles · '+workerDuration(def)));
 if(!owned){
  if(A.workerDeferred.includes(k))text(e,'La contratación y los beneficios de llegada funcionan; el efecto de Puerto de Destino o Amenaza está pendiente de su módulo.');
  let btn=b('Contratar · '+A.workerPrice(state,id)+(A.workerPrice(state,id)===1?' Ceitil':' Ceitiles'),()=>workerPayAndHire(id));btn.disabled=!A.workerCanHire(state,id)||animating;e.append(btn);
  if(btn.disabled)text(e,state.phase!=='opportunities'||state.workerClosedRound===state.round?'Contratación cerrada.':state.workerHireRound===state.round?'Ya contrataste un trabajador esta ronda.':'Ceitiles insuficientes.');
 }else if(w){
  if(def[3])e.append(create('p','Marcadores restantes: '+w.markers+' / '+def[3]));
  if(k==='ES06')e.append(create('p','Manufactura elegida: '+(A.goods[w.good]?.[0]||'—')));
  if(k.startsWith('J'))text(e,w.used?'Beneficio utilizado.':'Beneficio disponible hasta final de ronda.');
  if(k.startsWith('PE')&&k!=='PE03')text(e,w.usedEra===state.era?'Uso de esta Era agotado.':'Disponible según condición de la carta.');
  if(A.workerDeferred.includes(k))text(e,'El efecto de esta carta se activará al incorporar Puertos de Destino o Amenazas. Se conservan su contrato y marcadores.');
  else if(['J08','ES12','PE11'].includes(k)){
   let choose=arrival=>{close('panel');resetTransient();bonusMode='worker:'+k+(arrival?':arrival':'');drawDice();showDice()};
   if(k==='PE11'&&w.arrivalPending&&w.hiredRound===state.round){let arrival=b('Aplicar modificación de Llegada',()=>choose(true));arrival.disabled=state.phase!=='dice'||!!state.used.length||!!state.wallUsed.length;e.append(arrival)}
   let btn=b('Modificar un dado ±1',()=>choose(false));btn.disabled=state.phase!=='dice'||A.workerArrivalPending(state)||!A.workerReady(state,k)||(k==='PE11'&&(state.used.length>0||state.wallUsed.length>0));e.append(btn)
  }else if(k==='PE02'){
   let btn=b('Cambiar un material después de Producir',()=>chooseCost('Material entregado',1,A.materials,from=>chooseCost('Material recibido',1,A.materials.filter(x=>x!==from[0]),to=>applyExtra(A.workerEffect(state,k,{from:from[0],to:to[0]})),true),true));
   btn.disabled=state.phase!=='dice'||state.lastAction!=='produce'||!A.workerReady(state,k);e.append(btn)
  }else if(k==='ES11'){
   let btn=b('Gastar 1 marcador · avance de Muralla',()=>{if(applyExtra(A.workerEffect(state,k))){close('panel');selectSheet(1);$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'})}});
   btn.disabled=state.phase!=='dice'||!A.workerReady(state,k)||!A.wallEntryPaid(state)||!state.wallUsed.length||state.used.length>0||w.usedRound===state.round||state.wall.built+state.workerWallPending+state.wallRemaining>=state.wall.enabled;e.append(btn)
  }else if(k==='PE06')text(e,'Al cerrar la ronda podrás seleccionar una manufactura vendida para mantener su precio.');
  else text(e,'El beneficio se aplica al realizar la acción correspondiente. Cuando haya una elección, podrás seleccionarla antes de confirmar.');
 }
 e.append(b('Volver a Trabajadores',workersPanel))
}
function workersPanel(){
 if(!state){showCards('trabajadores');return}
 let e=panel('Trabajadores · Ronda '+state.round);
 const open=state.phase==='opportunities'&&state.workerClosedRound!==state.round,already=state.workerHireRound===state.round;
 text(e,'Ceitiles: '+state.stock.ceitiles+' · '+(open?(already?'Contratación realizada. Los huecos se rellenarán al cerrar la contratación.':'Puedes contratar un trabajador antes de tirar los dados.'):'Mercado para la próxima contratación.'));
 e.append(create('h3','Mercado de trabajadores (2)'));
 let grid=create('div',null,'workerGrid');
 for(let id of state.workers)grid.append(workerCard(id,()=>workerDetail(id),A.workerDef(id)?A.workerPrice(state,id)+(A.workerPrice(state,id)===1?' Ceitil':' Ceitiles'):''));
 for(let i=state.workers.length;i<2;i++)grid.append(create('div',open?'Hueco pendiente de reposición':'Sin carta disponible','workerEmpty'));
 e.append(grid);
 if(open){let btn=b('Terminar contratación y reponer mercado',()=>{let next=A.finishHiring(state);if(next){applyExtra(next);workersPanel()}});btn.disabled=!!state.workerWallPending||animating;e.append(btn)}
 if(state.workerWallPending)e.append(b('Anotar '+state.workerWallPending+' avance(s) directo(s) de Muralla',()=>{close('panel');selectSheet(1);$('sheetScroll').scrollIntoView({block:'start',behavior:'smooth'})}));
 e.append(create('h3','Mis trabajadores · '+state.hiredWorkers.length));
 let hand=create('div',null,'workerGrid');for(let w of state.hiredWorkers){let def=A.workerDef(w.id);hand.append(workerCard(w.id,()=>workerDetail(w.id,true),def?.[3]?'Marcadores '+w.markers:workerDuration(def)))}
 if(!state.hiredWorkers.length)text(e,'No tienes trabajadores contratados.');else e.append(hand);
 text(e,'Mazo: '+state.workerDeck.length+' · Descarte: '+state.workerDiscard.length);
}
function chooseExpansionCost(kind,data,title){
 let e=panel(title);for(let cost of ['madera','piedra']){let d={...data,cost};let variants=A.paymentVariants(state,kind,d);let btn=b(cap(cost)+(variants.some(v=>!v.cost.length)?' · posible coste 0':' · 1'),()=>{close('panel');commit(kind,d)});btn.disabled=!variants.length;e.append(btn)}
}
function chooseWorkerTest(){
 let e=panel('Laboratorio · elige dos trabajadores'),chosen=[],g=create('div',null,'workerGrid labWorkerGrid'),info=create('p','Pulsa dos cartas para formar el mercado inicial.');e.append(info);
 let go=b('Iniciar escenario de trabajadores',()=>labWorkerScenario(chosen));go.disabled=true;e.append(go,g);
 for(let def of A.workerTable){let id='trabajadores:'+def[0],card=workerCard(id,()=>{if(chosen.includes(id))chosen=chosen.filter(k=>k!==id);else if(chosen.length<2)chosen.push(id);card.classList.toggle('active',chosen.includes(id));go.disabled=chosen.length!==2;info.textContent='Elegidos: '+chosen.map(A.workerCode).join(' · ')},def[2]+(def[2]===1?' Ceitil':' Ceitiles'));g.append(card)}
}
function labWorkerScenario(ids){
 let s=A.prepare('Laboratorio · Trabajadores','LAB-V040-TRABAJADORES',I.cartas);
 if(!A.chooseSource(s,3)||!A.chooseRoad(s,2)){alert('No se pudo preparar el escenario.');return}
 s.mode='lab';s.labCycle=true;s.labWorkers=true;s.actions=[...M.actions];s.resources=['alimento','madera','sal','piedra',null,null];s.dice=null;s.history=[];
 s.workers=[...ids];s.workerDeck=A.workerTable.map(v=>'trabajadores:'+v[0]).filter(id=>!ids.includes(id));s.workerDiscard=[];
 for(let k of A.materials){s.stock[k]=4;s.ledger[k]={gained:4,spent:0}}s.stock.sabiduria=4;s.ledger.sabiduria={gained:4,spent:0};s.capacityBy=Object.fromEntries(A.materials.map(k=>[k,9]));s.stock.ceitiles=12;s.ledger.ceitiles={gained:12,spent:0};s.wall.enabled=20;s.bodega=[0,1];s.tracks.CON=4;s.tracks.ECO=6;s.tracks.INF=4;s.permits=2;
 // Test-only owned production sources; normal game is untouched.
 for(let k of ['piedra','sal','alimento','madera']){let n=M.nodes.find(n=>n.source&&n.type===k);if(n&&!s.presence.includes(n.id)){s.presence.push(n.id);s.access=s.access.filter(x=>x!==n.id)}}
 s.log.push({event:'laboratorio_trabajadores',round:1,market:ids,note:'Estado artificial: 12 Ceitiles, fuentes de prueba y mercado seleccionado manualmente; dados fijos 1,2,3,4,5,6.'});startNewState(s)
}

function boardPrices(){
 let g=create('div',null,'boardPriceGrid');A.goods.forEach((it,i)=>{let sold=state.sold.includes(i),a=create('div',null,sold?'soldFlag':'');a.title=it[0]+': '+state.prices[i]+' Ceitiles'+(sold?' · vendido':'');a.append(img('assets/iconos/manufactura_'+it[1]+'.png',it[0]),create('strong',state.prices[i]+' C'+(sold?' ✓':'')));g.append(a)});return g
}
const staticBoard=board;
board=function(){
 if(!state){staticBoard();return}
 let can=A.canSwap(state),chosen=[],targets=[],el=panel('Tablero central · Ronda '+state.round),scroll=create('div',null,'boardScroll'),wrap=create('div',null,'boardwrap'),im=img(I.tablero,'Tablero central original');im.className='sheet';wrap.append(im);scroll.append(wrap);
 let controls=create('div',null,'boardSwapControls'),info=create('p'),bar=create('div',null,'bar'),confirmSwap=b('Confirmar intercambio',()=>{
  if(chosen.length!==2)return;let next=A.swapTiles(state,chosen[0].key,chosen[0].i,chosen[1].i);if(!next){info.textContent='Intercambio no permitido.';return}applyPhase(next);board()
 }),clear=b('Quitar selección',()=>{chosen=[];update()});
 function update(){
  targets.forEach(({button,key,i})=>{let selected=chosen.some(x=>x.key===key&&x.i===i);button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected))});confirmSwap.disabled=chosen.length!==2;clear.disabled=!chosen.length;
  info.textContent=chosen.length?('Seleccionadas: '+chosen.map(x=>(x.i+1)+' · '+cap(state[x.key][x.i])).join(' ↔ ')+(chosen.length===1?' · Pulsa otra de la misma fila.':'')):'Pulsa dos posiciones de una misma fila para intercambiarlas.'
 }
 function choose(key,i){
  if(chosen.some(x=>x.key===key&&x.i===i)){chosen=chosen.filter(x=>!(x.key===key&&x.i===i));update();return}
  if(chosen.length&&chosen[0].key!==key){info.textContent='Las dos posiciones deben pertenecer a la misma fila.';return}
  if(chosen.length===2){chosen=[{key,i}];update();return}
  if(chosen.length&&state[key][chosen[0].i]===state[key][i]){info.textContent='No hay cambios al intercambiar dos espacios en blanco.';return}
  chosen.push({key,i});update()
 }
 for(let i=0;i<6;i++)for(let [key,top] of [['actions',51.2],['resources',59.0]]){
  let v=state[key][i],a;
  if(can){
   a=b('',()=>choose(key,i));a.className='boardtile swapTile'+(!v?' blankSwap':'');a.setAttribute('aria-label',(key==='actions'?'Acción':'Recurso')+' '+(i+1)+' · '+cap(v));a.setAttribute('aria-pressed','false');a.title=cap(v);
   if(v)a.append(img('assets/losetas/'+(key==='actions'?'accion_':'recurso_')+v+'.png',cap(v)));else a.textContent='Blanco';
   targets.push({button:a,key,i})
  }else if(v){a=img('assets/losetas/'+(key==='actions'?'accion_':'recurso_')+v+'.png',cap(v));a.className='boardtile'}
  if(a){a.style.left=(16.25+10.35*i)+'%';a.style.top=top+'%';a.style.width='9.0%';a.style.height=(key==='actions'?6.6:6.7)+'%';wrap.append(a)}
 }
 for(let i=0;i<6;i++)if(state.sold.includes(i)){let dot=create('span',null,'priceDot');dot.style.left=(5.4+16.45*i)+'%';dot.style.top='29.8%';dot.style.background='#f0bd40';dot.style.width='3.4%';dot.style.height='4.9%';wrap.append(dot)}
 let zoom=b('Ampliar tablero',()=>{let z=scroll.classList.toggle('boardZoom');zoom.textContent=z?'Ajustar tablero':'Ampliar tablero'});
 // Full-size labeled tile controls, synchronized with the original board.
 if(state.phase==='opportunities'){
  for(let [key,label] of [['actions','Losetas de acción'],['resources','Losetas de recurso']]){
   const group=create('section',null,'swapGroup'),grid=create('div',null,'swapGrid');group.append(create('h3',label));
   state[key].forEach((value,i)=>{
    const tile=can?b('',()=>choose(key,i)):create('div');
    tile.className='swapChoice'+(!value?' blankChoice':'');tile.append(create('span','Cara '+(i+1),'choiceFace'));
    if(value)tile.append(img('assets/losetas/'+(key==='actions'?'accion_':'recurso_')+value+'.png',cap(value)));else tile.append(create('span','—','choiceBlank'));
    tile.append(create('span',cap(value),'choiceName'));if(can){tile.setAttribute('aria-pressed','false');tile.setAttribute('aria-label',label+' · cara '+(i+1)+' · '+cap(value));targets.push({button:tile,key,i})}
    grid.append(tile)
   });group.append(grid);el.append(group)
  }
 }
 if(can){bar.append(confirmSwap,clear);controls.append(info,bar);el.append(controls);update()}
 else text(el,state.round===1?'Primera ronda: intercambio no disponible.':state.swapUsedRound===state.round?'Intercambio ya realizado en esta ronda.':'Intercambio disponible únicamente antes de la tirada, durante Oportunidades.');
 el.append(zoom,scroll,boardPrices());
};
market=function(){let el=panel('Mercado de manufacturas');text(el,state?'Precio vigente · Ronda '+state.round+(state.phase==='closing'?' · Cierre aplicado.':'. Se mantiene durante toda la ronda.'):'Precios de referencia.');let g=create('div',null,'market');A.goods.forEach((item,i)=>{let a=create('article');a.append(img('assets/iconos/manufactura_'+item[1]+'.png',item[0]),create('div',item[0]),create('strong',(state?state.prices[i]:2)+' Ceitiles'),create('div',state?.sold.includes(i)?'● Vendido esta ronda':'Sin venta','tiny'));g.append(a)});el.append(g);if(state?.phase==='closing')el.append(marketCloseRows(state.roundSummary))};
$('menu').replaceChildren();for(let [t,fn] of [['Tablero central',()=>board()],['Mercado',market],['Pool común',()=>activeCards('pool','Pool común')],['Misiones',()=>activeCards('missions','Misiones activas')],['Amenazas',()=>activeCards('threats','Amenazas activas')],['Trabajadores',()=>activeCards('workers','Trabajadores disponibles')],['Catálogo de cartas',()=>showCards('')],['Reversos',reversos],['Reglamento y ayuda',consult]])$('menu').append(b(t,fn));
function exportState(){if(!state)return;let a=document.createElement('a'),blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});a.href=URL.createObjectURL(blob);a.download='SFRW_'+(state.identifier||'prueba')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function updateResume(){
 const normal=load(),count=saveSlots().filter(([key])=>load(key)).length;
 $('resume').disabled=!normal;$('savedGames').disabled=false;
 $('welcomeStatus').textContent=count?count+' guardado(s) disponible(s) en este navegador.':'No se han encontrado partidas guardadas en este navegador.'
}
$('savedGames').onclick=savedGames;
$('newgame').onclick=()=>{let n=$('player').value.trim();if(!n){$('welcomeStatus').textContent='Introduce el nombre del jugador.';$('player').focus();return}startNewState(A.prepare(n,$('gameid').value.trim()||'SFRW-'+Date.now(),I.cartas))};
$('resume').onclick=()=>resumeSaved(KEY);
function labScenario(advanced=false,wall=false){let s=A.prepare('Laboratorio',advanced?'LAB-V03-AVANZADO':'LAB-V03-BASE',I.cartas);A.chooseSource(s,3);A.chooseRoad(s,2);A.roll(s,()=>0);s.actions=[...M.actions];s.resources=['alimento','madera','sal','piedra',null,null];s.dice=[1,2,3,4,5,6];s.log.at(-1).dice=[...s.dice];s.mode='lab';if(wall){s.dice=[1,1,1,4,5,6];s.stock.ceitiles=3;s.ledger.ceitiles={gained:3,spent:0};s.wall.enabled=15;s.identifier='LAB-V03R2-MURALLA';s.log.at(-1).dice=[...s.dice]}if(advanced){for(let k of A.materials){s.stock[k]=4;s.ledger[k]={gained:4,spent:0}}s.stock.sabiduria=4;s.ledger.sabiduria={gained:4,spent:0};s.tracks.CON=4;s.tracks.ECO=6;s.tracks.INF=8;s.permits=2;s.wall.enabled=20;s.presence.push(5);s.access.push(4);s.buildings[2]='taller';s.presence.push(2);s.access=s.access.filter(id=>id!==2);s.roads.push([2,5],[5,4]);s.access.push(6,7,10);s.stock.ceitiles=8;s.ledger.ceitiles={gained:8,spent:0};s.log.push({event:'fixture_avanzado',note:'Estado artificial para probar desbloqueos; no es una partida normal.'})}s.log.push({event:'laboratorio',note:'Asociaciones y dados fijos para reproducir pruebas.'});startNewState(s)}
function labCycleScenario(){
 let s=A.prepare('Laboratorio · Rondas','LAB-V031-CICLO',I.cartas);
 if(!A.chooseSource(s,3)||!A.chooseRoad(s,2)){alert('No se pudo preparar el escenario de ciclo.');return}
 s.mode='lab';s.labCycle=true;s.actions=[...M.actions];s.resources=['alimento','madera','sal','piedra',null,null];s.dice=null;s.history=[];
 s.stock.ceitiles=3;s.ledger.ceitiles={gained:3,spent:0};for(let k of A.materials){s.stock[k]=4;s.ledger[k]={gained:4,spent:0}}s.stock.sabiduria=4;s.ledger.sabiduria={gained:4,spent:0};
 s.bodega=[0,1];s.prices=[2,2,2,2,2,2];s.wall.enabled=15;
 let n=M.nodes.find(n=>n.type==='edificio');if(n){s.common.alhondiga=n.id;s.eraUses.alhondiga=1;s.buildings[n.id]='edificio';if(!s.presence.includes(n.id))s.presence.push(n.id);s.access=s.access.filter(id=>id!==n.id)}
 s.log.push({event:'laboratorio_ciclo',round:1,note:'Escenario artificial: 3 Ceitiles, 15 tramos habilitados, 2 manufacturas, dados fijos 1,1,1,4,5,6; Alhóndiga ya usada en Era I si existe emplazamiento.'});startNewState(s)
}
$('lab').onclick=()=>{
 let e=panel('Laboratorio · V0.4.1-r1');text(e,'Tiradas fijas para pruebas reproducibles. En la partida normal los seis dados se tiran aleatoriamente. Cada escenario tiene su propio guardado.');
 const scenarios=[['ciclo','Ciclo de 12 rondas · mercado, eras y losetas',labCycleScenario,'Dados 1,1,1,4,5,6. Ciclo real de rondas y eras.'],['cartas','Escenario Pool común · elige tres cartas',choosePoolTest,'Eventos, hallazgos y ayudas; dados comunes 1–6 y resultados auxiliares seleccionables.'],['trabajadores','Escenario Trabajadores · elige el mercado inicial',chooseWorkerTest,'12 Ceitiles y dos cartas elegidas para reproducir los efectos.'],['base','Escenario base · seis acciones',()=>labScenario(false),'Dados 1–6.'],['avanzado','Escenario avanzado · mejoras, edificios y almacenes',()=>labScenario(true),'Dados 1–6.'],['muralla','Escenario Muralla · 15 tramos y tres bonos',()=>labScenario(false,true),'Dados 1,1,1,4,5,6 · 3 Ceitiles.']];
 for(let [id,title,start,description] of scenarios){let row=create('div',null,'saveSlot'),key=LABKEY+':'+id,existing=load(key);row.append(create('strong',title),create('span',description),b(existing?'Nueva prueba':'Iniciar prueba',start));if(existing)row.append(b('Continuar · ronda '+existing.round,()=>resumeSaved(key)));e.append(row)}
 e.append(b('Partidas guardadas y recuperación',savedGames));
 let s=state||load();if(s){e.append(create('pre',JSON.stringify(s.log,null,2)));e.append(b('Exportar registro JSON',()=>{let old=state;state=s;exportState();state=old}))}
};updateResume();
