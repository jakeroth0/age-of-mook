// Group adjacent orders in the detailed view so that A, B, A stays A, B, A.
// Only the global strip combines all jobs of a type within a single building.
export function queueStacks(jobs,name,combine=false){
  const stacks=[],byType=new Map()
  for(const job of jobs){
    const prev=combine?byType.get(job.type):stacks.at(-1)
    if(prev?.type===job.type){prev.count++;continue}
    const stack={type:job.type,count:1,name:name(job)}
    stacks.push(stack)
    if(combine)byType.set(job.type,stack)
  }
  return stacks
}

export function stackText(stack){
  return stack.name+(stack.count>1?' ×'+stack.count:'')
}

export function queueSummary(stacks,limit=5){
  const visible=stacks.slice(0,limit).map(stackText)
  if(stacks.length>limit)visible.push('+'+stacks.slice(limit).reduce((n,s)=>n+s.count,0)+' more')
  return visible.join(' → ')
}

// Give every active building priority over orders waiting in other buildings.
export function stripTiles(rows){
  const running=[],waiting=[]
  for(const row of rows){
    for(const [i,stack] of row.stacks.entries()){
      const active=i===0&&row.state!=='Queued'
      const state=active?row.state:'Queued'
      const progress=active?row.progress:0
      const group=active?running:waiting
      group.push({...stack,id:row.id,building:row.building,auto:row.kind==='Auto',state,progress})
    }
  }
  return running.concat(waiting)
}
