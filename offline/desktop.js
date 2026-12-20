// Skirmishes stay offline. Windows online rooms load the local game at its
// WebView2 origin. LAN players use the host's copy of the game.
import '../public/game/main.js'
import { $, I, desktop, showModal, hideModal, notice, clans } from '../public/game/common.js'
import { desktopRooms } from '../public/game/online.js'
import { privateAddress, roomAddress } from './address.mjs'

function selectionHash(){
  const clan=$('.clan[aria-pressed="true"]')?.dataset.clan
  const swatch=$('.army-auto[aria-pressed="false"]')&&$('.army-swatch[aria-pressed="true"]')?.dataset.color
  const color=swatch?'&color='+swatch.slice(1):''
  return Object.hasOwn(clans,clan)?'#clan='+clan+color:''
}
if(desktop)window.mookHostSelection=selectionHash

function bindHost(){
  const bridge=window.chrome.webview
  const start=$('#lan-start'), network=$('#lan-network'), status=$('#lan-status')
  const picker=$('#lan-picker')
  let pending=''
  function error(message){
    pending=''
    status.textContent=message||'Unable to start the host. Please try again.'
    picker.hidden=true
    start.disabled=false
    start.textContent='Try again'
  }
  function send(command){
    pending=command
    start.disabled=network.disabled=true
    status.textContent=command==='networks'?'Looking for private networks…':'Starting the host…'
    try{bridge.postMessage(command)}
    catch{error('Could not reach the Windows app. Reopen the game and try again.')}
  }
  function receive({data}){
    if(!pending||!data)return
    if(data.type==='error')return error(data.message)
    if(pending!=='networks'||data.type!=='networks')return
    pending=''
    // Switching to Join LAN or Online cancels an unanswered adapter lookup.
    if($('#lan-setup').hidden){
      start.disabled=false
      status.textContent=''
      return
    }
    // Keep the shell's original indices. Adapter names are plain text.
    const options=[]
    if(Array.isArray(data.networks))data.networks.forEach((item,index)=>{
      if(typeof item?.address!=='string'||!privateAddress(item.address))return
      const option=document.createElement('option')
      option.value=String(index)
      option.textContent=(item.name||'Network')+' · '+item.address
      options.push(option)
    })
    if(!options.length)return error('Connect to a home network or private VPN, then try again.')
    if(options.length===1)return send('host:'+options[0].value)
    const prompt=document.createElement('option')
    prompt.value=''
    prompt.disabled=true
    prompt.textContent='Choose a network'
    network.replaceChildren(prompt,...options)
    network.value=''
    picker.hidden=network.disabled=false
    status.textContent=''
    start.textContent='Start hosting'
    network.focus()
  }
  network.onchange=()=>{start.disabled=!!pending||!network.value}
  start.onclick=()=>{
    if(!pending&&(picker.hidden||network.value))send(picker.hidden?'networks':'host:'+network.value)
  }
  bridge.addEventListener('message',receive)
  return ()=>bridge.removeEventListener('message',receive)
}

