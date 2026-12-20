// Resolve the four painted angles of a worker in muster.webp. Positions are
// relative to the near eye, in the sheet's three texels per map pixel. The
// second walking pose reuses the standing tile. These details are painted once
// into the cached tile and follow the axe swing, mirror and stride with it.
const eye = {
  worker:  [29.5, 8.7, 0, 1],
  worker1: [26.1, 7.7, 0, 1.05],
  worker3: [45.2,10.9,.5, 1.16],
  worker4: [40.4,20.6,.1, 1.09]
}

// Silhouette, shade, sunlit edge and the line of the part. Keep the values
// close to the warm umbers and straw of the painted army, independent of dye.
const hair = {
  mooks: ['#533626','#94643d','#d3995f', [-8,0,-7,-4,-5,-5.8,-1,-6.6,2,-6.6,1.3,-5,2.4,-4.8,1.8,-3,-2.2,-2.8,-3.3,.4,-5,.2,-6.6,2]],
  burd: ['#3a2119','#68412a','#a56940', [-8,1,-7.5,-3,-6,-5,-3.8,-5.8,-1,-6,1.6,-5.2,2.6,-3,1.8,-2.5,-2.4,-3.2,-3,.5,-5,.4,-6.4,2]],
  mooch: ['#32221d','#4d372d','#7d6254', [-7.8,1.4,-7.8,-2.5,-6,-4.6,-3.6,-5.6,-1.6,-5.3,-3,-4.5,-2.7,-3,-3.5,-1.7,-3.3,.6,-5,.4,-6.8,1.8]],
  salmon: ['#211916','#412e23','#80553a', [-8.4,2,-8,-.4,-9,-1.8,-7.8,-2.4,-8,-4,-6.1,-4.9,-6.2,-6.5,-4,-6,-2,-7,0,-6.5,2.3,-6.2,2,-5.4,3,-4.2,2,-2.3,1,-3,-.4,-2,-1.1,-2.8,-2.4,-2,-3,.7,-4.8,.5,-6.6,2.4]],
  husky: ['#694628','#b4884a','#eac581', [-8,1.3,-7.5,-3.5,-6.1,-4.8,-5,-6,-3,-5.6,-.5,-6.7,2.4,-5.6,1.4,-5,2.8,-4.2,1,-2.8,-1,-3.2,-2.4,-2,-3.1,.6,-5,.3,-6.5,2]],
  josh: ['#211915','#38281e','#745039', [-8.4,1.8,-8.3,-2,-7,-4.5,-5,-6,-6,-6.6,-2.3,-6.2,.5,-7.1,2.2,-6.8,1.4,-6.1,3.1,-5.6,2.8,-3.8,1.8,-2.9,-2.1,-3.1,-3.4,.8,-5,.4,-6.8,2]],
  davis: ['#432c21','#754c31','#c68b53', [-7.8,1.1,-8,-2.4,-7,-4.6,-4.7,-5.4,-5.9,-6.4,-2.2,-6.3,1,-7.4,.9,-6.2,3.1,-6.7,2.4,-4,1.1,-3.1,-2,-3.4,-3.6,.4,-5.1,0,-6.4,1.7]]
}

export function paintVillager(c,key,clan) {
  if (!eye[key] || !Object.hasOwn(hair,clan)) return
  const [x,y,angle,scale] = eye[key]
  const [dark,mid,light,outline] = hair[clan]
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.scale(scale,scale)
  function plane(color,points) {
    c.beginPath()
    c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.closePath()
    c.fillStyle=color
    c.fill()
  }

  // A few light-catching planes are enough for a face four pixels high.
  plane('#87533a',[-6,2,-7,-1,-5,-4,-2,-5,1,-4,1.9,-1.4,1.6,.2,2.4,1.1,1.6,1.6,1.6,3.7,.4,4.4,-3,3.7])
  plane('#bf805b',[-3.7,.5,-4.2,-3.7,-2,-5.3,.3,-5.1,1.5,-3.7,1.8,-1.4,1.4,.2,2.3,1,-.4,1.6,-2.4,1])
  plane('#dfa27b',[-3,-3,-1.9,-5.1,.2,-5,1.5,-3.6,1.7,-1.5,-2,-1.2])
  plane('#e3aa7c',[.7,-.3,1.5,-.2,2.4,1,.8,1.3])
  plane('#b87d58',[-2.5,.9,0,.9,1.4,3.8,-.2,4,-1.5,3.5])
  plane('#542e21',[-1.5,2.1,1.7,2,1.4,2.7,-.2,2.6])
  plane('#4a2c1e',[-2,-.9,1,-.6,.2,.3,-1,.1])

  plane(dark,outline)
  c.save()
  c.clip()
  plane(mid,[-9,-7,3,-8,3,-4.4,-1,-3.7,-5,-2,-8,0])
  if(clan==='mooch') {
    plane(light,[-7,-5,-2,-6,-4,-4.8,-7,-3.1])
  } else if(clan==='burd') {
    plane(light,[-4.7,-5.7,-1.1,-6,.8,-5.1,-2.6,-4.8])
    plane(dark,[-7.6,-2,-4.5,-5.5,-4.1,-4.9])
  } else if(clan==='davis') {
    plane(light,[-7,-4.8,-3,-6,1.8,-6.9,-.5,-5.4,-4.2,-5.1])
    plane(dark,[-7.7,-2,-4,-4.7,1,-5.1,-5.3,-3.1])
  } else if(clan==='salmon') {
    plane(light,[-8,-3.6,-5.6,-5.5,-4.1,-5.1,-6.4,-4.6])
    plane(light,[-3.6,-5.5,-1.4,-6.7,1.7,-5.5,-.8,-5.6])
    plane(dark,[-5,-2,-3.8,-4.3,-2.3,-4.8,-3.4,-3.5])
  } else {
    plane(light,[-8,-3,-4.7,-6.5,1.6,-6.5,-2,-5.1,-5,-4.9])
    plane(light,[-6,-2.2,-4.8,-3.7,-.8,-4.2,-3.5,-3.2])
    plane(dark,[-6,-4,-3.1,-4.9,1.4,-4.8,-3.8,-4.2])
  }
  c.restore()
  plane('#b57855',[-5.7,.5,-4.4,-.2,-3.6,.4,-4.7,2.4,-5.3,2])

  if(clan==='salmon') {
    // Round reading lenses with one sky reflection, even on a dark uniform.
    plane('#271c19',[-4.4,-.9,-1.7,-.7,2.6,-1.1,2.5,.3,1.2,.8,.8,.1,.2,.9,-1.3,1.2,-2,0,-4.5,-.3])
    plane('#acc5bd',[-1.5,-.3,.3,-.4,-.2,.5,-1,.5])
  } else if(clan==='husky') {
    plane(dark,[-2,2.8,-1,1.4,1.4,1.2,2.1,2.6,.3,2.1])
    plane(mid,[-1.9,2.3,-1,1.3,1.4,1.2,.6,1.8])
  } else if(clan==='josh') {
    plane('#34271fc4',[-3.6,-.2,-2.2,2.4,-.3,3,1.7,2.7,1.7,4.1,.4,4.9,-2.9,4,-4.2,2.3])
  } else if(clan==='davis') {
    plane('#4b302390',[-3.9,.2,-2,2.5,.1,3.2,1.7,2.9,1.6,4.1,.3,4.5,-2.6,3.8,-4.3,2.3])
  }
  c.restore()
}
