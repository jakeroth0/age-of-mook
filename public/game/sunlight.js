// The browser and the native sprite atlas call this once per cached pose.
// A warm high light from the left picks out small changes in relief. Use
// the same material grain for every palette, independent of simulation RNG.
export function lightSprite(canvas, left, top, building, foliage) {
  const {width:w,height:h}=canvas
  const c=canvas.getContext('2d')
  c.save()
  c.resetTransform()
  const image=c.getImageData(0,0,w,h)
  const p=image.data, step=w*4
  const strength=building||foliage?23:8
  let seed=(w*65537+h)>>>0
  for(let y=1;y<h-1;y++){
    for(let x=1,i=y*step+4;x<w-1;x++,i+=4) {
      if(p[i+3]<160)continue
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const texture=((seed>>>24)/255-.5)*strength
      const side=(.5-x/w)*.28+(.48-y/h)*.17
      const rim=(255-p[i-step-1])*.105
      const amount=1+side
      p[i]=p[i]*amount+texture+rim
      p[i+1]=p[i+1]*(amount-side*.10)+texture+rim*.87
      p[i+2]=p[i+2]*(amount-side*.35)+texture+rim*.58
    }
  }
  c.putImageData(image,0,0)
  // Project the silhouette onto the ground. Keep the matte independent
  // of the surface's RGB so swapping a banner can't tint the shadow.
  const cast=document.createElement('canvas')
  cast.width=w;cast.height=h
  const shadow=cast.getContext('2d')
  shadow.translate(left*2,top*2)
  shadow.transform(.93,0,-.32,-.145,4,1)
  shadow.drawImage(canvas,-left*2,-top*2)
  shadow.resetTransform()
  shadow.globalCompositeOperation='source-in'
  shadow.fillStyle=foliage?'#18281966':'#201b2261'
  shadow.fillRect(0,0,w,h)
  c.globalCompositeOperation='destination-over'
  c.drawImage(cast,0,0)
  c.restore()
}
