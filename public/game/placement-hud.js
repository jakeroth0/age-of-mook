// Labels stay in CSS pixels. Keep the foundation and range on the world
// transform so their edges cannot drift independently during a slow pan.
import {TYPES} from './sim.js'
import {spriteSize} from './sprites.js'

const brass='#edc77e',mint='#a3f3c5',blue='#8ce8ef',paper='#fff4de',red='#ff9b84'
const clamp=(n,a,b)=>Math.min(Math.max(n,a),Math.max(a,b))

function lines({point,price,points,anchor,joins,detour,range,gather,mill,district,reason,step,limited,edge,touch,chained}) {
  const rows=[],press=touch?'Tap':'Click'
  // Halfway along a chain of corners the player already knows the way.
  if(chained&&!price)return rows
  if(range)rows.push(['Attack range',range+' tiles',brass])
  if(gather){
    const {nodes,covered,gains,bonus,radius,planned}=gather
    rows.push(['Gathering', '+'+bonus+'% · '+radius+' tiles',mint])
    if(!nodes.length)rows.push(['No resources in range','',brass])
    else if(planned&&covered)rows.push([gains+' new',covered+' already covered','#ddceaf'])
    else if(planned)rows.push(['New resources',String(gains),mint])
    else rows.push(['Resources',nodes.length+' in range',mint])
  }
  if(mill!=null)rows.push(['Mill bonus',mill?'+'+mill+'%':'Out of range',mill?mint:brass])
  if(district?.count!=null){
    const {projected,count,qualifies,bonus}=district
    const next=projected>count
    const text=price&&!qualifies?'Outside district':next?count+' → '+projected+' buildings':count+' in district'
    rows.push([text,'+'+bonus+'% production',blue])
  }
  if(point.replace)rows.push(['Converts '+TYPES[point.type==='gate'?'palisade':'wall'].name,'',mint])
  if(point.type==='gate'||point.type==='stonegate')rows.push(['Opens on completion','Your team',blue])
  // Say what the next click does to a wall before anything is paid for.
  if(step==='start'&&!reason)rows.push([anchor?'Solid barrier':'Wall start',anchor?'Start here':press+' or drag',blue])
  else if(step==='rest'&&!reason)rows.push(['Wall start',press+' the end',blue])
  else if(anchor&&!reason)rows.push(['Already solid',press+' to start here',blue])
  else if(joins&&points.length&&price?.length){
    rows.push([points.length+' new section'+(points.length===1?'':'s'),limited?'Max length':detour?'Rerouted':'',reason?red:limited?brass:mint])
    if(joins.length)rows.push(['Already blocked',joins.length+' tile'+(joins.length===1?'':'s'),blue])
    if(edge&&!limited)rows.push(['Ends at unexplored land','',brass])
  }
  if(reason)rows.push([reason,'',red])
  return rows
}

// Rank the four sides by room for the card, keeping it off the cursor,
// minimap alerts, selection shortcuts and the top of the roster. On a phone
// also clear the thumb buttons at both edges, the finger and the hand below
// it. A wall being drawn starts at "from" and should stay in view.
export function cardBox(at,size,w,h,bw,bh,zoom,cursor,{touch,from}={}) {
  const dx=size.width*zoom*.5+17,dy=size.height*zoom+11
  const limit=h>300?54:8,side=touch?62:7,ceiling=touch?50:7,reach=touch?30:14
  const candidates=[
    [at.x+dx,at.y-bh+7],[at.x-dx-bw,at.y-bh+7],
    [at.x-bw/2,at.y-dy-bh],[at.x-bw/2,at.y+size.radius*.48*zoom+17]
  ]
  const trail=from?Array.from({length:13},(_,i)=>({x:from.x+(at.x-from.x)*i/12,y:from.y+(at.y-from.y)*i/12})):[]
  const behind=x=>trail.filter(q=>q.x>x-8&&q.x<x+bw+8)
  if(from){
    const x=clamp(at.x-bw/2,side,w-bw-side)
    candidates.push([x,Math.min(at.y,...behind(x).map(q=>q.y))-dy-bh])
  }
  let best,lowest=Infinity
  for(const [i,[u,v]] of candidates.entries()){
    const x=clamp(u,side,w-bw-side),y=clamp(v,ceiling,h-bh-limit)
    // Ignore subpixel rounding when ranking clear sides. Otherwise slow
    // camera movement can flip the card from left to right every frame.
    let cost=Math.abs(u-x)+Math.abs(v-y)
    if(cursor&&x<cursor.x+reach&&x+bw>cursor.x-reach&&y<cursor.y+reach&&y+bh>cursor.y-reach)cost+=1000
    if(x<at.x+dx-6&&x+bw>at.x-dx+6&&y<at.y+size.radius*.48*zoom+8&&y+bh>at.y-dy+5)cost+=900
    if(!touch&&y<Math.min(230,.42*h)&&(x<Math.min(161,w*.19)||x+bw>w-Math.min(203,w*.21)))cost+=400
    if(y+bh>h-120&&x+bw>w-220)cost+=180
    if(touch&&i===3)cost+=150
    cost+=40*behind(x).filter(q=>q.y>y&&q.y-size.height*zoom<y+bh).length
    if(cost<lowest){best={x:Math.round(x),y:Math.round(y)};lowest=cost}
  }
  return best
}

