// Ilustraciones vectoriales del viaje. El texto que identifica cada sticker se mantiene
// estable para que también se entienda en el historial de versiones anteriores.
const ink="#202341", pink="#ff617f", mint="#54e4bc", sun="#ffce46", sky="#65d9ff";
const path=(d,fill="none",width=4,color=ink)=>`<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${width}"/>`;
const body=(d,fill)=>path(d,"white",13,"white")+path(d,fill);
const dot=(cx,cy,r,fill=ink)=>`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="none"/>`;
const happy=(x,y,scale=1,wink=false)=>`<g transform="translate(${x} ${y}) scale(${scale})">
  ${dot(-17,0,5)}${wink?path("M12 1q5-7 11 0"):dot(17,0,5)}
  ${path("M-9 9q9 15 18 0")}${path("M-27 9h6M21 9h6","none",6,pink)}</g>`;
const shades=(x,y)=>`<g transform="translate(${x} ${y})">${path("M-39 0h32v6c0 21-32 20-32-6ZM7 0h32c0 26-32 26-32 6ZM-7 5Q0 1 7 5",ink)}
  ${path("M-30 9l4-4M16 9l4-4","none",4,"white")}${path("M-8 23q9 7 17-2")}</g>`;
const sparkle=(x,y,scale=1)=>`<g transform="translate(${x} ${y}) scale(${scale})">${body("M0-11 3-3 11 0 3 3 0 11-3 3-11 0-3-3Z",sun)}</g>`;
const badge=(text,color)=>{
  const w=Math.min(144,Math.max(84,text.length*13+14));
  return `<g transform="rotate(-5 80 126)"><rect x="${80-w/2}" y="107" width="${w}" height="37" rx="16" fill="${ink}" stroke="white" stroke-width="8"/>
    <text x="80" y="133" fill="${color}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="22" textLength="${w-20}" lengthAdjust="spacingAndGlyphs">${text}</text></g>`;
};
const designs=[
  ["shaka","¡Todo bien!","shaka surf mano playa relax","shaka",mint,
    body("M45 111Q33 106 26 86L11 50C7 36 22 29 30 40L48 63V51C48 39 59 36 66 43 68 31 83 31 87 42 97 34 108 42 107 55L118 25C123 11 141 15 138 30L127 84Q124 110 103 123L59 127Z","#ffba67")+
    path("M48 62v8c0 15 19 15 19 1V44M67 71c1 14 20 13 20 0V43M87 71c0 14 19 12 19-1V54M49 66q29 12 21 32")+
    path("M13 22 23 29M41 11l3 12M144 57l7-5","none",6,"#009e9d")+sparkle(88,16,.7)],
  ["sun","Modo avión","sol vacaciones desconectar verano","sun",sun,
    body("M80 10 92 28 113 20 115 44 139 47 126 68 143 84 121 94 122 115 37 117 38 97 16 85 32 66 20 46 43 44 47 21 68 28Z","#ff8b45")+
    dot(80,73,44,ink)+dot(80,73,40,sun)+shades(80,58)+sparkle(126,23,.78)],
  ["heart","¡Abrazo!","amor familia gracias cariño","love","#ffb9d5",
    body("M80 124Q8 83 17 43C23 9 63 10 80 37 103 4 143 20 143 50Q142 89 80 124Z",pink)+path("M33 43q2-10 13-12","none",6,"#fff0fa")+happy(80,60,1.15,true)+
    path("M26 82q28-7 39 8M134 84q-33-5-39 9","none",10,ink)+path("M26 82q28-7 39 8M134 84q-33-5-39 9","none",5,"#ffc3c9")+sparkle(119,14,.65)],
  ["disco","Sale fiesta","música noche bailar disco luces","lights",sky,
    body("M80 23a48 48 0 1 0 .01 0Z","#b59cff")+
    path("M80 23Q29 68 80 119Q131 68 80 23M80 23v97M40 48Q80 58 120 48M32 71h96M40 94Q80 84 120 94","none",3,"#6245ad")+
    path("M54 38l14-9-11 21-15-4Z","white",0)+path("M81 53h18l4 16H81ZM55 73l5 15-18 4-7-19Z",sky,0)+
    path("M80 6V22")+shades(80,63)+sparkle(29,38,.94)+sparkle(129,84,.76)+sparkle(124,20,.65)],
  ["pop","¡Se picó!","boom sacudida temblor fuego drama","shake",sun,
    body("M34 115Q13 94 37 48L50 66Q69 42 61 14Q101 22 104 65L123 44Q145 90 115 116Z","#ff613e")+
    path("M47 113Q44 91 63 68L69 78Q84 66 84 49Q121 79 108 115Z",sun,0)+happy(80,87,.84,true)+sparkle(117,24,.76)+sparkle(23,77,.65)],
  ["party","¡Vamooo!","festejo fiesta cumple confeti alegría","party",mint,
    body("M30 111 48 44 116 96 48 127Z","#ba92ff")+path("M41 71l46 36-17 9-35-25Z",pink,3)+
    body("M48 44Q45 72 77 88T117 95Q122 70 93 51T48 44Z","#fff1ba")+
    path("M80 62Q79 39 96 36T110 13M95 74Q122 55 142 69","none",6,"#028b83")+path("M62 48 53 17M108 56l20-15","none",7,pink)+
    sparkle(77,18,.86)+sparkle(133,86,.72)+sparkle(29,53,.75)],
  ["float","¡Al agua!","pileta piscina playa flotador burbujas","bubbles",sky,
    body("M16 81Q16 27 80 27T144 81Q144 128 80 128T16 81ZM51 77Q51 93 80 93T109 77Q109 61 80 61T51 77Z",pink)+
    path("M21 58 42 37 63 64 51 77ZM99 66 120 38 140 62 109 80ZM52 87 64 93 53 116 29 103ZM101 88 115 114 134 98 109 80Z","white",3)+
    dot(80,53,32,ink)+dot(80,53,28,sun)+happy(80,49,.76)+path("M10 109q14-10 28 0t28 0t28 0t28 0t28 0v15H10Z",sky,3)],
  ["star","¡Sos crack!","estrella genio gracias gol","stars",sun,
    body("M80 12 99 46 139 54 112 86 117 123 80 106 42 125 47 84 19 55 60 47Z",sun)+happy(80,66,1,true)+sparkle(36,30,.7)+sparkle(125,97,.7)],
  ["mate","Sale mate","argentina desayuno cafe yerba","sun",mint,
    body("M43 42Q80 28 117 42L112 57Q142 91 106 120H54Q18 91 48 57Z","#c77747")+
    path("M43 42q37 12 74 0l-4 15q-33 11-65 0Z","#fff3c8")+
    path("M54 41q18-29 53 0Z",mint,3)+path("M93 41 103 18 124 11","none",11)+path("M93 41 103 18 124 11","none",5,sky)+
    happy(80,80,.94)+sparkle(32,32,.7)],
  ["pizza","Ni en pedo","no drama bajón comida pizza","shake","#ffae97",
    body("M25 43Q76 7 135 36L83 127Z",sun)+body("M21 40Q77-2 138 28Q149 43 132 49Q79 24 31 58Q11 58 21 40Z","#ff995a")+
    dot(60,52,10,pink)+dot(105,52,9,pink)+dot(82,93,9,pink)+path("M61 64l9 5-9 4M99 64l-9 5 9 4M75 79q5-6 10 0")+sparkle(27,84,.66)],
  ["ghost","Voy tarde","fantasma ya salgo atrasado corriendo","stars",mint,
    body("M25 103 36 55Q44 15 85 18T130 69L132 109 112 98 91 117 66 97 46 112Z","#c4f7fa")+
    dot(78,55,6)+dot(112,55,6)+dot(97,74,9)+path("M6 57h23M14 72h11M6 88h15","none",6,"#5686dc")+
    path("M55 24Q34 0 37 24a10 10 0 1 0 18 0Z",sky,3)],
  ["cool","Cero estrés","palmera coco sol relax daiquiri","shaka",mint,
    body("M31 64Q83 84 129 60 135 114 95 123H66Q25 113 31 64Z","#bb7644")+
    path("M31 63Q43 28 85 36L129 61Q87 91 31 63Z","white")+path("M83 56 103 17 128 15","none",8,ink)+path("M83 56 103 17 128 15","none",3,pink)+
    path("M24 37Q43-10 86 27L51 34 63 62Z",mint)+happy(80,85,.91,true)+sparkle(130,41,.6)],
  ["suitcase","Nos fuimos","viaje valija aeropuerto vacaciones","party",sun,
    body("M61 39V20Q61 13 68 13H93Q100 13 100 20V39H90V24H71V39Z",pink)+body("M24 49Q24 34 38 34H121Q136 34 136 49V107Q136 118 121 118H39Q24 118 24 107Z",sky)+
    path("M42 35v79M117 35v79")+happy(80,70,1)+sparkle(132,28,.7)+sparkle(22,83,.72)],
  ["coffee","No arranco","café sueño mañana desayuno","shake",sky,
    body("M108 52H135Q162 83 111 99Z","white")+body("M29 46H122Q126 109 97 118H55Q28 110 29 46Z","#ffc8bc")+
    path("M29 46q48 20 93 0-48-22-93 0Z","#99502a")+path("M56 27q-10-8 0-17M81 26q7-7 0-17M104 28q-5-6 0-13","none",5,"#758ca7")+
    path("M49 74q7 8 14 0M90 74q7 8 14 0M70 91h13")],
  ["phone","¿Dónde andan?","ubicación perdidos mensaje mapa","lights","#e2baff",
    body("M40 28Q40 14 53 14H105Q118 14 118 28V120H40Z","#a996ff")+path("M49 40H109V102H49Z","#ecedff")+path("M71 28h16")+
    path("M80 92Q48 61 69 50Q81 43 92 51Q108 64 80 92Z",pink)+dot(80,64,7,"white")+path("M17 49l11 9M12 73h13M133 58l10-10M132 74h14","none",6,"#f68a46")],
  ["camera","Foto grupal","selfie familia cámara recuerdos","lights",sky,
    body("M20 50Q20 40 30 40H50L61 23H95L107 40H130Q140 40 140 50V109Q140 118 130 118H30Q20 118 20 109Z",mint)+
    path("M21 64h118v31H21Z","#369cb5")+dot(80,77,35,ink)+dot(80,77,30,"white")+dot(80,77,23,ink)+dot(71,68,8,"white")+dot(91,85,4,sky)+dot(123,52,6,pink)+sparkle(34,26,.8)],
  ["ice","Me derrito","helado calor miami playa","bubbles","#ffb9d5",
    body("M48 70H110L85 131H74Z","#ebaa55")+path("M63 76l25 39M83 72l14 23M91 68 64 104")+
    body("M39 56Q39 15 80 15T121 56Q145 76 118 83L104 80Q98 112 86 84L70 82Q53 95 40 80Q19 76 39 56Z","#ff91b7")+
    happy(80,49,.92,true)+path("M59 36l-5-3M82 26l5 4M105 37l5-4","none",4,"white")+sparkle(127,37,.6)],
  ["hug","Te banco","corazón apoyo fuerza amistad","love","#ffb8cf",
    body("M42 50Q17 30 36 17Q49 8 61 29Q81 22 99 29Q115 6 130 22Q141 36 120 51 142 84 115 109H46Q17 86 42 50Z","#ffbf87")+
    happy(80,56,1.03)+path("M80 124Q27 90 55 76Q70 69 80 86Q95 68 108 79Q126 95 80 124Z",pink)+dot(42,96,14,ink)+dot(42,96,10,"#ffbf87")+dot(118,96,14,ink)+dot(118,96,10,"#ffbf87")],
];

export const travelPack=designs.map(([name,label,tags,effect,color,art])=>{
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="320" height="320" stroke-linejoin="round" stroke-linecap="round">
    ${art}${badge(label.toUpperCase(),color)}</svg>`;
  return {id:"miami-"+name,kind:"sticker",label,tags,effect,src:"data:image/svg+xml,"+encodeURIComponent(svg)};
});
