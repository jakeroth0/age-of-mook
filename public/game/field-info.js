// Gathered amounts are monotonic match-report counters. Do not count starting
// stock, canceled orders, or spending as work performed by villagers.
export function gatherMeter(){
  const samples=[]
  let rates
  return (tick,{food,gold})=>{
    const previous=samples.at(-1)
    if(previous&&tick<previous.tick){samples.length=0;rates=null}
    else if(previous&&tick-previous.tick<10)return rates
    samples.push({tick,food,gold})
    while(samples.length>1&&tick-samples[1].tick>=600)samples.shift()
    const first=samples[0],elapsed=tick-first.tick
    rates=elapsed<50?null:{
      food:Math.round((food-first.food)*600/elapsed),
      gold:Math.round((gold-first.gold)*600/elapsed)
    }
    return rates
  }
}

export function shortages(price,stock){
  return Object.entries(price).flatMap(([name,n])=>stock[name]<n?[[name,Math.ceil(n-stock[name])]]:[])
}

// Decoration sits behind the original diamond canvas and its hit area.
export const compass='<svg class="compass" viewBox="0 0 200 200" aria-hidden="true">'+
  '<circle cx="100" cy="100" r="94" fill="#091926dc" stroke="#d1af6b"/>'+
  '<circle cx="100" cy="100" r="91" fill="none" stroke="#d1af6b88" stroke-width=".55"/>'+
  Array.from({length:72},(_,i)=>'<path transform="rotate('+i*5+' 100 100)" d="M100 9v'+(i%9===0?8:i%3===0?5:2)+'" stroke="#dabc80" stroke-width="'+(i%3===0?1:.5)+'"/>').join('')+
  '<path d="M100 2 198 100 100 198 2 100Z" fill="none" stroke="#e3c482" stroke-width="1.25"/></svg>'