// Setting a font makes the browser bring the page's styles up to date, which
// the HUD has usually just changed. Letter the card once and move it around.
let card
export function drawPlacementCard(c,info,at,w,h,zoom,cursor) {
  const {point,price,reason}=info
  const rows=lines(info),selected=!price
  if(!rows.length&&selected)return
  const compact=w<700||h<355
  const title=point.name||TYPES[point.type].name
  const ratio=c.canvas.width/w
  const fonts=typeof document==='undefined'?'':document.fonts?.status
  const key=JSON.stringify([rows,title,price?.map(v=>[v.total,v.name,v.need]),reason,compact,ratio,Math.min(w,900),fonts,!!info.range,!!info.gather])
  if(card?.key!==key)card={key,...letter(c,info,rows,title,selected,compact,w,ratio)}
  const {sheet,bw,bh}=card
  const size=spriteSize(point)
  let {x,y}=cardBox(at,size,w,h,bw,bh,zoom,cursor,info)
  if(selected){
    if(at.x<0||at.x>w||at.y<0||at.y>h)return
    const above=Math.round(at.y-size.height*zoom-bh-16)
    if(above>=7&&at.x>bw/2+8&&at.x<w-bw/2-8){
      x=Math.round(at.x-bw/2)
      y=above
    }
  }
  c.drawImage(sheet,x-EDGE,y-EDGE,sheet.width/ratio,sheet.height/ratio)
}
const EDGE=4
function letter(screen,info,rows,title,selected,compact,w,ratio) {
  const {price,reason}=info
  const px=compact?12:14,step=compact?17:21
  const typeface=(weight=700,n=px)=>weight+' '+n+'px "DM Sans",sans-serif'
  const heading='600 '+(compact?14:17)+'px Cinzel,serif'
  const label=info.range?brass:info.gather?mint:paper
  const accent=reason?red:selected?label:brass
  const cost=price?.map(v=>v.total+' '+v.name)??[]
  const sheet=document.createElement('canvas')
  let c=screen
  c.save()
  c.font=heading
  let width=selected?0:c.measureText(title).width
  c.font=typeface()
  for(const [a,b] of rows)width=Math.max(width,c.measureText(a).width+(b?17+c.measureText(b).width:0))
  width=Math.max(width,cost.reduce((n,s)=>n+c.measureText(s).width+20,-20))
  const bw=Math.min(w-14,Math.ceil(Math.max(compact?145:174,width))+26)
  const first=selected?6:compact?26:32
  const bh=first+rows.length*step+(cost.length?step+12:7)
  c.restore()
  sheet.width=Math.ceil((bw+2*EDGE)*ratio);sheet.height=Math.ceil((bh+2*EDGE)*ratio)
  c=sheet.getContext('2d')
  c.scale(ratio,ratio);c.translate(EDGE,EDGE)
  c.fillStyle='#050f1760';c.fillRect(-2,1,bw+4,bh+3)
  c.fillStyle='#0c1b27f7';c.fillRect(0,0,bw,bh)
  c.lineWidth=1;c.strokeStyle=accent;c.strokeRect(.5,.5,bw-1,bh-1)
  c.fillStyle=accent;c.fillRect(1,1,bw-2,1)
  c.textBaseline='middle'
  if(!selected){
    c.textAlign='left';c.fillStyle=paper;c.font=heading
    c.fillText(title,13,first*.6,bw-26)
  }
  rows.forEach(([a,b,tone],idx)=>{
    const cy=first+idx*step+step*.5
    c.font=typeface()
    const available=bw-26
    const tw=b?c.measureText(b).width:0
    const k=b?Math.min(1,(available-10)/(tw+c.measureText(a).width)):1
    c.textAlign='left';c.fillStyle=b?'#d3dee5':tone;c.font=typeface(b?400:700)
    c.fillText(a,13,cy,Math.max(1,available-tw*k-(b?10:0)))
    if(b){
      c.font=typeface();c.fillStyle=tone;c.textAlign='right'
      c.fillText(b,bw-13,cy,Math.max(1,tw*k))
    }
  })
  if(cost.length){
    const top=first+rows.length*step+4
    c.font=typeface()
    c.fillStyle='#425360';c.fillRect(13,top,bw-26,1)
    const gap=20,inner=bw-26-gap*(cost.length-1)
    const denominator=cost.reduce((n,s)=>n+c.measureText(s).width,0)
    let left=13
    c.textAlign='left'
    cost.forEach((s,i)=>{
      if(i){c.fillStyle='#536675';c.fillRect(Math.round(left-gap/2),top+6,1,px+1)}
      const width=inner*c.measureText(s).width/denominator
      c.fillStyle=price[i].need?red:paper
      c.fillText(s,left,top+step*.5+4,width)
      left+=gap+width
    })
  }
  return {sheet,bw,bh}
}
