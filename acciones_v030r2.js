/* V0.2: motor transaccional de acciones base; sin cierre ni oportunidades. */
(function(root){
const M=typeof module==='object'?require('./motor.js'):root.SFRW;
const materials=['alimento','madera','sal','piedra'];
const goods=[['Salazones','peces',['alimento','sal']],['Cerámica vidriada','jarra',['madera','piedra']],['Paños teñidos','tela_magenta',['sal','sabiduria']],['Cuero trabajado','cuero',['alimento','madera']],['Latonería ceutí','metal',['piedra','sabiduria']],['Tejidos de seda','tela_azul',['alimento','sabiduria']]];
const costs={taller:['madera','piedra'],puerto:['madera','piedra','sal'],fortificacion:['piedra','piedra','madera'],cultura:['piedra','sal','sabiduria']};
const trackCost={INF:'sal',ECO:'alimento',CON:'sabiduria',AT:'madera',DF:'piedra'};
const labels={alimento:'AL',madera:'AS',sal:'AF',piedra:'CA'};
const copy=s=>JSON.parse(JSON.stringify(s));
const common=[['alhondiga','Alhóndiga',['madera','piedra','alimento']],['garum','Fábrica de Garum',['madera','sal']],['mercaderes','Casa de Mercaderes',['madera','sal','alimento']],['cisterna','Cisterna',['piedra','piedra','alimento']],['carpinteria','Carpintería',['madera','alimento']],['escribano','Casa del Escribano',['madera','sabiduria']],['banos','Baños de Sabta',['piedra','sal','sabiduria']],['maristan','Maristán',['piedra','sabiduria']]];
function init(s){s.appVersion='0.3.0-r2';s.common??={};s.eraUses??={};s.wallUsed??=[];s.wallBonuses??={reroll:0,opposite:0,adjust:0};s.wallEarned??={reroll:0,opposite:0,adjust:0};s.lastAction??=null;s.wallRemaining??=0;if(s.wallEntryPaidRound===undefined)s.wallEntryPaidRound=wallEntryPaid(s)?s.round:null;return s}
const usedEra=(s,k)=>s.eraUses?.[k]===s.era;
const useEra=(s,k)=>{s.eraUses[k]=s.era};
function commonNodes(s){return M.nodes.filter(n=>accessible(s,n.id)&&(n.type==='edificio'||n.type==='vacio'&&s.tracks.INF>=4&&s.permits>0)).map(n=>n.id)}
function commonAvailable(s,id){let c=common.find(c=>c[0]===id);return !!c&&!s.common?.[id]&&commonNodes(s).length>0&&canPay(s,c[2])}
function prepare(...args){const s=M.prepare(...args);Object.assign(s,{version:'0.2',roads:[],used:[],infra:{},improved:[],buildings:{},workshopImproved:false,bodega:[],sold:[],permits:0,damage:0,pvEdificios:0,pvEnvios:0,envios:[],wallOpened:false,capacityBy:Object.fromEntries(materials.map(k=>[k,5])),ledger:{},bonuses:{},});for(let [k,v] of Object.entries(s.stock))s.ledger[k]={gained:v,spent:0};return init(s)}
function gain(s,k,n=1){let limit=materials.includes(k)?s.capacityBy[k]:Infinity;let actual=Math.max(0,Math.min(n,limit-s.stock[k]));s.stock[k]+=actual;s.ledger[k].gained+=actual;return actual}
function pay(s,ks){let counts={};for(let k of ks)counts[k]=(counts[k]||0)+1;if(Object.keys(counts).some(k=>!(k in s.stock)||s.stock[k]<counts[k]))return false;for(let [k,n] of Object.entries(counts)){s.stock[k]-=n;s.ledger[k].spent+=n}return true}
function remember(s,old,ev,detail){delete old.history;s.history.push(old);s.log.push({event:ev,round:s.round,...detail});return true}
function source(s,id){let old=copy(s);if(!M.chooseSource(s,id))return false;s.history.pop();s.log.pop();s.ledger[M.node(id).type].gained++;return remember(s,old,'fuente_inicial',{node:id})}
function road(s,id){let old=copy(s);if(!M.chooseRoad(s,id))return false;s.history.pop();s.log.pop();s.roads.push(s.road);return remember(s,old,'carretera_inicial',{to:id})}
function roll(s,rng){if(!M.roll(s,rng))return false;s.log.at(-1).event='tirada_prueba_acciones';s.wallEntryPaidRound=null;return true}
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
function canImprove(s,id){let n=M.node(id);return !!n?.source&&owned(s,id)&&!s.improved.includes(id)&&s.tracks.CON>=(n.type==='sabiduria'?8:4)&&s.stock.sabiduria>=1}
function canBuild(s,id,t){let n=M.node(id);if(!n||!accessible(s,id)||!costs[t]||count(s,t)>=3||!canPay(s,costs[t])||t==='cultura'&&s.tracks.CON<6)return false;return n.type===t||n.type==='vacio'&&s.tracks.INF>=8&&s.permits>0}
function unlock(s){s.wall.enabled=Math.min(35,s.wall.enabled+5)}
function advance(s,k,choices=[]){if(s.tracks[k]>=10)return false;let level=++s.tracks[k];if(['INF','ECO','CON'].includes(k)&&level===3)unlock(s);if(k==='INF'){if([2,5,7,9].includes(level))s.permits++;if(level===6)advance(s,'DF')}if(k==='ECO'){if(level===2||level===7){let n=level===2?1:2;if(choices.length!==n||new Set(choices).size!==n||choices.some(x=>!materials.includes(x)))return false;choices.forEach(x=>gain(s,x))}if([4,9].includes(level))gain(s,'ceitiles',2);if(level===5)gain(s,'piedra')}if(k==='CON'&&[2,5,9].includes(level))gain(s,'sabiduria');if(k==='AT'&&level===2)s.bonuses.impetu=1;if(k==='DF'&&level===2)s.bonuses.guardia=1;return true}
function transact(s,indices,kind,data={}){if(!Array.isArray(indices)||!indices.length||new Set(indices).size!==indices.length||!indices.every(i=>available(s,i)))return null;let t=init(copy(s)),i=indices[0],a=action(s,i);const one=indices.length===1;
if(kind==='sacrifice'){let r=resource(s,i);if(!one||!r||s.stock[r]>=s.capacityBy[r])return null;gain(t,r)}
else if(kind==='wisdom'){if(indices.length!==2||indices.some(j=>resource(s,j)!==null))return null;gain(t,'sabiduria')}
else if(!one)return null;
else if(kind==='produce'){let ids=data.ids||[];if(a!=='producir'||!ids.length||ids.length>(s.tracks.ECO>=8?3:2)||new Set(ids).size!==ids.length||!ids.every(id=>owned(s,id)&&M.node(id)?.source))return null;ids.forEach(id=>produceOne(t,id));t.lastProduced=[...ids]}
else if(kind==='road'){let [x,y]=data.edge||[];if(a!=='expandir'||!roads(s).some(e=>e.includes(x)&&e.includes(y)&&x!==y)||(!freeRoad(s)&&(!['madera','piedra'].includes(data.cost)||!pay(t,[data.cost]))))return null;if(freeRoad(s))useEra(t,'carpinteria');t.roads.push([x,y]);for(let id of [x,y])if(!owned(t,id)){if(M.node(id).source){t.presence.push(id);t.access=t.access.filter(j=>j!==id)}else if(!t.access.includes(id))t.access.push(id)}}
else if(kind==='infra'){let {id,source,cost}=data;if(a!=='expandir'||!infraSources(s,id).includes(source)||!['madera','piedra'].includes(cost)||!pay(t,[cost]))return null;t.infra[id]=source;t.presence.push(id);t.access=t.access.filter(j=>j!==id)}
else if(kind==='wall'){if(a!=='expandir'||s.wallOpened||s.wall.enabled===35)return null;t.wallOpened=true;unlock(t)}
else if(kind==='improve'){let id=data.id;if(a!=='construir'||!canImprove(s,id)||!pay(t,['sabiduria']))return null;t.improved.push(id);if(t.tracks.CON>=7)gain(t,M.node(id).type)}
else if(kind==='common'){let c=common.find(c=>c[0]===data.building);if(a!=='construir'||!c||!commonAvailable(s,c[0])||!commonNodes(s).includes(data.id)||!pay(t,c[2]))return null;if(c[0]==='alhondiga'){let ks=data.choices||[];if(ks.length!==2||new Set(ks).size!==2||!ks.every(k=>materials.includes(k)))return null;ks.forEach(k=>gain(t,k))}if(c[0]==='escribano')t.permits++;if(M.node(data.id).type==='vacio')t.permits--;t.common[c[0]]=data.id;t.buildings[data.id]='edificio';t.presence.push(data.id);t.access=t.access.filter(j=>j!==data.id)}
else if(kind==='build'){let {id,type}=data;if(a!=='construir'||!canBuild(s,id,type)||!pay(t,costs[type]))return null;if(M.node(id).type==='vacio')t.permits--;t.buildings[id]=type;t.presence.push(id);t.access=t.access.filter(j=>j!==id);let n=count(t,type);if(type==='puerto'){if(n===2)t.pvEdificios+=2;if(n===3){t.pvEdificios+=3;advance(t,'AT')}}if(type==='fortificacion'){advance(t,'DF');advance(t,'DF');t.damage=Math.max(0,t.damage-(n===3?2:1));if(n===2)unlock(t);if(n===3)t.pvEdificios+=2}if(type==='cultura')gain(t,'sabiduria',2)}
else if(kind==='workshop'){if(a!=='construir'||s.buildings[data.id]!=='taller'||s.workshopImproved||!pay(t,['madera','sabiduria']))return null;t.workshopImproved=true;t.workshopNode=data.id}
else if(kind==='storage'){let {material,choices}=data;let cap=s.capacityBy[material];if(a!=='construir'||s.tracks.ECO<6||!materials.includes(material)||cap>=9||!Array.isArray(choices)||choices.length!==(cap===5?1:2)||new Set(choices).size!==choices.length||!choices.every(x=>materials.includes(x))||!pay(t,choices))return null;t.capacityBy[material]+=2}
else if(kind==='advance'){let k=data.track;if(a!=='avanzar'||!trackCost[k]||!pay(t,[trackCost[k]])||!advance(t,k,data.choices||[]))return null}
else if(kind==='manufacture'){let ids=data.goods||[];if(a!=='manufacturar'||!ids.length||ids.length>manufactureCapacity(s)||s.bodega.length+ids.length>4||!ids.every(j=>Number.isInteger(j)&&goods[j])||!pay(t,ids.flatMap(j=>goods[j][2])))return null;t.bodega.push(...ids)}
else if(kind==='sell'||kind==='free_send'){let ids=data.slots||[];if(a!=='vender_enviar'||!ids.length||ids.length>(kind==='sell'?3:1)||new Set(ids).size!==ids.length||!ids.every(j=>Number.isInteger(j)&&j>=0&&j<s.bodega.length)||kind==='free_send'&&!count(s,'puerto'))return null;let products=ids.map(j=>s.bodega[j]);t.bodega=t.bodega.filter((_,j)=>!ids.includes(j));if(kind==='sell'){for(let j of products){gain(t,'ceitiles',s.prices[j]);if(!t.sold.includes(j))t.sold.push(j)}}else{t.pvEnvios+=2;t.envios.push({code:'LIBRE',pv:2})}}
else return null;
t.wallRemaining=0;t.used.push(...indices);t.lastAction=kind;t.lastActionDice=[...indices];if(kind==='sell')t.lastSoldTypes=[...new Set((data.slots||[]).map(j=>s.bodega[j]))];return remember(t,copy(s),kind,{dice:indices.map(j=>j+1),data})?t:null}
function refillLab(s){if(s?.mode!=='lab'||s.phase!=='dice'||!Array.isArray(s.dice)||s.dice.length!==6)return null;let t=copy(s);t.used=[];t.wallUsed=[];t.wallRemaining=0;t.wallEntryPaidRound=null;t.lastAction=null;t.history=[];t.labBatch=(s.labBatch||1)+1;t.log.push({event:'laboratorio_reposicion_dados',round:t.round,lote:t.labBatch,dice:[...t.dice],note:'Reposición de prueba: nueva oportunidad de entrada en Muralla; no es cierre de ronda.'});return t}
function freeRoad(s){return !!s.common?.carpinteria&&!usedEra(s,'carpinteria')}
function produceOne(s,id){let k=M.node(id).type,n=production(s,id);if(k==='sal'&&s.common.garum&&!usedEra(s,'garum')){n++;useEra(s,'garum')}gain(s,k,n)}
function effect(s,k,d={}){if(s.phase!=='dice'||!s.common?.[k]||usedEra(s,k))return null;let t=init(copy(s));if(k==='alhondiga'){if(!materials.includes(d.from)||!materials.includes(d.to)||d.from===d.to||t.stock[d.to]>=t.capacityBy[d.to]||!pay(t,[d.from]))return null;gain(t,d.to)}else if(k==='cisterna'){if(t.lastAction!=='produce'||!t.lastProduced?.includes(d.id))return null;produceOne(t,d.id)}else if(k==='mercaderes'){if(t.lastAction!=='sell'||(t.lastSoldTypes?.length||0)<2)return null;gain(t,'ceitiles',t.lastSoldTypes.length)}else if(k==='banos'){if(!t.lastAction||!available(t,d.i)||![1,-1].includes(d.delta)||t.dice[d.i]+d.delta<1||t.dice[d.i]+d.delta>6)return null;t.dice[d.i]+=d.delta}else return null;useEra(t,k);return remember(t,copy(s),'edificio_efecto',{building:k,...d})?t:null}
function comboValue(vals){let v=[...vals].sort((a,b)=>a-b);return v.length===2&&v[0]===v[1]?1:v.length===3&&v[0]===v[2]?3:v.length===3&&v[1]===v[0]+1&&v[2]===v[1]+1?2:0}
function wallCombo(s,ids){if(s.phase!=='dice'||s.used.length||!Array.isArray(ids)||new Set(ids).size!==ids.length||!ids.every(i=>available(s,i)&&!(s.wallUsed||[]).includes(i)))return null;let n=comboValue(ids.map(i=>s.dice[i]));if(!n)return null;let t=init(copy(s));t.wallUsed.push(...ids);t.wallRemaining=Math.min(t.wall.enabled-t.wall.built,t.wallRemaining+n);return remember(t,copy(s),'muralla_combinacion',{dice:ids,advances:n})?t:null}
// Entrada en Muralla: 1 Ceitil al ejecutar el primer avance del turno.
// Las combinaciones no cobran; todos los avances posteriores de ese turno son gratuitos.
function wallEntryPaid(s){
 if(s.wallEntryPaidRound!==undefined)return s.wallEntryPaidRound!==null&&s.wallEntryPaidRound===s.round;
 // Compatibilidad con V0.3 y r1 (sin modificar saldos históricos).
 let log=s.log||[];
 for(let i=log.length-1;i>=0;i--){let ev=log[i];if(ev.round!==s.round||ev.event==='laboratorio_reposicion_dados'||ev.event==='tirada_prueba_acciones')break;if(ev.event==='muralla_construir')return true}
 return false
}
function wallCanBuild(s){return s.phase==='dice'&&!s.used.length&&s.wallRemaining>0&&s.wall.built<s.wall.enabled&&(wallEntryPaid(s)||s.stock.ceitiles>=1)}
function wallBuild(s,bonus){
 if(!wallCanBuild(s))return null;
 let t=init(copy(s));
 if((t.wall.built+1)%5===0){if(!Object.hasOwn(t.wallBonuses,bonus)||t.wallEarned[bonus]>=4)return null;t.wallBonuses[bonus]++;t.wallEarned[bonus]++}
 let entryFee=wallEntryPaid(t)?0:1;
 if(entryFee){if(!pay(t,['ceitiles']))return null;t.wallEntryPaidRound=t.round}
 t.wall.built++;t.wallRemaining--;
 return remember(t,copy(s),'muralla_construir',{bonus:bonus||null,entryFee})?t:null
}
function wallModify(s,k,i,delta,rng=Math.random){if(!available(s,i)||!(s.wallBonuses?.[k]>0))return null;let t=init(copy(s)),v=t.dice[i];if(k==='opposite')v=7-v;else if(k==='adjust'&&[1,-1].includes(delta))v+=delta;else if(k==='reroll'){v=1+Math.floor(rng()*6)}else return null;if(v<1||v>6)return null;t.dice[i]=v;t.wallBonuses[k]--;if(k==='reroll'){t.history=[];t.log.push({event:'muralla_bono',round:t.round,kind:k,die:i,from:s.dice[i],to:v});return t}return remember(t,copy(s),'muralla_bono',{kind:k,die:i,from:s.dice[i],to:v})?t:null}
const api={init,common,commonNodes,commonAvailable,freeRoad,effect,comboValue,wallCombo,wallBuild,wallEntryPaid,wallCanBuild,wallModify,refillLab,prepare,chooseSource:source,chooseRoad:road,roll,undo,available,action,resource,roads,infraSources,production,canImprove,canBuild,canPay,count,manufactureCapacity,transact,materials,goods,labels,costs,trackCost};if(typeof module==='object')module.exports=api;else root.ACC=api;
})(globalThis);
