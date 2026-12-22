// Índices estables de las 30 secuencias de impacto y las 30 de bajas.
export const weaponModes=["burst","line","blast","fork","focus","rebound","cluster","salvo","vortex","rail","chain","pulse","snare","jet","execute"];
export const explosives=new Set(["blast","cluster","salvo"]);
export function impactId(mode,heavy=false){
  const index=weaponModes.indexOf(mode);
  return Math.max(0,index)*2+(heavy?1:0);
}
export function deathId(model,boss=null){
  // El acorazado Dreadnought y la apisonadora comparten efectos de chasis y combustible,
  // con distinta escala en el dibujo. El resto usa su anatomía particular.
  const hull=(model??0)>>3;
  return hull===30?24:Math.max(0,Math.min(29,hull));
}
export function projectileLife(mode){
  if(["salvo","cluster","blast"].includes(mode))return .42;
  if(mode==="rail"||mode==="line"||mode==="focus")return .18;
  if(mode==="chain"||mode==="rebound")return .22;
  if(mode==="jet"||mode==="vortex")return .30;
  return .24;
}