function multiplayer(){
  let unbind
  const tabs=desktop
    ? [['web-play','Online'],['lan-host','Host LAN'],['lan-join','Join LAN']]
    : [['lan-host','Host LAN'],['lan-join','Join LAN'],['web-play','Online']]
  showModal(`<h2>Multiplayer</h2>
    <div class="tabs" id="play-options">${tabs.map(([id,label],i)=>`<button id="${id}" aria-selected="${i===0}">${label}</button>`).join('')}</div>
    <section id="internet" ${desktop?'':'hidden'}>
      <h3>Play from different homes</h3>
      ${desktop
        ? '<p>Choose a clan and create a room, then share its six-character code. Friends can join from anywhere in the Windows game.</p>'
        : '<p>Online opens the separate public edition. To play all seven clans here, use Host LAN or Join LAN on the same home network or private VPN.</p>'}
      <div class="internet-actions">
        <button id="open-online" class="action gold">${I('UsersRound')} Host online</button>
        <form id="web-connect">
          <label>Room code
            <input id="web-code" type="text" maxlength="16" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="A3K2XF" required>
          </label>
          <button class="action outline">${desktop?'Join by code':'Join online'}</button>
        </form>
      </div>
      ${desktop?'<p class="rejoin-tip">Disconnected? Enter the same code to reclaim your seat.</p>':''}
    </section>
    <form id="lan-connect" hidden>
      <p>Connect to the same home network or private VPN. Paste your friend's invite link or enter their address and room code.</p>
      <label>Host address or invite link
        <input id="lan-address" type="text" maxlength="96" autocomplete="off" placeholder="192.168.1.20" required>
      </label>
      <label>Room code <span>Optional with an invite link</span>
        <input id="lan-code" type="text" maxlength="6" autocomplete="off" placeholder="A3K2XF">
      </label>
      <button class="action gold">${I('UsersRound')} Open room</button>
    </form>
    <section id="lan-setup" ${desktop?'hidden':''}>
      <h3>Start the host on this computer</h3>
      ${desktop?`<p>Use the home network or private VPN you share with your friends.</p>
      <p>Once the lobby opens, choose your clan and click <b>Create room</b>. Use <b>Copy message</b> to invite up to five friends. Keep the game open while you host.</p>
      <div id="lan-picker" hidden>
        <label for="lan-network">Network shared with your friends</label>
        <select id="lan-network"></select>
      </div>
      <button class="action gold" id="lan-start">Start hosting</button>
      <p id="lan-status" role="status"></p>`:
      `<p>${typeof AOM_WINDOWS !== 'undefined' && AOM_WINDOWS
        ? 'Double-click <b>Host-Age-of-Mook.cmd</b> in the extracted folder. The host software is included. If prompted, choose the network you share with your friends.'
        : 'With Node.js 24 or newer installed, open the game folder and double-click <b>Host-Age-of-Mook.command</b> on Mac or <b>Host-Age-of-Mook.cmd</b> on Windows.'}</p>
      <p>Choose a clan in the new window and click <b>Create room</b>. Click <b>Copy message</b> to send the link and instructions to up to five friends. Anyone with this ZIP can host their own game.</p>
      <p>Leave the host terminal open throughout the match.</p>`}
    </section>`, ()=>{unbind?.();hideModal()})
  if(desktop)unbind=bindHost()
  const join=$('#lan-join'), host=$('#lan-host'), form=$('#lan-connect'), setup=$('#lan-setup')
  const address=$('#lan-address'), code=$('#lan-code')
  const web=$('#web-play'), internet=$('#internet')
  function openRoom(room){
    const page=desktop
      ? desktopRooms+'/index.html?'+(room?'room='+room:'host')+selectionHash()
      : 'https://age-of-mook.dampgrass5.chatgpt.site/'+(room?'?room='+room:'#multiplayer')
    location.assign(page)
  }
  for (const [tab, panel] of [[web,internet],[join,form],[host,setup]]){
    tab.onclick=()=>{
      for (const button of [web,join,host]) button.setAttribute('aria-selected',String(button===tab))
      for (const section of [internet,form,setup]) section.hidden=section!==panel
      if (tab===join) address.focus()
    }
  }
  $('#open-online').onclick=()=>openRoom()
  $('#web-connect').onsubmit=event=>{
    event.preventDefault()
    const input=$('#web-code')
    const room=input.value.toUpperCase().replace(/[\s-]/g,'')
    if (!/^[A-Z0-9]{6}$/.test(room)){
      input.focus()
      return notice('Enter the six-character room code from the host.')
    }
    openRoom(room)
  }
  form.onsubmit=event=>{
    event.preventDefault()
    try{
      const link=roomAddress(address.value, code.value)
      location.assign(link+selectionHash())
    }catch(error){ notice(error.message,5000) }
  }
}

document.addEventListener('click', event=>{
  if (event.target.closest('#multi')){
    event.stopImmediatePropagation()
    multiplayer()
  }
},true)
