// Rotate in the horizontal plane before foreshortening the vertical screen
// axis. Positive angles turn the map clockwise around the camera's focus.
export const X=33,Y=17
const snap=n=>Math.abs(n)<1e-12?0:n
export function isometric(angle=0){
  const cos=snap(Math.cos(angle)),sin=snap(Math.sin(angle))
  const rotated=cos!==1||sin!==0
  const sx=rotated?(x,y)=>((x-y)*cos-(x+y)*sin)*X:(x,y)=>(x-y)*X
  const sy=rotated?(x,y)=>((x-y)*sin+(x+y)*cos)*Y:(x,y)=>(x+y)*Y
  function inverse(u,v){
    const a=cos*u+sin*v,b=cos*v-sin*u
    return {x:(a+b)/2,y:(b-a)/2}
  }
  // Ground textures are already in the default isometric projection.
  // Undo that squash, turn the ground and reapply the same squash.
  function ground(ctx){
    if(rotated)ctx.transform(cos,sin*Y/X,-sin*X/Y,cos,0,0)
  }
  // The enclosing rectangle in the unturned texture's coordinates keeps
  // terrain effects from popping out at the corners of a rotated viewport.
  function bounds(l,t,r,b){
    if(!rotated)return [l,t,r,b]
    const x=cos*(l+r)/2+sin*(t+b)*X/(2*Y)
    const y=cos*(t+b)/2-sin*(l+r)*Y/(2*X)
    const dx=Math.abs(cos)*(r-l)/2+Math.abs(sin)*(b-t)*X/(2*Y)
    const dy=Math.abs(cos)*(b-t)/2+Math.abs(sin)*(r-l)*Y/(2*X)
    return [x-dx,y-dy,x+dx,y+dy]
  }
  return {angle,rotated,cos,sin,sx,sy,inverse,ground,bounds}
}
