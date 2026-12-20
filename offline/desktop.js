// A file-based skirmish needs no HTTP service. Join a trusted LAN host by
// navigating directly to its version of the game, keeping all room traffic
// same-origin and every player on exactly the same simulation build.
import '../public/game/main.js'
import { $, I, showModal, hideModal, notice, clans } from '../public/game/common.js'
import { roomAddress } from './address.mjs'

function multiplayer(){
  showModal(`<h2>Multiplayer</h2>
    <div class="tabs" id="play-options"><button id="lan-host" aria-selected="true">Host LAN</button>
    <button id="lan-join" aria-selected="false">Join LAN</button>
    <button id="web-play" aria-selected="false">Online</button></div>
    <section id="internet" hidden>
      <h3>Play from different homes</h3>
      <p>Online opens the separate public edition. For all seven clans in version 0.6.0, use Host LAN or Join LAN on the same home network or private VPN.</p>
      <div class="internet-actions">
        <button id="open-online" class="action gold">${I('UsersRound')} Host online</button>
        <form id="web-connect">
          <label>Room code
            <input id="web-code" type="text" maxlength="6" autocomplete="off" placeholder="A3K2XF" required>
          </label>
          <button class="action outline">Join online</button>
        </form>
      </div>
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
    <section id="lan-setup">
      <h3>Start the host on this computer</h3>
      <p>${typeof AOM_WINDOWS !== 'undefined' && AOM_WINDOWS
        ? 'Double-click <b>Host-Age-of-Mook.cmd</b> in the extracted folder. The host software is included. If prompted, choose the network you share with your friends.'
        : 'With Node.js 24 or newer installed, open the game folder and double-click <b>Host-Age-of-Mook.command</b> on Mac or <b>Host-Age-of-Mook.cmd</b> on Windows.'}</p>
      <p>Choose a clan in the new window and click <b>Create room</b>. Click <b>Copy message</b> to send the link and instructions to up to five friends. Anyone with this ZIP can host their own game.</p>
      <p>Leave the host terminal open throughout the match.</p>
    </section>`, hideModal)
  const join=$('#lan-join'), host=$('#lan-host'), form=$('#lan-connect'), setup=$('#lan-setup')
  const address=$('#lan-address'), code=$('#lan-code')
  const web=$('#web-play'), internet=$('#internet')
  const service='https://age-of-mook.dampgrass5.chatgpt.site/'
  for (const [tab, panel] of [[web,internet],[join,form],[host,setup]]){
    tab.onclick=()=>{
      for (const button of [web,join,host]) button.setAttribute('aria-selected',String(button===tab))
      for (const section of [internet,form,setup]) section.hidden=section!==panel
      if (tab===join) address.focus()
    }
  }
  $('#open-online').onclick=()=>location.assign(service+'#multiplayer')
  $('#web-connect').onsubmit=event=>{
    event.preventDefault()
    const room=$('#web-code').value.trim().toUpperCase()
    if (!/^[A-Z0-9]{6}$/.test(room)) return notice('Enter the six-character room code from the host.')
    location.assign(service+'?room='+room)
  }
  form.onsubmit=event=>{
    event.preventDefault()
    try{
      const link=roomAddress(address.value, code.value)
      const clan=$('.clan[aria-pressed="true"]')?.dataset.clan
      const swatch=$('.army-auto[aria-pressed="false"]')&&$('.army-swatch[aria-pressed="true"]')?.dataset.color
      const color=swatch?'&color='+swatch.slice(1):''
      location.assign(link + (Object.hasOwn(clans,clan) ? '#clan='+clan+color : ''))
    }catch(error){ notice(error.message,5000) }
  }
}

document.addEventListener('click', event=>{
  if (event.target.closest('#multi')){
    event.stopImmediatePropagation()
    multiplayer()
  }
},true)
