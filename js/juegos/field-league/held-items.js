// Numeric item identifiers use the factual PokéAPI catalogue.
export const TYPE_BOOST={228:1,218:2,221:3,222:4,214:5,215:6,199:7,224:8,210:9,226:10,220:11,216:12,219:13,225:14,223:15,227:16,217:17,684:18};
export const RESIST_BERRIES={161:10,162:11,163:13,164:12,165:15,166:2,167:4,168:5,169:3,170:14,171:7,172:6,173:8,174:16,175:17,176:9,177:1,723:18};
export const STATUS_BERRIES={126:'paralysis',127:'sleep',128:'poison',129:'burn',130:'freeze',133:'confusion',134:'any'};
export const WEATHER_ROCK={rain:262,sun:261,sandstorm:260,snow:259};
export const HELD_ITEMS=[...new Set([132,134,135,194,197,211,245,247,252,264,274,581,583,683, ...Object.keys(TYPE_BOOST).map(Number),...Object.keys(RESIST_BERRIES).map(Number),...Object.keys(STATUS_BERRIES).map(Number),131,136,137,138,139,140,244,243,242,253,209,303,213,235,208,690,584,682,230,896,...Object.values(WEATHER_ROCK),191,196,248])];
export function heldDescription(id){
 if(TYPE_BOOST[id])return 'Boosts matching elemental attacks by 20%';
 if(RESIST_BERRIES[id])return 'One-use resistance to the matching super-effective element';
 if(STATUS_BERRIES[id])return 'One-use cure for '+STATUS_BERRIES[id]+' status';
 if([132,135,136,137,138,139,140].includes(id))return 'Restores HP when wounded';
 if(Object.values(WEATHER_ROCK).includes(id))return 'Extends the matching weather effect';
 return {194:'Occasional shorter attack preparation',197:'Physical strength, locks the selected power',211:'Gradual health recovery',245:'Stronger super-effective hits',247:'Stronger attacks with life recoil',252:'One-use protection from a fatal hit at full HP',264:'Increases speed, locks the selected power',274:'Special strength, locks the selected power',581:'Defense for a creature that can evolve',583:'Damages attackers on physical contact',683:'Special defense, blocks status powers',131:'Restores PP of a depleted power',244:'Special attack damage boost',243:'Physical damage boost',242:'Accuracy boost',253:'Accuracy boost after receiving a hit',209:'Higher critical hit chance',303:'Higher critical hit chance',213:'Doubles Pikachu’s attacking strength',235:'Doubles Cubone or Marowak physical strength',208:'Increases experience earned',690:'Protects against sand and powder',584:'Ground immunity until hit',682:'One-use power boost after a weakness hit',230:'Recovers HP after dealing damage',896:'Extends secondary terrain',191:'Restores lowered stat stages once',196:'Removes mental restrictions once',248:'Shortens a charged move once'}[id]||'Held battle item';
}
