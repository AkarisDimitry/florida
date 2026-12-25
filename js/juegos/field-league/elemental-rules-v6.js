// The revised interaction table models materials, momentum and energy independently
// from the type chart used for damage to a creature. All rows are explicit.
import {MATERIALS} from './elemental-rules.js';
import {clamp,matchup} from './rules.js';

export const REACTION_ENGINE_VERSION=6;
export const refinedElementalEnabled=s=>s.tactical&&(s.mode!=='network'||s.engineVersion>=REACTION_ENGINE_VERSION);
const noField=(reason)=>Object.freeze({field:null,minimum:0,reason});
const terrain=(field,minimum,reason)=>Object.freeze({field,minimum,reason});

// earth, vegetation, wood, stone, water, ice, fire, metal, sand, paving, fabric, air
const T=terrain,N=noField;
const terrainRows=[
 null,
 [T('dust',30,'La presión levanta tierra seca.'),T('pollen',50,'El golpe agita hojas y polen.'),T('splinters',75,'Un impacto fuerte astilla madera.'),T('rubble',95,'La roca requiere fuerza para desprender fragmentos.'),T('water-mist',35,'El impacto salpica la superficie.'),T('brittle',65,'La presión abre fisuras en el hielo.'),N('La presión sola no alimenta una llama.'),T('metal-shards',115,'Solo un golpe contundente abolla y arranca metal.'),T('dust',25,'La arena suelta se dispersa.'),T('dust',55,'El pavimento acumula residuos que pueden levantarse.'),N('El tejido amortigua un golpe sin dejar un campo.'),T('shockwave',90,'La energía elevada comprime el aire.')],
 [T('rubble',38,'El golpe remueve el suelo.'),T('pollen',45,'La vegetación recibe una sacudida.'),T('splinters',35,'La fuerza concentrada astilla fibras.'),T('fracture',60,'Los impactos fuertes fracturan la roca.'),T('water-mist',35,'Una onda de presión crea salpicaduras.'),T('brittle',40,'La fuerza rompe hielo quebradizo.'),T('wind',65,'Un golpe potente desplaza aire caliente.'),T('metal-shards',85,'La fuerza elevada deforma metal.'),T('dust',25,'La arena pierde estabilidad bajo la presión.'),T('fracture',65,'La fuerza agrieta losas.'),T('dust',45,'El impacto libera polvo del tejido.'),T('shockwave',55,'La descarga de fuerza produce una onda aérea.')],
 [T('dust',18,'El viento transporta tierra ligera.'),T('pollen',18,'Las ráfagas levantan polen.'),T('pollen',35,'El viento desprende hojas y residuos ligeros de la madera.'),T('dust',40,'El aire arrastra polvo mineral sin fracturar piedra.'),T('water-mist',20,'El viento evapora y dispersa gotas.'),T('hail-field',48,'El aire frío arrastra cristales helados.'),T('wind',20,'El oxígeno aviva la llama presente sin convertir lava en bosque.'),T('wind',25,'El aire resbala sobre metal.'),T('dust',15,'La arena vuela fácilmente.'),T('wind',25,'El pavimento canaliza la corriente.'),T('wind',15,'La tela se agita con la ráfaga.'),T('wind',15,'La corriente continúa por el aire.')],
 [T('toxic-residue',20,'La tierra absorbe la contaminación.'),T('toxic-growth',20,'Las plantas retienen el veneno.'),T('toxic-residue',25,'Las fibras absorben sustancias dañinas.'),T('toxic-residue',45,'La piedra se mancha, sin crear vegetación.'),T('toxic-water',15,'El veneno se mezcla con el agua.'),T('toxic-residue',25,'La contaminación queda sobre el hielo.'),T('toxic-smoke',25,'El calor volatiliza los compuestos.'),T('corrosion',55,'Una dosis concentrada ataca la superficie metálica.'),T('toxic-residue',18,'Los granos retienen contaminantes.'),T('toxic-residue',25,'Se deposita una capa tóxica en las losas.'),T('toxic-residue',20,'El tejido se impregna.'),T('toxic-smoke',25,'El agente se mantiene suspendido.')],
 [T('fracture',45,'El suelo se desplaza y agrieta.'),T('dust',30,'La presión arranca raíces y levanta tierra.'),T('splinters',40,'La deformación rompe la madera.'),T('fracture',55,'La fuerza geológica abre fallas.'),T('mud',25,'El sedimento se mezcla con agua.'),T('brittle',45,'El movimiento del sustrato quiebra hielo.'),T('cooled-rock',85,'Una capa mineral suficiente sofoca el calor superficial.'),T('fracture',80,'La fuerza del terreno deforma el soporte metálico.'),T('dust',18,'La arena es desplazada por el pulso.'),T('fracture',55,'El sustrato empuja y fractura las losas.'),T('dust',45,'Solo el polvo del sustrato atraviesa el tejido.'),T('dust',30,'La tierra elevada se sedimenta.')],
 [T('rubble',22,'Las rocas caídas forman escombros.'),T('rubble',45,'Los fragmentos aplastan vegetación localizada.'),T('splinters',45,'La piedra puede astillar la madera.'),T('rubble',20,'El choque desprende fragmentos minerales.'),T('mud',30,'La erosión deposita sedimento en el agua.'),T('brittle',35,'La roca rompe la cubierta helada.'),T('scorch',50,'El fragmento se calienta al tocar lava.'),T('metal-shards',80,'La colisión fuerte desprende virutas metálicas.'),T('rubble',30,'Las piedras permanecen sobre la arena.'),T('rubble',35,'Los fragmentos quedan sobre el pavimento.'),N('Una roca sobre tela no genera un campo adicional.'),N('La piedra en el aire sigue su trayectoria hasta impactar.')],
 [T('swarm',50,'Una descarga intensa de insectos busca el sustrato.'),T('swarm',15,'La vegetación alberga pequeñas criaturas.'),T('swarm',22,'La madera permite que el enjambre se pose.'),N('La piedra desnuda ofrece poco material orgánico.'),T('water-mist',45,'Los insectos que rozan el agua producen pequeñas salpicaduras.'),N('El hielo no permite que el enjambre se establezca.'),N('El calor dispersa el material orgánico débil.'),N('Una superficie metálica limpia no sostiene un enjambre.'),T('swarm',50,'La materia orgánica puede quedar dispersa sobre arena.'),N('El pavimento limpio no crea redes espontáneas.'),T('swarm',35,'El tejido puede atrapar partículas orgánicas.'),T('swarm',20,'Las partículas del enjambre permanecen suspendidas.')],
 [T('haunt',28,'La energía espectral pasa por el sustrato.'),T('haunt',25,'Las siluetas vegetales amplifican la presencia espectral.'),T('haunt',25,'La energía permanece junto a las fibras sin romperlas.'),T('haunt',35,'La roca refleja la presencia espectral sin fractura.'),T('haunt',32,'El agua produce reflejos espectrales.'),T('haunt',35,'El frío conserva un eco espectral.'),T('haunt',55,'Se necesita fuerza espectral para permanecer junto al calor.'),T('haunt',40,'La energía espectral no corroe metal.'),T('haunt',32,'El eco pasa por la superficie arenosa.'),T('haunt',30,'La presencia permanece sobre el pavimento.'),T('haunt',28,'El tejido se impregna de energía espectral.'),T('haunt',20,'La presencia espectral flota en el aire.')],
 [T('metal-shards',30,'Los fragmentos metálicos se depositan en suelo.'),T('metal-shards',40,'Las virutas quedan atrapadas entre hojas.'),T('splinters',35,'Un filo metálico corta madera.'),T('metal-shards',55,'La abrasión genera virutas y mineral.'),T('water-mist',45,'El metal pesado provoca una salpicadura y se hunde.'),T('brittle',35,'Un proyectil duro fractura hielo.'),T('heat-metal',30,'El metal absorbe calor de la llama.'),T('metal-shards',35,'La colisión produce cizallamiento.'),T('metal-shards',30,'Los fragmentos se depositan en la arena.'),T('metal-shards',40,'El metal raspa la superficie dura.'),N('El tejido se corta sin dejar escombros minerales.'),N('Los fragmentos en vuelo aún no se han depositado.')],
 [T('scorch',22,'La tierra se tuesta sin transformarse en lava.'),T('wildfire',25,'La vegetación combustible se enciende.'),T('wildfire',30,'La madera absorbe calor y arde.'),T('scorch',35,'La roca se calienta, pero no se funde con un fuego ordinario.'),T('steam',20,'El agua consume calor y produce vapor.'),T('steam',20,'El hielo se funde y evapora superficialmente.'),T('flame',15,'Una fuente de fuego refuerza la llama existente.'),T('heat-metal',30,'El metal conduce calor.'),T('scorch',35,'Los granos calientes retienen calor sin crear lava.'),T('scorch',35,'Las losas se calientan y manchan.'),T('wildfire',22,'El tejido combustible arde.'),T('flame',20,'La llama se propaga mientras tiene energía.')],
 [T('mud',22,'La tierra húmeda se vuelve barro.'),T('wet',15,'El agua moja hojas y raíces.'),T('wet',15,'Las fibras absorben humedad.'),T('wet',15,'La superficie mineral queda mojada.'),T('current',25,'El chorro produce una corriente adicional.'),T('wet',18,'Se forma una película de agua superficial.'),T('steam',20,'El agua enfría el sustrato caliente.'),T('wet',15,'El metal mojado se vuelve conductor.'),T('wet',18,'La arena queda compactada por humedad.'),T('wet',15,'El pavimento recibe una película de agua.'),T('wet',15,'El tejido absorbe agua.'),T('water-mist',15,'El chorro pierde gotas al aire.')],
 [T('growth',25,'La tierra fértil permite crecimiento temporal.'),T('growth',15,'La vegetación ya presente se refuerza.'),T('growth',35,'Las fibras orgánicas dan soporte a raíces.'),T('root-patch',75,'Solo raíces fuertes se aferran a fisuras de piedra.'),T('growth',32,'La vegetación acuática puede extenderse por el agua.'),N('El hielo impide el crecimiento inmediato.'),T('scorch',20,'Las hojas se consumen al tocar calor intenso.'),N('Una superficie metálica lisa no permite echar raíces.'),T('growth',65,'Solo semillas potentes prosperan sobre arena.'),T('root-patch',80,'Las raíces encuentran juntas del pavimento si tienen fuerza suficiente.'),T('pollen',28,'Las fibras atrapan semillas y polen, sin crear suelo.'),T('pollen',18,'El polen se dispersa en suspensión.')],
 [T('grounded',0,'El suelo seco descarga energía hacia tierra.'),T('static',35,'Las hojas secas acumulan electricidad superficial.'),T('static',45,'La madera seca es un mal conductor.'),T('grounded',0,'La piedra seca descarga sin conducción lateral.'),T('shock',15,'El agua conecta tiles conductores.'),T('static',35,'El hielo puro conduce peor que el agua líquida.'),T('static',35,'El aire ionizado sobre el calor conserva una descarga breve.'),T('shock',20,'El metal conduce eléctricamente.'),T('grounded',0,'La arena seca absorbe la descarga.'),T('static',30,'Una superficie seca acumula estática localizada.'),T('static',25,'La tela acumula carga electrostática.'),T('static',18,'El arco ioniza el aire brevemente.')],
 [T('distortion',30,'La presión mental distorsiona la percepción del suelo.'),T('distortion',28,'La vegetación parece desplazarse bajo energía mental.'),T('distortion',30,'Las fibras sirven de referencia visual a la distorsión.'),T('distortion',35,'La energía mental altera la percepción de una roca sin romperla.'),T('distortion',28,'Las ondas mentales distorsionan reflejos.'),T('distortion',35,'En hielo queda una reverberación psíquica.'),T('distortion',45,'El campo mental compite con la convección caliente.'),T('distortion',40,'El metal no amplifica automáticamente la energía mental.'),T('distortion',30,'El suelo arenoso forma una zona de percepción inestable.'),T('distortion',28,'Las líneas del pavimento hacen visible la distorsión.'),T('distortion',28,'Las fibras en movimiento muestran la perturbación.'),T('distortion',20,'La onda mental persiste en el aire.')],
 [T('rime',20,'El suelo sólido recibe escarcha superficial.'),T('rime',20,'Las plantas se cubren de escarcha.'),T('rime',25,'La humedad de la madera se congela.'),T('rime',25,'La piedra se enfría sin convertirse en un lago helado.'),T('frozen',15,'El agua cambia de fase y forma hielo.'),T('frozen',15,'Se refuerza la superficie ya congelada.'),T('steam',25,'El frío consume parte del calor y libera vapor.'),T('brittle',35,'La contracción térmica vuelve frágil metal.'),T('rime',22,'La escarcha cubre los granos sin convertir arena en agua.'),T('rime',20,'Las losas quedan resbaladizas.'),T('rime',20,'Las fibras húmedas se hielan.'),T('hail-field',35,'El vapor atmosférico forma pequeños cristales.')],
 [T('fracture',50,'El pulso dracónico comprime y fractura terreno sólido.'),T('pollen',40,'La onda expulsa hojas y polen.'),T('splinters',55,'La energía concentrada daña madera.'),T('fracture',65,'Una descarga intensa quiebra mineral.'),T('water-mist',35,'La onda genera salpicaduras violentas.'),T('brittle',40,'La presión agrieta hielo.'),T('flame',60,'La energía aviva una fuente ardiente.'),T('metal-shards',85,'Una descarga fuerte deforma metal.'),T('dust',25,'La presión expulsa arena.'),T('fracture',60,'La onda fuerte rompe losas.'),T('dust',45,'La onda levanta residuos ligeros.'),T('shockwave',30,'La descarga produce una onda de presión.')],
 [T('shadow-mist',30,'La sombra oculta detalles del suelo.'),T('shadow-mist',25,'La vegetación densa facilita ocultación.'),T('shadow-mist',30,'La sombra se proyecta sobre la madera.'),T('shadow-mist',35,'La piedra conserva zonas oscuras.'),T('shadow-mist',32,'La superficie pierde reflejos visibles.'),T('shadow-mist',35,'La sombra resta luminosidad al hielo.'),T('shadow-mist',60,'La oscuridad necesita más energía frente al fuego.'),T('shadow-mist',40,'La superficie pulida refleja menos luz.'),T('shadow-mist',32,'La arena queda parcialmente oculta.'),T('shadow-mist',30,'La zona pierde contraste.'),T('shadow-mist',28,'El tejido parece oscurecido.'),T('shadow-mist',20,'La descarga se manifiesta como niebla oscura.')],
 [T('dispel',25,'La energía de hada neutraliza contaminación activa, sin crear materia.'),T('dispel',20,'La purificación elimina malezas tóxicas y campos nocivos.'),T('dispel',25,'El resplandor limpia la capa elemental sobre fibras.'),T('dispel',28,'La purificación actúa sobre residuos, no sobre roca sólida.'),T('dispel',22,'La energía disipa contaminación sobrenatural del agua.'),T('dispel',28,'La purificación elimina residuos sin derretir hielo natural.'),T('dispel',45,'La luz fuerte disipa una llama de origen elemental.'),T('dispel',28,'La limpieza elimina carga residual sin corroer metal.'),T('dispel',25,'Los contaminantes elementales se dispersan.'),T('dispel',25,'El campo luminoso limpia losas contaminadas.'),T('dispel',22,'La energía limpia residuos sobre tejido.'),T('dispel',20,'La luz rompe campos oscuros y tóxicos.')]
];
export const TERRAIN_RULES_V6=Object.freeze(Object.fromEntries(terrainRows.slice(1).map((row,i)=>{
 if(row.length!==MATERIALS.length)throw Error('Incomplete terrain row '+(i+1));
 return [i+1,Object.freeze(Object.fromEntries(MATERIALS.map((material,j)=>[material,row[j]])))];
})));

