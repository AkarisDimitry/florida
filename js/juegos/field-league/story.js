// Original expedition narrative and station decisions. These are field research
// problems, not a reproduction of the story or geography of another game.
export const STATION_TRIALS=[
 {title:'The salt signal',person:'Mara',prompt:'The first long-range relay is fluctuating. Saltwater has entered the power housing.',choices:['Send more current through the damp housing','Disconnect the power, drain the housing and isolate the contacts','Cover the enclosure with wet leaves'],correct:1,hint:'Water and dissolved salts conduct electricity. Isolate the circuit before energizing it.',result:'The relay now transmits safely. Its readings trace the surge to the Greenveil canopy.'},
 {title:'The living circuit',person:'Tess',prompt:'Roots have wrapped around the signal tower and are absorbing the current. The surrounding forest must remain intact.',choices:['Burn the whole clearing','Flood the energized relay','Disconnect the affected branch, guide the roots aside, and reconnect'],correct:2,hint:'Avoid turning an electrical fault into a wildfire or a flooded circuit.',result:'The forest responds to the restored current. A deep pulse is resonating beneath Ironstone Ridge.'},
 {title:'The echo shaft',person:'Rex',prompt:'A subterranean relay is vibrating as a pressure wave travels through a cracked mine wall.',choices:['Move the relay onto a stable rock shelf with flexible supports','Increase vibration to overpower the signal','Fill the cracked shaft with water'],correct:0,hint:'Separate the instrument from the unstable resonating surface.',result:'The relay isolates a second transmission originating beneath Azure Strait.'},
 {title:'The tidal regulator',person:'Jun',prompt:'A coastal regulator is submerged while the lightning rod remains connected.',choices:['Activate the lightning rod to clear seawater','Use a safe isolated pump and reconnect after the contacts dry','Freeze water inside the regulator'],correct:1,hint:'Conductive water is dangerous around electrical equipment, and expanding ice can damage valves.',result:'The cooling measurements reveal excess heat flowing from Cinder Uplands.'},
 {title:'The thermal vent',person:'Lina',prompt:'A geothermal cooling station is overheating. The vent is sending hot vapor toward the inhabited outpost.',choices:['Seal the only pressure release','Release the pressure in controlled stages and divert heat into the cooling channel','Dump cold water into the closed heated vessel'],correct:1,hint:'Rapid heating and trapped steam can produce dangerous pressure.',result:'The cooling network restarts. The weather relay at Glacier Crossing has been receiving distorted heat readings.'},
 {title:'The frozen contacts',person:'Iris',prompt:'A mountain relay is iced over, but the surrounding cable insulation is intact.',choices:['Melt the ice with an uncontrolled flame','Energize the exposed water while the contacts thaw','Warm the isolated contact gradually, remove the water and reconnect'],correct:2,hint:'Thawing ice creates conductive water. Keep the circuit isolated until dry.',result:'The receiver extracts an old control signal from Circuit Vale.'},
 {title:'The ancient circuit',person:'Niko',prompt:'Two independent current paths are oscillating against each other. Surges are propagating through the wet conduits.',choices:['Separate the circuits and stabilize one source before reconnecting','Bridge the two active outputs directly','Increase the power in both paths'],correct:0,hint:'Independent unstable sources must be synchronized or isolated before sharing a conductor.',result:'The decoded circuit identifies a periodic elemental resonance at Twilight Basin.'},
 {title:'The quiet frontier',person:'Sam',prompt:'The basin signal oscillates between heat, moisture and a strong electrical pulse.',choices:['Suppress all elemental activity permanently','Measure the cycle, route excess energy away from the basin, and maintain the natural flow','Intensify each pulse to force equilibrium'],correct:1,hint:'A dynamic system can be stabilized by removing surplus energy rather than fighting every natural fluctuation.',result:'The data confirms a natural cycle amplified by the old relay network. The Summit League can coordinate a regional solution.'},
 {title:'The summit network',person:'Mara',prompt:'All eight district relays are connected. The network needs a final operating mode for future expeditions.',choices:['Activate every relay at maximum output simultaneously','Disconnect all relay stations indefinitely','Coordinate relay output with the measured cycle and keep isolated backup paths'],correct:2,hint:'A stable network adapts to environmental changes and has backups when a station fails.',result:'The network is stable. The final trial will determine who coordinates the next generation of field expeditions.'}
];
export const CHAPTER_ENDS=[
 'Harbor Reach grants your first field license. You have learned to capture companions and stabilize an isolated station.',
 'Greenveil reopens the protected trails. The roots can grow without damaging the restored relay.',
 'Ironstone Ridge reopens its lower mines under a new vibration-monitoring program.',
 'Azure Strait restores the coastal trading routes and checks every tidal lock.',
 'Cinder Uplands vents excess heat away from the settlements. Cooling supplies can travel uphill again.',
 'Glacier Crossing re-establishes the weather service through the mountain relay.',
 'Circuit Vale decodes the old control network. Its records are shared with every field station.',
 'Twilight Basin confirms the natural elemental cycle and supplies a coordinated plan.',
 'The Summit League recognizes your team as the expedition champions. The regional relay network is stable; rare creatures can now be tracked across the entire region.'
];

