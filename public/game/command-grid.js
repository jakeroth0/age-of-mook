import {plans} from './controls.js'

// Small, high-contrast emblems for the construction groups. The
// negative space is cut through the brass so the same art works on every tile.
const emblems={
  house:'M2 14 16 3l14 11h-4v14h-7v-9h-6v9H6V14Zm6 1v4h3v-4Zm13 0v4h3v-4Z',
  mill:'M12 17h8l3 12h-5v-6h-4v6H9ZM14 12 5 6l4-4 6 9 2 1 7-9 4 4-9 6-1 2 10 6-4 4-7-9-2-1-9 9-4-4 10-6Z',
  mine:'M3 12Q12 0 26 7l4-3-2 7-3 1-6-3-2 4-4-2 1-3Q8 8 3 12ZM14 13l3 2-9 15-4-2ZM14 28l3-6 5-1 2-5 4 3 2 9Z',
  farm:'M15 29V11h2v18ZM16 2q6 7 0 10-6-3 0-10ZM6 9q9 1 8 8-7 0-8-8ZM5 17q9 1 9 8-8 0-9-8ZM26 9q-9 1-8 8 7 0 8-8ZM27 17q-9 1-9 8 8 0 9-8Z',
  barracks:'M3 3l6 2 15 16 3-3 2 2-3 3 4 4-3 3-4-4-3 3-2-2 3-3L5 9Zm26 0-2 6-7 7-4-4 7-7ZM11 17l4 4-4 3 3 3-2 2-3-3-4 4-3-3 4-4-3-3 2-2 3 3Z',
  school:'M2 11 16 3l14 8v2H2Zm3 4h4v9H5Zm9 0h4v9h-4Zm9 0h4v9h-4ZM2 26h28v3H2Z',
  tower:'M7 3h4v4h3V3h4v4h3V3h4v9l-3 2 2 15H8l2-15-3-2Zm7 9v6h4v-6Z',
  palisade:'M2 13h28v3H2Zm0 9h28v3H2Zm2-11 3-7 3 7v18H4Zm9 0 3-7 3 7v18h-6Zm9 0 3-7 3 7v18h-6Z',
  gate:'M2 8 6 3l4 5v21H2Zm20 0 4-5 4 5v21h-8ZM10 9h12v9l-4-4h-4l-4 4ZM4 11v5h3v-5Zm21 0v5h3v-5Z',
  blacksmith:'M2 11h12V8h16v8h-5l-5 4v3l6 3v2H8v-2l6-3v-4L6 16ZM7 4h10v3H7ZM3 2h5v8H3Z',
  market:'M15 4h2v22h5v3H10v-3h5ZM3 8l12-3v3L3 10Zm14-3 12 3v2L17 8ZM7 8l6 12H1Zm0 4-3 6h6ZM25 8l6 12H19Zm0 4-3 6h6ZM1 21h12Q7 29 1 21Zm18 0h12q-6 8-12 0Z',
  range:'M16 2a14 14 0 1 0 .1 0ZM16 5a11 11 0 1 0 .1 0ZM16 8a8 8 0 1 0 .1 0ZM16 11a5 5 0 1 0 .1 0ZM16 14a2 2 0 1 0 .1 0Z',
  stable:'M5 28 2 16Q1 2 16 2t14 14l-3 12-6 1 3-14q0-7-8-7t-8 7l3 14Zm0-15v3h2v-3Zm20 0v3h2v-3Zm-11-9v2h4V4ZM6 20v3h2v-3Zm18 0v3h2v-3Z',
  wall:'M2 6h8v5H2Zm10 0h8v5h-8Zm10 0h8v5h-8ZM2 13h4v6H2Zm6 0h7v6H8Zm9 0h7v6h-7Zm9 0h4v6h-4ZM2 21h8v6H2Zm10 0h8v6h-8Zm10 0h8v6h-8Z',
  stonegate:'M2 4h5v4h4V4h4v4h3V4h4v4h4V4h4v25h-9V18q-5-8-10 0v11H2Zm3 8v5h3v-5Zm19 0v5h3v-5Z',
  monastery:'M15 1h2v3h3v2h-3v3l5 6h-2v2l9 5H3l9-5v-2h-2l5-6V6h-3V4h3ZM5 23h8v6H5Zm14 0h8v6h-8Z',
  workshop:'M12 2h8l1 5 5-1 4 7-4 3 4 4-4 6-5-1-1 5h-8l-1-5-5 1-4-6 4-4-4-3 4-7 5 1ZM16 10a6 6 0 1 0 .1 0Z',
  castle:'M2 9h3v3h3V9h3v6h10V9h3v3h3V9h3v20H19v-7q-3-4-6 0v7H2ZM12 13V5h3V1l9 2-7 3v1h3v6ZM5 17v5h3v-5Zm19 0v5h3v-5Z',
  monument:'M16 2 22 10l1 12H9l1-12Zm-1 8v10h2V10ZM6 23h20v3H6Zm-3 4h26v3H3Z'
}
const categories={
  craft:['mill','mine','farm','market'],troops:['barracks','range','stable','workshop','school'],
  faith:['monastery','monument'],trade:['blacksmith']
}
export function emblem(type){
  const color=Object.keys(categories).find(k=>categories[k].includes(type))||'civic'
  return '<svg class="crest '+color+'" aria-hidden="true" viewBox="0 0 32 32"><path fill="currentColor" fill-rule="evenodd" stroke="none" d="'+emblems[type]+'"/></svg>'
}

const pages=[['q','Age I','village'],['w','Age II','feudal'],['e','Age III','stronghold'],['r','Wonder','wonder']]
const slots=[...'QWERASDFZXCV']
export function construction({grid,placing,option,cmdButton,advance,available,gridKey,esc}){
  const orders=['move','stop','shelter','garrison',...advance,placing?'cancel':grid?'back':'clear']
  const basics='<div class="build-basics"><div class="cmd-title">Orders</div>'+orders.map(cmdButton).join('')+'</div>'
  const groups=pages.map(([page,label,action])=>{
    if(page==='r'&&!available('monument'))return ''
    const key=gridKey(page.toUpperCase()),active=grid===page
    // Keep every key in its physical row and column, even for a clan
    // without a school or a plan that has only one available building.
    const tiles=slots.map(slot=>{
      const type=plans[page][slot]
      return type&&available(type)?option(type,page):'<i class="vacant" aria-hidden="true"></i>'
    }).join('')
    const title=label+' · '+(active?'Esc to go back':key==='Unbound'?'Show keys':'Show keys ('+key+')')
    return '<section class="era era-'+page+(active?' era-active':'')+'"><button type="button" class="era-key" data-act="'+
      (active?'back':action)+'" data-tip="'+esc(title)+'" aria-label="'+esc(title)+'" aria-pressed="'+active+'"><b>'+label+'</b>'+
      (key==='Unbound'?'':'<kbd>'+esc(key)+'</kbd>')+'</button>'+tiles+'</section>'
  })
  return '<div class="construction">'+basics+groups.join('')+'</div>'
}
