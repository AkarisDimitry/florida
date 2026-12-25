import {elementalEnabled} from './elemental-rules.js';
import {practiceSettings} from './bulbasaur-practice.js';
import {passiveInfo,passiveFactor} from './passives.js';
import {abilityButtons,practiceControls,createPracticeSticks} from './practice-hud.js';
import {moveIconStyle,prefetchCombat} from './combat-sprites.js';
import {residentObjects,entitiesNear} from './entity-fragments.js';
import {createDistrictPrefetch} from './district-prefetch.js';
import {faunaProfile,isFaunaActive} from './fauna.js';
import {BIOMES} from './ecology.js';
import {atlasPreview,previewColor} from './atlas-preview.js';
import {indexFieldObjects} from './spatial.js';
import {drawWorldMap,regionAtPoint} from './world-map.js';
import {SPECIES,MOVES,ITEMS,TYPES,COLORS,ABILITIES,STAT_NAMES,calculateStats,availableMoves,moveProfile,basicProfile,makeIndividual,xpFor,matchup} from './rules.js';
import {ARENAS,terrainModifier,cellAt,TERRAIN,nextTravelMode} from './arena.js';
import * as C from './campaign.js';
import * as N from './nursery.js';
import {createBattle,createBulbasaurPractice,refillBulbasaurPractice,combatMoveProfile,stepBattle,switchActor,canUseMove} from './battle.js';
import {createView} from './view.js';
import {dayHour} from './scene3d.js';
import {portrait,face,prefetch,clearArt} from './art.js';
import {createSound} from './sound.js';
import {abilityDescription} from './ability-info.js';
import {heldDescription} from './held-items.js';
import {BALLS,BALL_INFO,captureChance} from './capture.js';
import {clearScenery,personPortrait} from './tiles.js';
import {clearArchitecture} from './architecture.js';
import {downloadOffline} from './offline.js';
import {buildIndividual,legalMoves,HELD_ITEMS,EV_PROFILES,NATURES} from './loadout.js';
import {ENGINE_VERSION,TACTICAL_ENGINE_VERSION,LEGACY_ENGINE_VERSION,supportedEngineVersion,listRooms,roomAction,createNetwork} from './network.js';

const styleURL=new URL('../../../css/juego-field-league.css',import.meta.url);
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(label,action,value='',cls='')=>'<button type="button" class="'+cls+'" data-fl="'+action+'" data-value="'+e(value)+'">'+label+'</button>';
const badge=t=>'<span class="fl-type" style="--type:'+COLORS[t]+'">'+e(TYPES[t])+'</span>';
const name=id=>SPECIES.get(id)?.name||'Unknown';
const travelLabels={walk:'On foot',swim:'Swim',fly:'Fly',dig:'Dig'};
const travelDetails={walk:'Walk on safe ground with your supplies.',swim:'Cross deep water with a water-capable companion.',fly:'Cross aerial routes and take a shortcut.',dig:'Open underground paths and reach buried caches.'};
const battleEffectNames={'heal-block':'Healing blocked','switch-lock':'Switch locked','leech-seed':'Leech seed',nightmare:'Nightmare',obscured:'Obscured',grounded:'Grounded',confusion:'Confused',trap:'Trapped','perish-song':'Perish song',reflect:'Reflect',screen:'Light screen',ingrain:'Regeneration',tailwind:'Tailwind',safeguard:'Safeguard',recharge:'Recharging','destiny-bond':'Destiny Bond',taunt:'Taunted',encore:'Encore',disable:'Move disabled',torment:'Torment',uproar:'Uproar',soaked:'Wet',heated:'Heated',tainted:'Poison exposure',chilled:'Chilled',charged:'Charged',entangled:'Entangled',webbed:'Webbed',haunted:'Haunted',bruised:'Bruised',gusted:'Winded',dusty:'Dusty',disoriented:'Disoriented',shadowed:'Shadowed',purified:'Purified',staggered:'Staggered',dazzled:'Dazzled'};
function battleEffects(a,time){
 const effects=[];
 if(a.cast)effects.push(a.cast.move.name+' '+Math.max(0,a.cast.t).toFixed(1)+'s');
 else if(a.beamUntil>time||a.pilot&&a.pilotLockUntil>time)effects.push((combatMoveProfile(a,a.lastSlot)?.name||'Technique')+' · Release');
 else if(a.pilot&&a.volatile.recovery>0)effects.push('Recovery');
 if(a.volley)effects.push(a.volley.move.name+' '+Math.min(a.volley.count,a.volley.index+1)+'/'+a.volley.count+' strikes');
 if(a.status)effects.push((a.status.toxic?'Toxic ×'+Math.max(1,a.status.counter):a.status.kind)+' '+Math.ceil(a.status.time)+'s');
 for(const [key,label] of Object.entries(battleEffectNames))if(a.volatile[key]>0)effects.push(label+' '+Math.ceil(a.volatile[key])+'s');
 if(a.lockOn?.until>time)effects.push('Lock-on '+Math.ceil(a.lockOn.until-time)+'s');
 if(a.stockpile)effects.push('Stockpile ×'+a.stockpile);
 if(a.chain?.until>time)effects.push('Chain ×'+a.chain.count);
 return effects;
}
const moveShapes={melee:'Close strike',reach:'Extended strike',lunge:'Dash attack',beam:'Beam',projectile:'Projectile',area:'Area effect',self:'Self effect',status:'Targeted status'};
function moveSummary(p){
 if(!p)return '';
 const facts=[moveShapes[p.shape]||p.shape,p.class===1?'Status':(p.power?'Power '+p.power:'Variable power')];
 if(p.range)facts.push(p.range.toFixed(1)+' m range');
 if(p.accuracy>0)facts.push(p.accuracy+'% accuracy');
 facts.push('Energy '+p.fatigue,'Cooldown '+p.cooldown.toFixed(1)+'s');
 if(p.preparation)facts.push('Charge '+p.preparation.toFixed(1)+'s');
 if(p.recharge)facts.push('Recovery '+p.recharge.toFixed(1)+'s');
 if(p.expectedHits>1)facts.push('Multi-hit');
 if(p.healing>0)facts.push('Heal '+p.healing+'%');
 if(p.drain>0)facts.push('Drain '+p.drain+'%');
 if(p.drain<0)facts.push('Recoil '+Math.abs(p.drain)+'%');
 if(p.ailment&&p.ailment!=='none')facts.push(p.ailment.replaceAll('-',' ')+(p.ailmentChance?' '+p.ailmentChance+'%':''));
 return facts.join(' · ');
}
function moveDetails(id){const p=moveProfile(id);return p?'<small class="fl-move-details">'+e(moveSummary(p))+'</small>':'';}
const bar=(v,max,color='#86d6a5')=>'<div class="fl-meter" style="--fill:'+Math.max(0,Math.min(100,v/max*100))+'%;--meter:'+color+'"><i></i></div>';
const MEDICINE={17:'Restores 20 HP',26:'Restores 60 HP',25:'Restores 120 HP',24:'Fully restores HP',23:'Fully restores HP and cures status',28:'Revives with half HP',29:'Revives with full HP',18:'Cures poison',19:'Cures burn',20:'Cures freeze',21:'Wakes sleeping companions',22:'Cures paralysis',27:'Cures status',38:'Restores 10 PP',39:'Restores all PP',40:'Restores 10 PP',41:'Restores all PP',50:'Raises level by one'};
const itemCategory=id=>C.FIELD_ITEMS[id]?'Field supplies':N.NURSERY_GEAR[id]?'Nursery equipment':C.TRAINING_ITEMS[id]?'Training':BALLS.includes(id)?'Capture balls':HELD_ITEMS.includes(id)?'Held equipment':[45,46,47,48,49,52,50].includes(id)?'Training':[81,82,83,84,85,2160].includes(id)?'Evolution':'Medicine';
const itemDescription=id=>C.FIELD_ITEMS[id]?(C.FIELD_ITEMS[id].mode==='repel'?'Avoid encounters below your lead level':'Increases chance of wild encounters')+' · '+C.FIELD_ITEMS[id].distance+' m':N.NURSERY_GEAR[id]?.description||C.TRAINING_ITEMS[id]?.description||BALL_INFO[id]||(HELD_ITEMS.includes(id)?heldDescription(id):MEDICINE[id]||({45:'Raises HP effort',46:'Raises Attack effort',47:'Raises Defense effort',48:'Raises Speed effort',49:'Raises Special Attack effort',52:'Raises Special Defense effort',2160:'Triggers eligible trade evolution'}[id]||'Used to evolve a compatible creature'));
function itemGroups(rows,render){return ['Capture balls','Medicine','Field supplies','Training','Evolution','Held equipment','Nursery equipment'].map(category=>{const items=rows.filter(row=>itemCategory(row.id)===category);return items.length?'<section class="fl-item-group"><h3>'+category+'</h3><div class="fl-list">'+items.map(render).join('')+'</div></section>':'';}).join('');}
function evolutionText(rule){return rule.level?'Level '+rule.level:rule.item?ITEMS.get(rule.item)?.name:rule.friendship?'Friendship '+rule.friendship:rule.trigger===2?'Linking Cord':'Special condition';}
function wildlifeProfile(species){
 const profile=faunaProfile(species.id);
 const water=[profile.freshwater&&'Freshwater',profile.ocean&&'Saltwater'].filter(Boolean).join(', ');
 const rows=[
  ['Habitats',profile.biomes.map(id=>BIOMES[id].name).join(', ')],
  ['Preferred elevation',profile.range.join('–')+' m'],
  ['Preferred temperature',profile.temp.join('–')+' °C'],
  ['Diet',profile.dietName],['Active',profile.activity],['Breeding season',profile.breeding],
  ['Movement',profile.mobility],['Group',profile.group],['Rarity',profile.rarity],
  ['In the field',profile.response]
 ];
 if(water)rows.splice(3,0,['Water',water]);
 return '<details open><summary>Wildlife profile</summary><div class="fl-list">'+rows.map(([label,value])=>
  '<div><strong>'+e(label)+'</strong><span>'+e(value)+'</span></div>').join('')+'</div></details>';
}
function passiveDetails(species,ability){
  const info=passiveInfo(species,ability);
  return '<details class="fl-passive-details"><summary>Passives · '+e(info.species?.name)+'</summary><p><strong>'+e(info.ability)+' · '+e(info.species?.name)+'</strong><br><small>'+e(abilityDescription(ability??species.normalAbilities[0]))+' '+e(info.species?.description)+'</small></p>'+info.types.map(t=>'<p>'+badge(t.type)+' <strong>'+e(t.name)+'</strong><br><small>'+e(t.description)+'</small></p>').join('')+'</details>';
 }