// A valid pair always has a specific interaction. Favoured types receive a
// limited bias rather than unconditional cancellation. Phase is restricted to
// material projectiles: energy can collide with an ethereal technique.
const rule=(mode,field,favoured,bias,reason,ratio=1.6)=>Object.freeze({mode,field,favoured,bias,ratio,reason});
const C=(reason,favoured=null,field=null)=>rule('clash',field,favoured,1.25,reason);
const F=(field,reason,favoured=null)=>rule('field',field,favoured,1.32,reason,1.55);
const D=(favoured,field,reason)=>rule('deflect',field,favoured,1.22,reason,1.45);
const W=(favoured,field,reason)=>rule('disperse',field,favoured,1.34,reason,1.45);
const P=reason=>rule('pass',null,null,1,reason);
const H=reason=>rule('phase',null,8,1,reason);
const G=reason=>rule('ground','grounded',5,1.65,reason,1.45);
const U=(favoured,field,reason)=>rule('purify',field,favoured,1.55,reason,1.5);

// Lower triangular rows from Normal to Fairy. The position identifies both
// elements, so there is no implicit default for an unreviewed interaction.
const attackRows=[
 null,
 [F('shockwave','Dos impactos enfrentados producen presión.')],
 [F('shockwave','El golpe concentrado comprime la descarga normal.',2),F('shockwave','Dos golpes de fuerza chocan y producen presión.')],
 [D(3,'wind','Una ráfaga desvía proyectiles ligeros.'),C('La fuerza y el aire compiten en el punto de contacto.',3),F('wind','Corrientes opuestas generan turbulencia.')],
 [F('toxic-residue','El impacto dispersa una sustancia contaminante.'),F('toxic-residue','La fuerza rompe y dispersa la masa tóxica.'),W(3,'wind','El viento diluye una nube de veneno; una masa muy densa puede resistir.'),F('toxic-smoke','Las masas tóxicas se mezclan.')],
 [F('dust','La descarga desplaza partículas minerales.',5),F('rubble','La fuerza rompe material del suelo.'),F('dust','La corriente de aire levanta sedimentos.',3),F('toxic-residue','La tierra absorbe el contaminante.',5),F('rubble','El material geológico se acumula o se desmorona.')],
 [F('rubble','La piedra densa recibe el impacto.',6),F('rubble','La fuerza concentrada puede romper roca.',2),C('Las rocas pesadas resisten pequeñas ráfagas.',6,'dust'),F('toxic-residue','El veneno queda adherido a polvo mineral.'),F('rubble','Roca y tierra crean material suelto.'),F('rubble','La colisión mineral genera fragmentos.')],
 [C('El enjambre y la presión compiten sin crear redes.'),C('La fuerza puede dispersar un grupo de insectos.',2),W(3,'wind','El aire dispersa partículas e insectos.'),F('toxic-residue','El agente tóxico se adhiere a materia orgánica.',4),F('dust','El sedimento puede sepultar el enjambre.',5),C('Fragmentos duros interrumpen el vuelo orgánico.',6),F('swarm','Las partículas orgánicas se mezclan en un enjambre.')],
 [P('Un ataque normal atraviesa energía fantasmal.'),P('Un golpe de lucha no agarra una proyección espiritual.'),H('Una partícula física puede atravesar presencia espectral.'),F('toxic-smoke','La nube tóxica se combina con la proyección espectral.'),H('La materia del suelo puede pasar a través del espectro.'),H('Una roca física atraviesa energía incorpórea.'),H('La materia orgánica física atraviesa la presencia.'),F('haunt','Las presencias espectrales se amplifican al colisionar.')],
 [C('El metal denso resiste impactos ordinarios.',9),F('metal-shards','La fuerza concentrada deforma el metal.',2),C('El metal pesado penetra corrientes débiles.',9),F('corrosion','El metal resiste veneno débil y una dosis fuerte puede corroerlo.',9),F('fracture','La fuerza geológica deforma el metal.',5),F('metal-shards','El material mineral y el acero generan virutas.',9),C('El metal resiste impactos orgánicos ligeros.',9),H('El metal físico atraviesa una proyección incorpórea.'),F('metal-shards','Dos piezas densas se deforman y desprenden virutas.')],
 [C('El calor y la masa ordinaria compiten; el fuego puede dejar residuo.',10,'scorch'),C('Una onda de fuerza corta la llama si tiene suficiente impulso.'),F('flame','El flujo de aire aviva el fuego sin fabricar combustible.',10),F('toxic-smoke','El calor volatiliza componentes tóxicos.'),W(5,'scorch','El material mineral sofoca llamas débiles.'),F('scorch','El choque calienta roca sin fundirla automáticamente.',6),F('wildfire','El calor consume materia orgánica.',10),F('shadow-mist','La llama anaranjada y la energía espectral se interfieren.'),F('heat-metal','El metal absorbe calor.'),F('flame','Las llamas fusionan su temperatura y presión.')],
 [F('water-mist','El golpe dispersa gotas.'),F('water-mist','La fuerza dispersa una masa de agua.'),F('water-mist','Las corrientes separan el chorro en gotitas.',3),F('toxic-water','La masa de agua diluye y transporta veneno.'),F('mud','El agua y el sedimento producen barro.'),F('mud','El impacto mineral dispersa agua y sedimentos.'),W(11,'wet','El agua arrastra partículas orgánicas ligeras.'),F('haunt','La energía espectral distorsiona agua y reflejos.'),F('wet','El agua moja los fragmentos de metal.'),F('steam','La potencia relativa decide cuánta energía de agua o calor sobrevive.'),F('current','Dos chorros enfrentados forman turbulencia acuática.')],
 [C('La presión puede cortar o desviar material vegetal.'),C('Un golpe concentrado puede romper tallos.',2),F('pollen','El viento dispersa semillas y hojas.',3),F('toxic-growth','Los compuestos tóxicos se adhieren a plantas.',4),F('root-patch','Las semillas se aferran al sedimento.'),C('La roca densa rompe material vegetal débil.',6,'rubble'),F('swarm','El enjambre se mezcla con hojas y polen.'),F('haunt','La energía espectral se extiende entre partículas vegetales.'),C('El metal puede cortar fibras y hojas.',9),F('wildfire','La llama consume materia vegetal.',10),F('growth','El agua nutre las semillas o las dispersa según su impulso.',12),F('growth','Raíces y hojas se entrelazan.')],
 [C('La presión física puede dispersar un arco débil.'),C('La fuerza y descarga eléctrica se interrumpen temporalmente.'),F('static','El aire ionizado transporta arcos.',13),F('static','La descarga eléctrica ioniza la nube sin crear veneno adicional.'),G('La tierra absorbe y desvía carga eléctrica.'),C('La roca seca intercepta parte de la energía.',6,'grounded'),F('static','El enjambre recibe una descarga.'),F('haunt','La presencia espectral distorsiona la descarga.'),F('shock','El metal conduce y redistribuye la electricidad.',13),F('flame','El calor y la electricidad ionizan el aire.'),F('shock','El agua conduce la carga y puede transportar electricidad.',13),F('static','El material vegetal dispersa carga si no está mojado.'),F('shock','Las descargas enfrentadas se redistribuyen.')],
 [D(14,'distortion','La fuerza mental desvía material físico ligero.'),D(14,'distortion','La fuerza mental puede interceptar un golpe directo.'),D(14,'distortion','La presión psíquica altera la trayectoria de una ráfaga.'),F('distortion','El campo mental deforma la dispersión tóxica.'),D(14,'distortion','La fuerza mental desvía partículas minerales.'),D(14,'distortion','La telequinesis desvía una roca si la potencia alcanza.'),D(14,'distortion','La fuerza mental dispersa partículas de un enjambre.'),F('distortion','Las ondas mentales se mezclan con presencia incorpórea.'),D(14,'distortion','La telequinesis puede desviar piezas metálicas.'),F('distortion','La presión mental altera la geometría de una llama.'),F('distortion','La onda mental perturba el chorro.'),D(14,'distortion','La fuerza mental desvía hojas y semillas.'),F('distortion','Los campos eléctricos y psíquicos se interfieren.'),F('distortion','Las ondas mentales opuestas producen un nudo de energía.')],
 [F('brittle','La presión rompe fragmentos de hielo.'),C('La fuerza concentrada puede quebrar el hielo.',2,'brittle'),F('hail-field','El viento transporta cristales helados.'),F('toxic-residue','Los cristales retienen contaminantes.'),F('rime','La humedad del sedimento se solidifica superficialmente.',15),F('brittle','Los materiales quebradizos se astillan.'),F('rime','El frío cubre y ralentiza materia orgánica.',15),F('haunt','La presencia espectral se mezcla con escarcha.'),F('brittle','La contracción térmica fragiliza metal.',15),F('steam','El hielo se funde al recibir calor; la diferencia de energía decide.',10),F('frozen','La descarga fría solidifica parte del agua.',15),F('rime','Las hojas se recubren de escarcha.',15),F('static','El hielo sólido ofrece resistencia a la conducción.'),F('distortion','Los cristales se dispersan por presión mental.'),F('hail-field','Los cristales chocan y forman granizo.')],
 [F('shockwave','La descarga dracónica produce una onda de presión.',16),F('shockwave','Dos fuerzas concentradas forman una onda.'),F('shockwave','El aire canaliza la onda dracónica.'),F('toxic-smoke','La energía arrastra contaminantes.'),F('fracture','Una descarga potente fractura sedimentos.'),F('fracture','La onda concentrada rompe roca.'),F('shockwave','El pulso dispersa materia orgánica.'),F('haunt','La onda se mezcla con la presencia espectral.'),C('El metal resiste parte de la onda concentrada.',9),F('flame','El pulso dracónico propaga calor.'),F('water-mist','La descarga expulsa gotas.'),F('pollen','La onda levanta hojas y semillas.'),F('shock','El pulso concentra y desplaza carga eléctrica.'),F('distortion','Las ondas dracónicas y mentales se interfieren.'),F('hail-field','El frío atenúa la descarga y dispersa cristales.',15),F('shockwave','Los pulsos concentrados liberan presión conjunta.')],
 [C('La energía oscura y el impacto material compiten.'),C('Un golpe de lucha puede romper la presión oscura.',2),W(3,'wind','La ráfaga dispersa niebla oscura débil.'),F('toxic-smoke','La oscuridad oculta partículas tóxicas.'),F('dust','El sedimento dispersa la proyección oscura.'),C('La masa rocosa recibe energía oscura.',6),C('Una descarga orgánica puede romper una sombra débil.',7),F('haunt','La energía oscura refuerza una presencia espectral.'),C('El metal denso resiste presión oscura.'),F('scorch','El calor ilumina y disipa parte de la sombra.',10),F('water-mist','El agua dispersa sombras suspendidas.'),F('shadow-mist','La energía oscura envuelve hojas y semillas.'),F('static','La electricidad ilumina y rompe la sombra.'),U(17,'shadow-mist','La energía oscura neutraliza una proyección mental débil.'),F('rime','El hielo dispersa la presión oscura.'),F('shockwave','La presión dracónica quiebra una sombra débil.'),F('shadow-mist','Las sombras opuestas crean una niebla densa.')],
 [C('La presión y la energía luminosa compiten.'),C('La energía luminosa se impone a una fuerza débil.',18),F('water-mist','Las partículas luminosas se dispersan por el aire.'),F('toxic-residue','Una masa tóxica concentrada puede superar la purificación.',4),C('El sedimento atenúa la energía luminosa.',5),C('La roca dispersa el resplandor.',6),W(18,'dispel','La luz dispersa materia orgánica hostil si tiene suficiente intensidad.'),U(18,'dispel','La luz purifica presencias espectrales débiles.'),C('Las superficies metálicas reflejan energía luminosa.',9),C('El calor y la luz compiten sin generar combustible.',10),F('water-mist','El resplandor se difunde entre gotas.'),F('pollen','La energía luminosa se dispersa entre hojas.'),F('static','Los arcos y resplandores se mezclan.'),F('distortion','La luz perturba la proyección mental.'),F('rime','Los cristales dispersan el resplandor.'),U(18,'dispel','Una descarga de hada suficientemente fuerte neutraliza energía dracónica.'),U(18,'dispel','La iluminación purifica energía oscura.'),F('dispel','Dos campos luminosos producen una purificación localizada.')]
];
const attackMatrix=Array.from({length:19},()=>Array(19).fill(null));
for(let a=1;a<=18;a++){
 if(attackRows[a].length!==a)throw Error('Incomplete attack row '+a+': '+attackRows[a].length);
 for(let b=1;b<=a;b++)attackMatrix[a][b]=attackMatrix[b][a]=attackRows[a][b-1];
}
export const ATTACK_RULES_V6=Object.freeze(attackMatrix.map(Object.freeze));
export const revisedAttackRule=(a,b)=>ATTACK_RULES_V6[a]?.[b]||attackRows[1][0];
export const revisedTerrainRule=(type,material)=>TERRAIN_RULES_V6[type]?.[material]||noField('Sin material reactivo.');

