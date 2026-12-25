// Stable district indices preserve saved expeditions and species habitats.
const settlements = [
 ['Harbor Station','Windward Fields','Beacon Bluff','village',0],
 ['Greenveil Outpost','Canopy Trail','Root Sanctuary','outpost',1],
 ['Miner Camp','Shale Canyon','Echo Quarry','town',2],
 ['Azure Docks','Saltwater Flats','Tidal Observatory','port',4],
 ['Cinder Station','Obsidian Path','Caldera Watch','outpost',0],
 ['Glacier Lodge','Frostwater Tundra','Crystal Relay','village',1],
 ['Circuit Settlement','Broken Conduits','Ancient Core','city',5],
 ['Twilight Camp','Moonlit Fen','Signal Basin','town',2],
 ['Summit Village','Highland Traverse','Championship Grounds','capital',6]
];
export const WORLD_REGIONS = settlements.map(([city,route,trial,size,extraHomes],region)=>({
 id:region, city, size, extraHomes, climate:['spring','wet','dry','summer','burned','winter','autumn','wet','spring'][region], districts:[
  {id:0,name:city,type:'settlement'},
  {id:1,name:route,type:'wilderness'},
  {id:2,name:trial,type:'trial'}
 ]
}));
export const DISTRICTS = WORLD_REGIONS.map(region=>region.districts.map(d=>d.name));
export const EXPANSION = {
 id:'northstar-isles', name:'Northstar Isles', departureRegion:3,
 requiresChampionship:true, available:false
};

// Edges are bidirectional once the destination settlement has been unlocked.
// Region and district indices remain the save-game identifiers.
export function districtLinks(region,sector,width=56){
 const links=[];
 if(sector>0)links.push({id:'gate-prev',region,sector:sector-1,x:1,y:16});
 else if(region>0)links.push({id:'region-prev',region:region-1,sector:2,x:1,y:16});
 if(sector<2)links.push({id:'gate-next',region,sector:sector+1,x:width-2,y:16});
 else if(region<WORLD_REGIONS.length-1)links.push({id:'region-next',region:region+1,sector:0,x:width-2,y:16});
 return links;
}
