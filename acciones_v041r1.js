/* V0.4.0: trabajadores y acciones validadas. */
(function(root){
const M=typeof module==='object'?require('./motor.js'):root.SFRW;
const materials=['alimento','madera','sal','piedra'];
const goods=[['Salazones','peces',['alimento','sal']],['Cerámica vidriada','jarra',['madera','piedra']],['Paños teñidos','tela_magenta',['sal','sabiduria']],['Cuero trabajado','cuero',['alimento','madera']],['Latonería ceutí','metal',['piedra','sabiduria']],['Tejidos de seda','tela_azul',['alimento','sabiduria']]];
const costs={taller:['madera','piedra'],puerto:['madera','piedra','sal'],fortificacion:['piedra','piedra','madera'],cultura:['piedra','sal','sabiduria']};
const trackCost={INF:'sal',ECO:'alimento',CON:'sabiduria',AT:'madera',DF:'piedra'};
const labels={alimento:'AL',madera:'AS',sal:'AF',piedra:'CA'};
const copy=s=>JSON.parse(JSON.stringify(s));
const common=[['alhondiga','Alhóndiga',['madera','piedra','alimento']],['garum','Fábrica de Garum',['madera','sal']],['mercaderes','Casa de Mercaderes',['madera','sal','alimento']],['cisterna','Cisterna',['piedra','piedra','alimento']],['carpinteria','Carpintería',['madera','alimento']],['escribano','Casa del Escribano',['madera','sabiduria']],['banos','Baños de Sabta',['piedra','sal','sabiduria']],['maristan','Maristán',['piedra','sabiduria']]];
// Trabajadores: reglas 2.1, 33 cartas originales; el mercado solitario tiene dos plazas.
const workerTable=[
 ['J01','Peón de las Canteras del Hacho',1],['J02','Leñador de Benzú',1],['J03','Pescador de la Almadraba',1],['J04','Salinero de la Ribera',1],['J05','Mozo de los Talleres del Puerto',1],['J06','Corredor del Zoco',1],['J07','Peón de las Obras de la Medina',1],['J08','Guía de las Puertas del Campo',1],['J09','Vigía del Estrecho',1],['J10','Peón de la Muralla',1],
 ['ES01','Cantero del Monte Hacho',3,2],['ES02','Maestre de Caminos de Puertas del Campo',3,3],['ES03','Maestro de Obras de la Medina',3,2],['ES04','Alarife de Sabta',3,2],['ES05','Maestro Artesano de la Ribera',3,2],['ES06','Maestro de Oficios de la Almadraba',3,2],['ES07','Almotacén del Zoco',3,1],['ES08','Estibador Mayor del Puerto',3,2],['ES09','Escribano de la Puerta Califal',3,1],['ES10','Vigía de la Almina',3,3],['ES11','Maestro de la Muralla de Afrag',3,2],['ES12','Calculista del Estrecho',3,3],
 ['PE01','Capataz de las Canteras del Hacho',5],['PE02','Procurador de Abastos de la Almina',5],['PE03','Maestre de Caminos del Campo Exterior',5,3],['PE04','Alarife Mayor de la Medina',5],['PE05','Maestro de los Talleres de la Ribera',5],['PE06','Almotacén Mayor del Zoco de Sabta',5],['PE07','Patrón Mayor del Estrecho',5],['PE08','Maestro de la Madrasa de Sabta',5],['PE09','Maestro de Obras de la Muralla de Afrag',5],['PE10','Atalaya Mayor de la Almina',5,4],['PE11','Astrónomo del Estrecho',5]
];
const workerId=c=>'trabajadores:'+c;
const workerCode=id=>String(id).split(':').at(-1);
const workerDef=id=>workerTable.find(w=>w[0]===workerCode(id));
const workerDeferred=['J09','ES08','ES10','PE07','PE10'];
const workerOf=(s,c)=>s.hiredWorkers?.find(w=>workerCode(w.id)===c);
const workerArrivalPending=s=>{let w=workerOf(s,'PE11');return !!(s.phase==='dice'&&w?.arrivalPending&&w.hiredRound===s.round)};
const workerReady=(s,c)=>{let w=workerOf(s,c);if(!w)return false;if(c.startsWith('J'))return !w.used;if(c.startsWith('ES'))return w.markers>0;if(c==='PE10')return w.markers>0&&w.usedEra!==s.era;return w.usedEra!==s.era};
function useWorker(s,c,detail={}){let w=workerOf(s,c);if(!w||!workerReady(s,c))return false;if(c.startsWith('J'))w.used=true;else if(c.startsWith('ES'))w.markers--;else {w.usedEra=s.era;if(c==='PE10')w.markers--}s.log.push({event:'trabajador_efecto',round:s.round,worker:c,...detail});return true}
function workerInit(s){
 s.hiredWorkers??=[];s.workerDiscard??=[];s.workerDeck??=[];s.workers??=[];
 s.workerHireRound??=null;s.workerClosedRound??=null;s.workerWallPending??=0;
 // An old save which has already rolled/swapped must not gain a retroactive hire.
 if((s.phase==='dice'||s.phase==='closing'||s.phase==='finished'||s.swapUsedRound===s.round)&&s.workerClosedRound===null)s.workerClosedRound=s.round;
 return s
}
function workerShuffle(arr,rng){for(let i=arr.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}return arr}
function refillWorkers(s,rng=Math.random){while(s.workers.length<2){if(!s.workerDeck.length){if(!s.workerDiscard.length)break;s.workerDeck=workerShuffle(s.workerDiscard.splice(0),rng)}s.workers.push(s.workerDeck.shift())}}
function workerCanHire(s,id){const d=workerDef(id);return !!d&&s.phase==='opportunities'&&isCycle(s)&&s.workerClosedRound!==s.round&&s.workerHireRound!==s.round&&s.swapUsedRound!==s.round&&s.workers.includes(id)&&!s.hiredWorkers.some(w=>w.id===id)&&s.stock.ceitiles>=workerPrice(s,id)}
function directWall(s,n=1){let room=Math.max(0,s.wall.enabled-s.wall.built-s.workerWallPending);let granted=Math.min(room,n);s.workerWallPending+=granted;return granted}
function hireWorker(s,id,d={}){
 if(!workerCanHire(s,id))return null;
 let t=init(copy(s)),def=workerDef(id),c=def[0],cost=workerPrice(s,id),choices=d.choices||[];
 let materialChoice=['ES05','ES08','PE05','PE07'].includes(c)?1:c==='PE02'?2:0;
 if(materialChoice&&(choices.length!==materialChoice||new Set(choices).size!==choices.length||!choices.every(k=>materials.includes(k))))return null;
 if(c==='ES06'&&(!Number.isInteger(d.good)||!goods[d.good]||!goods[d.good][2].includes(d.resource)))return null;
 if(!pay(t,Array(cost).fill('ceitiles')))return null;
 const w={id,hiredRound:t.round,hiredEra:t.era,markers:def[3]||0,used:false,usedEra:null,usedRound:null,diceUsed:[],arrivalPending:c==='PE11'};
 if(c==='ES06'){w.good=d.good;gain(t,d.resource)}
 choices.slice(0,materialChoice).forEach(k=>gain(t,k));
 for(let k of ({ES01:['piedra'],ES02:['madera'],ES03:['piedra','madera'],ES07:['ceitiles'],ES09:['sabiduria'],PE01:['piedra'],PE03:['madera'],PE06:['ceitiles'],PE08:['sabiduria']}[c]||[]))gain(t,k);
 if(['ES04','PE04'].includes(c))t.permits++;
 if(['ES11','PE09'].includes(c))directWall(t);
 t.hiredWorkers.push(w);t.workers=t.workers.filter(x=>x!==id);t.workerHireRound=t.round;
 return remember(t,copy(s),'contratar_trabajador',{id,cost,choices,good:d.good,resource:d.resource})?t:null
}
function closeHiringInPlace(s,rng=Math.random){if(s.workerClosedRound===s.round)return;s.workerClosedRound=s.round;refillWorkers(s,rng);s.history=[];s.log.push({event:'fin_contratacion',round:s.round,market:[...s.workers]})}
function finishHiring(s,rng=Math.random){if(s.phase!=='opportunities'||s.workerClosedRound===s.round||s.workerWallPending>0)return null;let t=init(copy(s));closeHiringInPlace(t,rng);return t}
function expireWorkers(s){
 const exp=s.hiredWorkers.filter(w=>workerCode(w.id).startsWith('J')||workerCode(w.id).startsWith('ES')&&s.round%3===0);
 s.hiredWorkers=s.hiredWorkers.filter(w=>!exp.includes(w));s.workerDiscard.push(...exp.map(w=>w.id));if(exp.length)s.log.push({event:'trabajadores_expiran',round:s.round,ids:exp.map(w=>w.id)})
}
function workerProductionLimit(s){return (s.tracks.ECO>=8?3:2)+Number(workerReady(s,'PE01'))}
function workerProduce(t,id){let type=M.node(id).type;let c={piedra:'J01',alimento:'J03',sal:'J04'}[type];if(c&&workerReady(t,c)){gain(t,type);useWorker(t,c,{source:id})}if(type==='piedra'&&workerReady(t,'ES01')){gain(t,type);useWorker(t,'ES01',{source:id})}}
function workerManufactureLimit(s){return Math.min(3,manufactureCapacity(s)+Number(workerReady(s,'J05'))+Number(workerReady(s,'ES05')))}
function constructionKind(kind){return ['common','build','storage','workshop','improve'].includes(kind)}
function baseCost(s,kind,d={}){
 if(kind==='road')return freeRoad(s)?[]:['madera','piedra'].includes(d.cost)?[d.cost]:null;
 if(kind==='infra')return ['madera','piedra'].includes(d.cost)?[d.cost]:null;
 if(kind==='common')return common.find(c=>c[0]===d.building)?.[2]||null;
 if(kind==='build')return costs[d.type]||null;
 if(kind==='improve')return ['sabiduria'];
 if(kind==='workshop')return ['madera','sabiduria'];
 if(kind==='storage')return d.choices||null;
 if(kind==='advance')return trackCost[d.track]?[trackCost[d.track]]:null;
 if(kind==='manufacture')return (d.goods||[]).every(g=>goods[g])?(d.goods||[]).flatMap(g=>goods[g][2]):null;
 return null
}
// Enumerate legal payment variants: all discounts are atomic with the chosen action.
function paymentVariants(s,kind,d={},includeUnaffordable=false){
 let ks=baseCost(s,kind,d);if(!ks)return [];
 let variants=[{cost:[...ks],uses:[],label:[]}];
 function discount(c,eligible,mandatory=false){
  if(!(poolDef(c)?poolReady(s,c):workerReady(s,c)))return;
  variants=variants.flatMap(v=>{
   let keys=[...new Set(v.cost.filter(eligible))];
   let choices=keys.map(k=>{let cost=[...v.cost];cost.splice(cost.indexOf(k),1);return {cost,uses:[...v.uses,{c,k}],label:[...v.label,c+' −1 '+k]}});
   return mandatory&&choices.length?choices:[v,...choices]
  })
 }
 if(kind==='road'||kind==='infra'){
  discount('J02',k=>k==='madera',true);
  if(kind==='road'){discount('PE03',()=>true,true);discount('ES02',()=>true)}
 }
 if(constructionKind(kind)){
  for(let c of ['E07','AC03',...(kind==='build'&&d.type==='fortificacion'?['EH01']:[])])discount(c,k=>k==='piedra',true);
  discount('J07',k=>materials.includes(k),true);
  discount('ES03',k=>materials.includes(k));
  if(['build','common'].includes(kind)&&M.node(d.id)?.type==='vacio'){
   discount('PE04',k=>materials.includes(k),true);discount('ES04',k=>materials.includes(k))
  }
 }
 if(kind==='advance')discount('ES09',()=>true);
 if(kind==='manufacture'){
  // Keep per-recipe identity so one discount never removes a resource from the wrong recipe.
  let ids=d.goods||[],recipes=ids.map(i=>[...goods[i][2]]);
  let out=[{recipes,uses:[],label:[]}],w=workerOf(s,'ES06');
  if(workerReady(s,'ES06')){
   for(let i=0;i<ids.length;i++)if(ids[i]===w.good){
    out=out.flatMap(v=>{if(v.uses.filter(u=>u.c==='ES06').length>=w.markers)return [v];return [v,...v.recipes[i].map(k=>{let rr=v.recipes.map(r=>[...r]);rr[i].splice(rr[i].indexOf(k),1);return {recipes:rr,uses:[...v.uses,{c:'ES06',k,recipe:i}],label:[...v.label,'ES06 −1 '+k]}})]})
   }
  }
  if(workerReady(s,'PE05')&&new Set(ids).size>=2){
   out=out.flatMap(v=>{let opts=[v];for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)if(ids[i]!==ids[j])for(let a of v.recipes[i])for(let b of v.recipes[j]){
    let rr=v.recipes.map(r=>[...r]);rr[i].splice(rr[i].indexOf(a),1);rr[j].splice(rr[j].indexOf(b),1);opts.push({recipes:rr,uses:[...v.uses,{c:'PE05',k:a,recipe:i,k2:b,recipe2:j}],label:[...v.label,'PE05 −1 '+a+' / −1 '+b]})
   }return opts})
  }
  variants=out.map(v=>({cost:v.recipes.flat(),uses:v.uses,label:v.label}))
 }
 if(kind==='road'&&poolReady(s,'E05'))variants=variants.flatMap(v=>materials.map(k=>({cost:[...v.cost,k],uses:[...v.uses,{c:'E05',k}],label:[...v.label,'E05 +1 '+k]})));
 return variants.filter(v=>includeUnaffordable||canPay(s,v.cost))
}
function workerCanPay(s,kind,d){return paymentVariants(s,kind,d).length>0}
function payWorkerAction(t,s,kind,d){
 let v=paymentVariants(s,kind,d),selected=d.workerUses;
 let p=selected===undefined?(kind==='road'&&poolReady(s,'E05')&&v.length>1?null:v.find(x=>x.uses.length===0)||v[0]):v.find(x=>JSON.stringify(x.uses)===JSON.stringify(selected));
 if(!p||!pay(t,p.cost))return false;
 for(let u of p.uses)if(!(poolDef(u.c)?usePool(t,u.c,{material:u.k}):useWorker(t,u.c,{discount:u.k,...(u.k2?{discount2:u.k2}:{})})))return false;
 return true
}
function workerAfterConstruction(t,kind,d){
 if(workerReady(t,'J07'))useWorker(t,'J07',{note:'Primer CONSTRUIR'});
 if(workerReady(t,'PE08')&&(kind==='improve'||kind==='workshop'||kind==='build'&&d.type==='cultura')){gain(t,'sabiduria');useWorker(t,'PE08')}
}
function workerAfterRoad(t){
 let w=workerOf(t,'PE03');if(!w)return;if(workerReady(t,'PE03'))useWorker(t,'PE03',{note:'Primera carretera de la Era; coste ya gratuito'});
 if(w.markers>0&&--w.markers===0){directWall(t);t.log.push({event:'trabajador_efecto',round:t.round,worker:'PE03',note:'Tercera carretera · avance directo'})}
}
function workerEffect(s,c,d={}){
 if(s.hallazgoPending||(d.i!=null&&s.saleReservation===d.i)||workerArrivalPending(s)&&!(c==='PE11'&&d.arrival)||!s.hiredWorkers?.length||s.phase!=='dice'||(!workerReady(s,c)&&!(c==='PE11'&&workerOf(s,c)?.arrivalPending)))return null;
 let t=init(copy(s)),w=workerOf(t,c);
 if(['J08','ES12','PE11'].includes(c)){
  let {i,delta}=d;if(!available(s,i)||![-1,1].includes(delta)||s.dice[i]+delta<1||s.dice[i]+delta>6)return null;
  if(c==='ES12'&&w.diceUsed.includes(i))return null;
  if(c==='PE11'){
   if(s.used.length||s.wallUsed.length)return null;
   if(d.arrival){if(!w.arrivalPending||w.hiredRound!==s.round)return null;w.arrivalPending=false}else if(!useWorker(t,c,{die:i,delta}))return null
  }else if(!useWorker(t,c,{die:i,delta}))return null;
  if(c==='ES12')w.diceUsed.push(i);t.dice[i]+=delta
 }else if(c==='PE02'){
  if(t.lastAction!=='produce'||!materials.includes(d.from)||!materials.includes(d.to)||d.from===d.to||t.stock[d.to]>=t.capacityBy[d.to]||!pay(t,[d.from]))return null;gain(t,d.to);useWorker(t,c,{from:d.from,to:d.to})
 }else if(c==='ES11'){
  if(!wallEntryPaid(s)||!s.wallUsed.length||s.used.length||w.usedRound===s.round||t.wall.built+t.workerWallPending+t.wallRemaining>=t.wall.enabled||!directWall(t))return null;w.usedRound=s.round;useWorker(t,c,{wall:1})
 }else return null;
 return remember(t,copy(s),'trabajador_activar',{worker:c,...d})?t:null
}
function workerWallCanBuild(s){return !s.hallazgoPending&&s.workerWallPending>0&&s.wall.built<s.wall.enabled&&['opportunities','dice'].includes(s.phase)}
function workerWallBuild(s,bonus){
 if(!workerWallCanBuild(s))return null;let t=init(copy(s));
 if((t.wall.built+1)%5===0){if(!Object.hasOwn(t.wallBonuses,bonus)||t.wallEarned[bonus]>=4)return null;t.wallBonuses[bonus]++;t.wallEarned[bonus]++}
 t.wall.built++;t.workerWallPending--;t.wallRemaining=Math.min(t.wallRemaining,t.wall.enabled-t.wall.built);
 return remember(t,copy(s),'muralla_directa_trabajador',{bonus:bonus||null,entryFee:0})?t:null
}
function workerAfterWall(t){
 if(t.wall.built+t.workerWallPending+t.wallRemaining>=t.wall.enabled)return;
 for(let c of ['J10','PE09'])if(t.wall.built+t.workerWallPending+t.wallRemaining<t.wall.enabled&&workerReady(t,c)&&directWall(t))useWorker(t,c,{wall:1})
}

// Pool común: catálogo original, siembra, paquetes por Era y efectos de ronda.
const poolTable=[
 ['E01','Marea favorable','Ajusta ±1 un dado para VENDER / ENVIAR antes de la primera operación.'],
 ['E02','Jornada de mercado','Primera venta de al menos dos tipos distintos: +1 Ceitil.'],
 ['E03','Escasez de mano de obra','Los jornaleros cuestan 1 Ceitil adicional.'],
 ['E04','Buenas capturas','Primera producción de Alimento: +1 Alimento.'],
 ['E05','Caminos embarrados','Primera carretera: paga un material adicional a elegir.'],
 ['E06','Canteras activas','Primera producción de Piedra: +1 Piedra.'],
 ['E07','Actividad constructora','Primera construcción que exige Piedra: −1 Piedra.'],
 ['E08','Intercambio favorable','Entrega dos materiales iguales y recibe uno diferente.'],
 ['E09','Debate en la medina','Primer avance CON: recupera la Sabiduría pagada.'],
 ['E10','Obras comunales','Primer avance de Muralla mediante combinación: +1 avance directo.'],
 ['E11','Desorden en el zoco','Máximo dos manufacturas por venta.'],
 ['E12','Jornada propicia','Modifica ±1 un dado sin utilizar.'],
 ['EH01','Reorganización bizantina de Septem','Primera fortificación: −1 Piedra.'],
 ['EH02','Sabta, ciudad del saber','Primera obtención de Sabiduría por fuente, cultura o hallazgo: +1.'],
 ['EH03','La gran transformación de las Murallas','Primer avance de Muralla mediante combinación: +1 avance directo.'],
 ['AC01','Refuerzos de la flota','+2 Ataque efectivo en el primer ataque contra amenaza (resolución futura).'],
 ['AC02','Levas de la Medina','+2 Defensa efectiva ante la primera amenaza (resolución futura).'],
 ['AC03','Cuadrillas de canteros','Primera construcción que exige Piedra: −1 Piedra.'],
 ['AC04','Abastos extraordinarios','Recibe 2 Alimentos al revelarse, respetando la capacidad.'],
 ['AC05','Escribanos de la Medina','Un Permiso de Obra temporal, que caduca al cierre.'],
 ['AC06','Sabios de paso','+1 Sabiduría al revelarse.'],
 ['L01','Una jornada tranquila','Carta narrativa sin efecto mecánico.'],['L02','El viento sobre el Estrecho','Carta narrativa sin efecto mecánico.'],
 ['H01','Restos bajo los cimientos','Paga 1 Alimento; recibe 1 Piedra.'],['H02','Inscripción fragmentaria','Paga 1 Piedra; recibe 1 Sabiduría.'],
 ['H03','Depósito olvidado','Paga 1 Sal; recibe 1 Madera y 1 Alimento.'],['H04','Viejo camino bajo la tierra','Paga 1 Alimento y 1 Madera; construye una carretera disponible.'],
 ['H05','Fragmentos de un manuscrito','3 dados: suma 11–14, +1 Sabiduría; 15–18, +2.'],
 ['H06','Veta inesperada','2 dados: cada resultado ≥5 aporta 1 Piedra.'],
 ['H07','Monedas entre los escombros','3 dados: +1 Ceitil por cada seis.'],
 ['H08','Marcas de antiguos canteros','3 dados: distintos, +1 avance directo; consecutivos, +2 en vez de uno.'],
 ['H09','Objeto llegado de ultramar','Entrega una manufactura de la Bodega; recibe 2 Ceitiles.'],
 ['H10','Conducto oculto','Paga 1 Piedra. 2 dados: 2–6, repara 1 daño; 7–9, 2; 10–12, 2 y 1 Sabiduría.'],
 ['H11','Plano incompleto','3 dados: pareja o trío, +1 Permiso; si no, puedes pagar 1 Sabiduría por él.'],
 ['H12','Vestigios de una antigua defensa','Paga 1 Alimento. 3 dados: suma ≥12, +2 Defensa efectiva esta ronda; si no, +1 Muralla.'],
 ['HE01','Excavación estratigráfica','Paga 1 Alimento. Explora hasta cuatro estratos; un número repetido detiene la exploración conservando los estratos anteriores.'],
 ['HE02','Galería inexplorada','Explora hasta cuatro etapas. Un 1 o 2 provoca derrumbe y pierdes todo. Puedes retirarte tras cada éxito. Cada 6 añade 1 Ceitil al retirarte.']
];
const poolCode=id=>String(id).split(':').at(-1);
const poolDef=id=>{let v=poolTable.find(x=>x[0]===poolCode(id));return v?{code:v[0],name:v[1],description:v[2]}:null};
const poolCategory=id=>String(id).split(':')[0];
function cardEra(id){let c=poolCode(id),n=Number(c.match(/\d+$/)?.[0]);if(c.startsWith('EH'))return Math.min(4,n+1);if(poolCategory(id)==='personajes')return n===1?1:n<=3?2:n<=9?3:4;if(poolCategory(id)==='emblematicos')return n<=3?2:n<=6?3:4;return 1}
const poolCatalog=catalog=>catalog.filter(c=>['eventos','hallazgos','ayudas','misiones','amenazas','puertos','personajes','emblematicos'].includes(c.categoria)).map(c=>c.id);
function poolInit(s){s.poolManaged??=false;s.pool??=[];s.deck??=[];s.missions??=[];s.threats??=[];s.displaced??=[];s.poolDiscard??=[];s.eraPackets??={};s.poolPreparedRound??=null;s.poolUses??={};s.temporaryPermits??=0;s.cardDefense??=0;s.hallazgoPending??=null;s.pvCronica??=0;s.cronica??=[];return s}
function setupPool(s,catalog,rng=Math.random){
 let all=poolCatalog(catalog);if(!all.length)return s;
 poolInit(s);s.poolManaged=true;s.pool=[];s.missions=[];s.threats=[];s.displaced=[];s.poolDiscard=[];s.poolUses={};s.poolPreparedRound=null;s.eraPackets={};
 for(let e=2;e<=4;e++)s.eraPackets[e]=all.filter(id=>cardEra(id)===e);
 let first=all.filter(id=>cardEra(id)===1),ports=workerShuffle(first.filter(id=>poolCategory(id)==='puertos'),rng),rest=workerShuffle(first.filter(id=>poolCategory(id)!=='puertos'),rng);
 let top=rest.splice(0,5);if(ports.length)top.push(ports.shift());s.deck=[...workerShuffle(top,rng),...workerShuffle([...rest,...ports],rng)];return s
}
function migratePool(s,catalog){
 if(s.poolManaged||s.mode==='lab'||!poolCatalog(catalog).length)return false;
 poolInit(s);s.poolManaged=true;
 if(['source','road'].includes(s.phase)){setupPool(s,catalog);return true}
 const known=new Set([...s.deck,...s.pool,...s.missions,...s.threats,...s.displaced,...s.poolDiscard]);
 let all=poolCatalog(catalog);
 for(let e=2;e<=4;e++)s.eraPackets[e]=all.filter(id=>cardEra(id)===e&&e>s.era&&(![...s.pool,...s.missions,...s.threats,...s.displaced,...s.poolDiscard].includes(id)));
 s.deck=s.deck.filter(id=>cardEra(id)<=s.era);
 s.deck.push(...all.filter(id=>cardEra(id)<=s.era&&!known.has(id)));
 // No efecto retroactivo ni cambio en las anotaciones de una partida ya iniciada.
 s.poolPreparedRound=s.round;s.poolUses=Object.fromEntries(s.pool.map(id=>[poolCode(id),'anterior']));s.log.push({event:'migracion_pool',round:s.round,note:'Los efectos nuevos comienzan en la siguiente preparación; se conserva el progreso.'});s.history=[];return true
}
function poolReady(s,c){return !!(s.poolManaged&&s.poolPreparedRound===s.round&&['opportunities','dice','preparation'].includes(s.phase)&&s.pool.some(id=>poolCode(id)===c)&&!s.poolUses[c])}
function usePool(s,c,detail={}){if(!poolReady(s,c))return false;s.poolUses[c]='usado';s.log.push({event:'carta_efecto',round:s.round,card:c,...detail});return true}
function poolPrepare(s,rng=Math.random){
 if(!s.poolManaged||s.poolPreparedRound===s.round)return;
 s.poolPreparedRound=s.round;s.poolUses={};
 if(s.eraPackets[s.era]?.length){s.deck=workerShuffle([...s.deck,...s.eraPackets[s.era]],rng);delete s.eraPackets[s.era]}
 let inserted=[];
 while(s.pool.length<3&&s.deck.length){let id=s.deck.shift(),cat=poolCategory(id);
  if(cat==='misiones'){s.missions.push(id);if(s.missions.length>3)s.displaced.push(s.missions.shift())}
  else if(cat==='amenazas')s.threats.push(id);else s.pool.push(id);
  inserted.push(id)
 }
 s.log.push({event:'pool_preparacion',round:s.round,cartas:inserted,pool:[...s.pool]});
 if(poolReady(s,'AC04')){let gained=gain(s,'alimento',2);usePool(s,'AC04',{gained})}
 if(poolReady(s,'AC05')){s.permits++;s.temporaryPermits++;usePool(s,'AC05')}
 if(poolReady(s,'AC06')){gain(s,'sabiduria');usePool(s,'AC06')}
}
// Every opportunity in the common pool expires at the end of its round.
function discardCommonPool(s){let removed=s.pool.splice(0);s.poolDiscard.push(...removed);return removed}
function expirePool(s){
 if(!s.poolManaged)return;let removed=discardCommonPool(s);
 s.permits=Math.max(0,s.permits-s.temporaryPermits);s.temporaryPermits=0;s.cardDefense=0;s.saleReservation=null;
 s.log.push({event:'pool_cierre',round:s.round,retiradas:removed});
}
function spendPermit(s){s.permits--;if(s.temporaryPermits>0)s.temporaryPermits--}
function workerPrice(s,id){let d=workerDef(id);return d?d[2]+Number(d[0].startsWith('J')&&poolReady(s,'E03')):Infinity}
function sellLimit(s){return poolReady(s,'E11')?2:3}
function eventWisdom(s,n){if(n>0&&poolReady(s,'EH02')){gain(s,'sabiduria');usePool(s,'EH02')}}
function eventProduce(s,id){let k=M.node(id).type,c={alimento:'E04',piedra:'E06'}[k];if(c&&poolReady(s,c)){gain(s,k);usePool(s,c,{source:id})}}
function poolAfterWall(s){for(let c of ['E10','EH03'])if(poolReady(s,c)){if(s.wall.built+s.workerWallPending+s.wallRemaining<s.wall.enabled)directWall(s);usePool(s,c)}}
function roadPlace(t,x,y){t.roads.push([x,y]);for(let id of [x,y])if(!owned(t,id)){if(M.node(id).source){t.presence.push(id);t.access=t.access.filter(j=>j!==id)}else if(!t.access.includes(id))t.access.push(id)}}
function poolDiceOptions(s,c,i){if(!poolReady(s,c)||!available(s,i)||!['E01','E12'].includes(c)||workerArrivalPending(s)||s.saleReservation===i)return [];return [-1,1].filter(d=>s.dice[i]+d>=1&&s.dice[i]+d<=6&&(c!=='E01'||s.actions[s.dice[i]+d-1]==='vender_enviar'))}
function poolEffect(s,c,d={}){
 if(!poolReady(s,c)||s.hallazgoPending||s.phase!=='dice'||workerArrivalPending(s))return null;
 let t=init(copy(s));
 if(c==='E08'){if(!materials.includes(d.from)||!materials.includes(d.to)||d.from===d.to||!pay(t,[d.from,d.from]))return null;gain(t,d.to)}
 else if(['E01','E12'].includes(c)){if(!poolDiceOptions(s,c,d.i).includes(d.delta))return null;t.dice[d.i]+=d.delta;if(c==='E01')t.saleReservation=d.i}
 else return null;
 usePool(t,c,d);return remember(t,copy(s),'carta_activar',{card:c,...d})?t:null
}
function auxRoll(s,n,rng){let a=[];for(let i=0;i<n;i++){let v=s.labPool&&s.labAux?.length?s.labAux.shift():1+Math.floor(rng()*6);a.push(v)}s.history=[];s.log.push({event:'hallazgo_tirada',round:s.round,card:s.hallazgoPending?.code||s.lastHallazgo?.code,dice:a});return a}
function hallReward(s,result){s.lastHallazgo={...s.lastHallazgo,...result};s.log.push({event:'hallazgo_resultado',round:s.round,...s.lastHallazgo})}
function hallazgo(s,c,d={},rng=Math.random){
 if(!poolReady(s,c)||s.hallazgoPending||s.phase!=='dice'||workerArrivalPending(s)||!/^H(?:E)?\d+$/.test(c)||!poolDef(c))return null;
 let t=init(copy(s)),old=copy(s),cost=({H01:['alimento'],H02:['piedra'],H03:['sal'],H04:['alimento','madera'],H10:['piedra'],H12:['alimento'],HE01:['alimento']}[c]||[]).slice();
 if(c==='H04'){let [x,y]=d.edge||[];if(!roads(s).some(e=>e.includes(x)&&e.includes(y)&&x!==y))return null;if(poolReady(s,'E05')){if(!materials.includes(d.extra))return null;cost.push(d.extra)}}
 if(c==='H09'&&(!Number.isInteger(d.slot)||d.slot<0||d.slot>=s.bodega.length))return null;
 if(!pay(t,cost))return null;usePool(t,c);t.lastHallazgo={code:c,dice:[],result:''};
 let random=false,amount=0,v=[],sum=0;const rollN=n=>{random=true;v=auxRoll(t,n,rng);t.lastHallazgo.dice=v;sum=v.reduce((a,b)=>a+b,0);return v};
 const wisdom=n=>{gain(t,'sabiduria',n);eventWisdom(t,n)};
 if(c==='H01'){gain(t,'piedra');hallReward(t,{result:'+1 Piedra'})}
 if(c==='H02'){wisdom(1);hallReward(t,{result:'+1 Sabiduría'})}
 if(c==='H03'){gain(t,'madera');gain(t,'alimento');hallReward(t,{result:'+1 Madera y +1 Alimento'})}
 if(c==='H04'){roadPlace(t,...d.edge);workerAfterRoad(t);if(poolReady(t,'E05'))usePool(t,'E05',{extra:d.extra});hallReward(t,{result:'Carretera construida'})}
 if(c==='H05'){rollN(3);amount=sum>=15?2:sum>=11?1:0;if(amount)wisdom(amount);hallReward(t,{result:amount+' Sabiduría'})}
 if(c==='H06'){rollN(2);amount=v.filter(x=>x>=5).length;gain(t,'piedra',amount);hallReward(t,{result:amount+' Piedra'})}
 if(c==='H07'){rollN(3);amount=v.filter(x=>x===6).length;gain(t,'ceitiles',amount);hallReward(t,{result:amount+' Ceitiles'})}
 if(c==='H08'){rollN(3);amount=new Set(v).size===3?Math.max(...v)-Math.min(...v)===2?2:1:0;hallReward(t,{result:directWall(t,amount)+' avances directos'})}
 if(c==='H09'){t.bodega.splice(d.slot,1);gain(t,'ceitiles',2);hallReward(t,{result:'+2 Ceitiles'})}
 if(c==='H10'){rollN(2);amount=sum<=6?1:2;t.damage=Math.max(0,t.damage-amount);if(sum>=10)wisdom(1);hallReward(t,{result:'Reparación de hasta '+amount+' daño'+(sum>=10?' y +1 Sabiduría':'')})}
 if(c==='H11'){rollN(3);if(new Set(v).size<3){t.permits++;hallReward(t,{result:'+1 Permiso'})}else{t.hallazgoPending={code:c,dice:v};hallReward(t,{result:'Sin pareja: puedes pagar 1 Sabiduría'})}}
 if(c==='H12'){rollN(3);if(sum>=12){t.cardDefense+=2;hallReward(t,{result:'+2 Defensa efectiva esta ronda'})}else hallReward(t,{result:directWall(t,1)+' avances directos'})}
 if(['HE01','HE02'].includes(c)){t.hallazgoPending={code:c,dice:[],coins:0};t.log.push({event:'hallazgo_iniciar',round:t.round,card:c});return hallazgoStep(t,'roll',null,rng)}
 if(random)return t;return remember(t,old,'hallazgo_activar',{card:c,...d})?t:null
}
function hallazgoStep(s,choice,material=null,rng=Math.random){
 if(!s.hallazgoPending||s.phase!=='dice')return null;let t=init(copy(s)),p=t.hallazgoPending,c=p.code;
 function settle(result){t.hallazgoPending=null;hallReward(t,{dice:[...p.dice],result});return t}
 function rewards(){
  let n=p.dice.length;
  if(c==='HE01'){if(n>=2)gain(t,'piedra');if(n>=3){gain(t,'sabiduria',n-2);eventWisdom(t,n-2)}return settle(n>=2?'1 Piedra'+(n>=3?' y '+(n-2)+' Sabiduría':''):'Sin recompensa')}
  if(n===1&&!materials.includes(material)){p.awaitMaterial=true;return t}
  if(n===1)gain(t,material);if(n>=2){gain(t,'sabiduria',n===4?2:1);eventWisdom(t,n===4?2:1)}
  if(n>=3){t.pvCronica++;t.cronica.push({code:c,round:t.round,pv:1})}gain(t,'ceitiles',p.coins);
  return settle(n+' etapas · '+(n===1?'1 '+material:n===4?'2 Sabiduría':'1 Sabiduría')+(n>=3?' + 1 PV':'')+' + '+p.coins+' Ceitiles')
 }
 if(c==='H11'){if(choice==='pay'){if(!pay(t,['sabiduria']))return null;t.permits++;return settle('+1 Permiso por 1 Sabiduría')}if(choice==='stop')return settle('Sin recompensa');return null}
 if(p.awaitMaterial)return choice==='material'&&materials.includes(material)?rewards():null;
 if(choice==='stop'&&p.dice.length)return rewards();
 if(choice!=='roll'||p.dice.length>=4)return null;
 let v=auxRoll(t,1,rng)[0];t.lastHallazgo.dice=[...p.dice,v];
 if(c==='HE01'&&p.dice.includes(v)){let out=rewards();out.lastHallazgo.dice.push(v);out.lastHallazgo.result+=' · estrato repetido';out.log.at(-1).dice=[...out.lastHallazgo.dice];out.log.at(-1).result=out.lastHallazgo.result;return out}
 p.dice.push(v);if(c==='HE02'&&v<=2)return settle('Derrumbe: se pierde toda la recompensa');if(c==='HE02'&&v===6)p.coins++;
 if(p.dice.length===4)return rewards();return t
}

function init(s){s.appVersion='0.4.1-r1';s.round??=1;s.era=eraOf(s.round);s.swapUsedRound??=null;s.roundSummary??=null;s.common??={};s.eraUses??={};s.wallUsed??=[];s.wallBonuses??={reroll:0,opposite:0,adjust:0};s.wallEarned??={reroll:0,opposite:0,adjust:0};s.lastAction??=null;s.wallRemaining??=0;if(s.wallEntryPaidRound===undefined)s.wallEntryPaidRound=wallEntryPaid(s)?s.round:null;poolInit(workerInit(s));if(s.poolManaged&&['closing','finished'].includes(s.phase)&&s.pool.length){let removed=discardCommonPool(s);s.log.push({event:'pool_cierre_correccion',round:s.round,retiradas:removed})}return s}
const usedEra=(s,k)=>s.eraUses?.[k]===s.era;
const useEra=(s,k)=>{s.eraUses[k]=s.era};
function commonNodes(s){return M.nodes.filter(n=>accessible(s,n.id)&&(n.type==='edificio'||n.type==='vacio'&&s.tracks.INF>=4&&s.permits>0)).map(n=>n.id)}
function commonAvailable(s,id){let c=common.find(c=>c[0]===id);return !!c&&!s.common?.[id]&&commonNodes(s).some(node=>workerCanPay(s,'common',{id:node,building:id}))}
function prepare(...args){const s=M.prepare(...args);Object.assign(s,{version:'0.2',roads:[],used:[],infra:{},improved:[],buildings:{},workshopImproved:false,bodega:[],sold:[],permits:0,damage:0,pvEdificios:0,pvEnvios:0,envios:[],wallOpened:false,capacityBy:Object.fromEntries(materials.map(k=>[k,5])),ledger:{},bonuses:{},});for(let [k,v] of Object.entries(s.stock))s.ledger[k]={gained:v,spent:0};init(s);if(args[2]?.some(c=>c.categoria==='trabajadores')&&s.workerDeck.length===0&&s.workers.length<2){s.workerDeck=workerShuffle(args[2].filter(c=>c.categoria==='trabajadores'&&!s.workers.includes(c.id)).map(c=>c.id),Math.random);refillWorkers(s)}return s}
function gain(s,k,n=1){let limit=materials.includes(k)?s.capacityBy[k]:Infinity;let actual=Math.max(0,Math.min(n,limit-s.stock[k]));s.stock[k]+=actual;s.ledger[k].gained+=actual;return actual}
function pay(s,ks){let counts={};for(let k of ks)counts[k]=(counts[k]||0)+1;if(Object.keys(counts).some(k=>!(k in s.stock)||s.stock[k]<counts[k]))return false;for(let [k,n] of Object.entries(counts)){s.stock[k]-=n;s.ledger[k].spent+=n}return true}
function remember(s,old,ev,detail){delete old.history;s.history.push(old);s.log.push({event:ev,round:s.round,...detail});return true}
function source(s,id){let old=copy(s);if(!M.chooseSource(s,id))return false;s.history.pop();s.log.pop();s.ledger[M.node(id).type].gained++;return remember(s,old,'fuente_inicial',{node:id})}
function road(s,id){let old=copy(s);if(!M.chooseRoad(s,id))return false;s.history.pop();s.log.pop();s.roads.push(s.road);poolPrepare(s);return remember(s,old,'carretera_inicial',{to:id})}
const eraOf=r=>Math.min(4,Math.max(1,Math.ceil(r/3)));
const eraNames=['Fundación','Consolidación','Prosperidad','Tensión'];
const isCycle=s=>s.mode!=='lab'||s.labCycle===true;
function roll(s,rng=Math.random){
 if(s.workerWallPending>0||s.phase!=='opportunities'||s.round<1||s.round>12||(Array.isArray(s.dice)&&s.dice.length>0))return false;
 // Se conserva el iniciador validado en la primera tirada normal.
 // El ciclo posterior no depende de la implementación de preparación inicial de motor.js.
 if(s.round===1&&!s.labCycle){
  if(!M.roll(s,rng))return false;
  s.log.at(-1).event='tirada_prueba_acciones'
 }else{
  s.dice=(s.labWorkers||s.labPool)?[1,2,3,4,5,6]:s.labCycle?[1,1,1,4,5,6]:Array.from({length:6},()=>1+Math.floor(rng()*6));
  s.phase='dice';s.log.push({event:'tirada_prueba_acciones',round:s.round,era:s.era,dice:[...s.dice]})
 }
 closeHiringInPlace(s,rng);for(let w of s.hiredWorkers||[]){w.diceUsed=[];if(w.hiredRound!==s.round)w.arrivalPending=false}s.wallEntryPaidRound=null;s.used=[];s.wallUsed=[];s.wallRemaining=0;s.history=[];s.lastAction=null;s.lastActionDice=[];s.lastProduced=[];s.lastSoldTypes=[];
 return true
}
function canSwap(s){return !s.workerWallPending&&isCycle(s)&&s.phase==='opportunities'&&s.round>=2&&s.round<=12&&s.swapUsedRound!==s.round&&(!Array.isArray(s.dice)||s.dice.length===0)}
function swapTiles(s,key,i,j){
 if(!canSwap(s)||!['actions','resources'].includes(key)||!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<0||i>5||j>5||i===j||!Array.isArray(s[key])||s[key].length!==6||s[key][i]===s[key][j])return null;
 const t=init(copy(s));closeHiringInPlace(t);const old=copy(t),before=[t[key][i],t[key][j]];
 [t[key][i],t[key][j]]=[t[key][j],t[key][i]];t.swapUsedRound=t.round;
 return remember(t,old,'intercambio_losetas',{category:key,positions:[i+1,j+1],before,after:[t[key][i],t[key][j]]})?t:null
}
function closeRound(s,protectProduct=null){
 if(s.hallazgoPending||workerArrivalPending(s)||s.workerWallPending>0||!isCycle(s)||s.phase!=='dice'||s.round<1||s.round>12||!Array.isArray(s.dice)||s.dice.length!==6)return null;
 const t=init(copy(s)),before=[...t.prices],sold=[...new Set(t.sold)];if(protectProduct!==null&&(!workerReady(t,'PE06')||!sold.includes(protectProduct)))return null;if(protectProduct!==null)useWorker(t,'PE06',{product:protectProduct});const after=before.map((p,i)=>i===protectProduct?p:Math.min(4,Math.max(1,p+(sold.includes(i)?-1:1))));
 const summary={round:t.round,era:t.era,dice:[...t.dice],unused:6-t.used.length,sold,pricesBefore:before,pricesAfter:after,wallAdvancesLost:t.wallRemaining,wallEntryPaid:wallEntryPaid(t),protectedProduct:protectProduct};
 t.prices=after;t.sold=[];t.roundSummary=summary;t.phase='closing';t.dice=null;t.history=[];t.wallRemaining=0;t.lastAction=null;t.lastActionDice=[];t.lastProduced=[];t.lastSoldTypes=[];
 expireWorkers(t);expirePool(t);t.log.push({event:'cierre_ronda',...summary,note:'Trabajadores y pool común descartados; misiones y amenazas en sus zonas.'});
 return t
}
function prepareNextRound(s){
 if(!isCycle(s)||s.phase!=='closing'||s.round>=12||!s.roundSummary||s.roundSummary.round!==s.round)return null;
 const t=init(copy(s)),previousEra=t.era;
 t.round++;t.era=eraOf(t.round);t.workerWallPending=0;t.phase='preparation';t.dice=null;t.used=[];t.wallUsed=[];t.wallRemaining=0;t.wallEntryPaidRound=null;t.swapUsedRound=null;t.history=[];t.lastAction=null;t.lastActionDice=[];t.lastProduced=[];t.lastSoldTypes=[];
 // eraUses conserva las marcas históricas; usedEra compara con la Era vigente.
 if(t.era!==previousEra)t.log.push({event:'cambio_era',round:t.round,from:previousEra,to:t.era,note:'Efectos comunes y trabajadores 1/Era disponibles de nuevo. Paquete de nueva Era incorporado.'});
 t.log.push({event:'preparacion_ronda',round:t.round,era:t.era});poolPrepare(t);return t
}
function openOpportunities(s){
 if(!isCycle(s)||s.phase!=='preparation')return null;
 const t=init(copy(s));t.phase='opportunities';t.history=[];t.log.push({event:'oportunidades',round:t.round,era:t.era,note:'Contratación de trabajadores; intercambio opcional disponible; pool visible.'});return t
}
function finishCycle(s){
 if(!isCycle(s)||s.phase!=='closing'||s.round!==12||s.roundSummary?.round!==12)return null;
 const t=init(copy(s));t.phase='finished';t.history=[];t.log.push({event:'fin_ciclo_prueba',round:12,era:4,note:'Sin ronda 13; puntuación final completa pendiente.'});return t
}
function undo(s){if(!s.history.length)return null;return {...copy(s.history.at(-1)),history:s.history.slice(0,-1)}}
const available=(s,i)=>s.phase==='dice'&&Number.isInteger(i)&&i>=0&&i<6&&!s.used.includes(i);
const action=(s,i)=>available(s,i)?s.actions[s.dice[i]-1]:null;
const resource=(s,i)=>available(s,i)?s.resources[s.dice[i]-1]:undefined;
const owned=(s,id)=>s.presence.includes(id);
const accessible=(s,id)=>s.access.includes(id)&&!owned(s,id);
const built=(s,a,b)=>s.roads.some(e=>e.includes(a)&&e.includes(b));
function roads(s){return M.edges.filter(([a,b])=>!built(s,a,b)&&(owned(s,a)||owned(s,b)))}
function infraSources(s,id){let n=M.node(id);if(!n||n.type!=='vacio'||!accessible(s,id))return [];return M.nodes.filter(f=>f.source&&owned(s,f.id)&&labels[f.type]&&!Object.values(s.infra).includes(f.id)&&(f.type==='piedra'?M.adjacent(id,f.id):f.territory===n.territory)).map(f=>f.id)}
const count=(s,t)=>Object.values(s.buildings).filter(x=>x===t).length;
const manufactureCapacity=s=>s.workshopImproved?3:count(s,'taller')?2:1;
function canPay(s,ks){const tmp=copy(s);return pay(tmp,ks)}
function production(s,id){return 1+Number(Object.values(s.infra).includes(id))+Number(s.improved.includes(id))}
function canImprove(s,id){let n=M.node(id);return !!n?.source&&owned(s,id)&&!s.improved.includes(id)&&s.tracks.CON>=(n.type==='sabiduria'?8:4)&&workerCanPay(s,'improve',{id})}
function canBuild(s,id,t){let n=M.node(id);if(!n||!accessible(s,id)||!costs[t]||count(s,t)>=3||!workerCanPay(s,'build',{id,type:t})||t==='cultura'&&s.tracks.CON<6)return false;return n.type===t||n.type==='vacio'&&s.tracks.INF>=8&&s.permits>0}
function unlock(s){s.wall.enabled=Math.min(35,s.wall.enabled+5)}
function advance(s,k,choices=[]){if(s.tracks[k]>=10)return false;let level=++s.tracks[k];if(['INF','ECO','CON'].includes(k)&&level===3)unlock(s);if(k==='INF'){if([2,5,7,9].includes(level))s.permits++;if(level===6)advance(s,'DF')}if(k==='ECO'){if(level===2||level===7){let n=level===2?1:2;if(choices.length!==n||new Set(choices).size!==n||choices.some(x=>!materials.includes(x)))return false;choices.forEach(x=>gain(s,x))}if([4,9].includes(level))gain(s,'ceitiles',2);if(level===5)gain(s,'piedra')}if(k==='CON'&&[2,5,9].includes(level))gain(s,'sabiduria');if(k==='AT'&&level===2)s.bonuses.impetu=1;if(k==='DF'&&level===2)s.bonuses.guardia=1;return true}
function transact(s,indices,kind,data={}){if(s.hallazgoPending||workerArrivalPending(s)||!Array.isArray(indices)||!indices.length||new Set(indices).size!==indices.length||!indices.every(i=>available(s,i)))return null;let t=init(copy(s)),i=indices[0],a=action(s,i);const one=indices.length===1;if(s.saleReservation!=null&&indices.includes(s.saleReservation)&&!['sell','free_send'].includes(kind))return null;
if(kind==='sacrifice'){let r=resource(s,i);if(!one||!r||s.stock[r]>=s.capacityBy[r])return null;gain(t,r)}
else if(kind==='wisdom'){if(indices.length!==2||indices.some(j=>resource(s,j)!==null)||s.dice[indices[0]]===s.dice[indices[1]])return null;gain(t,'sabiduria')}
else if(!one)return null;
else if(kind==='produce'){let ids=data.ids||[];if(a!=='producir'||!ids.length||ids.length>workerProductionLimit(s)||new Set(ids).size!==ids.length||!ids.every(id=>owned(s,id)&&M.node(id)?.source))return null;if(ids.length>(s.tracks.ECO>=8?3:2)){if(!ids.some(id=>M.node(id).type==='piedra')||!useWorker(t,'PE01'))return null}ids.forEach(id=>{produceOne(t,id);eventProduce(t,id);workerProduce(t,id)});t.lastProduced=[...ids]}
else if(kind==='road'){let [x,y]=data.edge||[];if(a!=='expandir'||!roads(s).some(e=>e.includes(x)&&e.includes(y)&&x!==y)||!payWorkerAction(t,s,'road',data))return null;if(freeRoad(s))useEra(t,'carpinteria');workerAfterRoad(t);t.roads.push([x,y]);for(let id of [x,y])if(!owned(t,id)){if(M.node(id).source){t.presence.push(id);t.access=t.access.filter(j=>j!==id)}else if(!t.access.includes(id))t.access.push(id)}}
else if(kind==='infra'){let {id,source,cost}=data;if(a!=='expandir'||!infraSources(s,id).includes(source)||!payWorkerAction(t,s,'infra',data))return null;t.infra[id]=source;t.presence.push(id);t.access=t.access.filter(j=>j!==id)}
else if(kind==='wall'){if(a!=='expandir'||s.wallOpened||s.wall.enabled===35)return null;t.wallOpened=true;unlock(t)}
else if(kind==='improve'){let id=data.id;if(a!=='construir'||!canImprove(s,id)||!payWorkerAction(t,s,'improve',data))return null;t.improved.push(id);if(t.tracks.CON>=7)gain(t,M.node(id).type)}
else if(kind==='common'){let c=common.find(c=>c[0]===data.building);if(a!=='construir'||!c||!commonAvailable(s,c[0])||!commonNodes(s).includes(data.id)||!payWorkerAction(t,s,'common',data))return null;if(c[0]==='alhondiga'){let ks=data.choices||[];if(ks.length!==2||new Set(ks).size!==2||!ks.every(k=>materials.includes(k)))return null;ks.forEach(k=>gain(t,k))}if(c[0]==='escribano')t.permits++;if(M.node(data.id).type==='vacio')spendPermit(t);t.common[c[0]]=data.id;t.buildings[data.id]='edificio';t.presence.push(data.id);t.access=t.access.filter(j=>j!==data.id)}
else if(kind==='build'){let {id,type}=data;if(a!=='construir'||!canBuild(s,id,type)||!payWorkerAction(t,s,'build',data))return null;if(M.node(id).type==='vacio')spendPermit(t);t.buildings[id]=type;t.presence.push(id);t.access=t.access.filter(j=>j!==id);let n=count(t,type);if(type==='puerto'){if(n===2)t.pvEdificios+=2;if(n===3){t.pvEdificios+=3;advance(t,'AT')}}if(type==='fortificacion'){advance(t,'DF');advance(t,'DF');t.damage=Math.max(0,t.damage-(n===3?2:1));if(n===2)unlock(t);if(n===3)t.pvEdificios+=2}if(type==='cultura'){gain(t,'sabiduria',2);eventWisdom(t,2)}}
else if(kind==='workshop'){if(a!=='construir'||s.buildings[data.id]!=='taller'||s.workshopImproved||!payWorkerAction(t,s,'workshop',data))return null;t.workshopImproved=true;t.workshopNode=data.id}
else if(kind==='storage'){let {material,choices}=data;let cap=s.capacityBy[material];if(a!=='construir'||s.tracks.ECO<6||!materials.includes(material)||cap>=9||!Array.isArray(choices)||choices.length!==(cap===5?1:2)||new Set(choices).size!==choices.length||!choices.every(x=>materials.includes(x))||!payWorkerAction(t,s,'storage',data))return null;t.capacityBy[material]+=2}
else if(kind==='advance'){let k=data.track;if(a!=='avanzar'||!trackCost[k]||!payWorkerAction(t,s,'advance',data)||!advance(t,k,data.choices||[]))return null;if(k==='CON'&&poolReady(t,'E09')){let n=t.ledger.sabiduria.spent-s.ledger.sabiduria.spent;if(n)gain(t,'sabiduria',n);usePool(t,'E09',{recovered:n})}}
else if(kind==='manufacture'){let ids=data.goods||[];if(a!=='manufacturar'||!ids.length||ids.length>workerManufactureLimit(s)||s.bodega.length+ids.length>4||!ids.every(j=>Number.isInteger(j)&&goods[j])||!payWorkerAction(t,s,'manufacture',data))return null;let base=manufactureCapacity(s)+Number(workerReady(s,'J05'));if(ids.length>base&&!useWorker(t,'ES05',{capacity:1}))return null;if(workerReady(t,'J05'))useWorker(t,'J05');t.bodega.push(...ids)}
else if(kind==='sell'||kind==='free_send'){let ids=data.slots||[];if(a!=='vender_enviar'||!ids.length||ids.length>(kind==='sell'?sellLimit(s):1)||new Set(ids).size!==ids.length||!ids.every(j=>Number.isInteger(j)&&j>=0&&j<s.bodega.length)||kind==='free_send'&&!count(s,'puerto'))return null;let products=ids.map(j=>s.bodega[j]);if(s.saleReservation!=null&&i!==s.saleReservation)return null;if(poolReady(t,'E01'))usePool(t,'E01');t.saleReservation=null;t.bodega=t.bodega.filter((_,j)=>!ids.includes(j));if(kind==='sell'){let exempt=data.workerExempt??null;if(exempt!==null&&(!workerReady(s,'J06')||!products.includes(exempt)))return null;if(workerReady(t,'J06'))useWorker(t,'J06',{product:exempt});for(let j of products){gain(t,'ceitiles',s.prices[j]);if(j!==exempt&&!t.sold.includes(j))t.sold.push(j)}if(new Set(products).size>=2&&poolReady(t,'E02')){gain(t,'ceitiles');usePool(t,'E02')}if(new Set(products).size>=2&&workerReady(t,'ES07')){gain(t,'ceitiles',3);useWorker(t,'ES07')}}else{t.pvEnvios+=2;t.envios.push({code:'LIBRE',pv:2})}}
else return null;
if(constructionKind(kind)){if(baseCost(s,kind,data)?.includes('piedra'))for(let c of ['E07','AC03',...(kind==='build'&&data.type==='fortificacion'?['EH01']:[])])if(poolReady(t,c))usePool(t,c);workerAfterConstruction(t,kind,data)}t.wallRemaining=0;t.used.push(...indices);t.lastAction=kind;t.lastActionDice=[...indices];if(kind==='sell')t.lastSoldTypes=[...new Set((data.slots||[]).map(j=>s.bodega[j]))];return remember(t,copy(s),kind,{dice:indices.map(j=>j+1),data})?t:null}
function refillLab(s){if(s?.mode!=='lab'||s.labCycle||s.phase!=='dice'||!Array.isArray(s.dice)||s.dice.length!==6)return null;let t=copy(s);for(let w of t.hiredWorkers||[])w.diceUsed=[];t.used=[];t.wallUsed=[];t.wallRemaining=0;t.wallEntryPaidRound=null;t.lastAction=null;t.history=[];t.labBatch=(s.labBatch||1)+1;t.log.push({event:'laboratorio_reposicion_dados',round:t.round,lote:t.labBatch,dice:[...t.dice],note:'Reposición de prueba: nueva oportunidad de entrada en Muralla; no es cierre de ronda.'});return t}
function freeRoad(s){return !!s.common?.carpinteria&&!usedEra(s,'carpinteria')}
function produceOne(s,id){let k=M.node(id).type,n=production(s,id);if(k==='sal'&&s.common.garum&&!usedEra(s,'garum')){n++;useEra(s,'garum')}gain(s,k,n);if(k==='sabiduria')eventWisdom(s,n)}
function effect(s,k,d={}){if(s.hallazgoPending||(d.i!=null&&s.saleReservation===d.i)||s.phase!=='dice'||!s.common?.[k]||usedEra(s,k))return null;let t=init(copy(s));if(k==='alhondiga'){if(!materials.includes(d.from)||!materials.includes(d.to)||d.from===d.to||t.stock[d.to]>=t.capacityBy[d.to]||!pay(t,[d.from]))return null;gain(t,d.to)}else if(k==='cisterna'){if(t.lastAction!=='produce'||!t.lastProduced?.includes(d.id))return null;produceOne(t,d.id)}else if(k==='mercaderes'){if(t.lastAction!=='sell'||(t.lastSoldTypes?.length||0)<2)return null;gain(t,'ceitiles',t.lastSoldTypes.length)}else if(k==='banos'){if(!t.lastAction||!available(t,d.i)||![1,-1].includes(d.delta)||t.dice[d.i]+d.delta<1||t.dice[d.i]+d.delta>6)return null;t.dice[d.i]+=d.delta}else return null;useEra(t,k);return remember(t,copy(s),'edificio_efecto',{building:k,...d})?t:null}
function comboValue(vals){let v=[...vals].sort((a,b)=>a-b);return v.length===2&&v[0]===v[1]?1:v.length===3&&v[0]===v[2]?3:v.length===3&&v[1]===v[0]+1&&v[2]===v[1]+1?2:0}
function wallCombo(s,ids){if(s.hallazgoPending||workerArrivalPending(s)||s.phase!=='dice'||s.used.length||!Array.isArray(ids)||new Set(ids).size!==ids.length||!ids.every(i=>available(s,i)&&i!==s.saleReservation&&!(s.wallUsed||[]).includes(i)))return null;let n=comboValue(ids.map(i=>s.dice[i]));if(!n)return null;let t=init(copy(s));t.wallUsed.push(...ids);t.wallRemaining=Math.min(t.wall.enabled-t.wall.built,t.wallRemaining+n);return remember(t,copy(s),'muralla_combinacion',{dice:ids,advances:n})?t:null}
// Entrada en Muralla: 1 Ceitil al ejecutar el primer avance del turno.
// Las combinaciones no cobran; todos los avances posteriores de ese turno son gratuitos.
function wallEntryPaid(s){
 if(s.wallEntryPaidRound!==undefined)return s.wallEntryPaidRound!==null&&s.wallEntryPaidRound===s.round;
 // Compatibilidad con V0.3 y r1 (sin modificar saldos históricos).
 let log=s.log||[];
 for(let i=log.length-1;i>=0;i--){let ev=log[i];if(ev.round!==s.round||ev.event==='laboratorio_reposicion_dados'||ev.event==='tirada_prueba_acciones')break;if(ev.event==='muralla_construir')return true}
 return false
}
function wallCanBuild(s){return !s.hallazgoPending&&s.phase==='dice'&&!s.used.length&&s.wallRemaining>0&&s.wall.built<s.wall.enabled&&(wallEntryPaid(s)||s.stock.ceitiles>=1)}
function wallBuild(s,bonus){
 if(!wallCanBuild(s))return null;
 let t=init(copy(s));
 if((t.wall.built+1)%5===0){if(!Object.hasOwn(t.wallBonuses,bonus)||t.wallEarned[bonus]>=4)return null;t.wallBonuses[bonus]++;t.wallEarned[bonus]++}
 let entryFee=wallEntryPaid(t)?0:1;
 if(entryFee){if(!pay(t,['ceitiles']))return null;t.wallEntryPaidRound=t.round}
 t.wall.built++;t.wallRemaining--;workerAfterWall(t);poolAfterWall(t);
 return remember(t,copy(s),'muralla_construir',{bonus:bonus||null,entryFee})?t:null
}
function wallModify(s,k,i,delta,rng=Math.random){if(s.hallazgoPending||s.saleReservation===i||workerArrivalPending(s)||!available(s,i)||!(s.wallBonuses?.[k]>0))return null;let t=init(copy(s)),v=t.dice[i];if(k==='opposite')v=7-v;else if(k==='adjust'&&[1,-1].includes(delta))v+=delta;else if(k==='reroll'){v=1+Math.floor(rng()*6)}else return null;if(v<1||v>6)return null;t.dice[i]=v;t.wallBonuses[k]--;if(k==='reroll'){t.history=[];t.log.push({event:'muralla_bono',round:t.round,kind:k,die:i,from:s.dice[i],to:v});return t}return remember(t,copy(s),'muralla_bono',{kind:k,die:i,from:s.dice[i],to:v})?t:null}
const api={poolTable,poolCode,poolDef,cardEra,poolReady,poolPrepare,setupPool,migratePool,poolEffect,poolDiceOptions,hallazgo,hallazgoStep,workerPrice,sellLimit,workerArrivalPending,workerTable,workerDef,workerCode,workerDeferred,workerOf,workerReady,workerCanHire,hireWorker,finishHiring,workerProductionLimit,workerManufactureLimit,paymentVariants,workerCanPay,workerEffect,workerWallCanBuild,workerWallBuild,baseCost,init,eraOf,eraNames,isCycle,canSwap,swapTiles,closeRound,prepareNextRound,openOpportunities,finishCycle,common,commonNodes,commonAvailable,freeRoad,effect,comboValue,wallCombo,wallBuild,wallEntryPaid,wallCanBuild,wallModify,refillLab,prepare,chooseSource:source,chooseRoad:road,roll,undo,available,action,resource,roads,infraSources,production,canImprove,canBuild,canPay,count,manufactureCapacity,transact,materials,goods,labels,costs,trackCost};if(typeof module==='object')module.exports=api;else root.ACC=api;
})(globalThis);
