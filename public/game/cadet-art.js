// Davis's field kit is registered to the painted poses in muster.webp. Bake it
// into the texture after dyeing so the brass, olive and ivory stay consistent.
import {line,oval,shape} from './munitions.js'

// School insignia anchors in world pixels relative to each pair of boots.
// The mounted units wear their insignia on the near saddlecloth.
const patches={
  worker:[-2.3,-16,.76],worker1:[-2.9,-15,.72],worker3:[1.2,-14.8,.75],worker4:[-.2,-15.9,.7],
  scout:[-3.9,-14.2,.84],scout1:[-2.5,-11,.92],scout3:[-4.2,-13,.92],
  spear:[-1.2,-17,.75],spear1:[-1.4,-15.6,.75],spear3:[-.9,-17,.68],spear4:[2.4,-13,.65],
  archer:[-.9,-16,.77],archer1:[-1.8,-15.8,.75],archer3:[-3.8,-13.4,.66],archer4:[-2.4,-15.6,.68],
  rider:[-7.8,-12.2,1.42],rider1:[-6.3,-10.4,1.4],rider3:[-9.7,-10,1.37],
  monk:[-.9,-16.8,.68],monk1:[-1.4,-16.4,.68],monk3:[-1.4,-16,.63],
  trader:[-3.5,-12.5,.87],trader1:[-3.8,-12.9,.87],siege:[-10.2,-15.4,1.3]
}
const ink='#302317',brass='#deb76b',sun='#ffedab'
function chevrons(c,x,y,s) {
  c.save();c.translate(x,y);c.scale(s,s);c.rotate(.24)
  shape(c,ink,null,-2.3,-2.1,2.3,-2.1,2.2,1.35,0,2.7,-2.2,1.35)
  shape(c,'#454f31',null,-2,-1.8,2,-1.8,1.9,1.2,0,2.3,-1.9,1.2)
  shape(c,'#787e49',null,-2,-1.8,-.3,-1.8,-1.9,1.2)
  for(const y of [-1.3,.2]){
    line(c,brass,.77,-1.45,y+1,0,y,1.45,y+1)
    line(c,sun,.37,-1.45,y+.8,0,y-.2)
  }
  c.restore()
}

function longDrive(c) {
  // Brass rifling bands, a bored muzzle, and a tray of ivory rounds.
  for(const [x,y] of [[-.8,-24.5],[6.5,-24.3]]){
    line(c,ink,1.8,x+1.5,y-3.8,x,y-1,x-.2,y+1.5,x+.3,y+3.5)
    line(c,'#b48946',1.1,x+1.5,y-3.8,x,y-1,x-.2,y+1.5,x+.3,y+3.5)
    line(c,sun,.6,x+1.4,y-3.8,x+.15,y-1.5)
  }
  oval(c,14.45,-24.55,2.7,4.3,'#302c21','#c99655',.95)
  oval(c,14.65,-24.3,2.2,3.3,'#100e0b','#775128',.52)
  line(c,sun,.58,12.1,-26,13,-28,14.3,-28.8,15,-28.6)
  for(const [x,y] of [[-15,-21.2],[-12.3,-21],[-9.6,-20.6],[-13.5,-23],[-11,-22.8]]){
    oval(c,x,y,1.5,1.5,'#aea896',ink,.39)
    oval(c,x-.32,y-.4,1.02,.94,'#fff9da')
  }
  line(c,ink,1.6,-16.3,-20.6,-8.7,-19.5)
  line(c,brass,.7,-16.3,-20.9,-8.7,-19.8)
}

export function paintCadet(c,key) {
  c.save()
  c.lineJoin=c.lineCap='round'
  if(key==='siege')longDrive(c)
  if(key.startsWith('archer')){
    // The caddie's iron shares a quiver with the arrows.
    const x=key==='archer'?-3.6:key==='archer4'?-4.1:-4.25
    line(c,ink,1.1,x+1,-14,x-1.9,-22)
    line(c,brass,.49,x+1,-14,x-1.9,-22)
    shape(c,ink,null,x-1.5,-21,x-4.3,-21,x-4.6,-22.7,x-3.6,-23,x-1.65,-22.6)
    line(c,'#e4e1cb',.83,x-1.95,-21.6,x-3.9,-22)
  }
  if(key.startsWith('trader')){
    // An olive case, bound with leather, rides atop the trade cart.
    c.translate(key==='trader1'?-.5:0,key==='trader1'?.6:0)
    shape(c,'#505638',null,-8,-22,-3,-23.5,2,-21.5,1.5,-18.2,-3,-17,-8,-18.5)
    shape(c,'#9b995d',null,-8,-22,-3,-23.5,2,-21.5,-3,-20)
    for(const x of [-7,-4.5])line(c,ink,.75,x,-18,x,-22+(x+7)*.4,x+4.8,-23.25+(x+7)*.4)
    line(c,brass,.47,-2.6,-20,1.7,-21.4)
  }
  if(patches[key])chevrons(c,...patches[key])
  c.restore()
}