// Each species has a resident habitat. The original expedition districts are
// used as research sites, including a home for rare and legendary species.
export const HABITAT_SPECIES=[
 [[16,17,19,20,52,53,83],[1,2,3,21,22,84,85],[18,39,40,108,133]],
 [[10,11,12,43,44,45],[13,14,15,46,47,48,49],[69,70,71,102,103,114]],
 [[27,28,66,67,68,74,75,76],[50,51,95,104,105,111,112],[138,139,140,141,142]],
 [[7,8,9,54,55,60,61,62],[72,73,79,80,98,99,134],[118,119,120,121,129,130]],
 [[4,5,6,37,38],[58,59,77,78,136],[23,24,126,146]],
 [[86,87,90,91],[116,117,124,131],[35,36,143,144]],
 [[25,26,81,82,88,89],[100,101,125,132,135],[109,110,137,145]],
 [[29,30,31,32,33,34],[41,42,92,93,94,96,97],[63,64,65,122,151]],
 [[56,57,106,107,113],[115,123,127,128,147],[148,149,150]]
];

// Trial and district research rewards each contain a reusable catalogue
// technique recorded on a single-use teaching disc.
export const DISTRICT_DISCS=[
 {trial:332,research:237},{trial:331,research:202},{trial:317,research:157},
 {trial:352,research:503},{trial:488,research:53},{trial:196,research:58},
 {trial:351,research:85},{trial:247,research:473},{trial:182,research:416}
];

export const POSTGAME_GOALS=[
 {id:'catalogue-50',name:'Species survey I',description:'Register fifty distinct species in the journal.',key:'caught',target:50,reward:2500,items:{2:10,84:1,1290:1}},
 {id:'catalogue-100',name:'Species survey II',description:'Register one hundred distinct species in the journal.',key:'caught',target:100,reward:5000,items:{2:15,2160:1,685:1}},
 {id:'catalogue-all',name:'Complete regional catalogue',description:'Register every species in the expedition catalogue.',key:'caught',target:151,reward:15000,items:{1:1,2:20,837:1}},
 {id:'habitats-all',name:'Habitat conservation',description:'Finish all twenty-seven resident habitat surveys.',key:'habitats',target:27,reward:8000,items:{2:15,85:2,1657:1}},
 {id:'caches-all',name:'The isolated stations',description:'Reach every swimming, digging and flying survey cache.',key:'caches',target:27,reward:6000,items:{2:10,2160:1,836:2}},
 {id:'reports-all',name:'Regional research archive',description:'Complete the twenty-seven expedition field reports.',key:'reports',target:27,reward:6000,items:{2:10,81:2,1297:1,1307:1}},
 {id:'tower-10',name:'Veteran challenger',description:'Win the first ten Battle Tower floors.',key:'tower',target:10,reward:7500,items:{2:10,83:1,82:1,836:2}},
 {id:'tower-25',name:'Tower master',description:'Win twenty-five Battle Tower floors.',key:'tower',target:25,reward:15000,items:{1:1,2:20,837:1,1657:1}}
];