const conditions={
 dust:'dusty',pollen:'dusty',splinters:'cracked',rubble:'cracked',fracture:'cracked',brittle:'frozen','metal-shards':'cracked',
 'toxic-residue':'poisoned','toxic-growth':'poisoned','toxic-water':'poisoned','toxic-smoke':'poisoned',corrosion:'corroded',
 heat:'heated',scorch:'heated','heat-metal':'heated',flame:'burning',wildfire:'burning',molten:'heated',wet:'soaked',current:'soaked',flood:'soaked',
 growth:'overgrown','root-patch':'overgrown',swarm:'webbed','sticky-web':'webbed',haunt:'haunted','shadow-mist':'shadowed',distortion:'distorted',
 static:'charged',shock:'charged',rime:'frozen',frozen:'frozen','hail-field':'frozen',mud:'dusty',dispel:'cleansed','cooled-rock':'soaked'
};
export function nominalEnergy(move){
 if(!move)return 0;
 if(move.class===1)return 32;
 if(Number.isFinite(move.power)&&move.power>0)return clamp(move.power,5,300);
 return ({'sonic-boom':20,'dragon-rage':40,'night-shade':50,'psywave':45,'sheer-cold':120,'fissure':120,'horn-drill':120,'guillotine':120,'bide':60,'electro-ball':80,'trump-card':60,'stored-power':40}[move.slug]??45);
}
export function elementalPowerScale(move){
 return clamp(Math.sqrt(Math.max(8,nominalEnergy(move))/75),.40,2);
}
export function terrainResult(move,material,power=nominalEnergy(move)){
 const type=move.type,rule=revisedTerrainRule(type,material);
 let field=power+1e-8>=rule.minimum?rule.field:null;
 // Chemistry particular to a technique belongs here, rather than being
 // inferred from its elemental colour. Dry wood is not conductive; silk is
 // only woven by an actual web technique.
 if(type===7&&['string-shot','sticky-web'].includes(move.slug)&&!['water','fire'].includes(material))field='sticky-web';
 if(type===10&&material==='stone'&&power>=160)field='molten';
 if(type===11&&move.slug==='scald'&&material==='ice')field='steam';
 if((type===11||type===15)&&material==='fire'&&power>=105)field='cooled-rock';
 if(type===18&&['mending-circle','floral-healing'].includes(move.slug)&&material==='vegetation')field='mending-circle';
 let condition=conditions[field]||null;
 if(field==='brittle'&&['wood','stone','metal','paving'].includes(material)&&type!==15)condition='cracked';
 if(field==='wildfire'&&!['vegetation','wood','fabric'].includes(material))condition='heated';
 if(field==='static'&&['earth','sand','stone'].includes(material))condition=null;
 if(field==='swarm')condition='infested';
 const structural=['stone','metal','paving'].includes(material),organic=['vegetation','wood','fabric'].includes(material);
 const damage=field==='grounded'||type===8||type===14||type===18?.18:field==='wildfire'||type===10&&organic?1.8:['rubble','fracture','splinters','metal-shards'].includes(field)?1.3:field==='corrosion'?1.05:type===11?.52:field==='brittle'?.95:structural&&type===13?.35:.7;
 return {field,condition,damage,minimum:rule.minimum};
}

