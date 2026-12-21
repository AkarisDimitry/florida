// Axial hex coordinates shared by map creation, placement, picking and the view.
// A cell at (q,r) is centered on logical (q+.5,r+.5).
export const HEX_DIRECTIONS = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
export const HEX_Y = Math.sqrt(3)/2;
const FOOTPRINTS = [[],[[0,0]],[[0,0],[1,0]],[[0,0],[1,0],[0,1]],[[0,0],[1,0],[0,1],[1,1]]];
const SHIFTS = [[],[.5,.5],[1,.5],[5/6,5/6],[1,1]];

export function hexCell(x,y) {
  const q=x-.5, r=y-.5, s=-q-r;
  let a=Math.round(q), b=Math.round(r), c=Math.round(s);
  const da=Math.abs(a-q), db=Math.abs(b-r), dc=Math.abs(c-s);
  if(da>db&&da>dc)a=-b-c;
  else if(db>dc)b=-a-c;
  return [a,b];
}
export const tileAt = (hex,x,y) => hex ? hexCell(x,y) : [Math.floor(x),Math.floor(y)];
export const hexDistance = (dx,dy) => Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dx+dy));
export const hexDist2 = (dx,dy) => dx*dx+dy*dy+dx*dy;
export const project = (x,y) => [x+.5*y,y*HEX_Y];
export const unproject = (x,y) => [x-y/(2*HEX_Y),y/HEX_Y];
export const footprint = (size,hex=true) => hex ? FOOTPRINTS[size] : Array.from({length:size*size},(_,i)=>[i%size,Math.floor(i/size)]);
export const footprintShift = (size,hex=true) => hex ? SHIFTS[size] : [size/2,size/2];
export function buildingCenter(x,y,size,hex=true) {
  const [dx,dy]=footprintShift(size,hex);
  return [x+dx,y+dy];
}
export function buildingAnchor(x,y,size,hex=true) {
  if(!hex)return [Math.round(x-size/2),Math.round(y-size/2)];
  const [dx,dy]=footprintShift(size);
  return hexCell(x-dx+.5,y-dy+.5);
}
export function* hexRing(radius) {
  for(let r=-radius;r<=radius;r++)for(let q=-radius;q<=radius;q++)
    if(hexDistance(q,r)===radius)yield [q,r];
}