function dexDetails(s){
 const types=Object.keys(TYPES).map(Number).filter(t=>t>0),groups=[['Weak to',n=>n>1],['Resists',n=>n>0&&n<1],['Immune to',n=>n===0]];
 const affinities=groups.map(([label,test])=>{const list=types.filter(t=>test(matchup(t,s.types)));return list.length?'<div class="fl-affinity"><strong>'+label+'</strong>'+list.map(t=>badge(t)+' <small>×'+matchup(t,s.types)+'</small>').join(' ')+'</div>':'';}).join('');
 const moves=C.levelLearnset(s).filter(row=>MOVES.has(row.id)).map(row=>({move:MOVES.get(row.id),level:row.level}));
 const progression=Array.from({length:100},(_,i)=>{const level=i+1,values=calculateStats(s,{level,iv:Array(6).fill(15),ev:Array(6).fill(0),nature:0});return '<tr><th>'+level+'</th><td>'+xpFor(s,level).toLocaleString('en-US')+'</td>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>';}).join('');
 return passiveDetails(s,s.normalAbilities?.[0])+'<details class="fl-level-progression"><summary>Level progression · 1–100</summary><p>Neutral nature · 15 individual values · 0 effort values</p><div class="fl-level-table"><table><thead><tr><th>Lv.</th><th>Total EXP</th>'+STAT_NAMES.slice(0,6).map(label=>'<th>'+e(label)+'</th>').join('')+'</tr></thead><tbody>'+progression+'</tbody></table></div></details><h3>Type matchups</h3>'+affinities+'<h3>Abilities</h3><div class="fl-list">'+s.abilities.map(id=>'<div><span><strong>'+e(ABILITIES[id])+'</strong><small>'+e(abilityDescription(id))+'</small></span></div>').join('')+'</div><h3>Evolution</h3>'+(s.evolutions.length?s.evolutions.map(r=>'<p>'+e(name(r.to))+' · '+e(evolutionText(r))+'</p>').join(''):'<p>No further evolution.</p>')+'<h3>Level-up powers</h3><div class="fl-list">'+moves.map(({move,level})=>'<div class="fl-search-row"><span><strong>'+e(move.name)+'</strong><small>Level '+level+' · '+move.pp+' PP</small></span>'+badge(move.type)+'</div>').join('')+'</div>';
}
function readSave(key){try{const s=JSON.parse(localStorage.getItem(key));return s?.version===1&&s.team?.length?s:null;}catch{return null;}}
function readArenaDraft(key){
 const fallback={teams:[[],[]],builds:[[],[]],arena:'hybrid'};
 try{
  const saved=JSON.parse(localStorage.getItem(key));
  const teams=[0,1].map(side=>(saved?.teams?.[side]||[]).slice(0,6).flatMap((id,slot)=>{
   if(!SPECIES.has(id))return [];
   const config=saved?.builds?.[side]?.[slot];
   return [{id,config:config&&typeof config==='object'&&!Array.isArray(config)?config:{}}];
  }));
  return {teams:teams.map(t=>t.map(v=>v.id)),builds:teams.map(t=>t.map(v=>v.config)),arena:ARENAS.some(a=>a.id===saved?.arena)?saved.arena:'hybrid'};
 }catch{return fallback;}
}
export function mount({uid='demo',name:traveler='Traveler',exit=()=>{},sb=null,preview=false,practice=false}={}){
 let css=document.querySelector('link[data-fl-style]');if(!css){css=document.createElement('link');css.rel='stylesheet';css.href=styleURL;css.dataset.flStyle='';document.head.append(css);}
 const key='viaje.field-league.v1.'+uid,arenaKey=key+'.arena',savedDraft=readArenaDraft(arenaKey),root=document.createElement('section');root.className='fl-root';root.lang='en';root.tabIndex=-1;
 root.innerHTML='<header class="fl-header"><div class="fl-brand"><span class="fl-mark">✦</span><div><strong>FIELD LEAGUE</strong><small>Expedition & arena</small></div></div><div class="fl-header-info"></div><button data-fl="field-menu" title="Open field menu" aria-label="Open field menu">Menu [Tab]</button><button data-fl="panel" title="Show or hide field menu" aria-label="Show or hide field menu" aria-expanded="true">▤</button><button data-fl="home" title="Main menu">☰</button><button data-fl="sound" title="Toggle sound">♪</button><button data-fl="fullscreen" title="Full screen">⛶</button><button data-fl="exit" title="Exit">×</button></header><main class="fl-main"><div class="fl-scene"><canvas aria-label="Game map"></canvas><div class="fl-top"></div><div class="fl-notice" role="status"></div><div class="fl-interact"></div><div class="fl-controls"></div></div><aside class="fl-side"></aside></main><div class="fl-modal" hidden></div>';
 document.body.append(root);root.focus();const sound=createSound(uid);root.querySelector('[data-fl="sound"]').textContent=sound.muted?'♩':'♪';
 const canvas=root.querySelector('canvas'),view=createView(canvas),top=root.querySelector('.fl-top'),side=root.querySelector('.fl-side'),modal=root.querySelector('.fl-modal'),controls=root.querySelector('.fl-controls'),notice=root.querySelector('.fl-notice'),interaction=root.querySelector('.fl-interact'),info=root.querySelector('.fl-header-info');
 const districtPrefetch=createDistrictPrefetch();
 let overview=false,gatePassage=null,fieldGuide=null;
 {const button=document.createElement('button');button.dataset.fl='overview';button.textContent='Overview';button.title='Toggle full area view';button.setAttribute('aria-pressed','false');root.querySelector('.fl-header').insertBefore(button,root.querySelector('[data-fl="panel"]'));for(const [label,factor] of [['−',.86],['+',1.16]]){const zoom=document.createElement('button');zoom.dataset.fl='zoom';zoom.dataset.value=factor;zoom.textContent=label;zoom.title=label==='−'?'Zoom out':'Zoom in';root.querySelector('.fl-header').insertBefore(zoom,button);}}
 let campaign=preview?C.createCampaign(7,14327):readSave(key),world=null,battle=null,screen='home',menu='',selected=0,frame=0,last=performance.now(),acc=0,second=0,now=0,noticeUntil=0,nearest=null,closed=false,dialogue=null,teamDraft=savedDraft.teams,draftBuild=savedDraft.builds,draftDetail=null,draftSide=0,arenaChoice=savedDraft.arena,aim=null,resultHandled=false,saveError=false,net=null,lobbyTimer=null,lobbyBusy=false,rooms=[],lobbyStatus='',offlineController=null;
 const held=new Set(),touch=new Map(),motion={angle:Math.PI/2,moving:false,running:false,stepPhase:0,animTime:0},queued=[{},{}];
 let previousPosition=null;
 const nurseryDraft={parents:['',''],gear:[0,0]};
 let networkVersion=LEGACY_ENGINE_VERSION;
 const sticks=createPracticeSticks();
 let abilityDrag=null;
 let practiceDraft;
 let practiceConfig=practiceSettings({pilot:typeof practice==='string'?practice:'bulbasaur'});
 const attackKeys=[['z','1','2','3','4'],['Enter','7','8','9','0']];
 const keysFor=player=>player?attackKeys[1]:battle?.mode==='network'&&!battle.tactical?[' ','1','2','3','4']:attackKeys[0];
 function pressed(k){if(held.has(k))return true;for(const active of touch.values())if(active===k)return true;return false;}
 function queueControl(k){
  if(screen!=='battle')return;
  for(let player=0;player<(battle.mode==='local-pvp'?2:1);player++){
   const slot=keysFor(player).indexOf(k);
   if(slot>=0)queued[player].attack=slot;
   if(k.startsWith('p'+player+'-'))queued[player].attack=Number(k.slice(3));
   if(k===(player?'l':'Shift')||k==='dodge'+player)queued[player].dodge=true;
   if(k===(player?'o':'x')||(!player&&k===' '&&battle.tactical)||k==='jump'+player)queued[player].jump=true;
   if(k===(player?'k':'r')||k==='struggle'+player)queued[player].struggle=true;
   if(k===(player?'i':'v')||k==='feint'+player)queued[player].cancel=true;
  }
 }
 function save(){if(!campaign||preview)return;try{localStorage.setItem(key,C.serializeCampaign(campaign));}catch{if(!saveError){saveError=true;toast('Unable to save: browser storage is full.');}}}
 function saveDraft(){try{localStorage.setItem(arenaKey,JSON.stringify({teams:teamDraft,builds:draftBuild,arena:arenaChoice}));}catch{toast('Unable to save arena teams.');}}
 function toast(text){notice.textContent=text;noticeUntil=performance.now()+3000;}
 function clearInputs(){abilityDrag=null;sticks.clear();held.clear();touch.clear();queued[0]={};queued[1]={};}
 function hideModal(){stopLobby();modal.hidden=true;modal.innerHTML='';menu='';dialogue=null;clearInputs();if(screen==='world'&&campaign)previousPosition={...campaign.position};if(battle)battle.paused=false;}
 function showModal(title,html,kind='menu'){clearInputs();if(screen==='world'){motion.moving=false;motion.running=false;}menu=kind;if(battle)battle.paused=true;modal.hidden=false;modal.dataset.kind=kind;modal.innerHTML='<section class="fl-panel" role="dialog" aria-modal="true" aria-label="'+e(title)+'"><header><h2>'+e(title)+'</h2><div class="fl-modal-actions">'+(screen==='world'&&['team','bag','dex','storage','map','travel','craft','mission','collection','records','tower'].includes(kind)?button('‹ Menu','field-menu'):'')+button('×','close-modal','','fl-close')+'</div>'+'</header><div class="fl-panel-body">'+html+'</div></section>';}
 let nearbyObjects=()=>[];
 function updateWorld(prepared){const previous=world;world=prepared||C.makeWorld(campaign);districtPrefetch.neighbors(campaign);C.preserveNpcRoutines(previous,world);nearbyObjects=indexFieldObjects(residentObjects(world));nearest=null;}
 function releaseNetwork(){const previous=net;net=null;if(previous)previous.leave();}
 function openWorld(prepared,keepControls=false){releaseNetwork();screen='world';if(gatePassage)root.dataset.passage='true';battle=null;resultHandled=false;hideModal();updateWorld(prepared);guideReport();previousPosition={...campaign.position};motion.moving=false;motion.running=false;if(keepControls)refreshWorldLabel();else{preloadTeam();refresh();}save();}
 function preloadTeam(){if(campaign)prefetch(campaign.team.map(v=>v.id).slice(0,2));}
 function home(){stopLobby();releaseNetwork();screen='home';battle=null;hideModal();refresh();showModal('Field League','<div class="fl-hero"><div><p class="fl-eyebrow">CREATURE EXPEDITION</p><h2>Chart the frontier.<br>Master the elements.</h2><p>Explore nine districts, raise a team and fight in real time across reactive terrain.</p><div class="fl-row">'+(campaign?button('Continue expedition','continue','','fl-primary'):'')+button(campaign?'New expedition':'Begin expedition','new','','fl-primary')+button('Bulbasaur practice','bulbasaur-practice','','fl-primary')+button('Charmander practice','charmander-practice','','fl-primary')+button('Squirtle practice','squirtle-practice','','fl-primary')+button('Team arena','arena-menu','','fl-secondary')+(sb?button('Online duels','online','','fl-secondary'):'')+button('Harbor preview','harbor-preview','','fl-secondary')+button('Asset gallery','asset-gallery','','fl-secondary')+button('Combat gallery','combat-gallery','','fl-secondary')+button('Download offline','offline','','fl-secondary')+'</div></div><div class="fl-hero-art">'+[1,4,7,25,95,149].map(id=>portrait(id)).join('')+'</div></div><div class="fl-home-cards"><article><h3>Campaign</h3><p>Collect beacons, challenge keepers, capture creatures and build camp.</p></article><article><h3>Battle tower</h3><p>Survive increasingly difficult encounters with your campaign team.</p></article><article><h3>Local arena</h3><p>Build two teams for a shared-screen duel, or train against the AI.</p></article></div><details><summary>Controls</summary><p><strong>Exploration:</strong> WASD or arrows to move, Shift to sprint, E to interact, walk through tall grass to encounter creatures, F for companion travel, M for map, Tab for team.</p><p><strong>Combat:</strong> point the mouse to aim, Z or click the arena for a basic attack, 1–4 for powers, Shift to dash, Space or X to jump, V or right-click to feint, Q/E to switch companions and F to change movement mode. Touch devices use the on-screen controls and aim at visible targets. Mouse wheel or +/− adjusts zoom.</p><p><strong>Player 2:</strong> arrows, Enter, 7–0, L to dash, O to jump, I to feint and P to change movement mode.</p></details>'+(campaign?'<p class="fl-muted">'+campaign.medals.length+'/9 trials · '+campaign.captures+' captures · Tower floor '+(campaign.tower+1)+'</p>':''),'home');}
 function startMenu(){showModal('Choose your first companion','<p>You are a field trainer. Choose a level 8 companion for battles and special travel.</p><div class="fl-starters">'+[1,4,7].map(id=>{const s=SPECIES.get(id);return button(portrait(id)+'<strong>'+e(s.name)+'</strong><div>'+s.types.map(badge).join('')+'</div><small>'+e(s.types.map(t=>TYPES[t]).join(' / '))+'</small>','starter',id,'fl-starter');}).join('')+'</div>','starter');}
 function startBattle(b){if(!b){toast('Your team needs healing. Visit the clinic.');return;}if(campaign&&b.context&&b.context.kind!=='pvp'&&!b.practice)b.context.sunHour=dayHour(campaign.playtime);battle=b;screen='battle';if(b.tactical){root.dataset.panel='closed';root.querySelector('[data-fl=panel]')?.setAttribute('aria-expanded','false');}delete root.dataset.passage;resultHandled=false;hideModal();prefetch(b.actors.map(a=>a.species.id));aim=null;refresh();}
 function battleSummary(b){
  const stats=b.metrics?.sides;if(!stats)return '';
  const shared=b.mode==='local-pvp',own=net?.side??0,order=shared?[0,1]:[own,1-own];
  const labels=shared?['Player 1','Player 2']:['You','Opponent'];
  const rows=[['Damage dealt','damage'],['Successful hits','hits'],['Attacks used','casts'],['Power-ups','powerups'],['Switches','switches']];
  return '<div class="fl-result-stats"><small>'+Math.floor(b.time/60)+':'+String(Math.floor(b.time%60)).padStart(2,'0')+' · '+b.metrics.reactions+' reactions · '+b.metrics.clashes+' clashes</small><table><thead><tr><th scope="col">Battle stats</th>'+labels.map(label=>'<th scope="col">'+label+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([label,key])=>'<tr><th scope="row">'+label+'</th>'+order.map(i=>'<td>'+Math.round(stats[i][key])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 }
 function battleResult(){if(resultHandled)return;resultHandled=true;const won=battle.winner===(net?.side??0);const isArena=battle.context.kind==='pvp';const data=isArena?{won}:C.completeBattle(campaign,battle);if(!isArena)save();sound.cue(won?'success':'failure');const title=battle.winner===-1?'Draw':isArena&&battle.mode==='local-pvp'?'Player '+(battle.winner+1)+' wins':data.captured?'Capture successful':won?'Victory':'Defeat';showModal(title,'<div class="fl-result">'+face(battle.actors[Math.max(0,battle.winner)].species.id,won?'happy':'sad')+'<h2>'+e(title)+'</h2><p>'+(!isArena&&(data.reward||data.xp)?(data.reward?'+'+data.reward+' credits · ':'')+(data.xp||0)+' party experience':'')+'</p>'+(data.pickup?'<p>Pickup: '+e(ITEMS.get(data.pickup)?.name)+'</p>':'')+(data.medal?'<p>'+e(data.ending||'Regional trial complete.')+'</p>'+(data.champion?'<h3>Expedition champion</h3><p>Rare creatures and postgame research are now open throughout the region.</p>':'<p>Visit the map to travel onward.</p>'):'')+battleSummary(battle)+(net?'<p id="fl-net-result" class="fl-muted">Confirming the shared result…</p>':'')+button(isArena?'Back to arena':'Return to expedition',isArena?'arena-menu':'return-world','','fl-primary')+'</div>','result');if(net)net.finish(battle.winner,battle.tick); }
 function getNearest(){let best=null,d=2.0;for(const o of [...nearbyObjects(campaign.position.x,campaign.position.y,2),...entitiesNear(world,campaign.position.x,campaign.position.y,2)]){if(o.kind==='wild'||o.indoors)continue;const dist=Math.hypot(o.x-campaign.position.x,o.y-campaign.position.y);if(dist<d){best=o;d=dist;}}return d<1.15?best:C.shoreAt(world,campaign.position)||best;}
 function challengeMenu(r){
  const region=C.REGIONS[campaign.region],arena=ARENAS.find(a=>a.id===region.arena),report=C.researchProgress(campaign);
  const roster=region.boss.map(id=>SPECIES.get(id)),types=[...new Set(roster.flatMap(s=>s.types))];
  const scouted=report.current===3||C.getMission(campaign).won;
  const lineup=scouted?'<div class="fl-grid">'+roster.map(s=>'<article class="fl-creature">'+portrait(s.id)+'<strong>'+e(s.name)+'</strong><div>'+s.types.map(badge).join('')+'</div></article>').join('')+'</div>':'<p>Complete all three district field reports to reveal the keeper’s full lineup.</p>';
  showModal(r.title,'<p>'+e(r.text)+'</p><h3>'+e(arena.name)+'</h3><p>'+roster.length+' opponents · Lv. '+region.level+'–'+(region.level+2)+' · '+e(arena.weather)+' weather</p><div>'+types.map(badge).join(' ')+'</div><h3>Scout report</h3>'+lineup+'<div class="fl-row">'+button('Review team','menu','team')+button('Start trial','challenge','','fl-primary')+'</div>','challenge');
 }
 function warmPassageArrival(steps){
  let scheduled=null,cancelled=false;
  const useIdle=typeof requestIdleCallback==='function'&&typeof cancelIdleCallback==='function';
  const schedule=()=>{scheduled=useIdle?requestIdleCallback(work):setTimeout(work,16);};
  function work(deadline){
   scheduled=null;
   if(cancelled)return;
   // Use spare time in the same frame for several small preparation steps.
   const limit=deadline?4:1;
   for(let count=0;count<limit;count++){
    if(deadline&&deadline.timeRemaining()<4)break;
    if(steps.next().done)return;
   }
   schedule();
  }
  schedule();
  return ()=>{
   cancelled=true;
   if(scheduled!==null)(useIdle?cancelIdleCallback:clearTimeout)(scheduled);
  };
 }
 function beginGatePassage(gate){
  const axis=C.gateDirection(gate.direction);
  const standing={x:gate.x-axis.x*1.2,y:gate.y-axis.y*1.2};
  if(C.fieldPassable(world,standing.x,standing.y))campaign.position=standing;
  save();
  const reverse=gate.id.endsWith('prev'),region=gate.regionTarget??campaign.region;
  const edge=Math.min(campaign.region*3+campaign.sector,region*3+gate.target);
  const passageSeed=C.passageSeedFor(campaign.seed,edge);
  const prepared=districtPrefetch.preparePassage(campaign,region,gate.target,arrival=>{
   function* prepare(){
    const map=C.prepareArrivalView(arrival,campaign.seed,region,gate.target,campaign.playtime);
    yield;
    yield* view.prepareWorld(map,arrival.position);
   }
   if(gatePassage?.prepared===prepared)gatePassage.cancelWarmup=warmPassageArrival(prepare());
  });
  gatePassage={gate,reverse,prepared,map:C.populatePassage(C.makeGatePassage(world,C.passageBiome(region),{...gate,passageSeed}),campaign,edge),position:C.passageEntrance(reverse)};
  root.dataset.passage='true';
  nearest=null;updateInteraction();
  info.textContent='Wild trail · '+gate.name;
 }
 function finishGatePassage(exit){
  const {gate,prepared,cancelWarmup}=gatePassage;
  cancelWarmup?.();
  gatePassage=null;delete root.dataset.passage;
  if(!exit)prepared.discard();
  const arrival=exit?C.arriveThroughGate(campaign,gate.regionTarget??campaign.region,gate.target,prepared.take()):world;
  openWorld(arrival,true);
 }
 function interact(){if(!nearest||screen!=='world'||menu)return;const r=C.interact(campaign,nearest);if(!r)return;if(r.kind==='message'){sound.cue('success');toast(r.title+' · '+r.text);if(C.depleteLocalResource(campaign,world,nearest))nearest=null;else updateWorld();refresh();save();}else if(r.kind==='shore'){const shore=r.shore;showModal(shore.name,'<p>'+e(C.shoreDescription(shore,campaign.playtime))+'</p><div class="fl-row">'+button('Fish from the bank','shore-action','fish','fl-primary')+button(shore.type===3?'Collect shells and stones':shore.type===4?'Gather reeds':'Collect freshwater','shore-action','collect')+button('Travel options','menu','travel')+'</div>','shore');}else if(r.kind==='enter-interior'){C.enterInterior(campaign,r.target,world);openWorld();}else if(r.kind==='exit-interior'){C.leaveInterior(campaign);openWorld();}else if(r.kind==='site-travel'){if(C.travelSite(campaign,r.target))openWorld();}else if(r.kind==='region-gate'||r.kind==='gate')beginGatePassage(nearest);else if(r.kind==='battle')startBattle(r.battle);else if(r.kind==='dialog'){dialogue={...r,questIndex:r.index,index:0};showDialogue();}else if(r.kind==='station')showModal(r.title,'<div class="fl-dialogue">'+personPortrait(r.person,'alert')+'<div><strong>'+e(r.person)+'</strong><p>'+e(r.prompt)+'</p><div class="fl-list">'+r.choices.map((choice,i)=>button(e(choice),'station-answer',i,'fl-secondary')).join('')+'</div></div></div>','station');else if(r.kind==='rival-challenge')showModal('Iona · Survey rival','<div class="fl-dialogue">'+personPortrait('Iris','alert')+'<div><p>'+e(r.text)+'</p>'+button('Accept duel','rival-duel',r.objectId,'fl-primary')+button('Later','close-modal')+'</div></div>','rival-challenge');else if(r.kind==='challenge')challengeMenu(r);else openMenu(r.kind);}
 function showDialogue(){const d=dialogue;if(!d)return;showModal(d.person,'<div class="fl-dialogue">'+personPortrait(d.person,d.quest?.done?"happy":d.index===0?"alert":"neutral",d.role)+'<div><strong>'+e(d.person)+'</strong><p>'+e(d.lines[d.index])+'</p>'+(d.index===d.lines.length-1&&d.quest?.done&&!d.quest.claimed?button('Claim '+d.quest.reward+' credits','quest-claim',d.questIndex,'fl-primary'):button(d.index<d.lines.length-1?'Next':'Done','dialog-next','','fl-primary'))+'</div></div>','dialogue');}
 function stats(v){const s=SPECIES.get(v.id),n=calculateStats(s,v);return n.map((x,i)=>'<div class="fl-stat"><span>'+STAT_NAMES[i]+'</span>'+bar(x,Math.max(120,...n),COLORS[s.types[0]])+'<b>'+x+'</b></div>').join('');}
 function statusCard(v,index){const s=SPECIES.get(v.id),max=calculateStats(s,v)[0];return button(portrait(v.id,v.shiny,v.gender)+'<span><strong>'+e(s.name)+'</strong> Lv. '+v.level+'<small>'+Math.round(v.hp)+'/'+max+' HP · '+e(v.gender)+(v.shiny?' ✨':'')+'</small>'+bar(v.hp,max)+'</span>','select-team',index,'fl-teamcard '+(index===selected?'active':''));}
 function evolutionPanel(v){
  const options=C.evolutionOptions(campaign,v.uid);if(!options.length)return '';
  const choices=options.map(o=>'<div class="fl-evolution-row">'+portrait(o.target,v.shiny,v.gender)+'<span><strong>'+e(name(o.target))+'</strong><small>'+e(o.requirement)+(o.item?' · '+o.owned+' in bag':'')+'</small></span>'+(o.ready?button('Evolve','evolve-companion',o.target,'fl-primary'):'<small>Not ready</small>')+'</div>').join('');
  return '<section class="fl-evolution"><h3>Evolution</h3>'+choices+'<small>Automatic level and friendship evolution is '+(v.evolutionPaused?'paused':'enabled')+'.</small>'+button(v.evolutionPaused?'Resume automatic evolution':'Pause automatic evolution','toggle-evolution')+'</section>';
 }
 function rewardText(reward,items){return reward+' credits'+Object.entries(items||{}).map(([id,n])=>' · '+n+' × '+(ITEMS.get(Number(id))?.name||'Item')).join('');}
 function trackerPanel(tracker=C.trackedSpecies(campaign)){
  if(!tracker)return '';
  const status=tracker.status==='retry'?'Trail needs a fresh survey':tracker.here?'Encounter available in this sector':'Travel to the indicated habitat';
  return '<div class="fl-tracker">'+portrait(tracker.id)+'<div><strong>Tracking '+e(tracker.speciesName)+'</strong><small>'+e(tracker.regionName)+' · '+e(tracker.name)+'</small><small>'+e(status)+'</small></div><div class="fl-row">'+button(tracker.status==='retry'?'Renew trail':tracker.here?'Find encounter':'Travel to habitat','track-route','','fl-primary')+button('Clear','clear-tracker')+'</div></div>';
 }
 function migrationAtlas(){
  const prefix=campaign.region+'|'+(campaign.sector||0)+'|';
  const sector=campaign.region*3+(campaign.sector||0);
  const districtName=id=>C.DISTRICTS[Math.floor(id/3)][id%3];
  const entries=Object.entries(campaign.migrationDiscoveries||{}).filter(([key,entry])=>
   key.startsWith(prefix)||entry.fromSector===sector||entry.toSector===sector).map(([,entry])=>entry);
  if(!entries.length)return '';
  return '<details><summary>Discovered migration routes · '+entries.length+'</summary><div class="fl-list">'+
   entries.sort((a,b)=>b.day-a.day).map(entry=>{
    const route=entry.fromSector==null?[entry.from.join(', '),entry.to.join(', ')]:
     [districtName(entry.fromSector),districtName(entry.toSector)];
    return '<div><strong>'+e(campaign.dex[entry.id]?.seen?SPECIES.get(entry.id)?.name:'Unidentified wildlife')+
     '</strong><span>'+e(entry.season)+' · '+e(route.join(' → '))+'</span></div>';
   }).join('')+'</div></details>';
 }
 function collectionMenu(){
  const collection=C.collectionProgress(campaign),goals=C.postgameObjectives(campaign);
  const tasks=goals.map(g=>'<div class="fl-collection-item"><span><strong>'+e(g.name)+'</strong><small>'+e(g.description||'')+' · '+e(g.value)+'</small><small>'+e(rewardText(g.reward,g.items))+'</small></span>'+(g.claimed?'<small>Claimed</small>':g.done?button('Claim','claim-postgame',g.id,'fl-primary'):'<small>In progress</small>')+'</div>').join('');
  const groups=C.REGIONS.map(region=>{
   const habitats=collection.habitats.filter(h=>h.region===region.id),caught=habitats.reduce((n,h)=>n+h.caught,0),total=habitats.reduce((n,h)=>n+h.total,0);
   return '<details class="fl-habitat-group" '+(region.id===campaign.region?'open':'')+'><summary>'+e(region.name)+' · '+caught+'/'+total+'</summary><div class="fl-list">'+habitats.map(h=>'<div class="fl-collection-item"><span><strong>'+e(h.name)+'</strong><small>'+h.caught+'/'+h.total+' documented · '+h.seen+' seen</small>'+bar(h.caught,h.total)+'</span>'+button('View','habitat-detail',h.region+':'+h.sector)+(h.complete&&campaign.finished&&!h.claimed?button('Claim','claim-habitat',h.region+':'+h.sector,'fl-primary'):h.claimed?'<small>Claimed</small>':'')+'</div>').join('')+'</div></details>';
  }).join('');
  showModal('Regional field research','<p>'+collection.caught+'/'+collection.total+' species caught · '+collection.completedHabitats+'/'+collection.habitats.length+' habitats complete</p>'+bar(collection.caught,collection.total)+trackerPanel(collection.tracker)+'<div class="fl-collection-layout"><section><h3>Habitat atlas</h3>'+groups+'</section><section>'+(campaign.finished?'<h3>Champion research</h3><div class="fl-list">'+tasks+'</div>':'<h3>Champion research</h3><p>Earn the championship to unlock targeted expeditions and regional research rewards.</p>')+'</section></div>','collection');
 }
 function habitatMenu(region,sector){
  const habitat=C.collectionProgress(campaign).habitats.find(h=>h.region===region&&h.sector===sector);if(!habitat)return;
  const table=C.encounterTable(region,sector,campaign.finished),totalWeight=table.reduce((sum,row)=>sum+row.weight,0),residents=habitat.species.map(id=>{
   const s=SPECIES.get(id),entry=campaign.dex[id],known=entry?.seen||entry?.caught||campaign.finished,row=table.find(r=>r.id===id);
   return '<article class="fl-creature">'+(known?portrait(id):'<span class="fl-unknown">?</span>')+'<strong>#'+String(id).padStart(3,'0')+' '+e(known?s.name:'Unknown')+'</strong><small>'+(entry?.caught?'Caught':entry?.seen?'Seen':'Unseen')+'</small>'+(row?'<small>Lv. '+row.min+'–'+row.max+' · '+Math.round(row.weight/totalWeight*100)+'% daytime</small>':'<small>Rare or later discovery</small>')+'<div>'+s.types.map(t=>known?badge(t):'').join('')+'</div>'+(campaign.finished?button('Track','track-species',id,entry?.caught?'':'fl-primary'):'')+'</article>';
  }).join('');
  const encounterRows=(medium,hour)=>{
   const entries=C.encounterTable(region,sector,campaign.finished,{medium,hour}),total=entries.reduce((sum,row)=>sum+row.weight,0);
   return entries.map(row=>{
    const species=SPECIES.get(row.id),seen=campaign.dex[row.id]?.seen||campaign.finished;
    return '<div><span><strong>'+e(seen?species.name:'#'+String(row.id).padStart(3,'0')+' · Undiscovered')+'</strong><small>Level '+row.min+'–'+row.max+'</small></span><b>'+Math.round(row.weight/total*100)+'%</b></div>';
   }).join('');
  };
  const encounterDetails='<details><summary>Encounter tables · day, night and water</summary><h3>Daytime</h3><div class="fl-list">'+encounterRows('land',12)+'</div><h3>Night</h3><div class="fl-list">'+encounterRows('land',22)+'</div><h3>Swimming</h3><div class="fl-list">'+encounterRows('water',12)+'</div></details>';
  showModal(habitat.name,'<p>'+e(habitat.regionName)+' · '+habitat.caught+'/'+habitat.total+' documented</p>'+bar(habitat.caught,habitat.total)+'<p>'+e(rewardText(habitat.reward,habitat.items))+'</p>'+encounterDetails+'<div class="fl-grid fl-habitat-species">'+residents+'</div><div class="fl-row">'+(habitat.complete&&campaign.finished&&!habitat.claimed?button('Claim habitat reward','claim-habitat',region+':'+sector,'fl-primary'):'')+button('Back to research','menu','collection')+'</div>','habitat');
 }
 function nurseryMenu(){
  if(!N.nurseryUnlocked(campaign)){showModal('Field nursery','<p>Earn two keeper medals to unlock a nursery. Compatible companions can pass on their natural individual values, abilities, personalities and egg techniques.</p>','nursery');return;}
  const parents=N.nurseryParents(campaign).sort((a,b)=>name(a.id).localeCompare(name(b.id))||a.level-b.level),state=N.nurseryState(campaign);
  if(!parents.some(v=>v.uid===nurseryDraft.parents[0]))nurseryDraft.parents[0]=parents[0]?.uid||'';
  const first=parents.find(v=>v.uid===nurseryDraft.parents[0]);
  if(!parents.some(v=>v.uid===nurseryDraft.parents[1])||nurseryDraft.parents[1]===first?.uid){nurseryDraft.parents[1]=parents.find(v=>N.breedCompatibility(first,v).ok)?.uid||parents.find(v=>v.uid!==first?.uid)?.uid||'';}
  const eggs=state.eggs.map(egg=>{
   const ready=egg.distance>=egg.required;
   return '<div class="fl-nursery-egg"><span class="fl-egg-icon" aria-hidden="true"></span><div><strong>'+e(egg.species.map(name).join(' / '))+' egg</strong><small>'+Math.floor(egg.distance)+' / '+egg.required+' m surveyed</small>'+bar(egg.distance,egg.required,'#e4cb83')+'</div>'+(ready?button('Hatch','hatch-egg',egg.id,'fl-primary'):'<small>Incubating</small>')+'</div>';
  }).join('');
  const preview=N.nurseryPreview(campaign,...nurseryDraft.parents,...nurseryDraft.gear);
  const parentCards=[0,1].map(i=>{
   const current=parents.find(v=>v.uid===nurseryDraft.parents[i]),species=current?SPECIES.get(current.id):null;
   return '<div class="fl-nursery-parent"><label>Parent '+(i+1)+'<select data-fl-change="nursery-parent" data-slot="'+i+'"><option value="">Choose companion</option>'+parents.map(v=>'<option value="'+e(v.uid)+'" '+(v.uid===current?.uid?'selected':'')+'>'+e(name(v.id))+' · Lv. '+v.level+' · '+e(v.gender)+'</option>').join('')+'</select></label>'+(current?'<div class="fl-profile">'+portrait(current.id,current.shiny,current.gender)+'<div><strong>'+e(name(current.id))+'</strong><small>'+e(species.eggs.map(g=>N.EGG_GROUPS[g]).join(' / '))+'</small><small>Natural IVs '+current.iv.join(' · ')+'</small></div></div>':'')+'<label>Inheritance equipment<select data-fl-change="nursery-gear" data-slot="'+i+'"><option value="0">None</option>'+Object.keys(N.NURSERY_GEAR).map(Number).filter(id=>campaign.inventory[id]>0).map(id=>'<option value="'+id+'" '+(nurseryDraft.gear[i]===id?'selected':'')+'>'+e(ITEMS.get(id).name)+' · '+campaign.inventory[id]+' owned</option>').join('')+'</select></label></div>';
  }).join('');
  const gear=Object.entries(N.NURSERY_GEAR).map(([id,gear])=>'<div><span><strong>'+e(ITEMS.get(Number(id)).name)+'</strong><small>'+e(gear.description)+'</small><small>'+gear.cost+' credits · '+(campaign.inventory[id]||0)+' owned</small></span><button type="button" data-fl="buy-nursery-gear" data-value="'+id+'" '+(campaign.money<gear.cost?'disabled':'')+'>Buy</button></div>').join('');
  showModal('Field nursery','<p>'+state.eggs.length+'/'+N.MAX_INCUBATORS+' incubators · '+state.hatched+' hatched · '+campaign.money+' credits · '+campaign.materials.food+' rations</p>'+(N.nurseryWarmth(campaign)>1?'<p class="fl-muted">A companion’s warmth doubles incubation progress.</p>':'')+'<section class="fl-nursery-incubators"><h3>Incubators</h3>'+(eggs||'<p class="fl-muted">No eggs yet. Explore the field to incubate new eggs.</p>')+'</section><h3>Plan a new egg</h3><div class="fl-nursery-parents">'+parentCards+'</div><div class="fl-nursery-preview">'+(preview.ok?'<strong>'+e(preview.species.map(name).join(' / '))+'</strong><p>'+preview.ivCount+' inherited natural IVs · '+(preview.natureInherited?'Inherited nature':'Random nature')+' · '+preview.distance+' m incubation</p><small>'+N.NURSERY_FEE+' credits and 1 ration</small>'+button('Start incubation','start-egg','','fl-primary'):'<p>'+e(preview.reason)+'</p>')+'</div><details><summary>Inheritance equipment shop</summary><p>These reusable tools guide the next egg’s inheritance.</p><div class="fl-list">'+gear+'</div></details>','nursery');
 }
 function worldAtlas(){
  const routeNames=['Settlement','Wild route','Regional trial'];
  const cards=C.REGIONS.map(r=>{
   const unlocked=C.regionUnlocked(campaign,r.id);
   const districtCards=C.DISTRICTS[r.id].map((district,sector)=>{
    const current=campaign.region===r.id&&(campaign.sector||0)===sector&&!campaign.site;
    const action=unlocked?'atlas-travel':'';
    return '<button class="fl-atlas-district '+(current?'active':'')+'" '+(action?'data-fl="'+action+'" data-value="'+r.id+':'+sector+'"':'disabled')+'><canvas width="96" height="64" data-atlas-region="'+r.id+'" data-atlas-sector="'+sector+'"></canvas><small>'+routeNames[sector]+'</small><strong>'+e(district)+'</strong></button>';
   }).join('<span class="fl-atlas-connector" aria-hidden="true">→</span>');
   return '<section class="fl-atlas-region" data-atlas-card="'+r.id+'"><div class="fl-atlas-title"><strong>'+e(r.name)+'</strong><small>'+e(C.WORLD_REGIONS[r.id].size)+' · '+(unlocked?'Open':'Locked')+' · Lv. '+r.level+'</small></div><div class="fl-atlas-path">'+districtCards+'</div><small class="fl-atlas-site">Optional expedition · '+e(C.SITES[r.id].name)+' · '+(campaign.missions?.['site-relic-'+r.id]?'Recovered':'2 levels')+'</small><div class="fl-atlas-site-floors">'+C.SITES[r.id].floors.map((floor,i)=>'<div class="fl-atlas-floor '+(campaign.site&&campaign.region===r.id&&campaign.site.floor===i?'active':'')+'"><canvas width="102" height="75" data-site-region="'+r.id+'" data-site-floor="'+i+'"></canvas><small>'+e(floor)+'</small></div>').join('')+'</div></section>';
  }).join('<div class="fl-atlas-down" aria-hidden="true">↓</div>');
  return '<div class="fl-overworld-chart"><canvas width="720" height="420" data-overworld-chart aria-label="World map with nine connected regions"></canvas><small>Solid routes: open · Dashed routes: future expeditions · Red: your region · Cyan on district previews: charted migrations · Amber: scenic trails</small></div><div class="fl-world-atlas">'+cards+'</div>';
 }
 let atlasWorker=null;
 function paintWorldAtlas(){
  const chart=modal.querySelector('[data-overworld-chart]');
  drawWorldMap(chart,C.REGIONS,campaign);
  const canvases=[...modal.querySelectorAll('[data-atlas-region],[data-site-region]')];
  const requests=canvases.map(canvas=>canvas.hasAttribute('data-site-region')?
   {region:Number(canvas.dataset.siteRegion),sector:1,floor:Number(canvas.dataset.siteFloor)}:
   {region:Number(canvas.dataset.atlasRegion),sector:Number(canvas.dataset.atlasSector),floor:null});
  const snapshot=JSON.parse(JSON.stringify(campaign));
  const painted=new Set();
  function paint(index,{width,height,cells,landmarks,relief,trail}){
   const canvas=canvases[index];if(!canvas.isConnected)return;
   painted.add(index);
   const ctx=canvas.getContext('2d'),sx=canvas.width/width,sy=canvas.height/height;
   for(let i=0;i<cells.length;i++){
    const x=i%width*sx,y=Math.floor(i/width)*sy,shade=relief[i];
    ctx.fillStyle=trail[i]?'#edd27d':previewColor(cells[i]);ctx.fillRect(x,y,sx,sy);
    if(shade){
     ctx.fillStyle=shade>0?'#fff2c9':'#243149';ctx.globalAlpha=Math.abs(shade)/75;
     ctx.fillRect(x,y,sx,sy);ctx.globalAlpha=1;
    }
   }
   for(const [x,y,gate] of landmarks){
    ctx.fillStyle=gate?'#f5cb55':'#fff4de';ctx.fillRect(x*sx-1,y*sy-1,3,3);
   }
   const {region,sector,floor}=requests[index];
   if(floor===null){
    const prefix=region+'|'+sector+'|',seen=new Set();
    for(const [key,entry] of Object.entries(snapshot.migrationDiscoveries||{})){
     const sectorId=region*3+sector,crossing=entry.fromSector!=null;
     if(crossing&&entry.fromSector!==sectorId&&entry.toSector!==sectorId)continue;
     let {from,to}=entry;
     if(crossing){
      const outgoing=sectorId===entry.fromSector;
      const [x,y]=outgoing?from:to;
      const edge=x===1?-.5:width-.5;
      from=outgoing?[x,y]:[edge,y];
      to=outgoing?[edge,y]:[x,y];
     }
     const coordinates=[from,to].join('|');
     if((!crossing&&!key.startsWith(prefix))||seen.has(coordinates))continue;
     seen.add(coordinates);
     const x1=(from[0]+.5)*sx,y1=(from[1]+.5)*sy,x2=(to[0]+.5)*sx,y2=(to[1]+.5)*sy;
     ctx.save();ctx.strokeStyle='#83ffff';ctx.lineWidth=1.4;ctx.setLineDash([2,1]);
     ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
     ctx.fillStyle='#83ffff';ctx.fillRect(x2-1,y2-1,2,2);ctx.restore();
    }
   }
   if(region===snapshot.region&&sector===(snapshot.sector||0)&&floor===(snapshot.site?.floor??null)){
    ctx.fillStyle='#d64c35';ctx.fillRect(snapshot.position.x*sx-1,snapshot.position.y*sy-1,3,3);
   }
  }
  function fallback(){
   let index=0;
   function next(){
    if(!chart.isConnected)return;
    while(painted.has(index))index++;
    if(index>=requests.length)return;
    paint(index,atlasPreview(snapshot,requests[index]));
    index++;requestAnimationFrame(next);
   }
   requestAnimationFrame(next);
  }
  atlasWorker?.terminate();atlasWorker=null;
  try{
   const worker=new Worker(new URL('./atlas-worker.js',import.meta.url),{type:'module'});
   atlasWorker=worker;
   worker.onmessage=({data:{index,preview}})=>{
    paint(index,preview);
    if(index===requests.length-1||!chart.isConnected){worker.terminate();if(atlasWorker===worker)atlasWorker=null;}
   };
   worker.onerror=()=>{worker.terminate();if(atlasWorker===worker)atlasWorker=null;fallback();};
   worker.postMessage({campaign:snapshot,requests});
  }catch{fallback();}
 }
 function openMenu(kind){if(!campaign&&kind!=='arena')return;const v=campaign?.team[selected]||campaign?.team[0];if(kind==='team'){
 const s=SPECIES.get(v.id),moves=[...new Map([...availableMoves(s,v.level,{tm:true}),...v.moves.map(id=>MOVES.get(id)).filter(Boolean)].map(m=>[m.id,m])).values()];showModal('Your team','<div class="fl-team-layout"><div>'+campaign.team.map(statusCard).join('')+'</div><div><div class="fl-profile">'+portrait(v.id,v.shiny,v.gender)+'<div><h3>'+e(s.name)+' · Lv. '+v.level+'</h3>'+s.types.map(badge).join('')+'<p>'+e(ABILITIES[v.ability]||'Ability')+' · '+e(v.gender)+(v.shiny?' · Shiny':'')+(v.held?' · '+e(ITEMS.get(v.held)?.name):'')+'</p><small>'+e(abilityDescription(v.ability))+'</small></div></div>'+stats(v)+passiveDetails(s,v.ability)+'<small>EXP '+v.experience+' / '+xpFor(s,Math.min(100,v.level+1))+'</small><p>Nature: '+e(NATURES[v.nature||0])+(v.mintNature!==undefined&&v.mintNature!==v.nature?' · Mint: '+e(NATURES[v.mintNature]):'')+' · Friendship '+(v.friendship||0)+'</p>'+(v.held?'<p>'+e(heldDescription(v.held))+' '+button('Unequip','unequip')+'</p>':'')+'<details><summary>Individual and effort values</summary><div class="fl-list">'+STAT_NAMES.map((label,i)=>'<div><span>'+e(label)+'</span><small>IV '+(v.iv?.[i]||0)+(v.hyperTrained?.[i]?' → 31 (trained)':' / 31')+' · EV '+(v.ev?.[i]||0)+' / 252</small></div>').join('')+'</div></details><h3>Equipped powers</h3>'+Array.from({length:4},(_,i)=>'<label class="fl-select-row">'+(i+1)+'<select data-fl-change="equip" data-slot="'+i+'"><option value="">Empty</option>'+moves.map(m=>'<option value="'+m.id+'" '+(v.moves[i]===m.id?'selected':'')+'>'+e(m.name)+' · '+e(TYPES[m.type])+'</option>').join('')+'</select></label>'+moveDetails(v.moves[i])).join('')+evolutionPanel(v)+button('Make active','lead',v.uid,'fl-primary')+button('Move to storage','store',v.uid,'fl-secondary')+'</div></div>','team');}
 else if(kind==='storage')showModal('Creature storage','<div class="fl-grid">'+campaign.storage.map(v=>button(portrait(v.id,v.shiny,v.gender)+'<strong>'+e(name(v.id))+'</strong><small>Lv. '+v.level+' · '+Math.round(v.hp)+' HP</small>','withdraw',v.uid,'fl-creature')).join('')+(campaign.storage.length?'':'<p>No creatures in storage.</p>')+'</div>','storage');
 else if(kind==='collection')collectionMenu();
 else if(kind==='dex')showModal('Field journal','<p>'+C.collectionProgress(campaign).caught+' / 151 caught · '+C.collectionProgress(campaign).seen+' seen</p><div class="fl-row">'+button('Habitat atlas','menu','collection','fl-primary')+'</div><input class="fl-search" data-fl-search="dex" placeholder="Search species or number"><div class="fl-grid fl-dex">'+[...SPECIES.values()].map(s=>button((campaign.dex[s.id]?.seen||campaign.finished?portrait(s.id):'<span class="fl-unknown">?</span>')+'<strong>#'+String(s.id).padStart(3,'0')+' '+e(campaign.dex[s.id]?.seen||campaign.finished?s.name:'Unknown')+'</strong><small>'+(campaign.dex[s.id]?.caught?'Caught':campaign.dex[s.id]?.seen?'Seen':'Unseen')+'</small>','dex-detail',s.id,'fl-creature')).join('')+'</div>','dex');
 else if(kind==='bag'){const rows=Object.entries(campaign.inventory).filter(([,n])=>n>0).map(([id,count])=>({id:Number(id),count}));showModal('Inventory','<p>Credits '+campaign.money+' · Select a companion to use supplies.</p><label>Target <select data-fl-change="bag-target">'+campaign.team.map((p,i)=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+e(name(p.id))+'</option>').join('')+'</select></label><input class="fl-search" data-fl-search="bag" placeholder="Find an item">'+(itemGroups(rows,({id,count})=>'<div class="fl-search-row"><span><strong>'+e(ITEMS.get(id)?.name)+' ×'+count+'</strong><small>'+e(itemDescription(id))+'</small></span>'+(BALLS.includes(id)?'<small>Wild duel</small>':button(HELD_ITEMS.includes(id)?'Equip':'Use','use',id))+'</div>')||'<p>Your bag is empty.</p>'),'bag');}
 else if(kind==='map'){showModal('Regional map','<p>Current district · '+e(C.sectorName(campaign))+'</p><small>Settlement → route → regional trial → next settlement</small><p>Next expansion · '+e(C.EXPANSION.name)+' · planned ferry from '+e(C.DISTRICTS[C.EXPANSION.departureRegion][0])+'</p>'+[world?.biomeConnections?.previous,world?.biomeConnections?.next].filter(route=>route?.length>2).map(route=>'<small>Climate corridor: '+e(route.join(' → '))+'</small>').join('')+trackerPanel()+migrationAtlas()+worldAtlas()+'<div class="fl-row">'+C.DISTRICTS[campaign.region].map((d,i)=>button(e(d),'sector',i,i===(campaign.sector||0)?'fl-primary':'')).join('')+'</div><div class="fl-region-list">'+C.REGIONS.map(r=>button('<span class="fl-region-num">'+(r.id+1)+'</span><span><strong>'+e(r.name)+'</strong><small>'+e(C.WORLD_REGIONS[r.id].size)+' · '+e(r.chapter)+' · Lv. '+r.level+'</small></span><span>'+(campaign.medals.includes(r.id)?'✓':C.regionUnlocked(campaign,r.id)?'Open':'🔒')+'</span>','region',r.id,'fl-region '+(r.id===campaign.region?'active':''))).join('')+'</div>','map');paintWorldAtlas();}
 else if(kind==='travel'){
  const options=C.travelOptions(campaign,world);
  showModal('Travel','<p>Walk as a trainer, or call on a companion to cross special terrain. Press F to cycle available modes.</p><div class="fl-list">'+Object.keys(travelLabels).map(mode=>{
   const option=options.find(o=>o.mode===mode),current=(campaign.travelMode||'walk')===mode;
   return '<div><span><strong>'+e(travelLabels[mode])+'</strong><small>'+e(travelDetails[mode])+'</small><small>'+e(option?.companion?name(option.companion.id):mode==='walk'?'Trainer':mode==='swim'?'Requires water nearby and a swimming companion':'Requires a compatible companion')+'</small></span><button data-fl="select-travel" data-value="'+mode+'" '+(!option||current||mode!=='walk'&&campaign.survival.energy<5?'disabled':'')+' class="'+(current?'active':'')+'">'+(current?'Active':'Use')+'</button></div>';
  }).join('')+'</div>','travel');
 }
 else if(kind==='craft')showModal('Camp & crafting','<div class="fl-materials">'+C.MATERIALS.map(x=>'<span>'+e(x)+' <b>'+campaign.materials[x]+'</b></span>').join('')+'</div><div class="fl-list">'+C.RECIPES.map(r=>'<div><span><strong>'+e(r.name)+'</strong><small>'+Object.entries(r.cost).map(([k,n])=>n+' '+k).join(' · ')+'<br>'+e(r.requires?'Requires nearby '+r.requires:r.uses||'Field supplies')+'</small></span><button data-fl="craft" data-value="'+r.id+'" '+(!C.canCraft(campaign,r.id)?'disabled':'')+'>'+(C.hasStructure(campaign,r.id)?'Built':'Craft')+'</button></div>').join('')+'</div><div class="fl-row">'+button('Rest','rest','','fl-primary')+button('Eat','eat')+button('Drink','drink')+'</div>','craft');
 else if(kind==='shop'){
  const supply=C.marketSupply(campaign);
  const notice=supply.delayed?'Weather has delayed imported stock.':'Regional specialties restock at dawn.';
  showModal('Supply post','<p>'+campaign.money+' credits · '+notice+'</p><input class="fl-search" data-fl-search="shop" placeholder="Find supplies">'+itemGroups(C.shopItems(campaign),it=>{
   const stock=it.stock===undefined?'':it.stock?' · '+it.stock+' in stock':' · Sold out until dawn';
   return '<div class="fl-search-row"><span><strong>'+e(it.name)+'</strong><small>'+e(itemDescription(it.id))+
    (it.seasonal?' · Seasonal price':it.regional?' · Local price':'')+'<br>'+it.cost+' credits · '+(campaign.inventory[it.id]||0)+' owned'+stock+
    '</small></span><button data-fl="buy" data-value="'+it.id+'" '+(campaign.money<it.cost||it.stock===0?'disabled':'')+'>Buy</button></div>';
  }),'shop');
 }
 else if(kind==='clinic')showModal('Field clinic','<p>Restore all team HP, status conditions and move PP.</p>'+button('Heal team','heal','','fl-primary'),'clinic');
 else if(kind==='tower')showModal('Battle tower','<h3>Floor '+(campaign.tower+1)+'</h3><p>Each floor raises the level and size of the opposing team. Heal and prepare between battles.</p>'+button('Enter tower','tower-start','','fl-primary'),'tower');
 else if(kind==='records'){
  const total=Math.floor(campaign.playtime||0),research=C.researchProgress(campaign),caches=C.explorationProgress(campaign);
  const rows=[['Expedition time',Math.floor(total/60)+'m '+total%60+'s'],['District trials',campaign.medals.length+'/9'],['Field reports',research.completed+'/'+research.total],['District research completed',research.districts+'/9'],['Survey caches',caches.found+'/'+caches.total],['Wild captures',campaign.captures],['Wins',campaign.wins],['Losses',campaign.losses],['Rescues',campaign.rescues||0],['Tower floor',campaign.tower+1],['Shiny companions',[...campaign.team,...campaign.storage].filter(v=>v.shiny).length],['Species registered',Object.values(campaign.dex).filter(v=>v.caught).length+'/151']];
  showModal('Expedition records','<div class="fl-list">'+rows.map(([label,value])=>'<div><strong>'+e(label)+'</strong><span>'+e(value)+'</span></div>').join('')+'</div>','records');
 }
 else if(kind==='ecology'){
  const biome=C.localBiome(world,campaign.position.x,campaign.position.y),calendar=C.fieldCalendar(campaign.playtime),climate=C.localClimate(world,campaign.position.x,campaign.position.y);
  const observation=C.fieldObservation(campaign,world);
  const survey=observation?'<h3>'+e(observation.name)+'</h3><p>'+e(observation.hint)+'</p>'+
   (observation.recorded?'<p>Observation recorded today.</p>':observation.eligible?button('Record observation · 30 credits','record-observation','','fl-primary'):''):'';
  const disturbance=world.disturbance;
  const descriptions={
   flood:'Floodwater has softened some riverbanks.',
   frost:'Shallow lake edges may be frozen.',
   drought:'Dry patches have formed on exposed ground.',
   wildfire:'A recent fire left charred ground and bare trees.',
   storm:'Rough surf has stripped sand from exposed sections of coast.'
  };
  const landscape=[...(disturbance?.observed||[])].map(([id,age])=>'<p>'+e(age>0?
   id==='wildfire'?'The burn scar is recovering. Look for new shoots.':
   id==='storm'?'Sand is returning to the eroded coast.':'The landscape is recovering from yesterday’s weather.':
   descriptions[id])+'</p>').join('');
  const residents=C.localResidents(campaign,world);
  const hour=dayHour(campaign.playtime);
  const wildlife=residents?.rows.length?'<h3>Wildlife in this plot</h3><p>Habitat capacity '+residents.parcel.capacity+
   ' · Food '+residents.parcel.food+' · Shelter '+residents.parcel.shelter+' · Nearby flowers '+residents.parcel.flowering+' · Potential prey '+residents.web.prey+' · Predator species '+residents.web.hunters+'</p><div class="fl-list">'+
   residents.rows.map(({id,population,potential,migration})=>{
    const identified=Boolean(campaign.dex[id]?.seen),profile=faunaProfile(id);
    const timing=identified&&population>0
     ?[isFaunaActive(profile,hour)?'Active now':'Usually active: '+profile.activity,
       profile.breeding===calendar.season?'Breeding season':''].filter(Boolean).join(' · '):'';
    return '<div><strong>'+e(identified?SPECIES.get(id).name:'Unidentified wildlife')+
     '</strong><span>'+population+'/'+potential+' estimated'+(population<potential?' · recovering':'')+
     (migration?' · '+(migration.amount>0?'Arriving from ':'Moving toward ')+e(migration.biome):'')+
     (timing?' · '+e(timing):'')+'</span></div>';
   }).join('')+'</div>':
   '<p>Visit tall grass or a body of water to survey a wildlife population.</p>';
  const tracking=C.migrationSurvey(campaign,world).some(({key})=>!campaign.migrationDiscoveries?.[key]);
  const planting=biome&&!world.interior&&world.ecology?C.restorationSites(campaign,world)
   .find(({x,y})=>x===Math.floor(campaign.position.x)&&y===Math.floor(campaign.position.y)):null;
  const plantingStage=planting&&(planting.growth<3?'Seedlings':planting.growth<8?'Young plants':'Established vegetation');
  showModal('Ecology journal','<p>'+e(calendar.season)+' · Day '+calendar.dayInSeason+' · Year '+calendar.year+' · '+(campaign.ecologyReports||0)+' observations</p>'+survey+landscape+wildlife+(tracking?button('Chart migration routes','chart-migration','','fl-secondary'):'')+
   (biome?'<h3>'+e(biome.name)+'</h3><p>Typical temperature '+biome.temperature+' °C · Moisture '+biome.moisture+'/100</p>'+(climate?'<p>Here: '+climate.temperature+' °C · '+climate.moisture+'% ground moisture · '+climate.altitude+' m elevation · '+(climate.slope>=14?'Steep slope':climate.slope>=6?'Gentle slope':'Level ground')+'</p>':'')+'<p>Weather: '+e(world.weather)+' · Tomorrow: '+e(C.regionalWeather(campaign.seed,campaign.region,campaign.playtime+720))+'</p>'+
    '<p>Local plants: '+e(biome.plants.join(', ')||'Submerged habitat')+'</p>'+
    '<p>Seedlings grow faster during a bloom and more slowly after harsh weather. Established plants can spread to clear ground nearby.</p>'+
    (planting?'<p>Restoration here · '+e(plantingStage)+' · '+Math.floor(planting.growth*100/8)+'% grown</p>':C.canRestore(campaign,world)?button('Plant seedlings · 2 fiber','restore-habitat','','fl-primary'):'<p>Find an unobstructed grassy or muddy plot and bring 2 fiber.</p>'):'<p>Open this journal while exploring the surface to survey the local habitat.</p>'),'ecology');
 }
 else if(kind==='mission'){
  const m=C.getMission(campaign),q=m.research,research=C.researchProgress(campaign),sites=C.siteProgress(campaign),brief=C.briefing(campaign);
  const reward=q.reward+' credits · '+C.fieldXPPreview(campaign,.65)+' team EXP · '+Object.entries(q.items).map(([id,count])=>count+' × '+ITEMS.get(Number(id)).name).join(' · ');
  const tasks=q.tasks.map(t=>'<div><span>'+(t.done?'✓':'○')+' '+e(t.name)+'</span><strong>'+e(t.value)+'</strong></div>').join('');
  const contact=C.reportContact(campaign,world),following=fieldGuide?.key===campaign.region+':'+(campaign.sector||0);
  const directions=contact&&!q.claimed?'<p>'+e(campaign.inside?'Exit to find '+q.person:q.person+' · near '+contact.landmark)+'</p>'+
   button(following?'Clear guidance':'Show walking route','report-guide','','fl-secondary'):'';
  const status=q.claimed?'Report complete':q.done?'Ready to collect from '+q.person:'Speak with '+q.person+' at '+C.sectorName(campaign);
  const staff=world.routineNpcs?.length?'<details><summary>Local schedules</summary><div class="fl-list">'+
   world.routineNpcs.map(npc=>'<div><strong>'+e(npc.name)+' · '+e(npc.role)+'</strong><small>'+
    e(npc.activity)+' · Work near '+e(npc.workName)+' · Shelter near '+e(npc.homeName)+'</small></div>').join('')+'</div></details>':'';

  showModal(m.title,'<div class="fl-side-section"><p class="fl-eyebrow">CHAPTER BRIEFING</p><h3>'+e(brief.title)+'</h3><p>'+e(brief.person)+' · '+e(brief.text)+'</p>'+(brief.choice?'<p><strong>Approach</strong> '+e(brief[brief.choice])+'</p>':'<p>Choose your approach and receive a field kit. The choice changes your expedition reward.</p><div class="fl-list">'+button(e(brief.research)+' · Research kit','briefing-choice','research','fl-primary')+button(e(brief.logistics)+' · Logistics kit','briefing-choice','logistics','fl-secondary')+'</div>')+'</div><p>'+e(m.description)+'</p>'+m.tasks.map(t=>'<p>'+(t.done?'✓':'○')+' '+e(t.name)+' '+e(t.value||'')+'</p>').join('')+
   '<div class="fl-side-section"><h3>Optional expeditions · '+sites.found+'/'+sites.total+'</h3><p>'+e(C.SITES[campaign.region].name)+' · '+(campaign.missions?.['site-relic-'+campaign.region]?'Archive recovered':'Entrance on '+e(C.DISTRICTS[campaign.region][1]))+'</p></div><div class="fl-side-section"><p class="fl-eyebrow">FIELD RESEARCH · '+research.current+'/3 REPORTS</p><h3>'+e(q.name)+'</h3><p><strong>'+e(status)+'</strong></p>'+directions+'<p>'+e(q.intro)+'</p><div class="fl-list">'+tasks+'</div>'+(q.claimed?'<p><strong>Rewards collected</strong></p>':'<p><strong>Reward</strong> '+e(reward)+'</p>')+(q.claimed?'<p>'+e(q.ending)+'</p>':q.bonus?'<small>Includes '+q.bonus+' bonus credits and 3 Ultra Balls for completing all district reports.</small>':'<small>Complete all three district reports to earn a research bonus.</small>')+'</div>'+
   staff+(campaign.storyLog?.[campaign.region]?'<h3>Expedition log</h3>'+Object.values(campaign.storyLog[campaign.region]).map(line=>'<p>'+e(line)+'</p>').join(''):''),'mission');
 }
 }
 function arenaMenu(){saveDraft();releaseNetwork();stopLobby();screen='home';battle=null;refresh();const teams=teamDraft.map((t,i)=>'<article><h3>Player '+(i+1)+'</h3><div class="fl-draft">'+t.map((id,j)=>button(portrait(id)+'<small>'+e(name(id))+' ⚙</small>','draft-edit',i+':'+j,'fl-creature')).join('')+'</div>'+button('Select creatures','draft-select',i,i===draftSide?'fl-primary':'')+'</article>').join('');showModal('Team arena','<p>Choose up to six creatures per team. All are set to level 50 with fixed IVs. Teams are saved on this device.</p><div class="fl-draft-teams">'+teams+'</div><div class="fl-row"><label>Arena <select data-fl-change="arena">'+ARENAS.map(a=>'<option value="'+a.id+'" '+(a.id===arenaChoice?'selected':'')+'>'+e(a.name)+'</option>').join('')+'</select></label>'+button('Quick teams','quick-teams')+button('Fight AI','arena-ai','','fl-primary')+button('Local PvP','arena-pvp','','fl-primary')+(sb?button('Online PvP','online','','fl-secondary'):'')+'</div><input class="fl-search" data-fl-search="draft" placeholder="Find a creature"><div class="fl-grid fl-draft-grid">'+[...SPECIES.values()].map(s=>button(portrait(s.id)+'<strong>'+e(s.name)+'</strong><small>'+s.types.map(t=>e(TYPES[t])).join(' / ')+'</small>','draft-add',s.id,'fl-creature')).join('')+'</div>','arena');}
 function editDraft(sideIndex,slot){saveDraft();draftDetail={sideIndex,slot};const id=teamDraft[sideIndex][slot],species=SPECIES.get(id),v=buildIndividual(id,123+slot,draftBuild[sideIndex][slot]||{}),config=draftBuild[sideIndex][slot]||{};
  const moves=legalMoves(id);const choice=(field,values,current)=>'<select data-fl-change="draft-field" data-field="'+field+'">'+values.map(([value,label])=>'<option value="'+e(value)+'" '+(String(value)===String(current)?'selected':'')+'>'+e(label)+'</option>').join('')+'</select>';
  showModal('Configure '+species.name,'<div class="fl-profile">'+portrait(id,v.shiny,v.gender)+'<div><h3>'+e(species.name)+'</h3>'+species.types.map(badge).join('')+'</div></div>'+stats(v)+passiveDetails(species,v.ability)+'<h3>Moves</h3>'+Array.from({length:4},(_,i)=>'<label class="fl-select-row">'+(i+1)+'<select data-fl-change="draft-move" data-slot="'+i+'"><option value="">Empty</option>'+moves.map(m=>'<option value="'+m.id+'" '+(v.moves[i]===m.id?'selected':'')+'>'+e(m.name)+' · '+e(TYPES[m.type])+' · '+m.power+'</option>').join('')+'</select></label>'+moveDetails(v.moves[i])).join('')+'<div class="fl-list"><div><span>Ability</span>'+choice('ability',species.abilities.map(a=>[a,ABILITIES[a]]),config.ability||v.ability)+'</div><div><span>Nature</span>'+choice('nature',NATURES.map((n,i)=>[i,n]),config.nature??v.nature)+'</div><div><span>EV training</span>'+choice('ev',Object.keys(EV_PROFILES).map(x=>[x,x]),config.ev||'balanced')+'</div><div><span>Held item</span>'+choice('held',[[0,'None'],...HELD_ITEMS.map(i=>[i,ITEMS.get(i).name])],config.held||0)+'</div>'+(species.gender>0&&species.gender<8?'<div><span>Gender</span>'+choice('gender',[['male','Male'],['female','Female']],v.gender)+'</div>':'')+'<div><span>Appearance</span>'+choice('shiny',[[false,'Standard'],[true,'Shiny']],v.shiny)+'</div></div><div class="fl-row">'+button('Done','arena-menu','','fl-primary')+button('Remove','draft-remove',sideIndex+':'+slot,'fl-secondary')+'</div>','draft-edit');
 }
 function stopLobby(){if(lobbyTimer){clearInterval(lobbyTimer);lobbyTimer=null;}}
 function onlineMenu(){if(!sb)return;screen='home';battle=null;refresh();showModal('Online duels','<p>Choose your team in Team arena. Both travelers play with level 50 creatures.</p><div class="fl-row">'+button('Build team','arena-menu')+button('Create room','online-create','','fl-primary')+'</div><div id="fl-online-rooms"></div>','online');if(!lobbyTimer){lobbyTimer=setInterval(refreshLobby,1500);refreshLobby();}}
 function belongsToRoom(r){return r.host_id===uid||r.guest_id===uid;}
 function ownRoomResult(r){return r.host_id===uid?r.host_result:r.guest_result;}
 function roomOutcome(r){
  if(r.status==='disputed')return 'Results differ · no confirmed winner';
  if(r.status==='closed'&&!Number.isInteger(r.winner))return 'Closed';
  if(r.status==='finished'||r.status==='closed'){
   const local=r.host_id===uid?0:1;
   return (r.winner===-1?'Draw':r.winner===local?'Victory':'Defeat')+(r.status==='closed'?' · forfeit':' · confirmed');
  }
  if(r.status==='playing'&&ownRoomResult(r))return 'Awaiting opponent confirmation';
  return r.status==='lobby'?'Waiting for a player':'In progress';
 }
 function drawLobby(){
  const node=root.querySelector('#fl-online-rooms');if(!node)return;
  const live=rooms.filter(r=>['lobby','playing'].includes(r.status)),history=rooms.filter(r=>['finished','disputed','closed'].includes(r.status)&&belongsToRoom(r));
  function row(r){
   const compatible=(r.engine_version??LEGACY_ENGINE_VERSION)===networkVersion,own=belongsToRoom(r);
   let action='';
   if(!compatible&&['lobby','playing'].includes(r.status))action='<small>Different game version</small>';
   else if(r.status==='lobby')action=own?button('Close','online-leave',r.id):button('Join','online-join',r.id,'fl-primary');
   else if(r.status==='playing'&&own&&!ownRoomResult(r))action=button('Rejoin','online-rejoin',r.id,'fl-primary');
   return '<div><span><strong>'+e(r.host_name)+(r.guest_name?' vs '+e(r.guest_name):'')+'</strong><small>'+e(ARENAS.find(a=>a.id===r.arena)?.name||r.arena)+' · '+e(roomOutcome(r))+'</small></span>'+action+'</div>';
  }
  node.innerHTML='<p>'+e(lobbyStatus||'Rooms')+'</p><div class="fl-list">'+(live.length?live.map(row).join(''):'<p>No waiting rooms.</p>')+'</div>'+(history.length?'<h3>Recent duels</h3><div class="fl-list">'+history.slice(0,12).map(row).join('')+'</div>':'');
 }
 async function refreshLobby(){
  if(lobbyBusy||menu!=='online'||closed)return;lobbyBusy=true;
  try{networkVersion=await supportedEngineVersion(sb);rooms=await listRooms(sb);if(menu!=='online'||closed)return;lobbyStatus='';const ready=rooms.find(r=>r.status==='playing'&&belongsToRoom(r)&&!ownRoomResult(r)&&(r.engine_version??LEGACY_ENGINE_VERSION)===networkVersion&&(!r.updated_at||Date.now()-Date.parse(r.updated_at)<15*60000));if(ready){startOnline(ready);return;}}
  catch(error){lobbyStatus='Online rooms are unavailable. The server needs the Field League SQL installation.';}
  finally{lobbyBusy=false;drawLobby();}
 }
 async function onlineAction(action,id){
  if(lobbyBusy)return;if(['create','join'].includes(action)&&!teamDraft[0].length){toast('Build your team first in Team arena.');return;}
  lobbyBusy=true;
  try{const r=await roomAction(sb,action,{id,team:teamDraft[0],build:teamDraft[0].map((species,i)=>{const config=draftBuild[0][i]||{};return {...config,moves:buildIndividual(species,1,config,{original:networkVersion>=TACTICAL_ENGINE_VERSION}).moves};}),arena:arenaChoice,name:traveler,version:networkVersion});if(menu!=='online'||closed)return;if(r.status==='playing'&&!ownRoomResult(r))startOnline(r);else lobbyStatus=r.status==='lobby'?'Waiting for another traveler…':'Room closed';}
  catch(error){lobbyStatus=error.message||'Room unavailable';}
  finally{lobbyBusy=false;drawLobby();refreshLobby();}
 }
 function startOnline(room){
  if((room.engine_version??LEGACY_ENGINE_VERSION)!==networkVersion){toast('Both players need the same game version.');return;}
  releaseNetwork();stopLobby();
  const b=createBattle({teams:[room.host_team,room.guest_team].map((team,i)=>team.map((id,j)=>buildIndividual(id,room.seed+i*1000+j,(i===0?room.host_build:room.guest_build)?.[j]||{},{original:networkVersion>=TACTICAL_ENGINE_VERSION}))),arena:room.arena,seed:room.seed,mode:'network',engineVersion:networkVersion,limit:240});b.context={kind:'pvp'};
  const transport=createNetwork({sb,room,uid,onStatus(message,left,response){
   if(closed||net!==transport)return;info.textContent=message;
   if(left&&battle&&battle.winner===null){battle.winner=Number.isInteger(response?.winner)?response.winner:transport.side;resultHandled=true;showModal('Duel disconnected','<p>'+e(response?.status==='closed'&&response?.winner===transport.side?'Opponent forfeited the match.':'The room has ended.')+'</p>'+button('Return to arena','arena-menu','','fl-primary'),'result');}
  },onResult(result){
   if(closed||net!==transport)return;
   const message=result.status==='finished'?'Result confirmed by both players.':result.status==='disputed'?'Results differ. No winner was confirmed.':result.status==='closed'?'The room was closed.':result.status==='reconnecting'?'Reconnecting to confirm the result…':'Waiting for the other player to confirm.';
   info.textContent=message;const target=root.querySelector('#fl-net-result');if(target)target.textContent=message;
  }});net=transport;startBattle(b);
 }
 function startArena(mode){if(!teamDraft.every(t=>t.length)){toast('Choose both teams.');return;}const seed=Date.now()>>>0;const b=createBattle({teams:teamDraft.map((t,i)=>t.map((id,j)=>buildIndividual(id,seed+i*1000+j,draftBuild[i][j]||{}))),arena:arenaChoice,seed,mode,limit:240});b.context={kind:'pvp'};startBattle(b);}
 function startPractice(settings=practiceConfig){
  releaseNetwork();stopLobby();const next=createBulbasaurPractice(settings);
  practiceConfig=practiceSettings(settings);
  startBattle(next);
 }
 function renderPractice(){
  side.innerHTML='';interaction.innerHTML='';
  top.innerHTML=battle.actors.map(a=>{
   const tag=a.side?'div':'button',action=a.side?'':' type="button" data-fl="practice-menu" title="Practice settings"';
   return '<'+tag+' class="fl-pilot-health" data-side="'+a.side+'"'+action+'><div class="fl-pilot-track" role="progressbar" aria-label="'+e(a.species.name)+' HP" aria-valuemin="0" aria-valuemax="'+a.maxHp+'"><span></span><b></b></div><strong>'+e(a.species.name)+'</strong><div class="fl-pilot-stamina" role="progressbar" aria-label="'+e(a.species.name)+' stamina" aria-valuemin="0" aria-valuemax="100"><span></span><b></b></div></'+tag+'>';
  }).join('');
  controls.innerHTML=practiceControls(battle.actors[0],combatMoveProfile);
  tickHud();
 }
 function practiceMenu(){
  practiceDraft={...practiceConfig};
  const select=(label,key,options)=>'<label>'+label+'<select data-fl-change="practice-'+key+'" aria-label="'+label+'">'+options.map(([value,text])=>'<option value="'+value+'" '+(String(practiceDraft[key])===String(value)?'selected':'')+'>'+e(text)+'</option>').join('')+'</select></label>';
  showModal('Practice settings','<p>Green outlines mark healing berries, orange marks displacement, and purple marks revealing pollen. Stand still beside any plant for 0.9 seconds to activate it. Its effect occurs immediately after the channel completes. Moving, attacking, taking damage or a nearby rival interrupts activation.</p>'+battle.actors.map(a=>'<h3>'+e(a.species.name)+'</h3>'+passiveDetails(a.species,a.individual.ability)).join('')+'<div class="fl-menu-grid">'+select('Pilot','pilot',[...SPECIES.values()].map(s=>[s.slug,s.name]))+select('Kit','kit',[['signature','Species signature (where available)'],['custom','Test any move']])+select('Target','target',[...SPECIES.values()].map(s=>[s.id,s.name]))+select('Behavior','behavior',[['still','Stationary'],['moving','Moving'],['sparring','Sparring'],['clash','Beam clash test']])+select('Distance','distance',[['near','Near'],['mid','Mid'],['far','Far']])+select('Biome','biome',[['meadow','Meadow'],['marsh','Marsh · Rain'],['crag','Dry ridge · Sandstorm'],['frost','Frozen woodland · Snow']])+select('Weather','weather',[['auto','Biome default'],['clear','Clear'],['rain','Rain'],['sun','Strong sun'],['sandstorm','Sandstorm'],['snow','Snow']])+'<details><summary>Custom test techniques (select Custom kit)</summary>'+[1,2,3,4].map(i=>select('Technique '+i,'move'+i,[[0,'Species default'],...[...MOVES.values()].map(m=>[m.id,m.name+' · '+TYPES[m.type]])])).join('')+select('Opponent beam (clash test)','opponentBeam',[[0,'Species signature'],...[...MOVES.values()].filter(m=>moveProfile(m.id).shape==='beam'&&moveProfile(m.id).class===3).map(m=>[m.id,m.name])])+'</details>'+button('Resume / Apply','practice-apply','','fl-primary')+button('Refill','practice-refill')+button('Reset','practice-reset')+button('Exit practice','retreat')+'</div>','practice-settings');
 }
 function tickPracticeHud(){
  for(const a of battle.actors){
   const track=top.querySelector('[data-side="'+a.side+'"] .fl-pilot-track');
   track.setAttribute('aria-valuenow',String(Math.round(a.hp)));
   track.lastElementChild.textContent=Math.round(a.hp)+' / '+a.maxHp;
   track.firstElementChild.style.width=Math.max(0,Math.min(100,100*a.hp/a.maxHp))+'%';
   const stamina=top.querySelector('[data-side="'+a.side+'"] .fl-pilot-stamina');
   stamina.setAttribute('aria-valuenow',String(Math.round(a.stamina)));
   stamina.firstElementChild.style.width=Math.max(0,Math.min(100,a.stamina))+'%';
   stamina.lastElementChild.textContent=Math.round(a.stamina)+' / 100';
  }
  const a=battle.actors[0];
  const dash=controls.querySelector('[data-hold="dodge0"]');
  dash.classList.toggle('blocked',a.stamina<25*passiveFactor(battle,a,'dash')||a.volatile.dashCooldown>0||a.pilotLockUntil>battle.time||a.volatile.trainingRoot>0);
  dash.style.setProperty('--remaining',Math.min(100,100*(a.volatile.dashCooldown||0)/1.4));
  for(let i=1;i<=4;i++){
   const p=controls.querySelector('[data-power="0-'+i+'"]'),profile=combatMoveProfile(a,i);
   p.style.setProperty('--remaining',Math.min(100,100*a.cd[i]/(a.cdMax?.[i]||profile?.cooldown||1)));
   p.classList.toggle('blocked',!canUseMove(battle,a,i));
   p.classList.toggle('casting',a.cast?.slot===i);
  }
 }
 function powerButtons(a,player=0){if(a.pilot)return abilityButtons(a,combatMoveProfile);prefetchCombat(a.individual.moves);return Array.from({length:5},(_,i)=>{const m=i?MOVES.get(a.individual.moves[i-1]):basicProfile(a.species);const profile=i&&m?moveProfile(m.id,{tactical:battle?.tactical!==false}):i?null:m;const key=player?['Enter','7','8','9','0'][i]:[battle?.mode==='network'&&!battle.tactical?'Space':'Z / Click','1','2','3','4'][i];return '<button class="fl-power" style="--type:'+COLORS[m?.type||1]+'" data-hold="p'+player+'-'+i+'" data-power="'+player+'-'+i+'" '+(!m?'disabled':'')+' title="'+e(profile?profile.name+' · '+moveSummary(profile):'Basic attack')+'"><kbd>'+key+'</kbd>'+(m?.id?'<span class="fl-move-icon" style="'+moveIconStyle(m.id)+'"></span>':'')+'<strong>'+e(m?.name||'Locked')+'</strong><small>'+(i?((a.individual.pp[i-1]||0)+' PP'):e(m.shape))+'</small><i></i></button>';}).join('');}
 function fieldMenu(){
  if(screen!=='world'||!campaign)return;
  if(gatePassage){showModal('Wild trail', '<p>Explore the clearings for wild creatures, or follow the trail to the next district.</p>'+button('Resume','close-modal','','fl-primary')+button('Map overview','overview')+button('Return to previous district','leave-passage'),'trail');return;}
  const calendar=C.fieldCalendar(campaign.playtime),hour=dayHour(campaign.playtime),clock=String(Math.floor(hour)).padStart(2,'0')+':'+String(Math.floor(hour%1*60)).padStart(2,'0');
  showModal('Field menu','<div class="fl-field-menu-info"><strong>'+e(C.sectorName(campaign))+'</strong><small>'+clock+' · '+e(calendar.season)+' '+calendar.dayInSeason+' · '+campaign.money+' credits'+(campaign.fieldEffect?.remaining>0?' · '+campaign.fieldEffect.mode+' '+Math.ceil(campaign.fieldEffect.remaining)+' m':'')+'</small></div>'+
   '<div class="fl-field-menu-grid">'+[['Bag','bag'],['Team','team'],['Journal','dex'],['Map','map'],['Travel','travel'],['Camp','craft'],['Storage','storage'],['Mission','mission'],['Ecology','ecology'],['Research','collection'],['Records','records'],['Tower','tower']].map(([label,key])=>button(label,'menu',key,key==='bag'?'fl-primary':'')).join('')+'</div>'+
   '<div class="fl-field-supplies">'+Object.entries(campaign.survival).map(([key,value])=>'<div class="fl-stat"><span>'+e(key)+'</span>'+bar(value,100,'#91b99b')+'<b>'+Math.round(value)+'</b></div>').join('')+'<div class="fl-row">'+button('Eat','eat')+button('Drink','drink')+'</div></div>'+
   '<div class="fl-field-menu-actions">'+button(sound.muted?'Sound off':'Sound on','sound')+button('Full screen','fullscreen')+button('Main menu','home')+button('Exit','exit')+'</div>','field-menu');
 }
 function guideReport(){
  const key=campaign.region+':'+(campaign.sector||0);
  if(!fieldGuide||fieldGuide.key!==key){fieldGuide=null;motion.waypoint=null;return;}
  const cell=Math.floor(campaign.position.x)+':'+Math.floor(campaign.position.y);
  if(fieldGuide.map===world&&fieldGuide.cell===cell)return;
  fieldGuide.map=world;fieldGuide.cell=cell;
  const contact=C.reportContact(campaign,world);
  motion.waypoint=contact?{contact,steps:C.reportRoute(campaign,world,contact)}:null;
 }
 function updateInteraction(){
  interaction.textContent=nearest?(nearest.kind==='gate'?['→','↘','↓','↙','←','↖','↑','↗'][nearest.direction]+' ':'[E] ')+nearest.name+(nearest.role?' · '+nearest.role:'')+(nearest.activity?' · '+nearest.activity:'')+(nearest.kind==='cache'?' · '+travelLabels[nearest.mode]:''):'';
  const control=controls.querySelector('[data-fl="interact"]');if(control)control.hidden=!nearest;
 }
 function refreshWorldLabel(){
  info.textContent=(preview?'TEST AREA · ':'')+C.REGIONS[campaign.region].name+' · '+C.sectorName(campaign);
  top.innerHTML='<div class="fl-world-label"><strong>'+e(C.sectorName(campaign))+'</strong><small>'+e(C.getMission(campaign).title)+'</small></div>';
  updateInteraction();
 }
 function refresh(){
  root.dataset.screen=screen;if(battle?.practice&&screen==='battle')root.dataset.practice='true';else delete root.dataset.practice;info.textContent=screen==='world'?(preview?'TEST AREA · ':'')+C.REGIONS[campaign.region].name+' · '+C.sectorName(campaign):screen==='battle'?battle.arena.name:'';
  if(screen==='battle'&&battle.practice){renderPractice();return;}
  if(screen==='world'){
   side.innerHTML='';
   controls.innerHTML='<div class="fl-dpad">'+['w','a','s','d'].map((k,i)=>'<button data-hold="'+k+'">'+['↑','←','↓','→'][i]+'</button>').join('')+'</div><button data-hold="Shift" class="fl-sprint">Run ⇧</button>'+button('Interact [E]','interact','','fl-interact-btn');
   refreshWorldLabel();
  }
  else if(screen==='battle'){side.innerHTML='<div class="fl-side-section"><p class="fl-eyebrow">REAL-TIME DUEL</p><h3>'+e(battle.arena.name)+'</h3><small>'+e(battle.arena.weather)+' weather</small><div id="fl-terrain"></div></div><div class="fl-side-section"><h3>Reserve team</h3><div id="fl-reserve"></div></div><div class="fl-side-section"><h3>Battle log</h3><div id="fl-log"></div></div><div class="fl-menu-grid">'+(battle.context.kind==='wild'&&!battle.tactical?button('Throw ball [C]','capture'): '')+(net?'':button('Pause','pause'))+button('Retreat','retreat','','fl-secondary')+'</div>';top.innerHTML='<div class="fl-combatant" data-side="0"></div><div class="fl-clock"></div><div class="fl-combatant enemy" data-side="1"></div>';controls.innerHTML='<div class="fl-dpad">'+['w','a','s','d'].map((k,i)=>'<button data-hold="'+k+'">'+['↑','←','↓','→'][i]+'</button>').join('')+'</div><div class="fl-powers" data-powerbar="'+(net?.side??0)+'" data-uid="'+e(battle.actors[net?.side??0].individual.uid+':'+battle.actors[net?.side??0].individual.moves.join(','))+'">'+powerButtons(battle.actors[net?.side??0])+'</div><div class="fl-extra"><button data-hold="dodge0">Dash ⇧</button>'+(battle.tactical?'<button data-hold="jump0">Jump [Space]</button><button data-hold="feint0">Feint [V]</button><button data-hold="struggle0" id="fl-struggle" hidden>Struggle [R]</button>':'')+button('Mode [F]','mode',0)+(battle.context.kind==='wild'&&battle.tactical?button('Catch [C]','capture'):'')+'</div>'+(battle.mode==='local-pvp'?'<div class="fl-powers" data-powerbar="1" data-uid="'+e(battle.actors[1].individual.uid+':'+battle.actors[1].individual.moves.join(','))+'">'+powerButtons(battle.actors[1],1)+'</div><div class="fl-control-help">P2: arrows · Enter, 7–0 · L dash · O jump · P mode</div>':'');interaction.innerHTML='';}
  else{top.innerHTML='';side.innerHTML='';controls.innerHTML='';interaction.innerHTML='';}
 }
 function tickHud(){
  if(screen==='battle'&&battle.practice){tickPracticeHud();return;}
  if(screen==='world'&&!gatePassage){updateInteraction();guideReport();}
  if(screen==='battle'){const struggleButton=controls.querySelector('#fl-struggle');if(struggleButton)struggleButton.hidden=battle.actors[net?.side??0].individual.moves.length!==4||battle.actors[net?.side??0].individual.pp.some(pp=>pp>0);for(const a of battle.actors){const effects=battleEffects(a,battle.time);const node=top.querySelector('[data-side="'+a.side+'"]');if(node)node.innerHTML=portrait(a.species.id,a.individual.shiny,a.individual.gender)+'<div><strong>'+e(a.species.name)+' <small>Lv. '+a.level+'</small></strong><div>'+bar(a.hp,a.maxHp,a.side?'#f39587':'#85d6a5')+'<small>'+Math.round(a.hp)+' / '+a.maxHp+' HP</small></div>'+bar(a.stamina,100,'#75bddd')+'<small class="fl-battle-state" title="'+e(effects.join(' · ')||a.mode)+'">'+e(effects[0]||(a.pilot?'Ready':a.mode))+(effects.length>1?' +'+(effects.length-1):'')+(battle.practice&&a.pilot?' · '+Math.round(a.stamina)+' F':'')+'</small></div>';const powerbar=controls.querySelector('[data-powerbar="'+a.side+'"]');if(powerbar&&powerbar.dataset.uid!==a.individual.uid+':'+a.individual.moves.join(',')){powerbar.dataset.uid=a.individual.uid+':'+a.individual.moves.join(',');powerbar.innerHTML=powerButtons(a,net?0:a.side);}for(let i=0;i<5;i++){const p=(net&&a.side!==net.side)?null:controls.querySelector('[data-power="'+(net?0:a.side)+'-'+i+'"]');if(p){
     const profile=a.pilot?combatMoveProfile(a,i):i?moveProfile(a.individual.moves[i-1],{tactical:battle.tactical}):basicProfile(a.species);
     p.style.setProperty('--cooldown',Math.min(100,a.cd[i]/(a.cdMax?.[i]||profile?.cooldown||1)*100)+'%');
     if(a.pilot&&profile){p.querySelector('small').textContent=a.cast?.slot===i?'Charging…':a.pilotLockUntil>battle.time&&a.lastSlot===i?'Releasing…':a.cd[i]>.05?a.cd[i].toFixed(1)+' s · '+profile.fatigue+' F':a.stamina<profile.fatigue?'Need '+profile.fatigue+' F':!canUseMove(battle,a,i)?'Locked · '+profile.fatigue+' F':'Ready · '+profile.fatigue+' F';p.classList.toggle('casting',a.cast?.slot===i);}
     else if(i)p.querySelector('small').textContent=(a.individual.pp[i-1]||0)+' PP';
     p.classList.toggle('cooling',a.cd[i]>0);p.classList.toggle('blocked',!canUseMove(battle,a,i));
    }}}
    const clock=top.querySelector('.fl-clock');if(clock)clock.textContent=battle.practice?'Practice':Math.floor(Math.max(0,battle.limit-battle.time)/60)+':'+String(Math.floor(Math.max(0,battle.limit-battle.time)%60)).padStart(2,'0');
    if(battle.practice){const stats=root.querySelector('#fl-practice-stats'),m=battle.metrics.sides[0];if(stats)stats.textContent=Math.round(m.damage)+' damage · '+m.hits+(m.hits===1?' hit':' hits')+(battle.practice.knockouts?' · '+battle.practice.knockouts+' KO':'');}
    const localSide=net?.side??0,a=battle.actors[localSide],t=terrainModifier(a,battle.arena),ter=root.querySelector('#fl-terrain');if(ter)ter.innerHTML='<p><strong>'+e(TERRAIN[t.terrain].name)+'</strong></p><small>Speed '+Math.round(t.speed*100)+'% · ATK '+Math.round(t.attack*100)+'% · DEF '+Math.round(t.defense*100)+'%'+(t.damage?' · '+Math.round(t.damage*100)+'% HP/s':'')+'</small>'+(battle.terrain?'<p>'+e(battle.terrain.kind)+' terrain · '+Math.ceil(battle.terrain.until-battle.time)+'s</p>':'')+(battle.room?'<p>'+e(battle.room.kind)+' · '+Math.ceil(battle.room.until-battle.time)+'s</p>':'')+(battle.switchCooldown[localSide]>0?'<small>Switch cooldown '+battle.switchCooldown[localSide].toFixed(1)+'s</small>':'');
    const activeEffects=battleEffects(a,battle.time);if(ter&&activeEffects.length)ter.insertAdjacentHTML('beforeend','<p class="fl-active-effects">'+activeEffects.map(e).join(' · ')+'</p>');
    const reserve=root.querySelector('#fl-reserve');if(reserve){const reserveHtml=(battle.mode==='local-pvp'?[0,1]:[localSide]).map(teamSide=>(battle.mode==='local-pvp'?'<small>Player '+(teamSide+1)+'</small>':'')+battle.teams[teamSide].map((v,i)=>button(portrait(v.id,v.shiny,v.gender)+'<span>'+e(name(v.id))+'<small>'+ (i===battle.actors[teamSide].index?'Active':Math.round(v.hp)+' HP')+'</small></span>','switch',teamSide+':'+i,'fl-teamcard '+(i===battle.actors[teamSide].index?'active':''))).join('')).join('');if(reserve.dataset.html!==reserveHtml){reserve.dataset.html=reserveHtml;reserve.innerHTML=reserveHtml;}}
    const log=root.querySelector('#fl-log');if(log)log.innerHTML=battle.events.filter(x=>['cast','hit','status','powerup','switch','ability','transform','terrain','immune','miss','field','clash'].includes(x.type)).slice(-6).reverse().map(x=>{const who=Number.isInteger(x.side)?battle.mode==='local-pvp'?'Player '+(x.side+1):x.side===localSide?'You':'Opponent':'Field';const detail=x.type==='hit'?Math.round(x.damage)+' damage'+(x.totalStrikes>1?' · hit '+x.strike+'/'+x.totalStrikes:''):x.type==='immune'?'Immune':x.type==='miss'?'Missed':x.type==='clash'?'Elemental clash':x.name?x.name+(x.kind?' · '+x.kind:''):x.kind||name(x.id);return '<p>'+e(who+' · '+detail)+'</p>';}).join('');
  }
 }
 function input(player){const direction=player?[pressed('ArrowRight')-pressed('ArrowLeft'),pressed('ArrowDown')-pressed('ArrowUp')]:[pressed('d')-pressed('a'),pressed('s')-pressed('w')];if(player===0&&battle?.mode!=='local-pvp'){direction[0]+=pressed('ArrowRight')-pressed('ArrowLeft');direction[1]+=pressed('ArrowDown')-pressed('ArrowUp');}if(player===0&&battle?.practice){const v=sticks.movement();direction[0]+=v.x;direction[1]+=v.y;}const q=queued[player];const keys=keysFor(player);let attack=q.attack;if(!battle?.practice)for(let i=0;i<5;i++)if(pressed(keys[i])||pressed('p'+player+'-'+i)){attack=i;break;}if(battle?.practice&&attack===0)attack=1;queued[player]={};let angle,targetPoint;if(player===0&&battle&&elementalEnabled(battle)&&q.target){const a=battle.actors[net?.side??0];targetPoint=q.target;angle=Math.atan2(targetPoint.y-a.y,targetPoint.x-a.x);}else if(player===0&&aim&&battle&&!elementalEnabled(battle)){const a=battle.actors[net?.side??0],target=view.point(aim.x,aim.y);angle=Math.atan2(target.y-a.y,target.x-a.x);if(battle.practice)targetPoint=target;if(aim.touch&&Number.isInteger(attack))aim=null;}return {x:direction[0],y:direction[1],attack,angle,...(battle?.practice?{target:targetPoint}:{}),mode:q.mode,switch:q.switch,jump:q.jump,struggle:q.struggle,cancel:q.cancel,dodge:q.dodge||(!battle?.practice&&(pressed(player?'l':'Shift')||pressed('dodge'+player)))};}
 function modeFor(a){return nextTravelMode(a.cap,cellAt(battle.arena,a.x,a.y),a.mode);}
 function loop(t){
  if(closed)return;
  const dt=Math.min(.15,(t-last)/1000);last=t;now+=dt;acc+=dt;second+=dt;
  if(!modal.hidden||screen!=='home'&&!view.ready())acc=0;
  const step=1/30;
  while(acc>=step){
   acc-=step;
   if(screen==='world'&&campaign){
    const a=input(0);
    if(gatePassage){
     const result=C.walkGatePassage(gatePassage.map,gatePassage.position,a.x,a.y,step);
     campaign.playtime+=step;
     if(a.x||a.y){motion.angle=Math.atan2(a.y,a.x);motion.stepPhase+=step*9;}
     motion.moving=Boolean(a.x||a.y);motion.running=false;motion.animTime=motion.stepPhase/9;
     if(result){finishGatePassage(result===(gatePassage.reverse?'west':'east'));break;}
     const wild=C.passageEncounter(gatePassage.map,gatePassage.position);
     if(wild&&(a.x||a.y)){
      const duel=C.beginWild(campaign,wild.species,wild.id,wild,gatePassage.map);
      if(duel){campaign.routeEncounters??={};campaign.routeEncounters[wild.id]=true;gatePassage.map={...gatePassage.map,objects:gatePassage.map.objects.filter(o=>o!==wild)};startBattle(duel);save();break;}
     }
     continue;
    }
    previousPosition={...campaign.position};
    if(a.x||a.y)motion.angle=Math.atan2(a.y,a.x);
    const travel=C.travel(campaign,world,a.x,a.y,step,{running:pressed('Shift')});
    if(travel?.rescued){openWorld();toast('Field rescue · '+travel.cost+' credits');break;}
    const gate=C.approachedGate(world,campaign,a.x,a.y);
    if(gate){beginGatePassage(gate);break;}
    if(travel?.encounter){const o=travel.encounter;startBattle(C.beginWild(campaign,o.species,o.id,o));save();break;}
    const distance=Math.hypot(campaign.position.x-previousPosition.x,campaign.position.y-previousPosition.y);
    motion.moving=distance>1e-5;motion.running=Boolean(travel?.running)&&motion.moving;
    if(motion.moving)motion.angle=Math.atan2(campaign.position.y-previousPosition.y,campaign.position.x-previousPosition.x);
    motion.stepPhase+=distance*2;motion.animTime=motion.stepPhase/(motion.running?14:9);
    const target=getNearest();if(target?.id!==nearest?.id){nearest=target;updateInteraction();}
   }else if(screen==='battle'&&battle){
    const inputs=net?net.next(input(0)):[input(0),input(1)];if(inputs)stepBattle(battle,inputs);
    if(battle.winner!==null){battleResult();break;}
   }
  }
  if(screen==='battle'&&battle&&net?.catchingUp&&modal.hidden){for(let i=0;i<30&&net.catchingUp&&battle.winner===null;i++){const inputs=net.next({});if(!inputs)break;stepBattle(battle,inputs);}if(battle.winner!==null)battleResult();}
  if(gatePassage&&screen==='world'){
   view.world(gatePassage.map,{...campaign,position:gatePassage.position,displayMode:'walk'},now,null,motion);
  }else if(screen==='world'&&world){
   const alpha=modal.hidden?Math.min(1,acc/step):1,current=campaign.position,previous=previousPosition||current;
   const position={x:previous.x+(current.x-previous.x)*alpha,y:previous.y+(current.y-previous.y)*alpha};
   view.world(world,{...campaign,position},now,nearest,motion);
  }else if(screen==='battle'&&battle)view.battle(battle,net?.side??0,elementalEnabled(battle)?(abilityDrag?.target?{world:abilityDrag.target}:null):aim?.touch?null:aim);
  sound.update(screen,battle);if(t>noticeUntil)notice.textContent='';if(second>=(battle?.practice ? .10 : .25)){second=0;if(screen==='world'&&campaign&&world)C.updateLocalResources(campaign,world);if(screen==='world'&&campaign&&world&&C.advanceNpcRoutines(world,campaign.playtime,campaign.position))nearbyObjects=indexFieldObjects(residentObjects(world));if(screen==='world'&&campaign&&(C.solidResourcesDue(campaign,world)||world.ecology&&(world.ecology.calendar.day!==C.fieldCalendar(campaign.playtime).day)))updateWorld();tickHud();}if(screen==='world'&&Math.floor(now)%10===0&&Math.floor(now-dt)%10!==0)save();frame=requestAnimationFrame(loop);
 }
 function changeMenu(k){openMenu(k);refresh();}
 function onClick(ev){
  const chart=ev.target.closest('[data-overworld-chart]');
  if(chart){const region=regionAtPoint(chart,ev.clientX,ev.clientY);if(region!==null)modal.querySelector('[data-atlas-card="'+region+'"]')?.scrollIntoView({block:'center',behavior:'smooth'});return;}
  const el=ev.target.closest('[data-fl]');if(!el||!root.contains(el)||el.disabled)return;const a=el.dataset.fl,val=el.dataset.value,n=Number(val);sound.unlock();if(a==='sound'){const muted=sound.toggle();el.textContent=el.closest('.fl-field-menu-actions')?(muted?'Sound off':'Sound on'):(muted?'♩':'♪');return;}sound.cue('ui');
  if(a==='field-menu'){fieldMenu();return;}
  if(a==='panel'){const collapsed=root.dataset.panel==='closed';root.dataset.panel=collapsed?'open':'closed';el.setAttribute('aria-expanded',String(collapsed));return;}
  if(a==='exit'){save();releaseNetwork();exit();return;}
  if(gatePassage&&screen==='world'){if(a==='close-modal')hideModal();else if(a==='leave-passage')finishGatePassage(false);else if(a==='zoom')view.zoomBy(n);else if(a==='overview'){overview=!overview;view.setOverview(overview);hideModal();}return;}
  if(a==='fullscreen'){if(document.fullscreenElement===root)document.exitFullscreen?.();else root.requestFullscreen?.().catch(()=>{});return;}
  if(a==='home'){if(battle?.practice){home();return;}if(screen==='battle'&&battle.winner===null){showModal('Leave duel?', '<p>The current battle will be abandoned.</p>'+button('Leave','retreat','','fl-primary'),'pause');return;}save();home();return;}
  if(a==='close-modal'){if(menu==='home'||menu==='starter'||menu==='arena'||menu==='online'){if(campaign)openWorld();else home();}else if(menu==='draft-edit'){arenaMenu();}else if(menu==='result'){if(battle.context.kind==='pvp')arenaMenu();else openWorld();}else hideModal();return;}
  if(a==='continue')openWorld();
  else if(a==='new'){if(campaign)showModal('Start a new expedition?','<p>This replaces the saved expedition after you choose a companion.</p>'+button('Choose companion','confirm-new','','fl-primary'),'new');else startMenu();}
  else if(a==='confirm-new')startMenu();
  else if(a==='starter'){campaign=C.createCampaign(n,Date.now()>>>0);selected=0;openWorld();}
  else if(a==='arena-menu')arenaMenu();
  else if(a==='bulbasaur-practice')startPractice({...practiceConfig,pilot:'bulbasaur',kit:'signature',target:7});
  else if(a==='charmander-practice')startPractice({...practiceConfig,pilot:'charmander',kit:'signature',target:1});
  else if(a==='squirtle-practice')startPractice({...practiceConfig,pilot:'squirtle',kit:'signature',target:4});
  else if(a==='practice-menu'&&battle?.practice)practiceMenu();
  else if(a==='practice-apply'&&battle?.practice){if(JSON.stringify(practiceDraft)!==JSON.stringify(practiceConfig))startPractice(practiceDraft);else hideModal();}
  else if(a==='practice-refill'&&battle?.practice){refillBulbasaurPractice(battle);hideModal();tickHud();}
  else if(a==='practice-reset'&&battle?.practice)startPractice(practiceDraft||practiceConfig);
  else if(a==='asset-gallery'){window.open(new URL('../../../field-league-assets.html',import.meta.url),'_blank','noopener');}
  else if(a==='combat-gallery'){window.open(new URL('../../../field-league-combat.html',import.meta.url),'_blank','noopener');}
  else if(a==='harbor-preview'){window.open(new URL('../../../field-league.html?preview=harbor',import.meta.url),'_blank','noopener');}
  else if(a==='zoom'){view.zoomBy(n);}
  else if(a==='overview'){overview=!overview;view.setOverview(overview);const control=root.querySelector('[data-fl="overview"]');control.setAttribute('aria-pressed',String(overview));control.classList.toggle('active',overview);}
  else if(a==='offline'){if(offlineController)return;offlineController=new AbortController();el.disabled=true;downloadOffline((done,total)=>{if(!closed)el.textContent='Downloading '+Math.round(done/total*100)+'%';},offlineController.signal).then(()=>{if(!closed){el.textContent='Graphics available offline';toast('All graphics saved for offline play.');}}).catch(()=>{if(!closed){el.textContent='Retry download';el.disabled=false;toast('Download interrupted. Existing files are retained.');}}).finally(()=>offlineController=null);}
  else if(a==='online')onlineMenu();else if(a==='online-create')onlineAction('create');else if(a==='online-join')onlineAction('join',val);else if(a==='online-leave')onlineAction('leave',val);else if(a==='online-rejoin'){const r=rooms.find(x=>x.id===val);if(r)startOnline(r);}
  else if(a==='draft-select'){draftSide=n;arenaMenu();}
  else if(a==='draft-add'){if(teamDraft[draftSide].length>=6){toast('Team is full.');return;}teamDraft[draftSide].push(n);draftBuild[draftSide].push({});arenaMenu();}
  else if(a==='draft-edit'){const [i,j]=val.split(':').map(Number);editDraft(i,j);}
  else if(a==='draft-remove'){const [i,j]=val.split(':').map(Number);teamDraft[i].splice(j,1);draftBuild[i].splice(j,1);arenaMenu();}
  else if(a==='quick-teams'){teamDraft=[[1,25,95],[4,7,16]];draftBuild=[[{},{},{}],[{},{},{}]];arenaMenu();}
  else if(a==='arena-ai'||a==='arena-pvp')startArena(a==='arena-ai'?'solo':'local-pvp');
  else if(a==='interact')interact();else if(a==='travel-mode'){openMenu('travel');}
  else if(a==='select-travel'){if(C.setTravelMode(campaign,world,val)){hideModal();save();tickHud();}else toast('Travel mode unavailable.');}
  else if(a==='menu'){selected=Math.min(selected,campaign.team.length-1);openMenu(val);}
  else if(a==='quest-claim'){if(C.claimQuest(campaign,n)){if(dialogue?.quest?.report){fieldGuide=null;guideReport();}save();hideModal();refresh();toast('Quest reward and team experience collected.');}}
  else if(a==='dialog-next'){if(++dialogue.index>=dialogue.lines.length)hideModal();else showDialogue();}
  else if(a==='chart-migration'){if(C.recordMigrationSurvey(campaign,world)){save();openMenu('ecology');}}
  else if(a==='record-observation'){if(C.recordObservation(campaign,world)){save();openMenu('ecology');}}
  else if(a==='restore-habitat'){if(C.restoreHabitat(campaign,world)){updateWorld();save();hideModal();refresh();toast('Seedlings planted');}}
  else if(a==='shore-action'){const r=C.useShore(campaign,world,val);if(r?.kind==='battle')startBattle(r.battle);else if(r){hideModal();toast(r.title+' · '+r.text);refresh();}save();}
  else if(a==='briefing-choice'){if(C.chooseBriefing(campaign,val)){save();openMenu('mission');refresh();}}
  else if(a==='report-guide'){
   const key=campaign.region+':'+(campaign.sector||0);
   fieldGuide=fieldGuide?.key===key?null:{key};
   guideReport();hideModal();
  }
  else if(a==='rival-duel'){const trainer=residentObjects(world).find(o=>o.id===val&&o.trainer);if(trainer)startBattle(C.beginRouteTrainer(campaign,trainer));}
  else if(a==='station-answer'){const r=C.resolveStation(campaign,n);save();if(r.ok){updateWorld();refresh();showModal('Station restored','<p>'+e(r.text)+'</p>'+button('Continue expedition','close-modal','','fl-primary'),'station-complete');}else toast(r.text);}
  else if(a==='challenge')startBattle(C.beginChallenge(campaign));
  else if(a==='tower-start')startBattle(C.beginTower(campaign));
  else if(a==='return-world')openWorld();
  else if(a==='select-team'){selected=n;openMenu('team');}
  else if(a==='toggle-evolution'){const v=campaign.team[selected];if(C.setEvolutionPaused(campaign,v.uid,!v.evolutionPaused)){save();openMenu('team');}}
  else if(a==='evolve-companion'){const v=campaign.team[selected];if(C.evolveCompanion(campaign,v.uid,n)){save();updateWorld();refresh();openMenu('team');toast('Evolution complete!');}else toast('Evolution requirements are not met.');}
  else if(a==='habitat-detail'){const [region,sector]=val.split(':').map(Number);habitatMenu(region,sector);}
  else if(a==='claim-habitat'){const [region,sector]=val.split(':').map(Number);if(C.claimHabitatReward(campaign,region,sector)){save();refresh();collectionMenu();toast('Habitat reward collected.');}}
  else if(a==='claim-postgame'){if(C.claimPostgameReward(campaign,val)){save();refresh();collectionMenu();toast('Research reward collected.');}}
  else if(a==='track-species'){if(C.trackSpecies(campaign,n)){save();updateWorld();refresh();collectionMenu();toast('Habitat trail marked.');}else toast('Complete the championship to unlock tracking.');}
  else if(a==='clear-tracker'){if(C.clearTracker(campaign)){save();updateWorld();refresh();if(menu)collectionMenu();}}
  else if(a==='track-route'){const tracker=C.trackedSpecies(campaign);if(tracker){if(tracker.status==='retry')C.trackSpecies(campaign,tracker.id);if(campaign.region!==tracker.region)C.changeRegion(campaign,tracker.region);if(campaign.sector!==tracker.sector||campaign.inside)C.changeSector(campaign,tracker.sector);openWorld();}}
  else if(a==='lead'){const i=campaign.team.findIndex(v=>v.uid===val);if(i>0)campaign.team.unshift(campaign.team.splice(i,1)[0]);selected=0;save();updateWorld();changeMenu('team');}
  else if(a==='store'){if(C.moveToStorage(campaign,val)){selected=0;save();changeMenu('team');}else toast('Keep at least one companion.');}
  else if(a==='withdraw'){if(C.moveToTeam(campaign,val)){save();changeMenu('storage');}else toast('Team is full.');}
  else if(a==='dex-detail'){const s=SPECIES.get(n);if(!s||!campaign.dex[n]?.seen&&!campaign.finished)return;const habitat=C.speciesHabitat(n);showModal(s.name,portrait(n)+s.types.map(badge).join('')+'<p>Height: '+s.height+' m · Weight: '+s.weight+' kg</p>'+(habitat?'<p>Habitat: '+e(habitat.regionName)+' · '+e(habitat.name)+'</p>':'')+(campaign.finished?button('Track this species','track-species',n,'fl-primary'):'')+s.stats.map((v,i)=>'<div class="fl-stat"><span>'+STAT_NAMES[i]+'</span>'+bar(v,255)+'<b>'+v+'</b></div>').join('')+wildlifeProfile(s)+dexDetails(s)+button('Back to journal','menu','dex'),'dex-detail');}
  else if(a==='sector'){C.changeSector(campaign,n);openWorld();}
  else if(a==='atlas-travel'){const [region,sector]=val.split(':').map(Number);if(C.changeRegion(campaign,region)){C.changeSector(campaign,sector);openWorld();}}
  else if(a==='region'){if(C.changeRegion(campaign,n))openWorld();else toast('Complete the previous trial first.');}
  else if(a==='craft'){if(C.craft(campaign,val)){save();updateWorld();openMenu('craft');}else toast('Missing materials or no clear building site nearby.');}
  else if(a==='rest'){if(C.rest(campaign)){save();toast('Team restored.');}else toast('Rest near a constructed camp.');}
  else if(a==='eat'||a==='drink'){if(C.consume(campaign,a==='drink'?'water':'food')){save();if(menu==='field-menu')fieldMenu();toast(a==='eat'?'Hunger restored.':'Thirst restored.');}else toast('No supplies left.');}
  else if(a==='buy'){if(C.buy(campaign,n)){save();openMenu('shop');}}
  else if(a==='heal'){C.healTeam(campaign);save();hideModal();refresh();toast('Team restored.');}
  else if(a==='unequip'){if(C.unequipItem(campaign,selected)){save();openMenu('team');}}
  else if(a==='use'){if(n===836){const options=C.trainingOptions(campaign,n,selected);if(!options.some(o=>o.available)){toast('Hyper Training requires level 50 and an untrained stat.');return;}showModal('Hyper Training','<p>Choose one stat to train on '+e(name(campaign.team[selected].id))+'. Uses one Bottle Cap.</p><div class="fl-list">'+options.map(o=>'<div><span>'+e(o.label)+'</span><button type="button" data-fl="train-stat" data-value="'+o.value+'" '+(o.available?'':'disabled')+'>Train</button></div>').join('')+'</div>'+button('Back to inventory','menu','bag'),'training');}else if(C.useItem(campaign,n,selected)){save();changeMenu('bag');}else toast('This item cannot be used on that companion.');}
  else if(a==='train-stat'){if(C.useItem(campaign,836,selected,n)){save();changeMenu('bag');toast('Hyper Training complete.');}else toast('This stat cannot be trained.');}
  else if(a==='switch'){const [side,index]=val.split(':').map(Number);if(net)queued[0].switch=index;else switchActor(battle,side,index);}
  else if(a==='mode')queued[n].mode=modeFor(battle.actors[net?.side??n]);
  else if(a==='capture'){
   const available=BALLS.filter(id=>campaign.inventory[id]>0);
   if(!available.length){toast('No capture balls available.');return;}
   showModal('Choose a capture ball','<div class="fl-list">'+available.map(id=>'<div><span><strong>'+e(ITEMS.get(id).name)+'</strong><small>'+e(BALL_INFO[id])+' · '+campaign.inventory[id]+' available</small></span>'+button(Math.round(captureChance(campaign,battle,id)*100)+'% · Throw','throw-ball',id,'fl-primary')+'</div>').join('')+'</div>','capture');
  }
  else if(a==='throw-ball'){const r=C.catchWild(campaign,battle,n);toast(r.reason);save();if(r.ok)battleResult();else hideModal();}
  else if(a==='pause')showModal('Paused',button('Resume','close-modal','','fl-primary')+button('Leave duel','retreat','','fl-secondary'),'pause');
  else if(a==='retreat'){if(battle.practice){home();return;}if(battle.context.kind==='pvp')arenaMenu();else{const result=C.retreatBattle(campaign,battle);openWorld();toast(result.escaped?'Escaped safely.':'Retreated.');}}
 }
 function onChange(ev){const el=ev.target;if(el.dataset.flChange?.startsWith('practice-')&&battle?.practice){const field=el.dataset.flChange.slice(9);practiceDraft[field]=field==='target'||field==='opponentBeam'||field.startsWith('move')?Number(el.value):el.value;return;}if(el.dataset.flChange==='equip'){const id=Number(el.value);if(id&&C.equipMove(campaign,campaign.team[selected].uid,Number(el.dataset.slot),id)){save();toast('Move equipped.');}else{toast('Move already equipped or unavailable.');openMenu('team');}}else if(el.dataset.flChange==='bag-target')selected=Number(el.value);else if(el.dataset.flChange==='arena'){arenaChoice=el.value;saveDraft();}else if(['draft-field','draft-move'].includes(el.dataset.flChange)&&draftDetail){const {sideIndex:i,slot:j}=draftDetail;const id=teamDraft[i][j],config=draftBuild[i][j]||={};if(el.dataset.flChange==='draft-field'){const field=el.dataset.field;config[field]=['ev','gender'].includes(field)?el.value:field==='shiny'?el.value==='true':Number(el.value);}else{const v=buildIndividual(id,123+j,config);const move=Number(el.value),slot=Number(el.dataset.slot);if(move&&v.moves.includes(move)&&v.moves[slot]!==move){toast('Move already equipped.');}else if(move){v.moves[slot]=move;config.moves=v.moves;}}editDraft(i,j);}}
 function onInput(ev){const el=ev.target;if(!el.dataset.flSearch)return;const query=el.value.trim().toLowerCase();modal.querySelectorAll('.fl-creature,.fl-search-row').forEach(node=>node.hidden=!node.textContent.toLowerCase().includes(query));modal.querySelectorAll('.fl-item-group').forEach(group=>group.hidden=!group.querySelector('.fl-search-row:not([hidden])'));}
 function keydown(ev){if(!root.isConnected||ev.target.matches('input,select,textarea'))return;sound.unlock();const k=ev.key.length===1?ev.key.toLowerCase():ev.key;if([' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(k)&&modal.hidden)ev.preventDefault();if(!modal.hidden){if(k==='Escape')root.querySelector('.fl-close')?.click();return;}if(k==='+'||k==='='||k==='-'){ev.preventDefault();view.zoomBy(k==='-'?1/1.16:1.16);return;}held.add(k);if(gatePassage&&screen==='world'){if(k==='Tab'||k==='Escape')fieldMenu();return;}if(ev.repeat)return;queueControl(k);if(k==='Escape'){if(screen==='battle'&&battle.practice)practiceMenu();else if(screen==='battle')showModal('Paused',button('Resume','close-modal','','fl-primary')+button('Leave duel','retreat'),'pause');else fieldMenu();}if(screen==='world'){if(k==='e')interact();if(k==='f'){if(!C.toggleTravelMode(campaign,world))toast('No special travel ability here.');else{save();tickHud();}}if(k==='m')openMenu('map');if(k==='Tab')fieldMenu();if(k==='b')openMenu('bag');}if(screen==='battle'){if((k==='q'||k==='e')&&battle.tactical){const seat=net?.side??0,a=battle.actors[seat],team=battle.teams[seat],step=k==='e'?1:-1;for(let j=1;j<team.length;j++){const i=(a.index+step*j+team.length)%team.length;if(team[i].hp>0){queued[0].switch=i;break;}}}if(k==='f')queued[0].mode=modeFor(battle.actors[net?.side??0]);if(k==='p'&&battle.mode==='local-pvp')queued[1].mode=modeFor(battle.actors[1]);if(k==='c'&&battle.context.kind==='wild')root.querySelector('[data-fl="capture"]')?.click();}}
 function keyup(ev){held.delete(ev.key.length===1?ev.key.toLowerCase():ev.key);}
 function updateAbilityDrag(ev){
  if(!abilityDrag||abilityDrag.id!==ev.pointerId)return false;
  const dx=ev.clientX-abilityDrag.x,dy=ev.clientY-abilityDrag.y,travel=Math.hypot(dx,dy);
  if(travel<10&&!abilityDrag.target)return true;
  const start=view.point(abilityDrag.x,abilityDrag.y),end=view.point(ev.clientX,ev.clientY);
  const actor=battle.actors[net?.side??0],profile=combatMoveProfile(actor,abilityDrag.slot);
  const vx=end.x-start.x,vy=end.y-start.y,length=Math.hypot(vx,vy);
  if(!profile)return true;
  const range=profile.range*Math.min(1,travel/100);
  abilityDrag.target=length>.001?{x:actor.x+vx/length*range,y:actor.y+vy/length*range}:null;
  return true;
 }
 function pointerdown(ev){
  sound.unlock();
  const stick=ev.target.closest('[data-fl-stick]');
  if(stick&&battle?.practice){ev.preventDefault();sticks.begin(stick,ev);return;}
  const target=ev.target.closest('[data-hold]');
  if(target){
   ev.preventDefault();
   if(battle&&elementalEnabled(battle)&&target.matches('[data-power^="0-"]')){
    if(abilityDrag||ev.button!==0)return;
    abilityDrag={id:ev.pointerId,slot:Number(target.dataset.power.split('-')[1]),x:ev.clientX,y:ev.clientY,target:null};
    target.setPointerCapture?.(ev.pointerId);return;
   }
   if(ev.pointerType!=='mouse'&&target.dataset.hold.startsWith('p')&&!battle?.practice)aim=null;
   touch.set(ev.pointerId,target.dataset.hold);queueControl(target.dataset.hold);target.setPointerCapture?.(ev.pointerId);
  }else if(ev.target===canvas&&screen==='battle'){
   if(ev.button===2&&battle.tactical){queued[0].cancel=true;ev.preventDefault();return;}
   if(battle.practice)return;
   if(elementalEnabled(battle))queued[0].target=view.point(ev.clientX,ev.clientY);else aim={x:ev.clientX,y:ev.clientY,touch:ev.pointerType!=='mouse'};queued[0].attack=0;
  }
 }
 function preventBattleContext(ev){if(screen==='battle'&&(ev.target===canvas||ev.target.closest('.fl-pilot-ability')))ev.preventDefault();}
 function pointerup(ev){
  if(abilityDrag?.id===ev.pointerId){
   if(ev.type==='pointerup'&&battle&&elementalEnabled(battle)){updateAbilityDrag(ev);queued[0].attack=abilityDrag.slot;queued[0].target=abilityDrag.target;}
   abilityDrag=null;
  }
  sticks.end(ev.pointerId);touch.delete(ev.pointerId);
 }
 function pointermove(ev){
  if(updateAbilityDrag(ev)||sticks.move(ev))return;
  if(ev.target===canvas&&screen==='battle'&&ev.pointerType==='mouse'&&!elementalEnabled(battle))aim={x:ev.clientX,y:ev.clientY,touch:false};
 }
 function blur(){clearInputs();}
 root.addEventListener('click',onClick);root.addEventListener('change',onChange);root.addEventListener('input',onInput);root.addEventListener('pointerdown',pointerdown);root.addEventListener('contextmenu',preventBattleContext);root.addEventListener('pointerup',pointerup);root.addEventListener('pointercancel',pointerup);root.addEventListener('lostpointercapture',pointerup);root.addEventListener('pointermove',pointermove);canvas.addEventListener('wheel',ev=>{if(modal.hidden&&screen!=='home'){ev.preventDefault();view.zoomBy(ev.deltaY>0?1/1.12:1.12);}},{passive:false});window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);window.addEventListener('blur',blur);window.addEventListener('pagehide',save);
 if(practice)startPractice();else if(preview)openWorld();else home();frame=requestAnimationFrame(loop);
 return ()=>{closed=true;gatePassage?.cancelWarmup?.();districtPrefetch.close();atlasWorker?.terminate();atlasWorker=null;offlineController?.abort();stopLobby();if(net)net.stop();save();cancelAnimationFrame(frame);window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('blur',blur);window.removeEventListener('pagehide',save);root.remove();sound.close();clearArt();clearScenery();clearArchitecture();};
}