// Momentum comparison is shared by every shape. A result can form a field
// while one stronger attack continues, and a deflection never reverses the
// other side by accident. Pokemon type efficacy has only a limited influence.
export function contactStrength(move,other,scale=1){
 const nominal=nominalEnergy(move);
 const tactical=clamp(move.tacticalPotency??nominal,12,220);
 const effectiveness=clamp(Math.sqrt(matchup(move.type,[other])),.8,1.25);
 return (.7*nominal+.3*tactical)*Math.max(.05,scale)*effectiveness;
}
export function resolveElementalContact(a,b,scaleA=1,scaleB=1){
 const baseA=contactStrength(a,b.type,scaleA),baseB=contactStrength(b,a.type,scaleB);
 const rule=revisedAttackRule(a.type,b.type);
 const result={rule,field:rule.field,kind:rule.field||rule.mode,powerA:baseA,powerB:baseB,scaleA:1,scaleB:1,deflect:null,pass:false};
 if(rule.mode==='pass'||rule.mode==='phase'&&(a.type===8?b:a).class===2){
  result.pass=true;result.field=null;return result;
 }
 const pa=baseA*(rule.favoured===a.type?rule.bias:1),pb=baseB*(rule.favoured===b.type?rule.bias:1);
 result.powerA=pa;result.powerB=pb;
 const side=pa>=pb?'a':'b',high=Math.max(pa,pb),low=Math.min(pa,pb),ratio=high/Math.max(1,low);
 const fav=rule.favoured===a.type?'a':rule.favoured===b.type?'b':null;
 const favPower=fav==='a'?pa:pb,otherPower=fav==='a'?pb:pa;
 const residual=clamp(1-low/Math.max(1,high)*.68,.25,.90);
 const counter=rule.mode==='ground'||rule.mode==='deflect'||rule.mode==='disperse'||rule.mode==='purify';
 if(counter&&fav&&favPower>=otherPower*.72){
  const loser=fav==='a'?'b':'a';
  result[fav==='a'?'scaleA':'scaleB']=clamp(1-otherPower/Math.max(1,favPower)*.32,.52,.90);
  result[loser==='a'?'scaleA':'scaleB']=rule.mode==='deflect'?.68:0;
  if(rule.mode==='deflect')result.deflect=loser;
 }else if(ratio>=rule.ratio){
  result[side==='a'?'scaleA':'scaleB']=residual;
  result[side==='a'?'scaleB':'scaleA']=0;
 }else{
  result.scaleA=result.scaleB=0;
 }
 return result;
}

