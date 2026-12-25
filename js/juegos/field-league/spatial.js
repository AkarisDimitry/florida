export function indexFieldObjects(objects,cellSize=4){
 const buckets=new Map();
 for(const object of objects){
  const key=Math.floor(object.x/cellSize)+':'+Math.floor(object.y/cellSize);
  const bucket=buckets.get(key);
  if(bucket)bucket.push(object);else buckets.set(key,[object]);
 }
 function rectangle(left,top,right,bottom){
  const results=[];
  for(let row=Math.floor(top/cellSize);row<=Math.floor(bottom/cellSize);row++){
   for(let col=Math.floor(left/cellSize);col<=Math.floor(right/cellSize);col++){
    const bucket=buckets.get(col+':'+row);
    if(bucket)results.push(...bucket);
   }
  }
  return results;
 }
 const query=(x,y,radius)=>rectangle(x-radius,y-radius,x+radius,y+radius);
 query.rectangle=rectangle;
 return query;
}
