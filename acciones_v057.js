/* V0.5.5: amenazas, irrupción y combate; acciones previamente validadas. */
(function(root){
const M=typeof module==='object'?require('./motor.js'):root.SFRW;
const materials=['alimento','madera','sal','piedra'];
const goods=[['Salazones','peces',['alimento','sal']],['Cerámica vidriada','jarra',['madera','piedra']],['Paños teñidos','tela_magenta',['sal','sabiduria']],['Cuero trabajado','cuero',['alimento','madera']],['Latonería ceutí','metal',['piedra','sabiduria']],['Tejidos de seda','tela_azul',['alimento','sabiduria']]];
const costs={taller:['madera','piedra'],puerto:['madera','piedra','sal'],fortificacion:['piedra','piedra','madera'],cultura:['piedra','sal','sabiduria']};
const trackCost={INF:'sal',ECO:'alimento',CON:'sabiduria',AT:'madera',DF:'piedra'}; // Última revisión: los cinco tracks admiten AVANZAR.
const labels={alimento:'AL',madera:'AS',sal:'AF',piedra:'CA'};
const copy=s=>JSON.parse(JSON.stringify(s));
const resourceName=k=>({alimento:'Alimento',madera:'Madera',sal:'Sal',piedra:'Piedra',sabiduria:'Sabiduría',ceitiles:'Ceitiles'}[k]||k);
function bonusNotice(s,source,effect){
 if(!effect)return;
 let name=workerDef(source)?.[1]||emblemDef(source)?.[1]||poolDef(source)?.name||common.find(c=>c[0]===source)?.[1]||historicalDef(source)?.[1]||source;
 s.log.push({event:'bono_automatico',round:s.round,source,name,effect});
}
function bonusGain(s,source,k,n=1){let got=gain(s,k,n);bonusNotice(s,source,got?'+'+got+' '+resourceName(k)+(got<n?' (limitado por almacén)':''):'Sin aumento de '+resourceName(k)+' (almacén lleno)');return got}
function rewardSnapshot(s){return {stock:{...s.stock},tracks:{...s.tracks},permits:s.permits,damage:s.damage,wall:s.wall.enabled,pending:s.workerWallPending,pv:s.pvEdificios,bonuses:{...s.bonuses}}}
function rewardDelta(s,b){let a=[];for(let k of Object.keys(b.stock)){let n=s.stock[k]-b.stock[k];if(n>0)a.push('+'+n+' '+resourceName(k))}
 for(let k of Object.keys(b.tracks)){let n=s.tracks[k]-b.tracks[k];if(n>0)a.push('+'+n+' '+k)}
 for(let [n,label] of [[s.permits-b.permits,'Permiso de Obra'],[s.wall.enabled-b.wall,'espacios de Muralla habilitados'],[s.workerWallPending-b.pending,'avances directos gratuitos de Muralla'],[s.pvEdificios-b.pv,'PV de Edificios']])if(n>0)a.push('+'+n+' '+label);
 if(s.damage<b.damage)a.push('−'+(b.damage-s.damage)+' Daño');
 if(s.bonuses.impetu&&!b.bonuses.impetu)a.push('+1 Ímpetu');if(s.bonuses.guardia&&!b.bonuses.guardia)a.push('+1 Guardia');return a.join(' · ')}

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
const workerDeferred=[];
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
function workerCanHire(s,id){const d=workerDef(id);return !!d&&!entryThreats(s).length&&!pendingPorts(s).length&&s.phase==='opportunities'&&isCycle(s)&&s.workerClosedRound!==s.round&&s.workerHireRound!==s.round&&s.swapUsedRound!==s.round&&s.workers.includes(id)&&!s.hiredWorkers.some(w=>w.id===id)&&s.stock.ceitiles>=workerPrice(s,id)}
function directWall(s,n=1){let room=Math.max(0,s.wall.enabled-s.wall.built-s.workerWallPending);let granted=Math.min(room,n);s.workerWallPending+=granted;return granted}
function hireWorker(s,id,d={}){
 if(!workerCanHire(s,id))return null;
 let t=init(copy(s)),def=workerDef(id),c=def[0],cost=workerPrice(s,id),choices=d.choices||[];
 let materialChoice=['ES05','ES08','PE05','PE07'].includes(c)?1:c==='PE02'?2:0;
 if(materialChoice&&(choices.length!==materialChoice||new Set(choices).size!==choices.length||!choices.every(k=>materials.includes(k))))return null;
 if(c==='ES06'&&(!Number.isInteger(d.good)||!goods[d.good]||!goods[d.good][2].includes(d.resource)))return null;
 if(!pay(t,Array(cost).fill('ceitiles')))return null;
 const w={id,hiredRound:t.round,hiredEra:t.era,markers:def[3]||0,used:false,usedEra:null,usedRound:null,diceUsed:[],arrivalPending:c==='PE11'};
 let before=rewardSnapshot(t);
 if(c==='ES06'){w.good=d.good;gain(t,d.resource)}
 choices.slice(0,materialChoice).forEach(k=>gain(t,k));
 for(let k of ({ES01:['piedra'],ES02:['madera'],ES03:['piedra','madera'],ES07:['ceitiles'],ES09:['sabiduria'],PE01:['piedra'],PE03:['madera'],PE06:['ceitiles'],PE08:['sabiduria']}[c]||[]))gain(t,k);
 if(['ES04','PE04'].includes(c))t.permits++;
 if(['ES11','PE09'].includes(c))directWall(t);
 let arrival=rewardDelta(t,before);if(arrival)bonusNotice(t,c,'Llegada · '+arrival);
 t.hiredWorkers.push(w);t.workers=t.workers.filter(x=>x!==id);t.workerHireRound=t.round;
 return remember(t,copy(s),'contratar_trabajador',{id,cost,choices,good:d.good,resource:d.resource})?t:null
}
function closeHiringInPlace(s,rng=Math.random){if(s.workerClosedRound===s.round)return;s.workerClosedRound=s.round;refillWorkers(s,rng);s.history=[];s.log.push({event:'fin_contratacion',round:s.round,market:[...s.workers]})}
function finishHiring(s,rng=Math.random){if(entryThreats(s).length||pendingPorts(s).length||s.phase!=='opportunities'||s.workerClosedRound===s.round||s.workerWallPending>0)return null;let t=init(copy(s));closeHiringInPlace(t,rng);return t}
function expireWorkers(s){
 const exp=s.hiredWorkers.filter(w=>workerCode(w.id).startsWith('J')||workerCode(w.id).startsWith('ES')&&s.round%3===0);
 s.hiredWorkers=s.hiredWorkers.filter(w=>!exp.includes(w));s.workerDiscard.push(...exp.map(w=>w.id));if(exp.length)s.log.push({event:'trabajadores_expiran',round:s.round,ids:exp.map(w=>w.id)})
}
function workerProductionLimit(s){return (s.tracks.ECO>=8?3:2)+Number(workerReady(s,'PE01'))}
function workerProduce(t,id){let type=M.node(id).type;let c={piedra:'J01',alimento:'J03',sal:'J04'}[type];if(c&&workerReady(t,c)){bonusGain(t,c,type);useWorker(t,c,{source:id})}if(type==='piedra'&&workerReady(t,'ES01')){bonusGain(t,'ES01',type);useWorker(t,'ES01',{source:id})}}
function workerManufactureLimit(s){return Math.min(3,manufactureCapacity(s)+Number(workerReady(s,'J05'))+Number(workerReady(s,'ES05')))+Number(!!emblemOwned(s,'EM01'))}
// Edificios Emblemáticos — cartas físicas independientes; reglas confirmadas por el diseñador.
const emblemTable=[
 ['EM01','Factoría de Salazones de Septem',2,['piedra','piedra','alimento','sal'],'+1 capacidad al incluir Salazón; el primer Salazón por Era cuesta 1 Alimento o 1 Sal menos.'],
 ['EM02','Basílica Tardorromana',2,['piedra','piedra','sal','sabiduria'],'Llegada: +2 Sabiduría. Comunidad: tras resolver individualmente Crisis o Calamidad, elimina 1 Daño, 1/Era.'],
 ['EM03','Fortificación Bizantina de Septem',2,['piedra','piedra','madera','alimento'],'Cuenta como Fortificación (registro y efectos ordinales compartidos, máximo 3), +2 DF una sola vez. Trata una Brecha como Contenida, 1/Era.'],
 ['EM04','Puerta Califal',3,['piedra','piedra','madera','sal'],'Llegada: +1 INF. Primera nueva presencia territorial por carretera, +1 Permiso, 1/Era.'],
 ['EM05','Baños Árabes',3,['piedra','piedra','sal','sabiduria'],'Llegada: elimina hasta 2 Daños. Abastecimiento: conserva 1 material excedente de PRODUCIR durante la ronda, 1/Era.'],
 ['EM06','Murallas Meriníes / Afrag',3,['piedra','piedra','piedra','madera'],'Llegada: +2 Muralla. Afrag: las próximas 3 combinaciones que proporcionen avances, +1 Muralla directo y gratuito. No cuenta como Fortificación.'],
 ['EM07','Fortaleza del Monte Hacho',4,['piedra','piedra','piedra','madera','alimento'],'Cuenta como Fortificación (registro y efectos ordinales compartidos, máximo 3), +2 DF una sola vez. Atalaya: redirección de Hostil a otro jugador (no aplicable en solitario).'],
 ['EM08','Catedral de Santa María de la Asunción',4,['piedra','piedra','madera','sabiduria'],'Llegada: elige +1 INF o +1 CON. Patronazgo: límite de 3 Personajes Históricos.'],
 ['EM09','Casa de los Dragones',4,['piedra','piedra','madera','ceitiles','ceitiles'],'Llegada: +1 Permiso. Final: +1 PV por tipo de emplazamiento urbano construido, máximo 5.'],
 ['EM10','Mezquita Muley El Mehdi',4,['piedra','piedra','sal','sabiduria'],'Llegada: +2 Sabiduría. Las próximas 3 acciones AVANZAR CON de pago recuperan 1 Sabiduría pagada; si E09 recupera ese coste, conserva el uso.']
];
const emblemCode=id=>String(id).split(':').at(-1);
const emblemDef=id=>emblemTable.find(row=>row[0]===emblemCode(id));
const emblemOwned=(s,id)=>s.emblems?.find(e=>e.code===emblemCode(id));
const emblemReady=(s,c)=>!!emblemOwned(s,c)&&!usedEra(s,c);
const emblemUses=(s,c)=>emblemOwned(s,c)?.remaining||0;
function emblemLog(s,c,detail={}){s.log.push({event:'emblematico_efecto',round:s.round,code:c,...detail})}
function emblemEraUse(s,c,detail={}){if(!emblemReady(s,c))return false;useEra(s,c);emblemLog(s,c,detail);return true}
function emblemMarkerUse(s,c,detail={}){let e=emblemOwned(s,c);if(!e||!e.remaining)return false;e.remaining--;emblemLog(s,c,{...detail,remaining:e.remaining});return true}
function emblemCanBuild(s,id,i){let d=emblemDef(id);return !!d&&s.era>=d[2]&&s.pool.includes('emblematicos:'+d[0])&&!emblemOwned(s,d[0])&&(!['EM03','EM07'].includes(d[0])||fortificationCount(s)<3)&&action(s,i)==='construir'&&!s.hallazgoPending&&!workerArrivalPending(s)&&workerCanPay(s,'emblem',{id:'emblematicos:'+d[0]})}
function emblemInit(s){s.emblems??=[];s.emblemOverflow??=null;s.pvEmblematicos??=0;return s}
function emblemArrival(t,id,data){
 let d=emblemDef(id),c=d[0];
 if(c==='EM08'&&!['INF','CON'].includes(data.track))return false;
 t.emblems.push({id:'emblematicos:'+c,code:c,round:t.round,remaining:['EM06','EM10'].includes(c)?3:0});
 t.pool=t.pool.filter(x=>x!=='emblematicos:'+c);
 let before=rewardSnapshot(t);
 if(c==='EM02'||c==='EM10'){bonusGain(t,c,'sabiduria',2);eventWisdom(t,2)}
 if(c==='EM03'||c==='EM07')applyFortification(t,c)
 if(c==='EM04')advance(t,'INF');
 if(c==='EM05')t.damage=Math.max(0,t.damage-2);
 if(c==='EM06')directWall(t,2);
 if(c==='EM08')advance(t,data.track);
 if(c==='EM09')t.permits++;
 if(!['EM02','EM10','EM03','EM07'].includes(c)){let extra=c==='EM01'?'+1 capacidad de fabricación al incluir Salazones; descuento 1/Era disponible':c==='EM08'?'Límite de 3 Personajes Históricos':c==='EM09'?'Prestigio Urbano al final de partida':c==='EM05'?'Abastecimiento de excedente disponible':c==='EM06'?'3 usos de Afrag disponibles':'';let effect=['EM04','EM08'].includes(c)?(t.tracks[c==='EM04'?'INF':data.track]>before.tracks[c==='EM04'?'INF':data.track]?'+1 '+(c==='EM04'?'INF':data.track):'Sin avance adicional (nivel máximo)'):rewardDelta(t,before);bonusNotice(t,c,[effect,extra].filter(Boolean).join(' · ')||'Sin ganancia adicional (límite alcanzado)')}
 return true
}
function fortificationCount(s){return count(s,'fortificacion')+Number(!!emblemOwned(s,'EM03'))+Number(!!emblemOwned(s,'EM07'))}
function applyFortification(s,source){let n=fortificationCount(s),b=rewardSnapshot(s);advance(s,'DF');advance(s,'DF');s.damage=Math.max(0,s.damage-(n===3?2:1));if(n===2)unlock(s);if(n===3)s.pvEdificios+=2;
 let effects=[s.tracks.DF>b.tracks.DF?'+'+(s.tracks.DF-b.tracks.DF)+' DF':'DF al máximo',s.damage<b.damage?'−'+(b.damage-s.damage)+' Daño':'Sin Daño que retirar',s.wall.enabled>b.wall?'+'+(s.wall.enabled-b.wall)+' espacios de Muralla habilitados':'',s.pvEdificios>b.pv?'+'+(s.pvEdificios-b.pv)+' PV de Edificios':''];bonusNotice(s,source,'Fortificación '+n+' de 3 · '+effects.filter(Boolean).join(' · '))}
function historicalLimit(s){return emblemOwned(s,'EM08')?3:2}
const historicalTable=[
 [
  "P01",
  "Conde Don Julián / Iulianus",
  1,
  [
   "sal"
  ],
  "INF ≥3 + presencia en 3 territorios",
  "Esta ronda, una vez, un dado tuyo puede realizar la acción asociada a un valor adyacente (±1), sin alterar su valor.",
  "1/Era, aplica ese mismo efecto a un dado."
 ],
 [
  "P02",
  "al-Idrīsī",
  2,
  [
   "sabiduria"
  ],
  "CON ≥3 + presencia en 4 territorios",
  "Construye 1 carretera sin gastar dado, pagando su coste.",
  "1/Era, cuando una carretera te dé acceso por primera vez a un nodo de recurso, obtén 1 unidad adicional de ese recurso."
 ],
 [
  "P03",
  "Qāḍī ʿIyāḍ",
  2,
  [
   "sabiduria"
  ],
  "CON ≥4 + 2 Edificios comunes o Emblemáticos",
  "+1 CON.",
  "1/Era, cuando cumplas una Misión, obtén +1 Sabiduría."
 ],
 [
  "P04",
  "Abū l-ʿAbbās al-ʿAzafī",
  3,
  [
   "sal"
  ],
  "INF ≥4 + 2 Edificios comunes o Emblemáticos",
  "+1 Permiso de Obra.",
  "La primera Urbanización de cada Era cuesta 1 material menos de su coste de construcción."
 ],
 [
  "P05",
  "Abū l-Qāsim al-ʿAzafī",
  3,
  [
   "sal",
   "ceitiles"
  ],
  "INF ≥5 + 1 Puerto",
  "+1 Permiso de Obra y +1 DF.",
  "1/Era, al gastar un Permiso de Obra, avanza 1 espacio de Muralla."
 ],
 [
  "P06",
  "Ibn Rušayd al-Sabtī",
  3,
  [
   "sabiduria"
  ],
  "CON ≥4 + presencia en 4 territorios",
  "+1 Sabiduría y +1 PV.",
  "1/Era, después de cumplir una Misión, modifica ±1 un dado no usado."
 ],
 [
  "P07",
  "Ibn al-Šāṭ al-Sabtī",
  3,
  [
   "sabiduria"
  ],
  "CON ≥5",
  "Modifica ±1 hasta 2 dados no usados esta ronda.",
  "1/Era, modifica ±1 un dado no usado."
 ],
 [
  "P08",
  "ʿAbd al-Muhaymin al-Ḥaḍramī",
  3,
  [
   "sabiduria"
  ],
  "CON ≥5 + 1 Cultura",
  "Realiza 1 mejora técnica sin gastar dado, pagando su coste.",
  "La primera mejora técnica de cada Era recupera 1 Sabiduría."
 ],
 [
  "P09",
  "Muḥammad ibn al-Qāsim al-Anṣārī",
  3,
  [
   "sabiduria"
  ],
  "Presencia en 5 territorios",
  "+2 PV.",
  "La primera vez que alcances presencia en los 7 territorios, obtén +3 PV."
 ],
 [
  "P10",
  "Juan I de Portugal",
  4,
  [
   "ceitiles",
   "ceitiles"
  ],
  "INF ≥5 + 1 Fortificación",
  "+1 INF.",
  "1/Era, después de construir tu primer Puerto o Fortificación de esa Era, obtén 1 Permiso de Obra."
 ],
 [
  "P11",
  "Enrique el Navegante",
  4,
  [
   "ceitiles",
   "ceitiles"
  ],
  "1 Puerto + ECO ≥4",
  "Realiza inmediatamente un Envío libre, si puedes, sin gastar dado.",
  "DADO DE NAVEGACIÓN: dado especializado que solo puede utilizarse para ENVIAR, nunca para VENDER."
 ],
 [
  "P12",
  "Pedro de Meneses",
  4,
  [
   "alimento"
  ],
  "1 Fortificación + DF ≥3",
  "+1 DF.",
  "1/Era, antes de una resolución defensiva, obtén +2 DF para esa resolución."
 ],
 [
  "P13",
  "Duarte de Meneses",
  4,
  [
   "alimento"
  ],
  "AT ≥3 + 1 Fortificación",
  "+1 AT.",
  "El primer ataque contra una Hostil de cada Era no cuesta Alimento."
 ],
 [
  "P14",
  "Gomes Eanes de Zurara",
  4,
  [
   "sabiduria"
  ],
  "CON ≥4 + haber cumplido una Misión",
  "+2 PV.",
  "La primera Misión que cumplas cada Era proporciona +1 PV."
 ],
 [
  "P15",
  "Ruy Díaz de Vega",
  4,
  [
   "ceitiles"
  ],
  "INF ≥3",
  "Mira las 6 siguientes cartas del Mazo Común y devuélvelas en el orden que quieras.",
  "1/Era, mira las 4 siguientes cartas del Mazo Común y decide su orden."
 ],
 [
  "P16",
  "Bernardo Baraona",
  4,
  [
   "alimento"
  ],
  "1 Almadraba + 1 Fortificación",
  "+1 Alimento y +1 DF.",
  "DADO DE ABASTOS: dado especializado que solo puede utilizarse para PRODUCIR."
 ],
 [
  "P17",
  "Juan Francisco Manrique y Arana",
  4,
  [
   "piedra"
  ],
  "2 Fortificaciones",
  "Avanza inmediatamente 2 espacios de Muralla.",
  "DADO DE OBRAS: dado especializado que solo puede utilizarse para CONSTRUIR."
 ],
 [
  "P18",
  "Beatriz de Silva",
  4,
  [
   "sabiduria"
  ],
  "1 Cultura + CON ≥4",
  "+2 Sabiduría.",
  "1/Era, puedes pagar 1 Sabiduría para obtener 1 Permiso de Obra."
 ],
 [
  "P19",
  "Isabel Cabral",
  4,
  [
   "sal"
  ],
  "INF ≥3 + 2 Edificios comunes o Emblemáticos",
  "+1 Permiso de Obra.",
  "1/Era, cuando gastes un Permiso de Obra, recupera 1 Sal."
 ],
 [
  "P20",
  "Agustina de Aragón",
  4,
  [
   "alimento"
  ],
  "DF ≥4 o tener 3+ Daños",
  "Elimina 2 Daños.",
  "1/Era, reduce en 1 el Daño que fueras a recibir de una Amenaza."
 ],
 [
  "P21",
  "María de Eza",
  4,
  [
   "sabiduria"
  ],
  "1 Cultura + haber cumplido una Misión",
  "+1 Sabiduría y +1 PV.",
  "La primera Misión de Estado que cumplas cada Era proporciona +1 PV."
 ],
 [
  "P22",
  "Miguel de Arruda",
  4,
  [
   "ceitiles",
   "ceitiles",
   "ceitiles",
   "ceitiles",
   "ceitiles"
  ],
  "1 Fortificación + 10 avances de Muralla construidos",
  "Desbloquea los siguientes 5 espacios de Muralla.",
  "Al final de la partida, +2 PV si has realizado al menos 25 avances de Muralla."
 ]
];
// Personajes Históricos — cartas independientes y permanentes.
const historicalCode=id=>String(id).split(':').at(-1);
const historicalDef=id=>historicalTable.find(c=>c[0]===historicalCode(id));
const historicalOwned=(s,id)=>s.historicals?.find(c=>c.code===historicalCode(id));
const historicalReady=(s,c)=>!!historicalOwned(s,c)&&!usedEra(s,c);
const historicalUsed=(s,c)=>{useEra(s,c)};
const territories=s=>new Set(s.presence.map(i=>M.node(i)?.territory).filter(v=>v!=null)).size;
const historicalBuildings=s=>Object.keys(s.common||{}).length+(s.emblems||[]).length;
const specialistActions={P11:'vender_enviar',P16:'producir',P17:'construir'};
const specialDie=(s,i)=>i>=6?s.historicalDice?.[i-6]:null;
const dieValue=(s,i)=>i<6?s.dice?.[i]:specialDie(s,i)?.value;
const commonAvailableDie=(s,i)=>Number.isInteger(i)&&i>=0&&i<6&&available(s,i);
const historicalAction=(s,i)=>{let v=dieValue(s,i);return i<6?s.actions[s.historicalOverrides?.[i]??v-1]:specialDie(s,i)?.action};
function historicalInit(s){s.historicals??=[];s.historicalDice??=[];s.historicalOverrides??={};s.historicalClosedRound??=null;s.historicalOrderPending??=null;s.pvHistoricos??=0;return s}
function historicalEligible(s,id){
 let c=historicalCode(id),t=s.tracks,f=fortificationCount(s),p=count(s,'puerto'),cu=count(s,'cultura'),b=historicalBuildings(s),n=territories(s),m=s.missionClaims.length>0;
 return !!({P01:t.INF>=3&&n>=3,P02:t.CON>=3&&n>=4,P03:t.CON>=4&&b>=2,P04:t.INF>=4&&b>=2,P05:t.INF>=5&&p>=1,P06:t.CON>=4&&n>=4,P07:t.CON>=5,P08:t.CON>=5&&cu>=1,P09:n>=5,P10:t.INF>=5&&f>=1,P11:p>=1&&t.ECO>=4,P12:f>=1&&t.DF>=3,P13:t.AT>=3&&f>=1,P14:t.CON>=4&&m,P15:t.INF>=3,P16:f>=1&&Object.values(s.infra).some(i=>M.node(i)?.type==='alimento'),P17:f>=2,P18:cu>=1&&t.CON>=4,P19:t.INF>=3&&b>=2,P20:t.DF>=4||s.damage>=3,P21:cu>=1&&m,P22:f>=1&&s.wall.built>=10}[c])
}
function historicalCanRecruit(s,id){
 let d=historicalDef(id);return !!d&&s.phase==='opportunities'&&!s.historicalOrderPending&&s.workerClosedRound===s.round&&s.historicalClosedRound!==s.round&&s.swapUsedRound!==s.round&&!s.workerWallPending&&!entryThreats(s).length&&!pendingPorts(s).length&&s.era>=d[2]&&s.pool.includes('personajes:'+d[0])&&!historicalOwned(s,d[0])&&s.historicals.length<historicalLimit(s)&&historicalEligible(s,id)&&canPay(s,d[3])
}
const historicalNeedsChoice=s=>!!s.historicalOrderPending||s.phase==='opportunities'&&!s.historicalOrderPending&&s.workerClosedRound===s.round&&s.historicalClosedRound!==s.round&&s.pool.some(id=>historicalCanRecruit(s,id));
function historicalClose(s){if(s.historicalOrderPending||s.phase!=='opportunities'||s.workerClosedRound!==s.round||s.workerWallPending||pendingPorts(s).length||entryThreats(s).length)return null;let t=init(copy(s));t.historicalClosedRound=t.round;return remember(t,copy(s),'personajes_fin',{round:t.round})?t:null}
function historicalPV(s,c,n){s.pvCronica+=n;s.cronica.push({code:c,round:s.round,pv:n});bonusNotice(s,c,'+'+n+' PV en Crónica')}
function historicalPresence(s){let p=historicalOwned(s,'P09');if(p&&!p.completed&&territories(s)>=7){p.completed=true;historicalPV(s,'P09',3)}}
function historicalRoad(t,before){
 if(historicalReady(t,'P02')){let gained=t.presence.find(i=>!before.presence.includes(i)&&M.node(i)?.source);if(gained!==undefined){let k=M.node(gained).type;historicalUsed(t,'P02');bonusGain(t,'P02',k)}}
 historicalPresence(t)
}
function historicalPermit(s){if(historicalReady(s,'P05')){historicalUsed(s,'P05');let n=directWall(s);bonusNotice(s,'P05',n?'+1 avance directo gratuito de Muralla':'Sin avance adicional (Muralla sin espacios libres)')}if(historicalReady(s,'P19')){historicalUsed(s,'P19');bonusGain(s,'P19','sal')}}
function historicalImprovement(s){if(historicalReady(s,'P08')){historicalUsed(s,'P08');bonusGain(s,'P08','sabiduria')}}
function historicalConstruction(s,kind,d){if((kind==='build'&&['puerto','fortificacion'].includes(d.type)||fortificationConstruction(kind,d))&&historicalReady(s,'P10')){historicalUsed(s,'P10');s.permits++;bonusNotice(s,'P10','+1 Permiso de Obra')}historicalPresence(s)}
function historicalMission(s,d){
 if(historicalReady(s,'P03')){historicalUsed(s,'P03');bonusGain(s,'P03','sabiduria')}
 if(historicalReady(s,'P06')&&['opportunities','dice'].includes(s.phase)&&(!s.dice||[0,1,2,3,4,5].some(i=>commonAvailableDie(s,i)&&i!==s.saleReservation))){let p=historicalOwned(s,'P06');p.missionRound=s.round;historicalUsed(s,'P06');bonusNotice(s,'P06','Puedes modificar ±1 un dado común no usado esta ronda')}
 if(historicalReady(s,'P14')){historicalUsed(s,'P14');historicalPV(s,'P14',1)}
 if(d.type==='Estado'&&historicalReady(s,'P21')){historicalUsed(s,'P21');historicalPV(s,'P21',1)}
}
function historicalFinalPV(s){return historicalOwned(s,'P22')&&s.wall.built>=25?2:0}
// P22 se contabiliza en Crónica una sola vez al terminar, no al alcanzar el umbral.
// pvHistoricos conserva únicamente el desglose informativo compatible con V0.5.4.
function recordP22Final(s){
 if(s.phase!=='finished')return;
 let n=historicalFinalPV(s);s.pvHistoricos=n;
 if(n&&!s.cronica.some(e=>e.code==='P22')){
  s.cronica.push({code:'P22',round:s.round,pv:n,final:true});s.pvCronica+=n;
  bonusNotice(s,'P22','+'+n+' PV en Crónica al final de la partida por 25 avances de Muralla')
 }
}
// Un único registro por acción, manteniendo el origen de cada sumando para consulta.
function consolidateChronicle(s,old,ev,detail={}){
 const start=old.cronica?.length||0,rows=s.cronica.slice(start);
 if(!rows.length)return;
 const primary=ev==='mision_cumplida'?detail.code:ev==='personaje_reclutado'?detail.code:rows[0].code;
 if(rows.length===1&&rows[0].code===primary){rows[0].eventIndex=s.log.length;return}
 const components=rows.flatMap(r=>r.components||[{code:r.code,pv:r.pv}]);
 if(ev==='mision_cumplida'&&!components.some(r=>r.code===primary))components.unshift({code:primary,pv:0});
 s.cronica.splice(start,rows.length,{code:primary,round:s.round,pv:rows.reduce((n,r)=>n+r.pv,0),components,eventIndex:s.log.length});
}
// En guardados de V0.5.4 solo se fusionan coincidencias demostradas por el registro
// de la misma Llegada o misión. Las anotaciones ambiguas se mantienen intactas.
function migrateHistoricalChronicle(s){
 const rows=s.cronica,log=s.log||[];
 const simple=(r,c,n,round)=>r&&!r.components&&r.code===c&&r.pv===n&&r.round===round;
 for(let k=0;k<log.length;k++){
  const e=log[k],r=e.round;
  if(e.event!=='personaje_reclutado'&&e.event!=='mision_cumplida')continue;
  let notices=[];for(let j=k-1;j>=0&&log[j].event==='bono_automatico'&&log[j].round===r;j--)notices.unshift(log[j]);
  let components=[];
  if(e.event==='personaje_reclutado'&&e.code==='P09'&&notices.some(x=>x.source==='P09'&&x.effect==='+2 PV en Crónica')&&notices.some(x=>x.source==='P09'&&x.effect==='+3 PV en Crónica')){
   components=[{code:'P09',pv:2},{code:'P09',pv:3}]
  }else if(e.event==='mision_cumplida'){
   const extra=notices.filter(x=>['P14','P21'].includes(x.source)&&x.effect==='+1 PV en Crónica').map(x=>({code:x.source,pv:1}));
   if(extra.length)components=[{code:e.code,pv:e.pv||0},...extra]
  }
  if(!components.length)continue;
  const actual=components.filter(x=>x.pv),candidates=[];
  for(let i=0;i<rows.length;i++)if(actual.every((x,j)=>simple(rows[i+j],x.code,x.pv,r)))candidates.push(i);
  if(candidates.length!==1)continue;
  const i=candidates[0];
  rows.splice(i,actual.length,{code:e.code,round:r,pv:actual.reduce((n,x)=>n+x.pv,0),components,eventIndex:k})
 }
}

function historicalRoadOptions(s){let out=[];for(let edge of roads(s)){let kinds=freeRoad(s)?[undefined]:['madera','piedra'];for(let cost of kinds){let d={edge,cost};for(let v of paymentVariants(s,'road',d))out.push({...d,workerUses:v.uses,costs:v.cost,label:v.label})}}return out}
function historicalImproveOptions(s){let out=[];for(let n of M.nodes)if(canImprove(s,n.id))for(let v of paymentVariants(s,'improve',{id:n.id}))out.push({id:n.id,workerUses:v.uses,costs:v.cost,label:v.label});return out}
function historicalArrivalOptions(s,id){let d=historicalDef(id);if(!d)return [];let t=copy(s);if(!pay(t,d[3]))return [];return d[0]==='P02'?historicalRoadOptions(t):d[0]==='P08'?historicalImproveOptions(t):[]}
const validOrder=(s,order,n)=>Array.isArray(order)&&order.length===Math.min(n,s.deck.length)&&new Set(order).size===order.length&&order.every(id=>s.deck.slice(0,n).includes(id));
function historicalOrder(s,order,n){if(!validOrder(s,order,n))return false;s.deck.splice(0,order.length,...order);return true}
function historicalRecruit(s,id,d={}){
 if(!historicalCanRecruit(s,id))return null;
 let t=init(copy(s)),def=historicalDef(id),c=def[0];if(!pay(t,def[3]))return null;
 let p={id:'personajes:'+c,code:c,round:t.round,arrivalUses:c==='P01'?1:c==='P07'?2:0,arrivalDice:[],completed:false,missionRound:null};t.historicals.push(p);t.pool=t.pool.filter(x=>x!==p.id);
 const adv=k=>{let before=t.tracks[k];advance(t,k);bonusNotice(t,c,t.tracks[k]>before?'+1 '+k:k+' al máximo')};
 const permit=()=>{t.permits++;bonusNotice(t,c,'+1 Permiso de Obra')};
 if(c==='P01'||c==='P07')bonusNotice(t,c,c==='P01'?'Una acción adyacente (±1) sin alterar el dado, esta ronda':'Modifica ±1 hasta dos dados comunes distintos esta ronda');
 if(c==='P02'){
  let opts=historicalRoadOptions(t);if(opts.length){let o=opts.find(o=>JSON.stringify([o.edge,o.cost,o.workerUses])===JSON.stringify([d.edge,d.cost,d.workerUses]));if(!o||!payWorkerAction(t,t,'road',o))return null;let before=copy(t);if(freeRoad(t)){useEra(t,'carpinteria');bonusNotice(t,'carpinteria','Carretera gratuita')}workerAfterRoad(t);roadPlace(t,...o.edge);emblemRoad(t,before);historicalPresence(t);t.log.push({event:'road',round:t.round,data:{edge:o.edge,cost:o.cost},historical:c});bonusNotice(t,c,'Carretera construida sin consumir dado')}else bonusNotice(t,c,'No hay carretera y coste disponibles; Llegada no aplicada')
 }
 if(c==='P03')adv('CON');
 if(['P04','P05','P19'].includes(c))permit();
 if(['P05','P12','P16'].includes(c))adv('DF');
 if(['P06','P21'].includes(c)){bonusGain(t,c,'sabiduria');historicalPV(t,c,1)}
 if(c==='P08'){
  let opts=historicalImproveOptions(t);if(opts.length){let o=opts.find(o=>o.id===d.id&&JSON.stringify(o.workerUses)===JSON.stringify(d.workerUses));if(!o||!payWorkerAction(t,t,'improve',o))return null;t.improved.push(o.id);if(t.tracks.CON>=7)bonusGain(t,'CON · nivel 7',M.node(o.id).type);workerAfterConstruction(t,'improve',o);bonusNotice(t,c,'Mejora técnica sin consumir dado')}else bonusNotice(t,c,'No hay mejora técnica y coste disponibles; Llegada no aplicada')
 }
 if(c==='P09'){historicalPV(t,c,2);historicalPresence(t)}
 if(c==='P10')adv('INF');
 if(c==='P11'){if(t.bodega.length){if(!Number.isInteger(d.slot)||d.slot<0||d.slot>=t.bodega.length)return null;t.bodega.splice(d.slot,1);t.pvEnvios+=2;t.envios.push({code:'LIBRE',pv:2,round:t.round});bonusNotice(t,c,'Envío libre sin dado · +2 PV en Envíos')}else bonusNotice(t,c,'Sin manufactura disponible para Envío libre')}
 if(c==='P13')adv('AT');
 if(c==='P14')historicalPV(t,c,2);
 if(c==='P15'){if(d.startOrder){t.historicalOrderPending={code:c,n:6,arrival:true};bonusNotice(t,c,'Consulta y reordena las próximas '+Math.min(6,t.deck.length)+' cartas')}else{if(!historicalOrder(t,d.order??[],6))return null;bonusNotice(t,c,'Reordenadas '+(d.order||[]).length+' cartas del Mazo Común')}}
 if(c==='P16')bonusGain(t,c,'alimento');
 if(c==='P17'){let n=directWall(t,2);bonusNotice(t,c,'+'+n+' avances directos gratuitos de Muralla')}
 if(c==='P18')bonusGain(t,c,'sabiduria',2);
 if(c==='P20'){let n=Math.min(2,t.damage);t.damage-=n;bonusNotice(t,c,'−'+n+' Daño')}
 if(c==='P22'){let before=t.wall.enabled;unlock(t);bonusNotice(t,c,'+'+(t.wall.enabled-before)+' espacios de Muralla habilitados')}
 remember(t,copy(s),'personaje_reclutado',{code:c,id:p.id,cost:def[3],data:d});if(t.historicalOrderPending)t.history=[];return t
}
function historicalEffect(s,id,d={}){
 let c=historicalCode(id),p=historicalOwned(s,c);if(!p||s.historicalOrderPending||s.hallazgoPending||workerArrivalPending(s)||s.threatPhase?.pending)return null;
 let t=init(copy(s)),w=historicalOwned(t,c);
 if(['P01','P06','P07'].includes(c)){
  let {i,delta,arrival}=d;if(!commonAvailableDie(s,i)||i===s.saleReservation||Object.hasOwn(s.historicalOverrides||{},i)||![-1,1].includes(delta)||s.dice[i]+delta<1||s.dice[i]+delta>6)return null;
  if(c==='P06'){if(p.missionRound!==s.round)return null;w.missionRound=null}
  else if(arrival){if(p.round!==s.round||!p.arrivalUses||p.arrivalDice.includes(i))return null;w.arrivalUses--;w.arrivalDice.push(i)}
  else{if(!historicalReady(s,c))return null;historicalUsed(t,c)}
  if(c==='P01'){if(Object.hasOwn(s.historicalOverrides,i))return null;t.historicalOverrides[i]=s.dice[i]-1+delta}
  else t.dice[i]+=delta;
 }else if(c==='P15'){
  if(!['opportunities','dice'].includes(s.phase)||!historicalReady(s,c)||!s.deck.length)return null;if(d.startOrder)t.historicalOrderPending={code:c,n:4,arrival:false};else if(!historicalOrder(t,d.order,4))return null;historicalUsed(t,c)
 }else if(c==='P18'){
  if(!['opportunities','dice'].includes(s.phase)||!historicalReady(s,c)||!pay(t,['sabiduria']))return null;t.permits++;historicalUsed(t,c)
 }else return null;
 remember(t,copy(s),'personaje_activar',{code:c,...d});if(t.historicalOrderPending)t.history=[];return t
}
function historicalFinishOrder(s,order){let p=s.historicalOrderPending;if(!p)return null;let t=init(copy(s));if(!historicalOrder(t,order,p.n))return null;t.historicalOrderPending=null;t.history=[];t.log.push({event:'personaje_orden_mazo',round:t.round,code:p.code,order});return t}
function rollHistorical(s,rng){s.historicalDice=s.historicals.filter(p=>specialistActions[p.code]).map((p,i)=>({code:p.code,action:specialistActions[p.code],value:s.labHistoricalValues?.[i]??(1+Math.floor(rng()*6))}));s.historicalOverrides={};if(s.historicalDice.length)s.log.push({event:'tirada_personajes',round:s.round,dice:copy(s.historicalDice)})}
function historicalAttackCost(s){return historicalReady(s,'P13')?0:1}

function emblemFinalPV(s){return emblemOwned(s,'EM09')?urbanTypes(s).length:0}
// EM09: un beneficio de fin de partida, anotado en Crónica una sola vez.
// pvEmblematicos conserva un desglose informativo compatible con guardados previos.
function recordEM09Final(s){
 if(s.phase!=='finished')return;
 let n=emblemFinalPV(s);s.pvEmblematicos=n;
 if(n&&!s.cronica.some(e=>e.code==='EM09')){
  s.cronica.push({code:'EM09',round:s.round,pv:n,final:true});s.pvCronica+=n;
  bonusNotice(s,'EM09','+'+n+' PV en Crónica por Prestigio Urbano · '+urbanTypes(s).join(', '))
 }
}
function emblemRoad(t,s){if(!emblemReady(t,'EM04'))return;let before=new Set(s.presence.map(i=>M.node(i)?.territory));if(t.presence.some(i=>!before.has(M.node(i)?.territory))){t.permits++;emblemEraUse(t,'EM04',{permits:1});bonusNotice(t,'EM04','+1 Permiso de Obra por nueva presencia territorial')}}
function produceMaterials(t,ids){ids.forEach(id=>{produceOne(t,id);eventProduce(t,id);workerProduce(t,id)})}
function productionOverflow(s,ids){if(!emblemReady(s,'EM05')||!Array.isArray(ids)||!ids.length||!ids.every(id=>owned(s,id)&&M.node(id)?.source))return [];let t=copy(s);t._captureOverflow=[];produceMaterials(t,ids);return [...new Set(t._captureOverflow)]}
function expireEmblemOverflow(s){if(s.emblemOverflow){let k=s.emblemOverflow;s.emblemOverflow=null;if(s.stock[k]>0){s.stock[k]--;s.ledger[k].gained--;emblemLog(s,'EM05',{expired:k})}}}
function migrateEmblemOverflowLedger(s){if(s.appVersion!=='0.5.3')return;for(let k of materials){let n=(s.log||[]).filter(e=>e.event==='emblematico_efecto'&&e.code==='EM05'&&e.expired===k).length,l=s.ledger?.[k];if(l&&n){n=Math.min(n,l.spent,l.gained);l.spent-=n;l.gained-=n}}}

function manufactureLimitFor(s,ids){return workerManufactureLimit(s)-Number(!!emblemOwned(s,'EM01')&&!ids.includes(0))}
function constructionKind(kind){return ['common','build','storage','workshop','improve','emblem'].includes(kind)}
// EH01 también se aplica a los dos Emblemáticos que cuentan como Fortificación.
function fortificationConstruction(kind,d){return kind==='build'&&d.type==='fortificacion'||kind==='emblem'&&['EM03','EM07'].includes(emblemCode(d.id))}
function baseCost(s,kind,d={}){
 if(kind==='road')return freeRoad(s)?[]:['madera','piedra'].includes(d.cost)?[d.cost]:null;
 if(kind==='infra')return ['madera','piedra'].includes(d.cost)?[d.cost]:null;
 if(kind==='common')return common.find(c=>c[0]===d.building)?.[2]||null;
 if(kind==='emblem')return emblemDef(d.id)?.[3]||null;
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
  for(let c of ['E07','AC03',...(fortificationConstruction(kind,d)?['EH01']:[])])discount(c,k=>k==='piedra',true);
  discount('J07',k=>materials.includes(k),true);
  discount('ES03',k=>materials.includes(k));
  if(['build','common'].includes(kind)&&M.node(d.id)?.type==='vacio'){
   discount('PE04',k=>materials.includes(k),true);discount('ES04',k=>materials.includes(k));if(historicalReady(s,'P04'))variants=variants.flatMap(v=>{let keys=[...new Set(v.cost.filter(k=>materials.includes(k)))];return keys.length?keys.map(k=>{let cost=[...v.cost];cost.splice(cost.indexOf(k),1);return {cost,uses:[...v.uses,{c:'P04',k}],label:[...v.label,'P04 −1 '+k]}}):[v]})
  }
 }
 if(kind==='advance')discount('ES09',()=>true);
 if(kind==='manufacture'){
  // Keep per-recipe identity so one discount never removes a resource from the wrong recipe.
  let ids=d.goods||[],recipes=ids.map(i=>[...goods[i][2]]);
  let out=[{recipes,uses:[],label:[]}],w=workerOf(s,'ES06');
  let first=ids.indexOf(0);
  if(first>=0&&emblemReady(s,'EM01'))out=['alimento','sal'].filter(k=>recipes[first].includes(k)).map(k=>{let rr=recipes.map(r=>[...r]);rr[first].splice(rr[first].indexOf(k),1);return {recipes:rr,uses:[{c:'EM01',k,recipe:first}],label:['EM01 −1 '+k]}});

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
 for(let u of p.uses)if(!(u.c==='P04'?(historicalReady(t,'P04')&&(historicalUsed(t,'P04'),true)):u.c==='EM01'?emblemEraUse(t,u.c,{discount:u.k}):poolDef(u.c)?usePool(t,u.c,{material:u.k}):useWorker(t,u.c,{discount:u.k,...(u.k2?{discount2:u.k2}:{})})))return false;
 for(let u of p.uses)if(['J02','PE03','J07','PE04','E07','AC03','EH01','EM01','P04'].includes(u.c))bonusNotice(t,u.c,'Ahorro: 1 '+resourceName(u.k)+(u.k2?' y 1 '+resourceName(u.k2):'')+' del coste');
 return true
}
function workerAfterConstruction(t,kind,d){
 if(workerReady(t,'J07')){useWorker(t,'J07',{note:'Primer CONSTRUIR'});bonusNotice(t,'J07','Primer CONSTRUIR: sin material de coste que descontar')}
 if(workerReady(t,'PE08')&&(kind==='improve'||kind==='workshop'||kind==='build'&&d.type==='cultura')){bonusGain(t,'PE08','sabiduria');useWorker(t,'PE08')}
}
function workerAfterRoad(t){
 let w=workerOf(t,'PE03');if(!w)return;if(workerReady(t,'PE03')){useWorker(t,'PE03',{note:'Primera carretera de la Era; coste ya gratuito'});bonusNotice(t,'PE03','Primera carretera: ya era gratuita')}
 if(w.markers>0&&--w.markers===0){let n=directWall(t);bonusNotice(t,'PE03',n?'+1 avance directo gratuito de Muralla por tercera carretera':'Tercera carretera: sin espacio libre en Muralla');t.log.push({event:'trabajador_efecto',round:t.round,worker:'PE03',note:'Tercera carretera · avance directo'})}
}
function workerEffect(s,c,d={}){
 if(s.historicalOrderPending||s.hallazgoPending||(d.i!=null&&s.saleReservation===d.i)||workerArrivalPending(s)&&!(c==='PE11'&&d.arrival)||!s.hiredWorkers?.length||s.phase!=='dice'||(!workerReady(s,c)&&!(c==='PE11'&&workerOf(s,c)?.arrivalPending)))return null;
 let t=init(copy(s)),w=workerOf(t,c);
 if(['J08','ES12','PE11'].includes(c)){
  let {i,delta}=d;if(!commonAvailableDie(s,i)||Object.hasOwn(s.historicalOverrides||{},i)||![-1,1].includes(delta)||s.dice[i]+delta<1||s.dice[i]+delta>6)return null;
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
 if((t.wall.built+1)%5===0){if(!Object.hasOwn(t.wallBonuses,bonus)||t.wallEarned[bonus]>=4)return null;t.wallBonuses[bonus]++;t.wallEarned[bonus]++;bonusNotice(t,'Muralla · espacio '+(t.wall.built+1),'+1 bono: '+({reroll:'Repetir tirada',opposite:'Cara opuesta',adjust:'+1 / −1'}[bonus]))}
 t.wall.built++;t.workerWallPending--;t.wallRemaining=Math.min(t.wallRemaining,t.wall.enabled-t.wall.built);
 return remember(t,copy(s),'muralla_directa_trabajador',{bonus:bonus||null,entryFee:0})?t:null
}
function workerAfterWall(t){
 if(t.wall.built+t.workerWallPending+t.wallRemaining>=t.wall.enabled)return;
 for(let c of ['J10','PE09'])if(t.wall.built+t.workerWallPending+t.wallRemaining<t.wall.enabled&&workerReady(t,c)&&directWall(t)){useWorker(t,c,{wall:1});bonusNotice(t,c,'+1 avance directo gratuito de Muralla')}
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
// Puertos de Destino: cada carta ocupa una plaza del pool común durante una ronda.
const portTable=[
 ['PD01','Pisa',4,[0,3],'exact','Salazones + Cuero trabajado'],
 ['PD02','Marsella',3,[0,1],'distinct','2 manufacturas diferentes'],
 ['PD03','Génova',4,[4,0],'include','Latonería ceutí + otra diferente'],
 ['PD04','Mallorca',4,[2,0],'include','Paños teñidos + otra diferente'],
 ['PD05','Barcelona',5,[0,1,2],'distinct','3 manufacturas diferentes'],
 ['PD06','Valencia',5,[1,0,2],'include','Cerámica vidriada + otras 2 diferentes entre sí y de la cerámica'],
 ['PD07','Almería',4,[5,0],'include','Tejidos de seda + otra diferente'],
 ['PD08','Alejandría',6,[0,4,5],'exact','Salazones + Latonería ceutí + Tejidos de seda'],
 ['PD09','Lisboa',4,[3,0],'include','Cuero trabajado + otra diferente'],
 ['PD10','Málaga',3,[0,0],'any','2 manufacturas cualesquiera (pueden ser iguales)'],
 ['PD11','Cádiz',5,[0,0,1],'pair','2 iguales y una diferente'],
 ['PD12','Algeciras',3,[0,0],'same','2 manufacturas iguales']
];
const portDef=id=>portTable.find(d=>d[0]===poolCode(id));
function portPrepare(s){
 s.portRound=s.round;s.portPrimas=Object.fromEntries(s.pool.filter(portDef).map(id=>[id,'pending']));s.portFulfilled={};
}
function portInit(s){
 s.portPrimas??={};s.portFulfilled??={};
 if(s.portRound===s.round)return;
 // An existing save may already be past Primas; do not interrupt play or award retroactive bonuses.
 if(s.poolManaged&&s.poolPreparedRound===s.round&&['preparation','opportunities','dice'].includes(s.phase)){
  portPrepare(s);
  if(s.phase==='dice'||s.workerHireRound===s.round||s.workerClosedRound===s.round||s.swapUsedRound===s.round)for(let id of Object.keys(s.portPrimas))s.portPrimas[id]='passed';
 }
}
const pendingPorts=s=>s.portRound===s.round?s.pool.filter(id=>s.portPrimas[id]==='pending'):[];
function portActive(s,id){return !!portDef(id)&&s.poolManaged&&s.poolPreparedRound===s.round&&s.pool.includes(id)&&!s.portFulfilled?.[id]}
function portMatches(s,id,slots){
 let d=portDef(id);if(!d||!Array.isArray(slots)||slots.length!==d[3].length||new Set(slots).size!==slots.length||!slots.every(i=>Number.isInteger(i)&&i>=0&&i<s.bodega.length))return false;
 let values=slots.map(i=>s.bodega[i]),n=new Set(values).size;
 return d[4]==='exact'?values.slice().sort().join(',')===d[3].slice().sort().join(','):d[4]==='distinct'?n===values.length:d[4]==='include'?n===values.length&&values.includes(d[3][0]):d[4]==='pair'?n===2:d[4]==='same'?n===1:true;
}
function portCargoOptions(s,id){let result=[];for(let mask=1;mask<(1<<s.bodega.length);mask++){let slots=s.bodega.map((_,i)=>i).filter(i=>mask&(1<<i));if(portMatches(s,id,slots))result.push(slots)}return result}
function portCanPrima(s,id){return portActive(s,id)&&s.phase==='opportunities'&&!entryThreats(s).length&&s.workerHireRound!==s.round&&s.workerClosedRound!==s.round&&pendingPorts(s)[0]===id}
function portPass(s,id){if(!portCanPrima(s,id))return null;let t=init(copy(s));t.portPrimas[id]='passed';return remember(t,copy(s),'prima_puerto_pasar',{id})?t:null}
function recordPort(t,id,slots,kind,pv,score){
 let products=slots.map(i=>t.bodega[i]);t.bodega=t.bodega.filter((_,i)=>!slots.includes(i));t.pvEnvios+=pv;
 const rec={code:poolCode(id),pv,round:t.round,kind,goods:products,...(score?{score}:{})};t.envios.push(rec);t.portFulfilled[id]=rec;
}
function portClaim(s,id,slots){if(!portCanPrima(s,id)||!portMatches(s,id,slots))return null;let t=init(copy(s)),pv=portDef(id)[2]+1;t.portPrimas[id]='claimed';recordPort(t,id,slots,'prima',pv);return remember(t,copy(s),'prima_puerto',{id,goods:slots.map(i=>s.bodega[i]),pv})?t:null}
function portCanSend(s,id,i){return portActive(s,id)&&s.phase==='dice'&&!s.hallazgoPending&&!workerArrivalPending(s)&&!pendingPorts(s).length&&action(s,i)==='vender_enviar'&&(s.saleReservation==null||s.saleReservation===i)}
function portWorkerOptions(s,id){let d=portDef(id);return d?[['ES08',1],['PE07',d[3].length===3?2:1]].filter(([c])=>workerReady(s,c)):[]}
// ES08 and PE07 are both optional; PE07 is reserved until explicitly selected (once per Era).
function portScore(s,id,requested=[]){
 let d=portDef(id);if(!d)return null;
 let base=d[2],penalty=destinationPenalty(s),bonuses=portWorkerOptions(s,id).filter(([c])=>requested.includes(c)).map(([code,pv])=>({code,pv}));
 return {base,penalty,bonuses,total:base-penalty+bonuses.reduce((n,w)=>n+w.pv,0)}
}
// Move only historically awarded and traceable V0.5.2 shipping bonuses; never change total PV,
// worker usages, fulfilled ports or past decisions. Unmatched records remain untouched.
function migratePortScores(s){
 if(s.appVersion!=='0.5.2'||!Array.isArray(s.envios)||!Array.isArray(s.cronica)||!Array.isArray(s.log))return false;
 let moved=0;
 for(let rec of s.envios){
  if(rec.kind!=='envio'||rec.score||!portDef(rec.code))continue;
  const id='puertos:'+rec.code;
  let e=s.log.find(x=>x.event==='destination_send'&&x.round===rec.round&&x.data?.id===id&&x.pv===rec.pv);
  if(!e||!Array.isArray(e.data.workers)||!e.data.workers.length)continue;
  let bonuses=[],indices=[];
  for(let code of e.data.workers){
   if(!['ES08','PE07'].includes(code))continue;
   let log=s.log.find(x=>x.event==='trabajador_efecto'&&x.worker===code&&x.round===rec.round&&x.port===rec.code&&Number.isInteger(x.pv)&&x.pv>0);
   if(!log)continue;
   let i=s.cronica.findIndex((x,j)=>!indices.includes(j)&&x.code===code&&x.round===rec.round&&x.pv===log.pv);
   if(i<0)continue;indices.push(i);bonuses.push({code,pv:log.pv})
  }
  if(bonuses.length!==e.data.workers.length||!bonuses.length)continue;
  let bonus=bonuses.reduce((n,w)=>n+w.pv,0);
  if(s.pvCronica<bonus||!Number.isFinite(s.pvEnvios))continue;
  let base=portDef(rec.code)[2],oldPV=rec.pv,total=oldPV+bonus;
  rec.score={base,penalty:base-oldPV,bonuses,total};rec.pv=total;e.pv=total;
  const fulfilled=s.portFulfilled?.[id];if(fulfilled?.round===rec.round&&fulfilled.kind==='envio')s.portFulfilled[id]=rec;
  indices.sort((a,b)=>b-a).forEach(i=>s.cronica.splice(i,1));s.pvCronica-=bonus;s.pvEnvios+=bonus;moved+=bonus;
 }
 if(moved)s.portScoreMigration={version:'0.5.2-r1',moved};
 return moved>0
}

// Apertura introductoria: mazos pedagógicos separados, orden de arriba abajo.
const introMissions=Object.freeze(['M02','M11','M04','M18','M01','M05','M09','M06','M03','M10','M07','M12','M13','M08','M17','M15'].map(c=>'misiones:'+c));
const introThreats=Object.freeze(['A07','A09','A10','A01','A11','A13','A04','A02','A08','A05','A03'].map(c=>'amenazas:'+c));
const introMode=s=>s?.mode!=='lab'&&s?.poolOpening==='intro';
 // En la partida normal B/C las misiones tienen su propio mazo; los laboratorios
 // heredados y el calendario pedagógico A mantienen sus escenarios independientes.
 const independentMissions=s=>Array.isArray(s.missionDeck)&&!introMode(s)&&(s.mode!=='lab'||s.labNewPool);
 const limitedThreats=s=>!introMode(s)&&(s.mode!=='lab'||s.labNewPool);
 function revealMissions(s){
  if(!independentMissions(s))return [];
  let revealed=[];
  while(s.missions.length<3&&s.missionDeck.length){
   const id=s.missionDeck.shift();
   if(!missionDef(id)||s.missions.includes(id)||s.missionClaims.some(x=>x.id===id)||s.missionDiscard.some(x=>x.id===id))continue;
   registerMission(s,id);revealed.push(id);
   s.log.push({event:'mision_revelada',round:s.round,id});
  }
  return revealed
 }
 // No se vuelve a barajar un guardado antiguo ni se recuperan descartes ya consumados.
 function migrateMissionDeck(s){
  if(!s.poolManaged||s.mode==='lab'||introMode(s)||Array.isArray(s.missionDeck)||s.phase==='finished')return false;
  const oldDeck=s.deck||[],used=new Set([...s.missions,...s.displaced,...s.missionDiscard.map(x=>x.id),...s.missionClaims.map(x=>x.id)]);
  s.missionDeck=Array.from(new Set(oldDeck.filter(id=>poolCategory(id)==='misiones'&&!used.has(id))));
  s.deck=oldDeck.filter(id=>poolCategory(id)!=='misiones');
  revealMissions(s);return true
 }
function setupPool(s,catalog,rng=Math.random,opening="seeded"){
 if(!["intro","seeded","delayed"].includes(opening))throw new Error("Modo de apertura desconocido");
 let all=poolCatalog(catalog);if(!all.length)return s;
 if(opening==='intro'&&[...introMissions,...introThreats].some(id=>!all.includes(id)))throw new Error('Faltan cartas del calendario introductorio');
 poolInit(s);s.poolManaged=true;s.pool=[];s.missions=[];s.missionEntries={};s.missionClaims=[];s.missionDiscard=[];s.threats=[];s.displaced=[];s.poolDiscard=[];s.poolUses={};s.poolPreparedRound=null;s.eraPackets={};s.portRound=null;s.portPrimas={};s.portFulfilled={};
 s.poolOpening=opening;delete s.missionDeck;
 if(opening==='intro'){
  s.deck=[];s.introMissionDeck=[...introMissions];s.introThreatDeck=[...introThreats];
  return s
 }
 if(s.mode!=='lab'||s.labNewPool){
  s.missionDeck=workerShuffle(all.filter(id=>poolCategory(id)==='misiones'),rng);
  all=all.filter(id=>poolCategory(id)!=='misiones');revealMissions(s)
 }
 for(let e=2;e<=4;e++)s.eraPackets[e]=all.filter(id=>cardEra(id)===e);
 let first=all.filter(id=>cardEra(id)===1);if(opening==="delayed"){s.deck=workerShuffle(first,rng);return s}let rest=workerShuffle(first.filter(id=>poolCategory(id)!=='puertos'),rng),ports=first.filter(id=>poolCategory(id)==='puertos');
 // Modo C: las nueve primeras cartas no pueden ser Puertos de Destino.
 let top=rest.splice(0,9);s.deck=[...top,...workerShuffle([...rest,...ports],rng)];return s
}
function migratePool(s,catalog){
 if(s.poolManaged||s.mode==='lab'||!poolCatalog(catalog).length)return false;
 poolInit(s);s.poolManaged=true;
 if(['source','road'].includes(s.phase)){setupPool(s,catalog,Math.random,s.poolOpening||'seeded');return true}
 const known=new Set([...s.deck,...s.pool,...s.missions,...s.threats,...s.displaced,...s.poolDiscard]);
 let all=poolCatalog(catalog);
 for(let e=2;e<=4;e++)s.eraPackets[e]=all.filter(id=>cardEra(id)===e&&e>s.era&&(![...s.pool,...s.missions,...s.threats,...s.displaced,...s.poolDiscard].includes(id)));
 s.deck=s.deck.filter(id=>cardEra(id)<=s.era);
 s.deck.push(...all.filter(id=>cardEra(id)<=s.era&&!known.has(id)));
 // No efecto retroactivo ni cambio en las anotaciones de una partida ya iniciada.
 s.poolPreparedRound=s.round;s.poolUses=Object.fromEntries(s.pool.map(id=>[poolCode(id),'anterior']));s.log.push({event:'migracion_pool',round:s.round,note:'Los efectos nuevos comienzan en la siguiente preparación; se conserva el progreso.'});s.history=[];missionInit(s);migrateMissionDeck(s);return true
}
function poolReady(s,c){return !!(s.poolManaged&&s.poolPreparedRound===s.round&&['opportunities','dice','preparation','threats'].includes(s.phase)&&s.pool.some(id=>poolCode(id)===c)&&!s.poolUses[c])}
function usePool(s,c,detail={}){if(!poolReady(s,c))return false;s.poolUses[c]='usado';s.log.push({event:'carta_efecto',round:s.round,card:c,...detail});return true}
function poolPrepare(s,rng=Math.random){
 if(!s.poolManaged||s.poolPreparedRound===s.round)return;
 s.poolPreparedRound=s.round;s.poolUses={};
 if(introMode(s)){
  const inserted=[];
  if(s.round>=2&&s.introMissionDeck.length){const id=s.introMissionDeck.shift();registerMission(s,id);inserted.push(id)}
  if(s.round>=4&&s.introThreatDeck.length){const id=s.introThreatDeck.shift();s.threats.push(id);if(s.threatManaged)registerThreat(s,id);inserted.push(id)}
  portPrepare(s);s.log.push({event:'pool_preparacion',round:s.round,cartas:inserted,pool:[],apertura:'intro'});return
 }
 if(s.poolOpening==="delayed"&&s.round<=2){portPrepare(s);s.log.push({event:"pool_preparacion",round:s.round,cartas:[],pool:[],apertura:"diferida"});return}
 if(s.eraPackets[s.era]?.length){s.deck=workerShuffle([...s.deck,...s.eraPackets[s.era]],rng);delete s.eraPackets[s.era]}
 let inserted=[],deferred=new Set(),newThreat=false;
 // Los Puertos siguen protegidos en R1/R2; las amenazas sobrantes vuelven al
 // fondo sin activar Irrupción y sin entrar de nuevo en el mismo recorrido.
 const protectPorts=s.mode!=='lab'&&s.poolOpening==='seeded'&&s.round<=2;
 while(s.pool.length<3&&s.deck.length){
  let index=s.deck.findIndex(id=>(!protectPorts||poolCategory(id)!=='puertos')&&!deferred.has(id));
  if(index<0)break;
  let id=s.deck.splice(index,1)[0],cat=poolCategory(id);
  if(cat==='misiones'){
   if(independentMissions(s)){if(!s.missions.includes(id)&&!s.missionDeck.includes(id)&&!s.missionDiscard.some(x=>x.id===id)&&!s.missionClaims.some(x=>x.id===id))s.missionDeck.push(id);revealMissions(s);continue}
   if(missionDef(id))registerMission(s,id);else {s.missions.push(id);if(s.missions.length>3)s.displaced.push(s.missions.shift())}
  }
  else if(cat==='amenazas'){
   if(limitedThreats(s)&&newThreat){s.deck.push(id);deferred.add(id);continue}
   s.threats.push(id);if(s.threatManaged)registerThreat(s,id);newThreat=true
  }else if(!emblemOwned(s,id)&&!historicalOwned(s,id))s.pool.push(id);
  inserted.push(id)
 }
 portPrepare(s);s.log.push({event:'pool_preparacion',round:s.round,cartas:inserted,pool:[...s.pool],...(deferred.size?{amenazasPospuestas:[...deferred]}:{})});
 if(poolReady(s,'AC04')){let gained=bonusGain(s,'AC04','alimento',2);usePool(s,'AC04',{gained})}
 if(poolReady(s,'AC05')){s.permits++;s.temporaryPermits++;usePool(s,'AC05');bonusNotice(s,'AC05','+1 Permiso de Obra temporal durante esta ronda')}
 if(poolReady(s,'AC06')){bonusGain(s,'AC06','sabiduria');usePool(s,'AC06')}
}
// Every opportunity in the common pool expires at the end of its round.
function discardCommonPool(s){let removed=s.pool.splice(0);s.poolDiscard.push(...removed);return removed}
function expirePool(s){
 if(!s.poolManaged)return;let removed=discardCommonPool(s);
 s.permits=Math.max(0,s.permits-s.temporaryPermits);s.temporaryPermits=0;s.cardDefense=0;s.saleReservation=null;
 s.log.push({event:'pool_cierre',round:s.round,retiradas:removed});
}
function spendPermit(s){s.permits--;if(s.temporaryPermits>0)s.temporaryPermits--;if(historicalReady(s,'P04')){historicalUsed(s,'P04');bonusNotice(s,'P04','Primera Urbanización sin material adicional que descontar')}historicalPermit(s)}
function workerPrice(s,id){let d=workerDef(id);return d?d[2]+Number(d[0].startsWith('J')&&poolReady(s,'E03')):Infinity}
function sellLimit(s){return poolReady(s,'E11')?2:3}
function eventWisdom(s,n){if(n>0&&poolReady(s,'EH02')){bonusGain(s,'EH02','sabiduria');usePool(s,'EH02')}}
function eventProduce(s,id){let k=M.node(id).type,c={alimento:'E04',piedra:'E06'}[k];if(c&&poolReady(s,c)){bonusGain(s,c,k);usePool(s,c,{source:id})}}
function poolAfterWall(s){for(let c of ['E10','EH03'])if(poolReady(s,c)){let n=0;if(s.wall.built+s.workerWallPending+s.wallRemaining<s.wall.enabled)n=directWall(s);usePool(s,c);bonusNotice(s,c,n?'+1 avance directo gratuito de Muralla':'Sin avance adicional (Muralla sin espacios libres)')}}
function roadPlace(t,x,y){t.roads.push([x,y]);for(let id of [x,y])if(!owned(t,id)){if(M.node(id).source){t.presence.push(id);t.access=t.access.filter(j=>j!==id)}else if(!t.access.includes(id))t.access.push(id)}}
function poolDiceOptions(s,c,i){if(!poolReady(s,c)||!commonAvailableDie(s,i)||Object.hasOwn(s.historicalOverrides||{},i)||!['E01','E12'].includes(c)||workerArrivalPending(s)||s.saleReservation===i)return [];return [-1,1].filter(d=>s.dice[i]+d>=1&&s.dice[i]+d<=6&&(c!=='E01'||s.actions[s.dice[i]+d-1]==='vender_enviar'))}
function poolEffect(s,c,d={}){
 if(s.historicalOrderPending||!poolReady(s,c)||s.hallazgoPending||s.phase!=='dice'||workerArrivalPending(s))return null;
 let t=init(copy(s));
 if(c==='E08'){if(!materials.includes(d.from)||!materials.includes(d.to)||d.from===d.to||s.stock[d.to]>=s.capacityBy[d.to]||!pay(t,[d.from,d.from]))return null;gain(t,d.to)}
 else if(['E01','E12'].includes(c)){if(!poolDiceOptions(s,c,d.i).includes(d.delta))return null;t.dice[d.i]+=d.delta;if(c==='E01')t.saleReservation=d.i}
 else return null;
 usePool(t,c,d);return remember(t,copy(s),'carta_activar',{card:c,...d})?t:null
}
function auxRoll(s,n,rng){let a=[];for(let i=0;i<n;i++){let v=s.labPool&&s.labAux?.length?s.labAux.shift():1+Math.floor(rng()*6);a.push(v)}s.history=[];s.log.push({event:'hallazgo_tirada',round:s.round,card:s.hallazgoPending?.code||s.lastHallazgo?.code,dice:a});return a}
function hallReward(s,result){s.lastHallazgo={...s.lastHallazgo,...result};s.log.push({event:'hallazgo_resultado',round:s.round,...s.lastHallazgo})}
function hallazgo(s,c,d={},rng=Math.random){
 if(s.historicalOrderPending||!poolReady(s,c)||s.hallazgoPending||s.phase!=='dice'||workerArrivalPending(s)||!/^H(?:E)?\d+$/.test(c)||!poolDef(c))return null;
 let t=init(copy(s)),old=copy(s),cost=({H01:['alimento'],H02:['piedra'],H03:['sal'],H04:['alimento','madera'],H10:['piedra'],H12:['alimento'],HE01:['alimento']}[c]||[]).slice();
 if(c==='H04'){let [x,y]=d.edge||[];if(!roads(s).some(e=>e.includes(x)&&e.includes(y)&&x!==y))return null;if(poolReady(s,'E05')){if(!materials.includes(d.extra))return null;cost.push(d.extra)}}
 if(c==='H09'&&(!Number.isInteger(d.slot)||d.slot<0||d.slot>=s.bodega.length))return null;
 if(!pay(t,cost))return null;usePool(t,c);t.lastHallazgo={code:c,dice:[],result:''};
 let random=false,amount=0,v=[],sum=0;const rollN=n=>{random=true;v=auxRoll(t,n,rng);t.lastHallazgo.dice=v;sum=v.reduce((a,b)=>a+b,0);return v};
 const wisdom=n=>{gain(t,'sabiduria',n);eventWisdom(t,n)};
 if(c==='H01'){gain(t,'piedra');hallReward(t,{result:'+1 Piedra'})}
 if(c==='H02'){wisdom(1);hallReward(t,{result:'+1 Sabiduría'})}
 if(c==='H03'){gain(t,'madera');gain(t,'alimento');hallReward(t,{result:'+1 Madera y +1 Alimento'})}
 if(c==='H04'){roadPlace(t,...d.edge);workerAfterRoad(t);emblemRoad(t,s);historicalRoad(t,s);if(poolReady(t,'E05'))usePool(t,'E05',{extra:d.extra});hallReward(t,{result:'Carretera construida'})}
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
 function settle(result){consolidateChronicle(t,s,'hallazgo_resultado',{code:c});t.hallazgoPending=null;hallReward(t,{dice:[...p.dice],result});return t}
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

// Misiones: las de Estado consultan la hoja actual; las de Logro solo hechos posteriores a la aparición.
const missionTable=[
 ['M01','Presencia en Sabta','Estado','Ten presencia en 4 territorios diferentes.',{track:'INF',pv:1},4],
 ['M02','Red de caminos','Estado','Ten 4 carreteras construidas.',{pv:2,material:1},4],
 ['M03','Ciudad en crecimiento','Estado','Ten 4 Edificios comunes diferentes construidos.',{permits:2,pv:1},4],
 ['M04','Capacidad productiva','Estado','Ten 2 fuentes con infraestructura productiva.',{track:'ECO',material:1},2],
 ['M05','Oficios de Sabta','Estado','Ten al menos 1 Taller y 3 Manufacturas diferentes en la Bodega.',{pv:3,ceitiles:2},3],
 ['M06','Defensas de la ciudad','Estado','Ten 2 Fortificaciones construidas.',{track:'DF',pv:1},2],
 ['M07','Centro de conocimiento','Estado','Ten CON ≥5 y al menos 1 fuente técnicamente mejorada.',{track:'CON',sabiduria:1},5],
 ['M08','Obras de la Muralla','Estado','Ten 12 avances de Muralla construidos.',{pv:3,piedra:1},12],
 ['M09','Vocación marítima','Estado','Ten al menos 1 Puerto y 2 Manufacturas en la Bodega.',{pv:2,ceitiles:2},2],
 ['M10','Gran producción','Logro','En una única acción PRODUCIR obtén 5 o más recursos.',{track:'ECO',pv:1},5],
 ['M11','Expansión territorial','Logro','En una misma ronda construye 2 carreteras.',{track:'INF',material:1},2],
 ['M12','Maestros artesanos','Logro','En una única acción MANUFACTURAR fabrica 3 productos.',{pv:2,ceitiles:2},3],
 ['M13','Mercaderes del Estrecho','Logro','En una única acción VENDER vende 3 tipos diferentes de Manufacturas.',{ceitiles:3,pv:1},3],
 ['M14','Destino ultramarino','Logro','Completa mediante ENVIAR un Puerto de Destino que exija 3 Manufacturas.',{pv:3,ceitiles:1},1],
 ['M15','Defensores de Sabta','Logro','Obtén resultado Contenida frente a una Hostil con AT ≥5.',{track:'DF',pv:1},1],
 ['M16','Golpe decisivo','Logro','Derrota mediante AT una Hostil con DF ≥5.',{track:'AT',pv:1},1],
 ['M17','Superar la adversidad','Logro','Resuelve individualmente una Crisis o una Calamidad.',{pv:2,sabiduria:1},1],
 ['M18','Jornada de grandes obras','Logro','En una misma ronda realiza CONSTRUIR al menos 2 veces.',{track:'CON',material:1},2],
 ['M19','Reforzar el frente de tierra','Estado','Ten al menos 15 avances de Muralla construidos y al menos 1 Fortificación.',{wall:5,piedra:1},15]
];
const missionCode=id=>String(id).split(':').at(-1);
function missionDef(id){let row=missionTable.find(x=>x[0]===missionCode(id));return row?{code:row[0],name:row[1],type:row[2],condition:row[3],reward:row[4],target:row[5]}:null}
function missionInit(s){
 s.missionEntries??={};s.missionClaims??=[];s.missionDiscard??=[];
 for(let id of s.missions||[])if(missionDef(id)&&!s.missionEntries[id]){
  // Existing saves: use the first documented appearance when available; never infer missing action data.
  let at=(s.log||[]).findIndex(e=>e.event==='pool_preparacion'&&e.cartas?.includes(id));
  s.missionEntries[id]={round:at>=0?s.log[at].round:s.round,logStart:at>=0?at+1:(s.log||[]).length};
 }
 return s
}
function registerMission(s,id){
 if(!missionDef(id)||s.missionClaims.some(x=>x.code===missionCode(id))||s.missions.includes(id))return;
 s.missions.push(id);s.missionEntries[id]={round:s.round,logStart:s.log.length};
 if(s.missions.length>3){let old=s.missions.shift();s.displaced.push(old);s.missionDiscard.push({id:old,round:s.round,reason:'desplazada'})}
}
function missionProgress(s,id){
 let d=missionDef(id);if(!d)return null;let n=0,extra=true,description='',entry=s.missionEntries?.[id],logs=(s.log||[]).slice(entry?.logStart??(s.log||[]).length);
 const max=fn=>Math.max(0,...logs.map(fn));
 const perRound=fn=>{let rounds={};for(let e of logs)if(fn(e))rounds[e.round]=(rounds[e.round]||0)+1;return Math.max(0,...Object.values(rounds))};
 switch(d.code){
 case 'M01':n=new Set(s.presence.map(i=>M.node(i)?.territory).filter(v=>v!=null)).size;break;
 case 'M02':n=s.roads.length;break;
 case 'M03':n=Object.keys(s.common).length;break;
 case 'M04':n=new Set(Object.values(s.infra)).size;break;
 case 'M05':n=new Set(s.bodega).size;extra=count(s,'taller')>=1;description='Taller: '+(extra?'sí':'no');break;
 case 'M06':n=fortificationCount(s);break;
 case 'M07':n=s.tracks.CON;extra=s.improved.length>=1;description='Fuente mejorada: '+(extra?'sí':'no');break;
 case 'M08':n=s.wall.built;break;
 case 'M09':n=s.bodega.length;extra=count(s,'puerto')>=1;description='Puerto: '+(extra?'sí':'no');break;
 case 'M10':n=max(e=>e.event==='produce'?e.produced||0:0);break;
 case 'M11':n=perRound(e=>e.event==='road'||e.event==='hallazgo_activar'&&e.card==='H04');break;
 case 'M12':n=max(e=>e.event==='manufacture'?e.data?.goods?.length||0:0);break;
 case 'M13':n=max(e=>e.event==='sell'?e.soldTypes?.length||0:0);break;
 // Port module will write this validated event. A free shipment is not a destination.
 case 'M14':n=Number(logs.some(e=>e.event==='destination_send'&&e.required===3));description='Requiere un Puerto de Destino de 3 manufacturas.';break;
 case 'M15':n=Number(logs.some(e=>e.event==='amenaza_resultado'&&e.mode==='defense'&&e.result==='contenida'&&e.foeBase>=5));break;
 case 'M16':n=Number(logs.some(e=>e.event==='amenaza_resultado'&&e.mode==='attack'&&e.result==='derrotada'&&e.foeBase>=5));break;
 case 'M17':n=Number(logs.some(e=>e.event==='amenaza_resultado'&&e.mode==='resolve'&&e.result==='resuelta'));break;
 case 'M18':n=perRound(e=>constructionKind(e.event));break;
 case 'M19':n=s.wall.built;extra=fortificationCount(s)>=1;description='Fortificación: '+(extra?'sí':'no');break;
 }
 return {id,...d,n,description,entryRound:entry?.round??s.round,complete:n>=d.target&&extra};
}
function missionReady(s,id){
 return !!(s.missions.includes(id)&&!s.missionClaims.some(x=>x.code===missionCode(id))&&['opportunities','dice','threats'].includes(s.phase)
 &&!s.historicalOrderPending&&!s.hallazgoPending&&!workerArrivalPending(s)&&!s.workerWallPending&&!s.threatPhase?.pending&&!entryThreats(s).length
 &&(s.phase!=='opportunities'||s.workerClosedRound===s.round)&&missionProgress(s,id)?.complete);
}
function missionRewardChoices(s,id){let r=missionDef(id)?.reward||{},n=r.track==='ECO'&&s.tracks.ECO<10?({2:1,7:2}[s.tracks.ECO+1]||0):0;return [{key:'materials',n:r.material||0,label:'Material de la misión'},{key:'trackMaterials',n,label:'Hito de Economía'}].filter(g=>g.n)}
function claimMission(s,id,data={}){
 if(!missionReady(s,id))return null;let r=missionDef(id).reward;
 for(let g of missionRewardChoices(s,id)){let a=data[g.key];if(!Array.isArray(a)||a.length!==g.n||new Set(a).size!==g.n||a.some(k=>!materials.includes(k)))return null}
 let t=init(copy(s)),before=copy(s);
 if(r.track&&t.tracks[r.track]<10&&!advance(t,r.track,data.trackMaterials||[]))return null;
 for(let k of ['ceitiles','sabiduria','piedra'])if(r[k])gain(t,k,r[k]);
 for(let k of (r.material?data.materials:[]))gain(t,k);
 if(r.permits)t.permits+=r.permits;if(r.wall)unlock(t);
 let record={id,code:missionCode(id),round:t.round,pv:r.pv||0,reward:'principal',choices:copy(data)};
 t.missionClaims.push(record);t.missions=t.missions.filter(x=>x!==id);t.missionDiscard.push({id,round:t.round,reason:'cumplida'});
 t.pvCronica+=record.pv;if(record.pv)t.cronica.push({code:record.code,round:t.round,pv:record.pv});historicalMission(t,missionDef(id));
 // La reposición pertenece a la misma transacción; Deshacer restaura ambas cartas.
 // Las de Logro recién reveladas no cuentan acciones previas ni la propia recompensa.
 if(!remember(t,before,'mision_cumplida',record))return null;
 revealMissions(t);return t
}

// Reglamento 2.1: amenazas, intervención única, ataques, defensa y persistencia.
const threatTable=[
 ['A01','Incursión de saqueadores','Hostil · Irrupción',1,3,3,1,'Brecha: 1 Daño. Crisis: 2 Daños y pierde 1 material.','1 material a elección y 1 PV'],
 ['A02','Naves corsarias en el Estrecho','Hostil · Asedio',2,4,4,1,'Brecha: 1 Daño. Crisis: 1 Daño y pierde 1 Manufactura si tiene.','2 Ceitiles y 1 PV'],
 ['A03','Hueste ante las Puertas del Campo','Hostil · Asedio',3,5,5,3,'Brecha: 1 Daño. Crisis: 2 Daños.','3 PV'],
 ['A04','Incursión por Benzú','Hostil · Asedio',2,4,3,1,'Brecha: 1 Daño. Crisis: 1 Daño y paga 1 material; si no puede, +1 Daño.','1 Madera y 1 PV'],
 ['A05','Ataque a las Canteras del Hacho','Hostil · Asedio',2,5,4,2,'Brecha: 1 Daño. Crisis: 2 Daños y pierde 1 Piedra si tiene.','1 Piedra y 2 PV'],
 ['A06','Cerco de Sabta','Hostil · Gran Asedio',3,6,6,4,'Brecha: 1 Daño y paga 1 Alimento si puede. Crisis: 3 Daños y paga 1 Alimento si puede.','4 PV y 1 Ceitil'],
 ['A07','Escasez de grano','Crisis',2,null,null,1,'Si permanece, entrega 1 Alimento o recibe 1 Daño.','1 material a elección y 1 PV'],
 ['A08','Bloqueo de las rutas marítimas','Crisis',2,null,null,3,'Mientras permanezca, ENVIAR a Puerto de Destino concede −1 PV (mín. 0).','3 PV y 1 Ceitil'],
 ['A09','Motín en el Zoco','Crisis · Irrupción',1,null,null,1,'Si no se resuelve, pierde 2 Ceitiles.','1 Permiso de Obra y 1 PV'],
 ['A10','Incendio en los almacenes','Calamidad · Irrupción',1,null,null,1,'Si no se resuelve, recibe 1 Daño y pierde 1 material a elección.','2 materiales diferentes y 1 PV'],
 ['A11','Temporal del Estrecho','Calamidad · Irrupción',1,null,null,2,'Si no se resuelve y hay Manufacturas en Bodega, recibe 1 Daño.','2 PV'],
 ['A12','Epidemia en la Medina','Calamidad',3,null,null,3,'Mientras permanezca, recibe 1 Daño por fase.','3 PV y 1 Sabiduría'],
 ['A13','Deterioro de las defensas','Calamidad',2,null,null,1,'Mientras permanezca, recibe 1 Daño por fase.','Habilita 5 Muralla y 1 PV']
];
const threatCode=id=>String(id).split(':').at(-1);
function threatDef(id){let a=threatTable.find(x=>x[0]===threatCode(id));return a?{code:a[0],name:a[1],type:a[2],duration:a[3],at:a[4],df:a[5],pv:a[6],effect:a[7],reward:a[8],hostile:a[4]!==null,irruption:a[2].includes('Irrupción')}:null}
function threatInit(s){s.threatManaged??=false;s.threatStatus??={};s.threatDiscard??=[];s.threatTrophies??=[];s.threatResolved??=[];s.threatPhase??=null;s.threatHistory??=[];s.bonuses??={};return s}
function registerThreat(s,id){let d=threatDef(id);if(d&&!s.threatStatus[id])s.threatStatus[id]={duration:d.duration,pressure:0,harass:0,appearedRound:s.round,entryResolved:false};return s.threatStatus[id]}
function enableThreats(s){
 threatInit(s);if(s.threatManaged)return false;s.threatManaged=true;s.history=[];
 for(let id of s.threats){let v=registerThreat(s,id);if(v)v.entryResolved=true} s.log.push({event:'amenazas_habilitadas',round:s.round,note:'Las amenazas existentes conservan su carta y comienzan con la duración impresa; sin efectos retroactivos.'});return true
}
function threatView(s,id){let d=threatDef(id),v=s.threatStatus?.[id];if(!d)return null;return {...d,id,duration:v?.duration??d.duration,pressure:v?.pressure||0,harass:v?.harass||0,atEffective:d.hostile?d.at+(v?.harass||0):null,dfEffective:d.hostile?Math.max(0,d.df-(v?.pressure||0)):null}}
function threatActive(s,id){return s.threatManaged&&s.threats.includes(id)&&!!threatDef(id)}
function destinationPenalty(s){return s.threatManaged&&s.threats.some(id=>threatCode(id)==='A08')?1:0}
// Irrupción: efecto inmediato al entrar; nunca consume la intervención de fin de ronda.
function entryThreats(s){
 return s.threatManaged?s.threats.filter(id=>threatDef(id)?.irruption&&s.threatStatus[id]?.appearedRound===s.round&&!s.threatStatus[id]?.entryResolved):[]
}
function beginThreatEntry(s){
 if(!['preparation','opportunities'].includes(s.phase)||!entryThreats(s).length)return null;
 let t=init(copy(s));t.threatPhase={round:t.round,kind:'entry',resumePhase:t.phase,ids:entryThreats(t),stage:'survivors',attacked:[],processed:[],pending:null,intervention:null,results:[]};t.phase='threats';t.history=[];t.log.push({event:'irrupcion_inicio',round:t.round,ids:t.threatPhase.ids});return t
}
function beginThreatPhase(s){if(s.historicalOrderPending)return null;
 if(!s.threatManaged||s.phase!=='dice'||s.hallazgoPending||workerArrivalPending(s)||s.workerWallPending>0||!s.threats.some(id=>threatDef(id)))return null;
 let t=init(copy(s));t.phase='threats';t.history=[];t.threatPhase={round:t.round,kind:'end',stage:'intervention',attacked:[],processed:[],pending:null,intervention:null,results:[]};for(let id of t.threats)registerThreat(t,id);t.log.push({event:'amenazas_inicio',round:t.round,ids:[...t.threats]});return t
}
const threatSession=s=>s.phase==='threats'&&s.threatPhase?.round===s.round;
function threatIntervene(s,id){return threatSession(s)&&s.threatPhase.stage==='intervention'&&!s.threatPhase.pending&&threatActive(s,id)}
function threatCurrent(s){if(!threatSession(s)||s.threatPhase.stage!=='survivors'||s.threatPhase.pending)return null;let p=s.threatPhase;return s.threats.find(id=>threatDef(id)&&!p.processed.includes(id)&&(p.kind==='entry'?p.ids.includes(id):!(threatDef(id).irruption&&s.threatStatus[id]?.appearedRound===s.round&&s.threatStatus[id]?.entryResolved)))||null}
function threatPass(s){if(!threatSession(s)||s.threatPhase.stage!=='intervention'||s.threatPhase.pending)return null;let t=init(copy(s));t.threatPhase.intervention='pasar';t.threatPhase.stage='survivors';t.log.push({event:'amenaza_intervencion_renunciada',round:t.round});return t}
function threatModifiers(s,mode){
 let offense=mode==='attack',k=offense?'AT':'DF',level=s.tracks[k],automatic=[{name:k+' real',value:level}],optional=[];
 if(level>=7)automatic.push({name:offense?'Veteranía':'Baluarte',value:1});
 let bonus=offense?'impetu':'guardia';if(s.bonuses?.[bonus])automatic.push({name:offense?'Ímpetu':'Guardia',value:1});
 let aid=offense?'AC01':'AC02';if(poolReady(s,aid))automatic.push({name:aid,value:2});
 if(!offense&&s.cardDefense)automatic.push({name:'H12',value:s.cardDefense});if(!offense&&historicalReady(s,'P12'))automatic.push({name:'P12',value:2});
 if(offense&&level>=9&&!usedEra(s,'AT9'))optional.push({code:'AT9',name:'Asalto decisivo · +2 AT (1/Era)',value:2});
 for(let c of ['J09','ES10','PE10'])if(workerReady(s,c))optional.push({code:c,name:workerDef(c)[1]+' · +1 '+k,value:1});
 return {level,die:level>=3,automatic,optional,total:automatic.reduce((n,x)=>n+x.value,0)}
}
function combatRoll(t,rng){return t.labThreat&&t.labThreatDice?.length?t.labThreatDice.shift():1+Math.floor(rng()*6)}
function threatRoll(s,id,mode,selected=[],rng=Math.random){
 let a=threatView(s,id),offense=mode==='attack';if(!a?.hostile||!threatSession(s)||s.threatPhase.pending||!(offense?threatIntervene(s,id):mode==='defense'&&threatCurrent(s)===id))return null;
 if(offense&&s.stock.alimento<historicalAttackCost(s))return null;
 let mod=threatModifiers(s,mode);if(!Array.isArray(selected)||new Set(selected).size!==selected.length||selected.some(c=>!mod.optional.some(x=>x.code===c)))return null;
 let t=init(copy(s)),p=t.threatPhase;
 if(offense){if(historicalReady(t,'P13')){historicalUsed(t,'P13');bonusNotice(t,'P13','Primer ataque gratuito: ahorras 1 Alimento')}else if(!pay(t,['alimento']))return null;p.intervention=id;p.attacked.push(id)}else if(historicalReady(t,'P12'))historicalUsed(t,'P12');
 let bonus=offense?'impetu':'guardia';if(t.bonuses[bonus])t.bonuses[bonus]=0;
 let aid=offense?'AC01':'AC02';if(poolReady(t,aid))usePool(t,aid,{threat:id,mode});
 let opt=mod.optional.filter(x=>selected.includes(x.code));for(let x of opt){if(x.code==='AT9')useEra(t,'AT9');else if(!useWorker(t,x.code,{threat:id,mode}))return null}
 for(let x of mod.automatic.filter(x=>!['AT real','DF real'].includes(x.name)))bonusNotice(t,x.name,'+'+x.value+' '+(offense?'Ataque':'Defensa')+' en esta tirada');
 let playerDie=mod.die?combatRoll(t,rng):null,foeDie=combatRoll(t,rng),playerTotal=mod.total+opt.reduce((n,x)=>n+x.value,0)+(playerDie||0),foeBase=offense?a.dfEffective:a.atEffective,foeTotal=foeBase+foeDie;
 let result,diff=offense?playerTotal-foeTotal:foeTotal-playerTotal;
 if(offense){result=diff>0?'derrotada':diff===0||mod.level>=5&&diff===-1?'presion':'fallo';t.threatStatus[id].harass=0}
 else result=diff<=0?'contenida':diff<=(mod.level>=5?3:2)?'brecha':'crisis';
 p.pending={id,mode,result,diff,playerDie,foeDie,playerTotal,foeTotal,foeBase,modifiers:[...mod.automatic,...opt],stage:'result'};t.history=[];
 t.log.push({event:'amenaza_tirada',round:t.round,...copy(p.pending)});return t
}
function threatResolveOptions(s,id){
 let c=threatCode(id),o=[],add=(label,cost=[])=>o.push({label,cost,enabled:canPay(s,cost)});
 if(c==='A07')add('Entregar 2 Alimentos',['alimento','alimento']);
 if(c==='A08'){let enabled=new Set(s.bodega).size>=2;o.push({label:'Entregar 2 Manufacturas diferentes',cost:[],goods:true,enabled})}
 if(c==='A09'){if(s.tracks.INF>=4)add('Entregar 1 Ceitil · INF ≥4',['ceitiles']);add('Entregar 3 Ceitiles',['ceitiles','ceitiles','ceitiles'])}
 if(c==='A10'){add('Entregar 1 Piedra y 1 Alimento',['piedra','alimento']);if(s.common.cisterna)for(let k of materials)add('Cisterna · entregar 1 '+k,[k])}
 if(c==='A11'){add('Entregar 1 Madera y 1 Sal',['madera','sal']);if(count(s,'puerto')){add('Puerto · entregar 1 Madera',['madera']);add('Puerto · entregar 1 Sal',['sal'])}}
 if(c==='A12'){if(count(s,'cultura')||s.common.maristan)add((count(s,'cultura')?'Cultura':'Maristán')+' · entregar 1 Sabiduría',['sabiduria']);add('Entregar 3 Sabidurías',['sabiduria','sabiduria','sabiduria'])}
 if(c==='A13'){add('Entregar 2 Piedras',['piedra','piedra']);if(fortificationCount(s)>=2)add('2 Fortificaciones · entregar 1 Piedra',['piedra'])}
 return o
}
function validSlots(s,slots,n,different=false){return Array.isArray(slots)&&slots.length===n&&new Set(slots).size===n&&slots.every(i=>Number.isInteger(i)&&i>=0&&i<s.bodega.length)&&(!different||new Set(slots.map(i=>s.bodega[i])).size===n)}
function resolveThreat(s,id,option,slots=[]){
 if(!threatIntervene(s,id)||threatDef(id).hostile)return null;let o=threatResolveOptions(s,id)[option];if(!o?.enabled||o.goods&&!validSlots(s,slots,2,true))return null;
 let t=init(copy(s)),p=t.threatPhase;if(!pay(t,o.cost))return null;if(o.goods)t.bodega=t.bodega.filter((_,i)=>!slots.includes(i));p.intervention=id;p.pending={id,mode:'resolve',result:'resuelta',cost:o.cost,goods:o.goods?slots.map(i=>s.bodega[i]):[]};t.log.push({event:'amenaza_resolver',round:t.round,id,cost:o.cost,goods:p.pending.goods});return t
}
function threatHazard(s,id){
 if(!threatSession(s)||threatCurrent(s)!==id||threatDef(id)?.hostile)return null;
 let t=init(copy(s));t.threatPhase.pending={id,mode:'hazard',result:'efecto'};return t
}
function threatRewards(s,p=s.threatPhase?.pending){
 if(!p||!['derrotada','resuelta'].includes(p.result))return [];
 let c=threatCode(p.id),r=[];if(['A01','A07'].includes(c))r.push({label:'Recompensa · 1 material',n:1});
 if(c==='A10')r.push({label:'Recompensa · 2 materiales diferentes',n:2});
 if(p.mode==='attack'&&s.tracks.AT>=4)r.push({label:'Botín (AT4) · 1 material',n:1});return r
}
function threatConsequences(s,p=s.threatPhase?.pending,convert=false){
 if(!p||!['defense','hazard'].includes(p.mode))return null;
 let code=threatCode(p.id),autoConvert=p.mode==='defense'&&p.result==='brecha'&&emblemReady(s,'EM03'),r=convert||autoConvert?'contenida':p.result,damage=0,material=false,product=false,loss=[];
 if(p.mode==='defense'){
  if(r==='brecha'){damage=1;if(code==='A06'&&s.stock.alimento>0)loss.push('alimento')}
  if(r==='crisis'){
   damage=({A01:2,A02:1,A03:2,A04:1,A05:2,A06:3})[code]||0;
   if(['A01','A04'].includes(code)){material=materials.some(k=>s.stock[k]>0);if(code==='A04'&&!material)damage++}
   if(code==='A02')product=s.bodega.length>0;
   if(code==='A05'&&s.stock.piedra>0)loss.push('piedra');
   if(code==='A06'&&s.stock.alimento>0)loss.push('alimento')
  }
 }else{
  if(code==='A07'){if(s.stock.alimento>0)loss.push('alimento');else damage=1}
  if(code==='A09')loss.push(...Array(Math.min(2,s.stock.ceitiles)).fill('ceitiles'));
  if(code==='A10'){damage=1;material=materials.some(k=>s.stock[k]>0)}
  if(code==='A11'&&s.bodega.length)damage=1;
  if(['A12','A13'].includes(code))damage=1
 }
 let dfReduction=Number(damage>0&&s.tracks.DF>=8),adjusted=Math.max(0,damage-dfReduction),historicalReduction=Number(adjusted>0&&historicalReady(s,'P20'));adjusted-=historicalReduction;let reduce=[];
 if(adjusted&&s.tracks.DF>=4&&!usedEra(s,'DF4'))reduce.push({code:'DF4',name:'Resistencia · −1 Daño (1/Era)'});
 if(adjusted&&s.common.maristan&&!usedEra(s,'maristan'))reduce.push({code:'maristan',name:'Maristán · −1 Daño (1/Era)'});
 return {damage,adjusted,dfReduction,historicalReduction,material,product,loss,reduce,autoConvert,canConvert:!autoConvert&&p.mode==='defense'&&p.result==='brecha'&&s.tracks.DF>=9&&!usedEra(s,'DF9')}
}
function finishThreatOutcome(s,d={}){
 if(!threatSession(s)||!s.threatPhase.pending)return null;
 let t=init(copy(s)),p=t.threatPhase,q=p.pending,id=q.id,code=threatCode(id),def=threatDef(id),report={...q};
 if(['attack','resolve'].includes(q.mode)){
  if(['derrotada','resuelta'].includes(q.result)){
   let groups=threatRewards(s),choices=d.rewards||[];if(choices.length!==groups.length||choices.some((a,i)=>!Array.isArray(a)||a.length!==groups[i].n||new Set(a).size!==a.length||a.some(k=>!materials.includes(k))))return null;
   let fixed=({A02:['ceitiles','ceitiles'],A04:['madera'],A05:['piedra'],A06:['ceitiles'],A08:['ceitiles'],A12:['sabiduria']}[code]||[]);for(let k of fixed)gain(t,k);
   for(let [i,a] of choices.entries())for(let k of a){if(q.mode==='attack'&&t.tracks.AT>=4&&i===choices.length-1)bonusGain(t,'AT · nivel 4 (Botín)',k);else gain(t,k)}
   if(code==='A09')t.permits++;if(code==='A13')unlock(t);
   if(q.mode==='attack'&&t.tracks.AT>=8)bonusGain(t,'Ataque 8 · recompensa adicional','ceitiles');
   t.pvCronica+=def.pv;t.cronica.push({code,round:t.round,pv:def.pv});
   t.threats=t.threats.filter(x=>x!==id);delete t.threatStatus[id];
   if(q.mode==='attack')t.threatTrophies.push(id);else {t.threatResolved.push(id);t.threatDiscard.push(id);if(t.damage&&emblemEraUse(t,'EM02',{repair:1})){t.damage--;bonusNotice(t,'EM02','−1 Daño por resolución individual')}}
   report={...report,pv:def.pv,rewards:choices}
  }else if(q.result==='presion'){t.threatStatus[id].pressure++;report.pressure=t.threatStatus[id].pressure}
  p.stage='survivors'
 }else{
  let original=threatConsequences(s);if(d.convert&&!original.canConvert)return null;let k=threatConsequences(s,q,!!d.convert);if(k.autoConvert){emblemEraUse(t,'EM03',{converted:'contenida'});report.result='contenida';report.emblem='EM03';bonusNotice(t,'EM03','Brecha convertida en Contenida')}else if(d.convert){useEra(t,'DF9');report.result='contenida'}
  let reduce=d.reduce||[];if(!Array.isArray(reduce)||new Set(reduce).size!==reduce.length||reduce.length>k.adjusted||reduce.some(c=>!k.reduce.some(x=>x.code===c)))return null;
  if(k.material&&(!materials.includes(d.material)||s.stock[d.material]<1))return null;if(k.product&&!validSlots(s,[d.product],1))return null;
  for(let c of reduce)useEra(t,c);
  if(k.dfReduction)bonusNotice(t,'DF · nivel 8','−1 Daño de la amenaza');if(k.historicalReduction){historicalUsed(t,'P20');bonusNotice(t,'P20','−1 Daño de la amenaza')}let damage=Math.max(0,k.adjusted-reduce.length);t.damage=Math.min(15,t.damage+damage);
  let loss=[...k.loss,...(k.material?[d.material]:[])];if(!pay(t,loss))return null;if(k.product)t.bodega.splice(d.product,1);
  report={...report,damage,damageRaw:k.damage,loss,product:k.product?s.bodega[d.product]:null,reductions:reduce};p.processed.push(id)
 }
 consolidateChronicle(t,s,'amenaza_resultado',{code});p.pending=null;p.results.push(report);t.threatHistory.push({round:t.round,phase:p.kind,...report});t.log.push({event:'amenaza_resultado',round:t.round,...report});return t
}
function finishThreatPhase(s){
 if(!threatSession(s)||s.threatPhase.stage!=='survivors'||s.threatPhase.pending||threatCurrent(s))return null;
 let t=init(copy(s)),p=t.threatPhase,ended=[];
 if(p.kind==='entry'){
  for(let id of p.ids)if(t.threatStatus[id])t.threatStatus[id].entryResolved=true;
  t.phase=p.resumePhase;p.stage='done';t.log.push({event:'irrupcion_fin',round:t.round,ids:p.ids});return t
 }
 for(let id of t.threats.slice()){let d=threatDef(id),v=t.threatStatus[id];if(!d||!v)continue;
  if(d.hostile&&!p.attacked.includes(id))v.harass=1;
  v.duration--;
  if(v.duration<=0){t.threats=t.threats.filter(x=>x!==id);delete t.threatStatus[id];t.threatDiscard.push(id);ended.push(id)}
 }
 p.stage='done';p.expired=ended;t.log.push({event:'amenazas_persistencia',round:t.round,remaining:copy(t.threatStatus),expired:ended});return t
}

// Objetivos personales, independientes de los Personajes Pxx y del Mazo Común.
// Las cartas J1 son la copia del jugador en solitario; los otros tres juegos se
// mantienen en el catálogo, nunca mezclados en este mazo de 12.
const objectiveTable=[
 {code:'J1_P01',name:'Influencia',condition:'Nivel alcanzado en INF',scale:'1–3: 1 PV · 4–6: 2 PV · 7–9: 3 PV · 10: 4 PV',good:0},
 {code:'J1_P02',name:'Economía',condition:'Nivel alcanzado en ECO',scale:'1–3: 1 PV · 4–6: 2 PV · 7–9: 3 PV · 10: 4 PV',good:4},
 {code:'J1_P03',name:'Conocimiento',condition:'Nivel alcanzado en CON',scale:'1–3: 1 PV · 4–6: 2 PV · 7–9: 3 PV · 10: 4 PV',good:5},
 {code:'J1_P04',name:'Ataque',condition:'Nivel alcanzado en AT',scale:'1–3: 1 PV · 4–6: 2 PV · 7–9: 3 PV · 10: 4 PV',good:3},
 {code:'J1_P05',name:'Defensa',condition:'Nivel alcanzado en DF',scale:'1–3: 1 PV · 4–6: 2 PV · 7–9: 3 PV · 10: 4 PV',good:1},
 {code:'J1_P06',name:'Edificios',condition:'Edificios comunes y emblemáticos propios',scale:'1–2: 1 PV · 3–4: 2 PV · 5 o más: 4 PV',good:2},
 {code:'J1_P07',name:'Carreteras',condition:'Tramos trazados (incluido inicial)',scale:'1–4: 1 PV · 5–8: 2 PV · 9 o más: 3 PV',resources:{madera:1,piedra:1}},
 {code:'J1_P08',name:'Puertos',condition:'Puertos construidos',scale:'1: 1 PV · 2: 2 PV · 3: 4 PV',resources:{ceitiles:2}},
 {code:'J1_P09',name:'Infraestructuras',condition:'Productivas en nodos vacíos',scale:'1: 1 PV · 2: 2 PV · 3+: 4 PV',resources:{piedra:1,sabiduria:1}},
 {code:'J1_P10',name:'Muralla',condition:'Casillas de Muralla construidas',scale:'1–5: 1 PV · 6–10: 2 PV · 11–15: 3 PV · 16+: 4 PV',resources:{sabiduria:1,sal:1}},
 {code:'J1_P11',name:'Envíos',condition:'Envíos libres, a Puertos y con Prima',scale:'1–3: 1 PV · 4–6: 2 PV · 7+: 4 PV',resources:{sal:1,alimento:1}},
 {code:'J1_P12',name:'Almacenes',condition:'Ampliaciones de almacén',scale:'1: 1 PV · 2: 2 PV · 3+: 4 PV',resources:{alimento:1,madera:1}}
].map(d=>({...d,id:'objetivos:'+d.code}));
const objectiveDef=id=>objectiveTable.find(d=>d.id===id||d.code===id);
const objectiveRound=r=>[1,4,7,10].includes(r);
function objectiveInit(s){
 s.objectiveManaged??=false;s.objectiveDeck??=[];s.objectiveOffer??=[];s.objectiveKept??=[];s.objectiveDiscarded??=[];s.objectiveDeals??=[];s.objectiveResume??=null;s.objectiveStartEra??=null;
 return s
}
function objectiveReveal(s,resume){
 if(!s.objectiveManaged||!objectiveRound(s.round)||s.era<s.objectiveStartEra||s.objectiveDeals.some(x=>x.era===s.era)||s.objectiveOffer.length||s.objectiveDeck.length<2)return false;
 if(resume!=='source'&&resume!=='preparation')return false;
 s.objectiveOffer=s.objectiveDeck.splice(0,2);s.objectiveResume=resume;s.phase='objectives';s.history=[];
 s.log.push({event:'objetivos_reparto',round:s.round,era:s.era,ids:[...s.objectiveOffer]});return true
}
// Activación explícita: la partida normal nueva empieza con la oferta; los
// laboratorios de versiones anteriores permanecen reproducibles y no se cambian.
function enableObjectives(s,rng=Math.random,order=null){
 objectiveInit(s);if(s.objectiveManaged)return false;
 if(order!==null&&(!Array.isArray(order)||order.length!==12||new Set(order).size!==12||order.some(id=>!objectiveTable.some(d=>d.id===id))||s.mode!=='lab'))return false;
 s.objectiveManaged=true;
 s.objectiveDeck=order!==null?[...order]:workerShuffle(objectiveTable.map(d=>d.id),rng);
 // En partidas anteriores iniciadas no se conceden cartas ni recursos de Eras ya
 // comenzadas; solo habrá reparto en Eras posteriores. Una partida en fuente
 // inicial todavía no ha tomado su primera decisión.
 const pristine=s.round===1&&s.phase==='source'&&s.source==null;
 s.objectiveStartEra=pristine?1:Math.min(5,s.era+1);s.history=s.history||[];
 // Los snapshots de deshacer de partidas migradas conservan su existencia y el
 // nuevo mazo; no permiten modificar el reparto por restaurar un snapshot antiguo.
 if(!pristine){for(const snapshot of s.history)Object.assign(snapshot,{objectiveManaged:true,objectiveDeck:[...s.objectiveDeck],objectiveOffer:[],objectiveKept:[],objectiveDiscarded:[],objectiveDeals:[],objectiveResume:null,objectiveStartEra:s.objectiveStartEra})}
 s.log.push({event:'objetivos_mazo',round:s.round,era:s.era,desdeEra:s.objectiveStartEra});
 if(pristine)objectiveReveal(s,'source');return true
}
function objectiveReward(s,id){
 const d=objectiveDef(id);if(!d)return [];
 if(d.good!==undefined)return [{kind:'good',good:d.good,wanted:1,gained:s.bodega.length<4?1:0}];
 return Object.entries(d.resources).map(([key,wanted])=>({kind:'resource',key,wanted,gained:Math.min(wanted,materials.includes(key)?Math.max(0,s.capacityBy[key]-s.stock[key]):wanted)}))
}
function objectiveRewardText(reward,actual=false){
 return reward.map(r=>{let name=r.kind==='good'?goods[r.good][0]:resourceName(r.key);return actual?(r.gained?'+'+r.gained+' '+name:'Sin '+name)+(r.gained<r.wanted?' (capacidad agotada)':''):r.wanted+' '+name}).join(' · ')
}
function objectiveChoose(s,id){
 if(!s.objectiveManaged||s.phase!=='objectives'||s.objectiveOffer.length!==2||!s.objectiveOffer.includes(id)||s.objectiveDeals.some(d=>d.era===s.era)||!['source','preparation'].includes(s.objectiveResume))return null;
 let t=init(copy(s)),discard=t.objectiveOffer.find(x=>x!==id);if(!objectiveDef(id)||!objectiveDef(discard))return null;
 let reward=objectiveReward(t,discard);for(let r of reward){if(r.kind==='good'){if(r.gained)t.bodega.push(r.good)}else gain(t,r.key,r.wanted)}
 let entry={round:t.round,era:t.era,id},lost={round:t.round,era:t.era,id:discard,reward:copy(reward)};
 t.objectiveKept.push(entry);t.objectiveDiscarded.push(lost);t.objectiveDeals.push({round:t.round,era:t.era,kept:id,discarded:discard});
 t.log.push({event:'objetivos_eleccion',round:t.round,era:t.era,conservada:id,descartada:discard,reward:copy(reward)});
 bonusNotice(t,'Objetivo descartado · '+objectiveDef(discard).name,objectiveRewardText(reward,true));
 // La elección queda definitivamente fijada. No se puede recuperar una carta
 // descartada ni volver a barajar usando Deshacer.
 t.objectiveOffer=[];t.phase=t.objectiveResume;t.objectiveResume=null;t.history=[];
 if(t.phase==='preparation')poolPrepare(t);return t
}

// Recuento final: cálculo puro a partir de los registros ya validados.
// No cobra recompensas nuevas, no consume dados y no vuelve a anotar Crónica.
const wallPVTable=[0,0,0,0,0,0,0,0,0,0,1,1,1,2,2,2,3,3,3,4,4,4,5,5,6,6,7,7,8,9,10,11,12,13,14,15];
const damagePVTable=[0,0,0,1,1,2,2,4,4,6,6,9,9,12,12,15];
function boundedIndex(n,max){return Math.max(0,Math.min(max,Math.floor(Number(n)||0)))}
const wallScore=n=>wallPVTable[boundedIndex(n,35)];
const damagePenalty=n=>damagePVTable[boundedIndex(n,15)];
function urbanTypes(s){
 const kinds=new Set(Object.values(s.buildings||{}).filter(x=>['edificio','taller','puerto','fortificacion','cultura'].includes(x)));
 // Las dos fortificaciones emblemáticas comparten registro y efectos ordinales.
 if(fortificationCount(s)>0)kinds.add('fortificacion');
 return ['edificio','taller','puerto','fortificacion','cultura'].filter(k=>kinds.has(k))
}
// Cada anotación de envío cuenta una sola vez: libre, a Puerto o con Prima.
// La Prima es un envío distinto; no añade un segundo envío al mismo registro.
function actualShipment(r){return !!r&&(r.code==='LIBRE'||/^PD[0-9]{2}$/.test(r.code))}
function objectiveMeasure(s,id){
 const d=objectiveDef(id);if(!d)return null;
 const n=Number(d.code.slice(-2));
 if(n<=5){let k=['INF','ECO','CON','AT','DF'][n-1];return {value:s.tracks[k]||0,unit:'nivel '+k}}
 if(n===6)return {value:historicalBuildings(s),unit:'edificios comunes y emblemáticos'};
 if(n===7)return {value:(s.roads||[]).length,unit:'tramos de carretera'};
 if(n===8)return {value:count(s,'puerto'),unit:'puertos'};
 if(n===9)return {value:Object.keys(s.infra||{}).length,unit:'infraestructuras productivas'};
 if(n===10)return {value:s.wall.built,unit:'avances de Muralla'};
 if(n===11)return {value:(s.envios||[]).filter(actualShipment).length,unit:'envíos (libres, a Puertos y con Prima)'};
 if(n===12)return {value:materials.reduce((sum,k)=>sum+Math.max(0,Math.min(2,Math.floor(((s.capacityBy?.[k]||5)-5)/2))),0),unit:'ampliaciones de almacén'};
 return null
}
function objectiveScore(s,id){
 const d=objectiveDef(id),m=objectiveMeasure(s,id);if(!d||!m)return null;
 const n=Number(d.code.slice(-2)),v=Math.max(0,m.value);let pv=0;
 if(n<=5)pv=v>=10?4:v>=7?3:v>=4?2:v>=1?1:0;
 else if(n===6)pv=v>=5?4:v>=3?2:v>=1?1:0;
 else if(n===7)pv=v>=9?3:v>=5?2:v>=1?1:0;
 else if([8,9,12].includes(n))pv=v>=3?4:v===2?2:v===1?1:0;
 else if(n===10)pv=v>=16?4:v>=11?3:v>=6?2:v>=1?1:0;
 else if(n===11)pv=v>=7?4:v>=4?2:v>=1?1:0;
 return {id:d.id,name:d.name,value:v,unit:m.unit,pv}
}
function calculateFinalScore(s){
 // Solo los hitos reales de nivel 10; los modificadores efectivos no puntúan.
 const makeTrack=(key,value,pv,unit)=>({key,value,unit,level:s.tracks[key]||0,pv:s.tracks[key]>=10?pv:0});
 const pres=territories(s),coins=s.stock.ceitiles||0,tech=(s.improved||[]).length,cult=count(s,'cultura'),trophies=(s.threatTrophies||[]).length,fort=fortificationCount(s);
 const tracks=[
 makeTrack('INF',pres,pres,'territorios con presencia'),
 makeTrack('ECO',coins,Math.floor(coins/2),'Ceitiles conservados'),
 {...makeTrack('CON',tech,tech+2*cult,'fuentes mejoradas'),cultures:cult},
 makeTrack('AT',trophies,2*trophies,'Hostiles derrotadas mediante AT'),
 makeTrack('DF',fort,2*fort,'Fortificaciones construidas')
 ];
 const seen=new Set(),objectives=[];
 for(const rec of s.objectiveKept||[]){if(seen.has(rec.id))continue;let r=objectiveScore(s,rec.id);if(!r)continue;seen.add(rec.id);objectives.push({...r,era:rec.era})}
 const emblem=emblemOwned(s,'EM09')?{code:'EM09',name:'Casa de los Dragones',types:urbanTypes(s),pv:urbanTypes(s).length}:null;
 // Los acumuladores históricos son la autoridad para los registros anteriores,
 // también cuando la hoja física tenga más entradas que sus casillas impresas.
 const sums={tracks:tracks.reduce((a,t)=>a+t.pv,0),muralla:wallScore(s.wall.built),envios:s.pvEnvios||0,cronica:s.pvCronica||0,cartas:objectives.reduce((a,t)=>a+t.pv,0),edificios:s.pvEdificios||0,dano:damagePenalty(s.damage)?-damagePenalty(s.damage):0};
 const total=Object.values(sums).reduce((a,v)=>a+v,0);
 return {...sums,total,details:{tracks,wallBuilt:s.wall.built,damage:s.damage,objectives,emblem,ports:count(s,'puerto'),fortifications:fort,shipments:(s.envios||[]).map(r=>({...r})),chronicle:(s.cronica||[]).map(r=>({...r}))}}
}

function init(s){migratePortScores(s);migrateEmblemOverflowLedger(s);let previousVersion=s.appVersion;s.appVersion='0.5.7';s.poolOpening??='seeded';s.round??=1;s.era=eraOf(s.round);s.swapUsedRound??=null;s.roundSummary??=null;s.common??={};s.eraUses??={};s.wallUsed??=[];s.wallBonuses??={reroll:0,opposite:0,adjust:0};s.wallEarned??={reroll:0,opposite:0,adjust:0};s.lastAction??=null;s.wallRemaining??=0;if(s.wallEntryPaidRound===undefined)s.wallEntryPaidRound=wallEntryPaid(s)?s.round:null;threatInit(poolInit(workerInit(s)));missionInit(s);migrateMissionDeck(s);portInit(s);emblemInit(s);historicalInit(s);objectiveInit(s);if(previousVersion==='0.5.4'){migrateHistoricalChronicle(s);if(s.labHistorical)normalizeLabAccess(s)}if(s.phase==='finished'){recordP22Final(s);recordEM09Final(s);s.finalScore=calculateFinalScore(s)}else s.finalScore=null;if(s.poolManaged&&['closing','finished'].includes(s.phase)&&s.pool.length){let removed=discardCommonPool(s);s.log.push({event:'pool_cierre_correccion',round:s.round,retiradas:removed})}return s}
const usedEra=(s,k)=>s.eraUses?.[k]===s.era;
const useEra=(s,k)=>{s.eraUses[k]=s.era};
function commonNodes(s){return M.nodes.filter(n=>accessible(s,n.id)&&(n.type==='edificio'||n.type==='vacio'&&s.tracks.INF>=4&&s.permits>0)).map(n=>n.id)}
function commonAvailable(s,id){let c=common.find(c=>c[0]===id);return !!c&&!s.common?.[id]&&commonNodes(s).some(node=>workerCanPay(s,'common',{id:node,building:id}))}
function prepare(...args){const s=M.prepare(...args);Object.assign(s,{version:'0.2',roads:[],used:[],infra:{},improved:[],buildings:{},workshopImproved:false,bodega:[],sold:[],permits:0,damage:0,pvEdificios:0,pvEnvios:0,envios:[],wallOpened:false,capacityBy:Object.fromEntries(materials.map(k=>[k,5])),ledger:{},bonuses:{},});for(let [k,v] of Object.entries(s.stock))s.ledger[k]={gained:v,spent:0};init(s);if(args[2]?.some(c=>c.categoria==='trabajadores')&&s.workerDeck.length===0&&s.workers.length<2){s.workerDeck=workerShuffle(args[2].filter(c=>c.categoria==='trabajadores'&&!s.workers.includes(c.id)).map(c=>c.id),Math.random);refillWorkers(s)}return s}
function gain(s,k,n=1){let limit=materials.includes(k)?s.capacityBy[k]:Infinity;let actual=Math.max(0,Math.min(n,limit-s.stock[k]));if(s._captureOverflow&&materials.includes(k)&&actual<n)s._captureOverflow.push(k);s.stock[k]+=actual;s.ledger[k].gained+=actual;return actual}
function pay(s,ks){let counts={};for(let k of ks)counts[k]=(counts[k]||0)+1;if(Object.keys(counts).some(k=>!(k in s.stock)||s.stock[k]<counts[k]))return false;for(let [k,n] of Object.entries(counts)){s.stock[k]-=n;s.ledger[k].spent+=n;if(n>0&&s.emblemOverflow===k)s.emblemOverflow=null}return true}
function remember(s,old,ev,detail){consolidateChronicle(s,old,ev,detail);delete old.history;s.history.push(old);s.log.push({event:ev,round:s.round,...detail});return true}
function source(s,id){let old=copy(s);if(!M.chooseSource(s,id))return false;s.history.pop();s.log.pop();let k=M.node(id).type;if(s.objectiveManaged&&materials.includes(k))s.stock[k]=Math.max(old.stock[k],Math.min(s.capacityBy[k],s.stock[k]));s.ledger[k].gained+=s.stock[k]-old.stock[k];return remember(s,old,'fuente_inicial',{node:id})}
function road(s,id){let old=copy(s);if(!M.chooseRoad(s,id))return false;s.history.pop();s.log.pop();s.roads.push(s.road);poolPrepare(s);return remember(s,old,'carretera_inicial',{to:id})}
const eraOf=r=>Math.min(4,Math.max(1,Math.ceil(r/3)));
const eraNames=['Fundación','Consolidación','Prosperidad','Tensión'];
const isCycle=s=>s.mode!=='lab'||s.labCycle===true;
function roll(s,rng=Math.random){
 if(entryThreats(s).length||pendingPorts(s).length||s.workerWallPending>0||historicalNeedsChoice(s)||s.phase!=='opportunities'||s.round<1||s.round>12||(Array.isArray(s.dice)&&s.dice.length>0))return false;
 // Se conserva el iniciador validado en la primera tirada normal.
 // El ciclo posterior no depende de la implementación de preparación inicial de motor.js.
 if(s.round===1&&!s.labCycle){
  if(!M.roll(s,rng))return false;
  s.log.at(-1).event='tirada_prueba_acciones'
 }else{
  s.dice=s.labHistorical?[...s.labHistoricalDice]:s.labEmblem?[...s.labEmblemDice]:s.labMission?[...s.labMissionDice]:s.labPortDice?[...s.labPortDice]:(s.labWorkers||s.labPool||s.labThreat||s.labPort)?[1,2,3,4,5,6]:s.labCycle?[1,1,1,4,5,6]:Array.from({length:6},()=>1+Math.floor(rng()*6));
  s.phase='dice';s.log.push({event:'tirada_prueba_acciones',round:s.round,era:s.era,dice:[...s.dice]})
 }
 closeHiringInPlace(s,rng);s.historicalClosedRound=s.round;rollHistorical(s,rng);for(let w of s.hiredWorkers||[]){w.diceUsed=[];if(w.hiredRound!==s.round)w.arrivalPending=false}s.wallEntryPaidRound=null;s.used=[];s.wallUsed=[];s.wallRemaining=0;s.history=[];s.lastAction=null;s.lastActionDice=[];s.lastProduced=[];s.lastSoldTypes=[];
 return true
}
function canSwap(s){return !historicalNeedsChoice(s)&&!entryThreats(s).length&&!pendingPorts(s).length&&!s.workerWallPending&&isCycle(s)&&s.phase==='opportunities'&&s.round>=2&&s.round<=12&&s.swapUsedRound!==s.round&&(!Array.isArray(s.dice)||s.dice.length===0)}
function swapTiles(s,key,i,j){
 if(!canSwap(s)||!['actions','resources'].includes(key)||!Number.isInteger(i)||!Number.isInteger(j)||i<0||j<0||i>5||j>5||i===j||!Array.isArray(s[key])||s[key].length!==6||s[key][i]===s[key][j])return null;
 const t=init(copy(s));closeHiringInPlace(t);t.historicalClosedRound=t.round;const old=copy(t),before=[t[key][i],t[key][j]];
 [t[key][i],t[key][j]]=[t[key][j],t[key][i]];t.swapUsedRound=t.round;
 return remember(t,old,'intercambio_losetas',{category:key,positions:[i+1,j+1],before,after:[t[key][i],t[key][j]]})?t:null
}
function closeRound(s,protectProduct=null){
 if(s.historicalOrderPending||s.hallazgoPending||workerArrivalPending(s)||s.workerWallPending>0||!isCycle(s)||!(s.phase==='dice'&&(!s.threatManaged||!s.threats.some(id=>threatDef(id)))||s.phase==='threats'&&s.threatPhase?.stage==='done')||s.round<1||s.round>12||!Array.isArray(s.dice)||s.dice.length!==6)return null;
 const t=init(copy(s)),before=[...t.prices],sold=[...new Set(t.sold)];if(protectProduct!==null&&(!workerReady(t,'PE06')||!sold.includes(protectProduct)))return null;if(protectProduct!==null)useWorker(t,'PE06',{product:protectProduct});const after=before.map((p,i)=>i===protectProduct?p:Math.min(4,Math.max(1,p+(sold.includes(i)?-1:1))));
 const summary={round:t.round,era:t.era,dice:[...t.dice],unused:6-t.used.filter(i=>i<6).length,historicalDice:copy(t.historicalDice),sold,pricesBefore:before,pricesAfter:after,wallAdvancesLost:t.wallRemaining,wallEntryPaid:wallEntryPaid(t),protectedProduct:protectProduct,threats:copy(t.threatHistory.filter(r=>r.round===t.round))};
 t.prices=after;t.sold=[];t.roundSummary=summary;t.phase='closing';t.dice=null;t.historicalDice=[];t.historicalOverrides={};t.history=[];t.wallRemaining=0;t.lastAction=null;t.lastActionDice=[];t.lastProduced=[];t.lastSoldTypes=[];
 expireEmblemOverflow(t);expireWorkers(t);expirePool(t);t.log.push({event:'cierre_ronda',...summary,note:'Trabajadores y pool común descartados; fase de amenazas resuelta; misiones en su zona.'});
 return t
}
function prepareNextRound(s){
 if(!isCycle(s)||s.phase!=='closing'||s.round>=12||!s.roundSummary||s.roundSummary.round!==s.round)return null;
 const t=init(copy(s)),previousEra=t.era;
 t.round++;t.era=eraOf(t.round);t.threatPhase=null;t.workerWallPending=0;t.phase='preparation';t.dice=null;t.used=[];t.wallUsed=[];t.wallRemaining=0;t.wallEntryPaidRound=null;t.swapUsedRound=null;t.history=[];t.lastAction=null;t.lastActionDice=[];t.lastProduced=[];t.lastSoldTypes=[];
 // eraUses conserva las marcas históricas; usedEra compara con la Era vigente.
 if(t.era!==previousEra)t.log.push({event:'cambio_era',round:t.round,from:previousEra,to:t.era,note:introMode(t)?'Nueva Era; continúa el calendario fijo de misiones y amenazas.':'Efectos comunes y trabajadores 1/Era disponibles de nuevo. Paquete de nueva Era incorporado.'});
 t.log.push({event:'preparacion_ronda',round:t.round,era:t.era});if(t.era!==previousEra&&objectiveReveal(t,'preparation'))return t;poolPrepare(t);return t
}
function openOpportunities(s){
 if(!isCycle(s)||s.phase!=='preparation'||entryThreats(s).length)return null;
 const t=init(copy(s));t.phase='opportunities';t.history=[];t.log.push({event:'oportunidades',round:t.round,era:t.era,note:introMode(t)?'Calendario introductorio; intercambio opcional disponible.':'Contratación de trabajadores; intercambio opcional disponible; pool visible.'});return t
}
function finishCycle(s){
 if(!isCycle(s)||s.phase!=='closing'||s.round!==12||s.roundSummary?.round!==12)return null;
 const t=init(copy(s));t.phase='finished';recordP22Final(t);recordEM09Final(t);t.finalScore=calculateFinalScore(t);t.history=[];t.log.push({event:'fin_ciclo_prueba',round:12,era:4,note:'Sin ronda 13; puntuación final completa.',total:t.finalScore.total});return t
}
function undo(s){if(!s.history.length)return null;return init({...copy(s.history.at(-1)),history:s.history.slice(0,-1)})}
const available=(s,i)=>s.phase==='dice'&&!s.historicalOrderPending&&Number.isInteger(i)&&i>=0&&!s.used.includes(i)&&(i<6||!!specialDie(s,i)&&s.actions[dieValue(s,i)-1]===specialDie(s,i).action);
const action=(s,i)=>available(s,i)?historicalAction(s,i):null;
const resource=(s,i)=>commonAvailableDie(s,i)?s.resources[s.dice[i]-1]:undefined;
const owned=(s,id)=>s.presence.includes(id);
const roadAccess=(s,id)=>!!M.node(id)&&!owned(s,id)&&s.roads.some(e=>e.includes(id)&&e.some(j=>j!==id&&owned(s,j))&&M.edges.some(([a,b])=>e.includes(a)&&e.includes(b)));
const accessible=(s,id)=>s.access.includes(id)&&!owned(s,id)&&(s.mode==='lab'&&!s.labHistorical||roadAccess(s,id));
function normalizeLabAccess(s){s.access=s.access.filter(id=>roadAccess(s,id))}

const built=(s,a,b)=>s.roads.some(e=>e.includes(a)&&e.includes(b));
function roads(s){return M.edges.filter(([a,b])=>!built(s,a,b)&&(owned(s,a)||owned(s,b)))}
function infraSources(s,id){let n=M.node(id);if(!n||n.type!=='vacio'||!accessible(s,id))return [];return M.nodes.filter(f=>f.source&&owned(s,f.id)&&labels[f.type]&&!Object.values(s.infra).includes(f.id)&&(f.type==='piedra'?M.adjacent(id,f.id):f.territory===n.territory)).map(f=>f.id)}
const count=(s,t)=>Object.values(s.buildings).filter(x=>x===t).length;
const manufactureCapacity=s=>s.workshopImproved?3:count(s,'taller')?2:1;
function canPay(s,ks){const tmp=copy(s);return pay(tmp,ks)}
function production(s,id){return 1+Number(Object.values(s.infra).includes(id))+Number(s.improved.includes(id))}
function canImprove(s,id){let n=M.node(id);return !!n?.source&&owned(s,id)&&!s.improved.includes(id)&&s.tracks.CON>=(n.type==='sabiduria'?8:4)&&workerCanPay(s,'improve',{id})}
function canBuild(s,id,t){let n=M.node(id);if(!n||!accessible(s,id)||!costs[t]||(t==='fortificacion'?fortificationCount(s):count(s,t))>=3||!workerCanPay(s,'build',{id,type:t})||t==='cultura'&&s.tracks.CON<6)return false;return n.type===t||n.type==='vacio'&&s.tracks.INF>=8&&s.permits>0}
function unlock(s){s.wall.enabled=Math.min(35,s.wall.enabled+5)}
function advance(s,k,choices=[]){if(s.tracks[k]>=10)return false;let level=++s.tracks[k],b=rewardSnapshot(s);if(['INF','ECO','CON'].includes(k)&&level===3)unlock(s);if(k==='INF'){if([2,5,7,9].includes(level))s.permits++;if(level===6)advance(s,'DF')}if(k==='ECO'){if(level===2||level===7){let n=level===2?1:2;if(choices.length!==n||new Set(choices).size!==n||choices.some(x=>!materials.includes(x)))return false;choices.forEach(x=>gain(s,x))}if([4,9].includes(level))gain(s,'ceitiles',2);if(level===5)gain(s,'piedra')}if(k==='CON'&&[2,5,9].includes(level))gain(s,'sabiduria');if(k==='AT'&&level===2)s.bonuses.impetu=1;if(k==='DF'&&level===2)s.bonuses.guardia=1;if(k==='INF'&&level===6)b.bonuses.guardia=s.bonuses.guardia;let effect=rewardDelta(s,b);if(effect)bonusNotice(s,k+' · nivel '+level,effect);return true}
function transact(s,indices,kind,data={}){if(s.hallazgoPending||workerArrivalPending(s)||!Array.isArray(indices)||!indices.length||new Set(indices).size!==indices.length||!indices.every(i=>available(s,i)))return null;let t=init(copy(s)),i=indices[0],a=action(s,i);const one=indices.length===1;if(indices.some(j=>j>=6)&&(!one||!({P11:['destination_send','free_send'],P16:['produce'],P17:['common','build','storage','workshop','improve','emblem']}[specialDie(s,i)?.code]||[]).includes(kind)))return null;if(s.saleReservation!=null&&indices.includes(s.saleReservation)&&!['sell','free_send','destination_send'].includes(kind))return null;
if(kind==='sacrifice'){let r=resource(s,i);if(!one||!r||s.stock[r]>=s.capacityBy[r])return null;gain(t,r)}
else if(kind==='wisdom'){if(indices.length!==2||indices.some(j=>resource(s,j)!==null)||s.dice[indices[0]]===s.dice[indices[1]])return null;gain(t,'sabiduria')}
else if(!one)return null;
else if(kind==='produce'){let ids=data.ids||[];if(a!=='producir'||!ids.length||ids.length>workerProductionLimit(s)||new Set(ids).size!==ids.length||!ids.every(id=>owned(s,id)&&M.node(id)?.source))return null;if(ids.length>(s.tracks.ECO>=8?3:2)){if(!ids.some(id=>M.node(id).type==='piedra')||!useWorker(t,'PE01'))return null;bonusNotice(t,'PE01','+1 fuente de producción (Canteras)')}t._captureOverflow=[];produceMaterials(t,ids);let over=t._captureOverflow;delete t._captureOverflow;if(data.overflow!=null){let k=data.overflow;if(!over.includes(k)||!emblemEraUse(t,'EM05',{material:k}))return null;t.stock[k]++;t.ledger[k].gained++;t.emblemOverflow=k}t.lastProduced=[...ids]}
else if(kind==='road'){let [x,y]=data.edge||[];if(a!=='expandir'||!roads(s).some(e=>e.includes(x)&&e.includes(y)&&x!==y)||!payWorkerAction(t,s,'road',data))return null;if(freeRoad(s)){useEra(t,'carpinteria');bonusNotice(t,'carpinteria','Carretera gratuita: sin coste de Madera ni Piedra')}workerAfterRoad(t);roadPlace(t,x,y);emblemRoad(t,s);historicalRoad(t,s)}
else if(kind==='infra'){let {id,source,cost}=data;if(a!=='expandir'||!infraSources(s,id).includes(source)||!payWorkerAction(t,s,'infra',data))return null;t.infra[id]=source;t.presence.push(id);t.access=t.access.filter(j=>j!==id);historicalPresence(t)}
else if(kind==='wall'){if(a!=='expandir'||s.wallOpened||s.wall.enabled===35)return null;t.wallOpened=true;unlock(t)}
else if(kind==='improve'){let id=data.id;if(a!=='construir'||!canImprove(s,id)||!payWorkerAction(t,s,'improve',data))return null;t.improved.push(id);if(t.tracks.CON>=7)bonusGain(t,'CON · nivel 7',M.node(id).type);historicalImprovement(t)}
else if(kind==='common'){let c=common.find(c=>c[0]===data.building);if(a!=='construir'||!c||!commonAvailable(s,c[0])||!commonNodes(s).includes(data.id)||!payWorkerAction(t,s,'common',data))return null;if(c[0]==='alhondiga'){let ks=data.choices||[];if(ks.length!==2||new Set(ks).size!==2||!ks.every(k=>materials.includes(k)))return null;ks.forEach(k=>bonusGain(t,c[0],k))}if(c[0]==='escribano'){t.permits++;bonusNotice(t,c[0],'+1 Permiso de Obra')}if(M.node(data.id).type==='vacio')spendPermit(t);t.common[c[0]]=data.id;t.buildings[data.id]='edificio';t.presence.push(data.id);t.access=t.access.filter(j=>j!==data.id)}
else if(kind==='emblem'){if(!emblemCanBuild(s,data.id,i)||!payWorkerAction(t,s,kind,data)||!emblemArrival(t,data.id,data))return null}
else if(kind==='build'){let {id,type}=data;if(a!=='construir'||!canBuild(s,id,type)||!payWorkerAction(t,s,'build',data))return null;if(M.node(id).type==='vacio')spendPermit(t);t.buildings[id]=type;t.presence.push(id);t.access=t.access.filter(j=>j!==id);let n=count(t,type);if(type==='puerto'){if(n===2){t.pvEdificios+=2;bonusNotice(t,'Puerto · segunda construcción','+2 PV de Edificios')}if(n===3){let b=rewardSnapshot(t);t.pvEdificios+=3;advance(t,'AT');bonusNotice(t,'Puerto · tercera construcción','+3 PV de Edificios'+(t.tracks.AT>b.tracks.AT?' · +1 AT':' · AT al máximo'))}}if(type==='fortificacion')applyFortification(t,'Fortificación común');if(type==='cultura'){bonusGain(t,'Edificio cultural','sabiduria',2);eventWisdom(t,2)}}
else if(kind==='workshop'){if(a!=='construir'||s.buildings[data.id]!=='taller'||s.workshopImproved||!payWorkerAction(t,s,'workshop',data))return null;t.workshopImproved=true;t.workshopNode=data.id}
else if(kind==='storage'){let {material,choices}=data;let cap=s.capacityBy[material];if(a!=='construir'||s.tracks.ECO<6||!materials.includes(material)||cap>=9||!Array.isArray(choices)||choices.length!==(cap===5?1:2)||new Set(choices).size!==choices.length||!choices.every(x=>materials.includes(x))||!payWorkerAction(t,s,'storage',data))return null;t.capacityBy[material]+=2}
else if(kind==='advance'){let k=data.track;if(a!=='avanzar'||!trackCost[k]||!payWorkerAction(t,s,'advance',data)||!advance(t,k,data.choices||[]))return null;if(k==='CON'){let n=t.ledger.sabiduria.spent-s.ledger.sabiduria.spent;if(poolReady(t,'E09')){if(n){let got=gain(t,'sabiduria',n);bonusNotice(t,'E09','+'+got+' Sabiduría recuperada'+(emblemUses(t,'EM10')?' · EM10 conserva sus usos':''))}else bonusNotice(t,'E09','No había Sabiduría pagada que recuperar');usePool(t,'E09',{recovered:n})}else if(n>0&&emblemUses(t,'EM10')){bonusGain(t,'EM10','sabiduria');emblemMarkerUse(t,'EM10',{refund:1})}}}
else if(kind==='manufacture'){let ids=data.goods||[];if(a!=='manufacturar'||!ids.length||ids.length>manufactureLimitFor(s,ids)||s.bodega.length+ids.length>4||!ids.every(j=>Number.isInteger(j)&&goods[j])||!payWorkerAction(t,s,'manufacture',data))return null;let base=manufactureCapacity(s)+Number(workerReady(s,'J05'))+Number(!!emblemOwned(s,'EM01')&&ids.includes(0));if(ids.length>base){if(!useWorker(t,'ES05',{capacity:1}))return null;bonusNotice(t,'ES05','+1 capacidad de fabricación utilizada')}if(workerReady(t,'J05')){useWorker(t,'J05');bonusNotice(t,'J05',manufactureCapacity(s)<3?'+1 capacidad de fabricación disponible en esta acción':'Capacidad de fabricación ya en el máximo ordinario')}if(emblemOwned(t,'EM01')&&ids.includes(0)&&ids.length>Math.min(3,manufactureCapacity(s)+Number(workerReady(s,'J05'))+Number(workerReady(s,'ES05'))))bonusNotice(t,'EM01','+1 capacidad de fabricación utilizada al incluir Salazones');t.bodega.push(...ids)}
else if(kind==='destination_send'){
 let id=data.id,slots=data.slots,opts=data.workers??[],d=portDef(id),allowed=portWorkerOptions(s,id);
 if(!portCanSend(s,id,i)||!portMatches(s,id,slots)||!Array.isArray(opts)||new Set(opts).size!==opts.length||!opts.every(code=>allowed.some(w=>w[0]===code)))return null;
 let score=portScore(s,id,opts);
 for(let {code,pv} of score.bonuses)if(!useWorker(t,code,{port:d[0],pv}))return null;
 recordPort(t,id,slots,'envio',score.total,score);
 data={...data,workers:score.bonuses.map(w=>w.code)};
 if(poolReady(t,'E01'))usePool(t,'E01');t.saleReservation=null;
}
else if(kind==='sell'||kind==='free_send'){let ids=data.slots||[];if(a!=='vender_enviar'||!ids.length||ids.length>(kind==='sell'?sellLimit(s):1)||new Set(ids).size!==ids.length||!ids.every(j=>Number.isInteger(j)&&j>=0&&j<s.bodega.length)||kind==='free_send'&&!count(s,'puerto'))return null;let products=ids.map(j=>s.bodega[j]);if(s.saleReservation!=null&&i!==s.saleReservation)return null;if(poolReady(t,'E01'))usePool(t,'E01');t.saleReservation=null;t.bodega=t.bodega.filter((_,j)=>!ids.includes(j));if(kind==='sell'){let exempt=data.workerExempt??null;if(exempt!==null&&(!workerReady(s,'J06')||!products.includes(exempt)))return null;if(workerReady(t,'J06'))useWorker(t,'J06',{product:exempt});for(let j of products){gain(t,'ceitiles',s.prices[j]);if(j!==exempt&&!t.sold.includes(j))t.sold.push(j)}if(new Set(products).size>=2&&poolReady(t,'E02')){bonusGain(t,'E02','ceitiles');usePool(t,'E02')}if(new Set(products).size>=2&&workerReady(t,'ES07')){bonusGain(t,'ES07','ceitiles',3);useWorker(t,'ES07')}}else{t.pvEnvios+=2;t.envios.push({code:'LIBRE',pv:2,round:t.round})}}
else return null;
if(constructionKind(kind)){if(baseCost(s,kind,data)?.includes('piedra'))for(let c of ['E07','AC03',...(fortificationConstruction(kind,data)?['EH01']:[])])if(poolReady(t,c)){usePool(t,c);bonusNotice(t,c,'Sin Piedra adicional que descontar del coste')}workerAfterConstruction(t,kind,data);historicalConstruction(t,kind,data)}t.wallRemaining=0;t.used.push(...indices);t.lastAction=kind;t.lastActionDice=[...indices];if(kind==='sell')t.lastSoldTypes=[...new Set((data.slots||[]).map(j=>s.bodega[j]))];return remember(t,copy(s),kind,{dice:indices.map(j=>j+1),data,...(kind==='produce'?{produced:[...materials,'sabiduria'].reduce((n,k)=>n+Math.max(0,t.ledger[k].gained-s.ledger[k].gained),0)}:kind==='sell'?{soldTypes:[...t.lastSoldTypes]}:kind==='destination_send'?{required:portDef(data.id)[3].length,pv:t.portFulfilled[data.id].pv}:{})})?t:null}
function refillLab(s){if(s?.mode!=='lab'||s.labCycle||s.phase!=='dice'||!Array.isArray(s.dice)||s.dice.length!==6)return null;let t=copy(s);t.historicalOverrides={};for(let w of t.hiredWorkers||[])w.diceUsed=[];t.used=[];t.wallUsed=[];t.wallRemaining=0;t.wallEntryPaidRound=null;t.lastAction=null;t.history=[];t.labBatch=(s.labBatch||1)+1;t.log.push({event:'laboratorio_reposicion_dados',round:t.round,lote:t.labBatch,dice:[...t.dice],note:'Reposición de prueba: nueva oportunidad de entrada en Muralla; no es cierre de ronda.'});return t}
function freeRoad(s){return !!s.common?.carpinteria&&!usedEra(s,'carpinteria')}
function produceOne(s,id){let k=M.node(id).type,n=production(s,id),extra=k==='sal'&&!!s.common.garum&&!usedEra(s,'garum');if(extra)useEra(s,'garum');let actual=gain(s,k,n+Number(extra));if(extra)bonusNotice(s,'garum',actual>n?'+1 Sal en la primera producción de la Era':'Sin Sal adicional (almacén lleno)');if(k==='sabiduria')eventWisdom(s,n)}
function effect(s,k,d={}){if(s.historicalOrderPending||s.hallazgoPending||(d.i!=null&&s.saleReservation===d.i)||s.phase!=='dice'||!s.common?.[k]||usedEra(s,k))return null;let t=init(copy(s));if(k==='alhondiga'){if(!materials.includes(d.from)||!materials.includes(d.to)||d.from===d.to||t.stock[d.to]>=t.capacityBy[d.to]||!pay(t,[d.from]))return null;gain(t,d.to)}else if(k==='cisterna'){if(t.lastAction!=='produce'||!t.lastProduced?.includes(d.id))return null;produceOne(t,d.id)}else if(k==='mercaderes'){if(t.lastAction!=='sell'||(t.lastSoldTypes?.length||0)<2)return null;gain(t,'ceitiles',t.lastSoldTypes.length)}else if(k==='banos'){if(!t.lastAction||!commonAvailableDie(t,d.i)||Object.hasOwn(t.historicalOverrides||{},d.i)||![1,-1].includes(d.delta)||t.dice[d.i]+d.delta<1||t.dice[d.i]+d.delta>6)return null;t.dice[d.i]+=d.delta}else return null;useEra(t,k);return remember(t,copy(s),'edificio_efecto',{building:k,...d})?t:null}
function comboValue(vals){let v=[...vals].sort((a,b)=>a-b);return v.length===2&&v[0]===v[1]?1:v.length===3&&v[0]===v[2]?3:v.length===3&&v[1]===v[0]+1&&v[2]===v[1]+1?2:0}
function wallCombo(s,ids){if(s.hallazgoPending||workerArrivalPending(s)||s.phase!=='dice'||s.used.length||!Array.isArray(ids)||new Set(ids).size!==ids.length||!ids.every(i=>commonAvailableDie(s,i)&&i!==s.saleReservation&&!(s.wallUsed||[]).includes(i)))return null;let n=comboValue(ids.map(i=>s.dice[i]));if(!n)return null;let t=init(copy(s));t.wallUsed.push(...ids);let before=t.wallRemaining;t.wallRemaining=Math.min(t.wall.enabled-t.wall.built-t.workerWallPending,t.wallRemaining+n);if(t.wallRemaining>before&&emblemUses(t,'EM06')&&t.wall.built+t.workerWallPending+t.wallRemaining<t.wall.enabled&&directWall(t)){emblemMarkerUse(t,'EM06',{wall:1});bonusNotice(t,'EM06','+1 avance directo gratuito de Muralla · '+emblemUses(t,'EM06')+' usos restantes')}return remember(t,copy(s),'muralla_combinacion',{dice:ids,advances:n})?t:null}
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
 if((t.wall.built+1)%5===0){if(!Object.hasOwn(t.wallBonuses,bonus)||t.wallEarned[bonus]>=4)return null;t.wallBonuses[bonus]++;t.wallEarned[bonus]++;bonusNotice(t,'Muralla · espacio '+(t.wall.built+1),'+1 bono: '+({reroll:'Repetir tirada',opposite:'Cara opuesta',adjust:'+1 / −1'}[bonus]))}
 let entryFee=wallEntryPaid(t)?0:1;
 if(entryFee){if(!pay(t,['ceitiles']))return null;t.wallEntryPaidRound=t.round}
 t.wall.built++;t.wallRemaining--;workerAfterWall(t);poolAfterWall(t);
 return remember(t,copy(s),'muralla_construir',{bonus:bonus||null,entryFee})?t:null
}
function wallModify(s,k,i,delta,rng=Math.random){if(s.hallazgoPending||s.saleReservation===i||workerArrivalPending(s)||!commonAvailableDie(s,i)||Object.hasOwn(s.historicalOverrides||{},i)||!(s.wallBonuses?.[k]>0))return null;let t=init(copy(s)),v=t.dice[i];if(k==='opposite')v=7-v;else if(k==='adjust'&&[1,-1].includes(delta))v+=delta;else if(k==='reroll'){v=1+Math.floor(rng()*6)}else return null;if(v<1||v>6)return null;t.dice[i]=v;t.wallBonuses[k]--;if(k==='reroll'){t.history=[];t.log.push({event:'muralla_bono',round:t.round,kind:k,die:i,from:s.dice[i],to:v});return t}return remember(t,copy(s),'muralla_bono',{kind:k,die:i,from:s.dice[i],to:v})?t:null}
const api={independentMissions,revealMissions,migrateMissionDeck,introMode,introMissions,introThreats,wallScore,damagePenalty,actualShipment,objectiveMeasure,objectiveScore,calculateFinalScore,urbanTypes,objectiveTable,objectiveDef,objectiveRound,enableObjectives,objectiveReward,objectiveRewardText,objectiveChoose,bonusNotice,historicalTable,historicalDef,historicalOwned,historicalReady,historicalEligible,historicalBuildings,historicalCanRecruit,historicalNeedsChoice,historicalClose,historicalRecruit,historicalEffect,historicalFinishOrder,historicalArrivalOptions,historicalFinalPV,historicalAttackCost,specialDie,dieValue,commonAvailableDie,emblemTable,emblemDef,emblemOwned,emblemReady,emblemUses,emblemCanBuild,fortificationCount,historicalLimit,emblemFinalPV,productionOverflow,manufactureLimitFor,portTable,portDef,pendingPorts,portMatches,portCargoOptions,portCanPrima,portCanSend,portWorkerOptions,portScore,portPass,portClaim,missionTable,missionDef,missionCode,missionProgress,missionReady,missionRewardChoices,claimMission,threatTable,threatDef,threatView,enableThreats,registerThreat,destinationPenalty,entryThreats,beginThreatEntry,beginThreatPhase,threatSession,threatIntervene,threatCurrent,threatPass,threatModifiers,threatRoll,threatResolveOptions,resolveThreat,threatHazard,threatRewards,threatConsequences,finishThreatOutcome,finishThreatPhase,poolTable,poolCode,poolDef,cardEra,poolReady,poolPrepare,setupPool,migratePool,poolEffect,poolDiceOptions,hallazgo,hallazgoStep,workerPrice,sellLimit,workerArrivalPending,workerTable,workerDef,workerCode,workerDeferred,workerOf,workerReady,workerCanHire,hireWorker,finishHiring,workerProductionLimit,workerManufactureLimit,paymentVariants,workerCanPay,workerEffect,workerWallCanBuild,workerWallBuild,baseCost,init,eraOf,eraNames,isCycle,canSwap,swapTiles,closeRound,prepareNextRound,openOpportunities,finishCycle,common,commonNodes,commonAvailable,freeRoad,effect,comboValue,wallCombo,wallBuild,wallEntryPaid,wallCanBuild,wallModify,refillLab,prepare,chooseSource:source,chooseRoad:road,roll,undo,available,action,resource,roads,accessible,infraSources,production,canImprove,canBuild,canPay,count,manufactureCapacity,transact,materials,goods,labels,costs,trackCost};if(typeof module==='object')module.exports=api;else root.ACC=api;
})(globalThis);