// Field metadata lets simulation, AI and art describe the same material.
export const FIELD_INFO_V6=Object.freeze({
 flame:{type:10,damage:.018,exposure:10,life:2.5},wildfire:{type:10,damage:.024,exposure:10,life:3.4},
 scorch:{type:10,damage:.006,exposure:10,life:2.1},molten:{type:10,damage:.025,exposure:10,terrain:'lava',life:3.2},'heat-metal':{type:10,damage:.012,exposure:10,life:2.6},
 steam:{type:11,obscure:.7,life:2.4},mist:{type:11,obscure:.55,life:2.4},'water-mist':{type:11,obscure:.45,exposure:11,life:1.6},
 wet:{type:11,exposure:11,life:3.4},flood:{type:11,exposure:11,terrain:'water',life:3.4},current:{type:11,exposure:11,slow:.55,life:2.6},'cooled-rock':{type:6,terrain:'rock',life:5.5},
 frozen:{type:15,exposure:15,slow:.75,terrain:'ice',life:3.8},rime:{type:15,exposure:15,slow:.45,life:2.6},brittle:{type:15,exposure:15,life:2.5},'hail-field':{type:15,damage:.014,exposure:15,life:2.5},
 shock:{type:13,damage:.023,exposure:13,life:2.6},static:{type:13,damage:.006,exposure:13,life:1.6},grounded:{type:5,life:0},
 'toxic-residue':{type:4,damage:.010,exposure:4,life:3.6},'toxic-smoke':{type:4,damage:.013,exposure:4,obscure:.55,life:2.8},'toxic-water':{type:4,damage:.015,exposure:4,life:3.6},'toxic-growth':{type:4,damage:.014,exposure:4,life:3.6},corrosion:{type:4,damage:.009,exposure:4,life:3.5},
 mud:{type:5,terrain:'mud',slow:.6,life:3.1},dust:{type:5,obscure:.65,life:1.8},rubble:{type:6,slow:.55,life:3.1},fracture:{type:5,damage:.010,slow:.4,life:3.1},splinters:{type:6,damage:.006,life:2.3},'metal-shards':{type:9,damage:.010,life:3},
 growth:{type:12,life:3.5},'root-patch':{type:12,slow:.75,exposure:12,life:3.3},'bulba-seeds':{type:12,slow:.6,exposure:12,life:2.4},
 pollen:{type:12,obscure:.55,life:2.3},swarm:{type:7,slow:.45,exposure:7,life:2.4},'sticky-web':{type:7,slow:.8,exposure:7,life:4.5},wind:{type:3,exposure:3,life:1.6},
 haunt:{type:8,exposure:8,life:3},'shadow-mist':{type:17,obscure:.6,exposure:17,life:2.8},distortion:{type:14,exposure:14,life:2.6},shockwave:{type:16,exposure:16,life:1.2},
 dispel:{type:18,life:1.8},'mending-circle':{type:18,life:4},'anchor-snare':{type:12,life:4},'stone-baffle':{type:6,life:5},'prism-screen':{type:14,life:3},'stealth-rock':{type:6,life:14},spikes:{type:5,life:14},'toxic-spikes':{type:4,life:14}
});
export const fieldInfoV6=kind=>FIELD_INFO_V6[kind]||null;
export const CLOUD_FIELDS=new Set(['steam','mist','water-mist','dust','toxic-smoke','shadow-mist','pollen','swarm']);
export const HOT_FIELDS=new Set(['flame','wildfire','scorch','molten','heat-metal']);
export const WET_FIELDS=new Set(['wet','current','flood','toxic-water']);
export const COLD_FIELDS=new Set(['frozen','rime','brittle','hail-field']);
export const HAZARDOUS_FIELDS=new Set(['flame','wildfire','scorch','molten','heat-metal','toxic-residue','toxic-smoke','toxic-water','toxic-growth','corrosion','shock','static','frozen','rime','hail-field','sticky-web','swarm','haunt','shadow-mist','distortion','dust','pollen','mud','fracture','rubble','metal-shards','splinters','anchor-snare','spikes','stealth-rock','toxic-spikes']);

