// A file-based skirmish needs no HTTP service. Join a trusted LAN host by
// navigating directly to its version of the game, keeping all room traffic
// same-origin and every player on exactly the same simulation build.
import '../public/game/main.js'
import { $, I, showModal, hideModal, notice, clans } from '../public/game/common.js'
import { roomAddress } from './address.mjs'

function multiplayer(){
  showModal(`<h2>Multiplayer</h2>
    <div class="tabs" id="play-options"><button id="web-play" aria-selected="true">Online</button>
    <button id="lan-join" aria-selected="false">Join LAN</button>
    <button id="lan-host" aria-selected="false">Host LAN</button></div>
    <section id="internet">
      <h3>Play from different homes</h3>
      <p>Use the shared Age of Mook server. No extra software is needed. Everyone in this match should choose Online.</p>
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
      <p>Join a friend on the same trusted network. Paste their invite link or enter their address and room code.</p>
      <label>Host address or invite link
        <input id="lan-address" type="text" maxlength="96" autocomplete="off" placeholder="192.168.1.20" required>
      </label>
      <label>Room code <span>Optional with an invite link</span>
        <input id="lan-code" type="text" maxlength="6" autocomplete="off" placeholder="A3K2XF">
      </label>
      <button class="action gold">${I('UsersRound')} Open room</button>
    </form>
    <section id="lan-setup" hidden>
      <h3>Start the host on this computer</h3>
      <p>With Node.js 24 or newer installed, open the game folder and double-click <b>Host-Age-of-Mook.command</b> on Mac or <b>Host-Age-of-Mook.cmd</b> on Windows.</p>
      <p>The host opens a new window. Choose a clan and match type, then click <b>Create room</b>. Share your invite link with up to five friends on the same private network.</p>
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
