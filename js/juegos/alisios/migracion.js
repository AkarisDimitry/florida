// Los expedientes originales conservan su ID, trazado y dificultad. Las
// afinidades se recalculan sobre la nueva geología; los datos no observados
// de una pieza anterior no se reconstruyen artificialmente.
import {maps,siteAt} from "./mapas.js";
import {components,REV} from "./motor.js";
import {createOperation,weakness} from "./operaciones.js";
import {snapshotStart} from "./repeticiones.js";
import {registerInstallation,credit,recordInstallations} from "./registro-torres.js";
export function migrateV3Save(old){
  if(!old||old.rev!==3||!maps[old.map]||old.map>=30||!Array.isArray(old.buildings)||!Array.isArray(old.players)||
    old.phase==="win"||old.phase==="loss")return null;
  const s=structuredClone(old);
  s.rev=4;s.installations={};s.nextTower=0;s.scars??=[];
  for(const root of s.buildings){
    const spot=siteAt(maps[s.map],root.site);
    if(!spot)return null;
    for(const t of components(root)){
      t.soil=spot.soil;t.gantry=spot.gantry;t.summit=spot.soil==="wind";
      t.uid=registerInstallation(s,t.type);credit(s,t.uid,{shots:t.shots||0});
    }
  }
  recordInstallations(s,true);
  return migrateV4Save(s);
}

export function migrateV4Save(old){
  if(!old||old.rev!==4||!maps[old.map]||!Array.isArray(old.buildings)||!Array.isArray(old.players)||
    old.phase==="win"||old.phase==="loss")return null;
  const s=structuredClone(old);
  s.rev=REV;s.rules=5;
  s.ops=createOperation(s,{roles:s.players.map(()=>0),minutes:0,mission:0});
  s.ops.started=s.wave>0;s.ops.elapsed=s.clock;
  for(const b of s.buildings)for(const t of components(b))t.outage=0;
  for(const e of s.enemies)if(e.boss!=null){e.bossStage=0;e.weakElement=weakness(e);e.stageAt=s.clock;e.stageCast=0;}
  snapshotStart(s);
  return s;
}

export function migrateV5Save(old){
  if(!old||old.rev!==5||!maps[old.map]||!Array.isArray(old.players)||!Array.isArray(old.buildings)||!old.ops||old.phase==="win"||old.phase==="loss")return null;
  const s=structuredClone(old);s.rev=REV;s.rules=5;
  if(s.replay){
    s.replay.config.rules=5;
    if(s.replay.start){s.replay.start.rev=REV;s.replay.start.rules=5;}
  }else snapshotStart(s);
  return s;
}

export function migrateV6Save(old){
  if(!old||old.rev!==6||!maps[old.map]||!Array.isArray(old.players)||!old.ops||["win","loss"].includes(old.phase))return null;
  const s=structuredClone(old);s.rev=REV;s.rules=[5,7].includes(s.rules)?s.rules:6;
  if(s.replay){s.replay.config.rules=s.rules;if(s.replay.start){s.replay.start.rev=REV;s.replay.start.rules=s.rules;}}
  else snapshotStart(s);
  return s;
}

export function migrateV7Save(old){
  if(!old||old.rev!==7||!maps[old.map]||!Array.isArray(old.players)||!old.ops||["win","loss"].includes(old.phase))return null;
  const s=structuredClone(old);s.rev=REV;s.rules=[5,6,7].includes(s.rules)?s.rules:7;
  if(s.replay){s.replay.config.rules=s.rules;if(s.replay.start){s.replay.start.rev=REV;s.replay.start.rules=s.rules;}}
  else snapshotStart(s);
  return s;
}
