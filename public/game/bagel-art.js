// Baked only once per recipe. Shade the curved crust directly so its hole
// stays transparent against stone, open air and the slats of a baker's rack.
const breads=new Map()
const recipes=['sesame','everything','plain','cinnamon']
function toast(flavor){
  const canvas=document.createElement('canvas')
  const side=144,radius=side*.477
  canvas.width=canvas.height=side
  const c=canvas.getContext('2d'),image=c.createImageData(side,side),pixels=image.data
  let seed=953*(1+recipes.indexOf(flavor))
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const phase=rand()*6.28
  const {sin,cos,sqrt}=Math
  const spice=flavor==='cinnamon'
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const x=(i+.5-side/2)/radius,y=(j+.5-side/2)/(radius*.92)
    const a=Math.atan2(y,x),r=Math.hypot(x,y)
    const outer=.99+.021*sin(3*a+phase)+.014*sin(7*a)+.008*sin(17*a)
    const inner=.207+.044*sin(2*a-.4)+.031*cos(3*a+phase)+.014*cos(9*a)
    if(r<inner||r>outer)continue
    const s=2*(r-inner)/(outer-inner)-1,z=sqrt(1-s*s)
    const nx=x/r*s,ny=y/r*s
    const diffuse=Math.max(0,-.47*nx-.69*ny+.55*z)
    const sheen=Math.pow(Math.max(0,-.26*nx-.39*ny+.88*z),18)
    const fold=sin(11*x+4*cos(6*y))*cos(9*y+sin(5*x))
    const mottled=.06*fold+.04*sin(27*x+2*sin(15*y))*cos(31*y)+.12*(rand()-.5)
    const seam=Math.max(0,1-Math.abs(s-.71+.09*fold)/.15)
    const brown=.52+.47*diffuse+.085*z+mottled-(spice?.17:.02)
    const light=42*sheen+25*seam
    const n=4*(i+j*side)
    pixels[n]=224*brown+light
    pixels[n+1]=(spice?93:117)*brown+light+24*diffuse
    pixels[n+2]=35*brown+light+23*diffuse
    pixels[n+3]=255
  }
  c.putImageData(image,0,0)
  function spot(x,y,w,h,a,color){
    c.fillStyle=color
    c.beginPath();c.ellipse(x,y,w,h,a,0,2*Math.PI);c.fill()
  }
  const count=flavor==='everything'?220:flavor==='sesame'?66:36
  for(let i=0;i<count;i++){
    const a=rand()*Math.PI*2,r=radius*(.36+.5*rand())
    const x=side/2+r*cos(a),y=side/2+.92*r*sin(a)
    const angle=rand()*Math.PI
    const sesame=flavor==='sesame'||flavor==='everything'&&i%4===0
    const w=sesame?2.8+rand():.5+rand(),h=sesame?1.3:w*.86
    spot(x+.75,y+1,w*1.2,h*1.2,angle,'#55230788')
    spot(x,y,w,h,angle,sesame?'#f5d295':flavor==='everything'?'#3a291d':'#8f431a')
    if(sesame)spot(x-.4,y-.5,w*.65,h*.46,angle,'#fff4c9')
  }
  return canvas
}

export function drawBagel(c,x,y,r,flavor='sesame'){
  if(!recipes.includes(flavor))flavor='sesame'
  if(typeof document==='undefined'){
    c.beginPath();c.ellipse(x,y,r*.62,r*.57,0,0,2*Math.PI)
    c.strokeStyle='#c48137';c.lineWidth=r*.72;c.stroke()
    return
  }
  if(!breads.has(flavor))breads.set(flavor,toast(flavor))
  c.drawImage(breads.get(flavor),x-r,y-r,2*r,2*r)
}