// A pre-existing field is stationary material, not a second projectile.
// Explicit field chemistry has precedence over the airborne attack table.
export function fieldContactV6(type,kind,power,fieldEnergy=1){
 const info=fieldInfoV6(kind);
 if(!info||power<8)return null;
 const strength=clamp(power/65,0,3);
 if(type===18&&HAZARDOUS_FIELDS.has(kind)&&strength>=fieldEnergy*.38)return {field:'dispel',consume:true,pass:true};
 if(type===3&&CLOUD_FIELDS.has(kind)&&strength>=fieldEnergy*.38)return {field:'wind',consume:true,pass:true};
 if(type===11&&HOT_FIELDS.has(kind))return {field:'steam',consume:true,stop:strength<fieldEnergy*.55};
 if(type===15&&HOT_FIELDS.has(kind))return {field:'steam',consume:true,stop:strength<fieldEnergy*.70};
 if(type===10&&WET_FIELDS.has(kind))return {field:'steam',consume:true,stop:strength<fieldEnergy*.75};
 if(type===10&&COLD_FIELDS.has(kind))return {field:'wet',consume:true,stop:strength<fieldEnergy*.65};
 if(type===10&&['growth','root-patch','bulba-seeds','sticky-web','swarm','pollen'].includes(kind))return {field:'wildfire',consume:true,pass:true};
 if(type===10&&['toxic-residue','toxic-growth','toxic-smoke'].includes(kind))return {field:'toxic-smoke',consume:true,pass:true};
 if(type===15&&WET_FIELDS.has(kind))return {field:'frozen',consume:true,pass:true};
 if(type===13&&(WET_FIELDS.has(kind)||kind==='heat-metal'))return {field:'shock',consume:false,pass:true};
 if(type===5&&['shock','static'].includes(kind))return {field:'grounded',consume:true,pass:true};
 if(type===4&&WET_FIELDS.has(kind))return {field:'toxic-water',consume:true,pass:true};
 if(type===4&&['growth','root-patch','bulba-seeds'].includes(kind))return {field:'toxic-growth',consume:true,pass:true};
 if(type===11&&['toxic-residue','toxic-smoke'].includes(kind))return {field:'toxic-water',consume:true,pass:true};
 if(type===11&&['growth','root-patch','bulba-seeds'].includes(kind))return {field:'growth',consume:false,pass:true};
 if(type===11&&['dust','rubble'].includes(kind))return {field:'mud',consume:true,pass:true};
 if(type===5&&WET_FIELDS.has(kind))return {field:'mud',consume:true,pass:true};
 if(type===12&&HOT_FIELDS.has(kind))return {field:'wildfire',consume:false,infusion:10,pass:strength>=fieldEnergy*.38,stop:strength<fieldEnergy*.38};
 if(type===11&&['shock','static'].includes(kind))return {field:'shock',consume:false,infusion:13,pass:true};
 if(type===11&&COLD_FIELDS.has(kind))return {field:'frozen',consume:false,infusion:15,pass:true};
 if(type===11&&kind==='toxic-water')return {field:'toxic-water',consume:false,infusion:4,pass:true};
 if(type===4&&kind==='wildfire')return {field:'toxic-smoke',consume:false,pass:true};
 if(type===3&&HOT_FIELDS.has(kind))return {field:'flame',consume:false,pass:true};
 if(type===2&&['brittle','rime','frozen'].includes(kind)&&strength>=.7)return {field:'rubble',consume:true,pass:true};
 if(type===6&&kind==='frozen'&&strength>=fieldEnergy*.65)return {field:'brittle',consume:true,pass:true};
 if(type===5&&kind==='molten'&&strength>=fieldEnergy*.85)return {field:'cooled-rock',consume:true,pass:true};
 if(type===9&&['shock','static'].includes(kind))return {field:'shock',infusion:13,consume:false,pass:true};
 if(type===9&&HOT_FIELDS.has(kind))return {field:'heat-metal',infusion:10,consume:false,pass:true};
 if(type===15&&kind==='toxic-residue')return {field:'brittle',consume:true,pass:true};
 if(type===14&&kind==='shadow-mist'&&strength>=fieldEnergy*.8)return {field:'distortion',consume:true,pass:true};
 if(type===17&&kind==='distortion'&&strength>=fieldEnergy*.8)return {field:'shadow-mist',consume:true,pass:true};
 if(type===12&&kind==='toxic-residue'&&strength>=fieldEnergy*.7)return {field:'toxic-growth',infusion:4,consume:true,pass:true};
 if(type===11&&kind==='cooled-rock')return {field:'wet',consume:false,pass:true};
 // A matching medium can reinforce the technique only a little. Repeated
 // crossings of the same field are deduplicated by the projectile state.
 const supportive=type===10&&HOT_FIELDS.has(kind)||type===13&&['shock','static'].includes(kind)||type===12&&['growth','root-patch','bulba-seeds'].includes(kind)||type===15&&COLD_FIELDS.has(kind)||type===11&&['wet','flood','current'].includes(kind)||type===14&&kind==='distortion'||type===8&&kind==='haunt';
 if(supportive)return {field:null,consume:false,pass:true,scale:1.07};
 return null;
}