// Three original field reports per district. Each has a local research or
// survival objective, an authored resolution and a practical expedition reward.
const report=(npc,name,intro,tasks,ending,items)=>({npc,name,intro,tasks:tasks.map(([key,target,label])=>({key,target,name:label})),ending,items});
export const FIELD_REPORTS=[
 [
  report(0,'Rebuild the landing','The supply landing was damaged in the surge. Travelers are arriving faster than we can repair their shelter.',
   [['wood',4,'Collect timber'],['water',4,'Collect clean water']],
   'The landing crew can now reopen the shelter and water station.',{17:3,4:2}),
  report(1,'Windward wildlife census','The new currents are changing local wildlife patterns. We need direct observations, not just measurements.',
   [['captures',1,'Capture a local companion'],['wins',1,'Win a field encounter']],
   'Your observations establish the first reliable wildlife baseline for this expedition.',{3:3,18:2}),
  report(6,'The missing observation case','The cliff survey team left a sealed observation case near the beacon. Recover it and complete the station survey.',
   [['cache',1,'Recover the survey cache'],['beacon',1,'Restore the station']],
   'The case contains the original compass readings. Mara can now compare the relay against the undisturbed terrain.',{26:2,3:2})
 ],
 [
  report(2,'Seedbank rescue','We can save the forest seedbank if we reinforce the trail and make fresh field supplies.',
   [['fiber',6,'Gather plant fiber'],['crafts',1,'Craft a field supply or structure']],
   'The recovered seed trays are now safely catalogued for the protected trail.',{17:3,135:2}),
  report(5,'The controlled clearing','Demonstrate an elemental interaction so the trail crew understands how to clear growth without spreading damage.',
   [['reactions',1,'Create an elemental reaction'],['wins',2,'Win field encounters']],
   'The crew uses your battle notes to isolate the damaged relay branch.',{26:2,4:3}),
  report(2,'Roots beneath the water','Samples from the flooded root sanctuary may explain why the growth surge follows the old cables.',
   [['cache',1,'Recover the survey cache'],['beacon',1,'Restore the station']],
   'The preserved root samples confirm a connection to the mountain pulse.',{3:3,132:2})
 ],
 [
  report(6,'Safe mine supports','The tremors have weakened the gallery. The miners need fresh beams and ore samples before planning the reinforcement.',
   [['wood',4,'Collect support timber'],['ore',6,'Mine ore']],
   'The support team has samples and beams to test a safer gallery design.',{26:2,4:4}),
  report(7,'The canyon bivouac','The canyon relay must remain staffed overnight. Establish a field camp and take a proper rest.',
   [['structure:camp',1,'Build a camp'],['rests',1,'Rest at the camp']],
   'The bivouac now supports round-the-clock observations on the canyon ridge.',{3:3,38:2}),
  report(6,'Echo quarry specimen','The underground survey case survived the tremors. Retrieve it and isolate the signal at the quarry relay.',
   [['cache',1,'Recover the survey cache'],['beacon',1,'Restore the station']],
   'The recovered specimen shows that the tremor began outside the mine.',{2:2,26:2})
 ],
 [
  report(1,'Dock emergency stocks','Fishing boats are stranded and the coastal crews need water and food while the tide regulator is offline.',
   [['water',4,'Collect water'],['food',4,'Gather food']],
   'The dock kitchens can feed the crews until the trading route reopens.',{17:4,3:2}),
  report(4,'Saltwater adaptation','Record a successful coastal team and an adapted companion for the aquatic survey.',
   [['water-team',1,'Keep a water companion in the team'],['captures',1,'Capture a local companion']],
   'The coastal report documents how adapted companions respond to changing water levels.',{6:3,26:2}),
  report(1,'Tidal observation case','The regulator log was left above the flooded docks. Recover the evidence before restoring the station.',
   [['cache',1,'Recover the survey cache'],['beacon',1,'Restore the station']],
   'The observations trace the heat disturbance back to the uplands.',{2:2,38:2})
 ],
 [
  report(5,'Heat shelter','Outdoor crews cannot work safely in the midday heat. Make a shelter and collect drinking water before continuing.',
   [['structure:shelter',1,'Build a shelter'],['water',6,'Collect water']],
   'The shelter gives the cooling crews a reliable place to recover from heat exposure.',{26:3,20:2}),
  report(2,'Cooling assembly','We need locally sourced mineral and plant materials to manufacture replacement cooling fittings.',
   [['ore',4,'Collect ore'],['fiber',4,'Collect fiber'],['crafts',2,'Craft field supplies or structures']],
   'The station crew has enough components to assemble a temporary cooling loop.',{3:4,38:2}),
  report(5,'Caldera pressure survey','A sealed monitoring case lies beyond the hot channels. Recover the data and restore the station.',
   [['cache',1,'Recover the survey cache'],['beacon',1,'Restore the station']],
   'The pressure log confirms the heat imbalance is reaching the mountain relay.',{2:3,25:1})
 ],
 [
  report(3,'Winter provisions','The mountain storm has disrupted transport. Set up a camp and gather rations for the relay crew.',
   [['structure:camp',1,'Build a camp'],['food',4,'Gather food'],['rests',1,'Rest at the camp']],
   'The relay crew can wait safely for the storm to clear.',{26:3,20:3}),
  report(2,'Ice field experiment','Test the behavior of elemental powers in this frozen district and demonstrate a safe party response.',
   [['reactions',1,'Create an elemental reaction'],['wins',2,'Win field encounters']],
   'The new observations guide the thawing process at the mountain relay.',{25:2,3:3}),
  report(3,'The buried relay log','The old logbook lies in the frozen survey pocket. Recover it before bringing the crystal relay online.',
   [['cache',1,'Recover the survey cache'],['beacon',1,'Restore the station']],
   'The logbook includes a corrupted control signal that originated in Circuit Vale.',{2:3,40:2})
 ],
 [
  report(7,'Circuit replacement stock','The old conductors are degraded. Gather mineral samples and stone for a protected test bench.',
   [['ore',6,'Collect ore'],['stone',4,'Collect stone']],
   'The technicians can now run isolation tests without relying on damaged conductors.',{26:2,38:3}),
  report(4,'Conductive field research','The interaction between powers may explain unusual current patterns. Record two reactions and a local specimen.',
   [['reactions',2,'Create elemental reactions'],['captures',1,'Capture a local companion']],
   'The recorded reactions establish a useful model of the oscillating circuit.',{25:2,2:2}),
  report(7,'Archive recovery','A sealed archive survived in an isolated survey pocket. Recover it and restore the ancient core.',
   [['cache',1,'Recover the survey cache'],['beacon',1,'Restore the station']],
   'The archive provides the timing sequence needed to measure the basin resonance.',{2:3,41:1})
 ],
 [
  report(4,'Basin biodiversity','The resonance may be altering wildlife distribution. Record two captures and a successful encounter.',
   [['captures',2,'Capture local companions'],['wins',1,'Win a field encounter']],
   'Your observations confirm several species have moved into the basin without permanent harm.',{2:3,26:3}),
  report(3,'Moonlit observation post','The isolated sensor case must be collected before we can compare the night readings with our relay data.',
   [['cache',1,'Recover the survey cache'],['crafts',1,'Prepare a field supply or structure']],
   'The sensor record establishes the timing of the strongest resonance pulses.',{25:2,40:2}),
  report(4,'Basin synchronization','Bring the remaining observation case and station back into synchronization for the summit meeting.',
   [['cache',1,'Recover the survey cache'],['beacon',1,'Restore the station']],
   'The complete basin dataset supports a plan to coordinate the regional relays.',{2:4,25:1})
 ],
 [
  report(0,'Summit field station','Competitors and survey teams need a reliable base for the final operation. Construct shelter and prepare supplies.',
   [['structure:shelter',1,'Build a shelter'],['crafts',2,'Craft field supplies or structures']],
   'The summit shelters are ready for the final expedition teams.',{25:2,40:2}),
  report(6,'Highland proving route','Recover the isolated highland survey cache and demonstrate that your team is prepared for repeated encounters.',
   [['cache',1,'Recover the survey cache'],['wins',3,'Win field encounters']],
   'The route is ready for experienced expeditions and your team has completed its field trial.',{2:4,25:2}),
  report(0,'The final field report','Complete the summit relay, assemble a full group and finish the expedition championship.',
   [['beacon',1,'Restore the station'],['team',4,'Prepare a team of four'],['medal',1,'Win the championship']],
   'The championship report is archived. The frontier is open for new expeditions and long-term wildlife surveys.',{50:2,2:4})
 ]
];

// The expedition is a connected original mystery. A recurring colleague
// changes her strategy as field evidence accumulates.
export const CHAPTER_BRIEFINGS=[
 {title:'A signal from the shore',person:'Mara',text:'The observatory received a distress signal from an abandoned relay. Establish a reliable baseline before the next storm.',research:'Survey the coast and preserve the tidal records.',logistics:'Stock the landing shelter and equip the field team.',rival:'Iona wants to reach the relay before the storm. She challenges you to prove that careful preparation pays off.'},
 {title:'The canopy awakens',person:'Tess',text:'Restoration at the coast triggered unusual growth in the forest. The seeds are responding to a rhythm beneath the soil.',research:'Collect samples without damaging the canopy.',logistics:'Reinforce the trail and deliver rations.',rival:'Iona has been measuring the growth instead of clearing it. She wants to compare her new forest team with yours.'},
 {title:'A pulse beneath the ridge',person:'Rex',text:'The forest roots pointed toward a buried transmission. Miners report tremors that follow the relay cycle.',research:'Document the echo pattern in the old galleries.',logistics:'Provide supports and equipment for the miners.',rival:'Iona believes the tremors are linked to the coastal signal. She tests a sturdier team against yours.'},
 {title:'The tide turns',person:'Jun',text:'The mountain pulse has reached the coastal regulators. Fishing crews need the channel restored before the supplies run out.',research:'Recover the submerged regulation readings.',logistics:'Supply the dock crews and reopen shipping lanes.',rival:'Iona arrives with records from the mines. She admits that the missing data matters as much as speed.'},
 {title:'Pressure at the furnace',person:'Lina',text:'The tidal record identifies a geothermal feedback loop. Contain the heat before the next transport convoy arrives.',research:'Map the temperature changes in the cooling tunnels.',logistics:'Prepare water reserves and trail equipment.',rival:'Iona has been adapting to the hotter terrain. The two of you compare how your teams respond to pressure.'},
 {title:'The frozen transmission',person:'Iris',text:'The mountain weather station has recorded the same cycle at precisely the same interval. Its archive may establish the original source.',research:'Recover the archive and isolate the old weather readings.',logistics:'Equip the isolated mountain outposts.',rival:'Iona now prioritizes recovering the missing archive. She challenges you to help refine her cold-weather strategy.'},
 {title:'The broken network',person:'Niko',text:'The archives confirm that the ancient network amplifies a natural cycle. Several receivers still operate on incompatible timings.',research:'Recover a receiver schematic and compare both sources.',logistics:'Supply the technicians and prepare replacement parts.',rival:'Iona brings a synchronized team and asks for one final technical comparison before the basin expedition.'},
 {title:'The moonwell record',person:'Sam',text:'The basin contains the unamplified elemental cycle. Compare its signal against the restored relays to establish a stable operating plan.',research:'Document the cycle without disturbing the sanctuary.',logistics:'Support the monitoring team through the night.',rival:'Iona shares her measurements and asks you to test both approaches. Your rivalry has become a joint investigation.'},
 {title:'A future for the frontier',person:'Mara',text:'The complete relay network is ready for calibration. The expedition championship determines who will coordinate the next campaign.',research:'Preserve the gathered records for future expeditions.',logistics:'Supply the final relay crews and prepare the championship team.',rival:'Iona thanks you for the field evidence and challenges you one last time before the championship.'}
];