// The surface pressure of a ranged technique follows the nominal number.
// Area warning cells and physics use the same scaled radius.
export function refinedMoveGeometry(move){
 if(!move||move.pilotKit?.kind==='seed')return move;
 // Both the gallery and battle use the corrected physical releases.
 if(move.shape==='beam'&&move.slug==='solar-blade')move={...move,shape:'reach',range:3.8,radius:.8,body:'swing'};
 if(move.shape==='beam'&&move.slug==='bide')move={...move,shape:'area',range:2.8,radius:2.5,body:'strike'};
 const shape=move.shape,scale=elementalPowerScale(move);
 if(!['projectile','beam','area'].includes(shape))return move;
 const base=move.baseRadius??move.radius??.5;
 // Flight thickness communicates strength. A wide explosion has its own
 // landing radius, so a low-power shell no longer travels as an enormous disc.
 let radius=base*(.46+.54*scale),impactRadius=0;
 if(shape==='projectile'){
  const physicalBase=.48+.22*(clamp(base,.24,.78)-.48);
  radius=(move.pilotKit?clamp(base,.30,.48)+.05:physicalBase)*(.32+.68*scale);
  if(base>=.88)impactRadius=Math.min(2.35,base)*(.62+.38*scale);
 }else if(shape==='beam'){
  const physicalBase=move.pilotKit?clamp(base,.30,.80):.45+.15*(clamp(base,.25,.85)-.45);
  radius=physicalBase*(.23+.77*scale);
 }
 const result={...move,baseRadius:base,radius,impactRadius,nominalPower:nominalEnergy(move)};
 if(move.pilotKit)result.pilotKit={...move.pilotKit,radius};
 return result;
}
