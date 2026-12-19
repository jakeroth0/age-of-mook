// Both the launcher and host use literal private IPv4 addresses. The game
// accepts the host's printed address or its own six-character invite link.
export function privateAddress(value) {
  const octets = value.split('.')
  if (octets.length !== 4 || octets.some(n => !/^(?:0|[1-9]\d{0,2})$/.test(n) || +n > 255)) return false
  const [a,b] = octets.map(Number)
  return a===10 || (a===192 && b===168) || (a===172 && b>=16 && b<=31) || (a===100 && b>=64 && b<=127)
}

export function roomAddress(address, code) {
  const parts = /^(?:http:\/\/)?([\d.]+)(?::8080)?\/?(?:\?room=([a-z0-9]{6}))?$/i.exec(address.trim())
  if (!parts || !privateAddress(parts[1])) throw new Error('Enter the host’s private IPv4 address or an Age of Mook LAN invite link.')
  const supplied = code.trim().toUpperCase()
  const invited = parts[2]?.toUpperCase()
  if (invited && supplied && supplied !== invited) throw new Error('The room code and invite link do not match.')
  const room = invited || supplied
  if (!/^[A-Z0-9]{6}$/.test(room)) throw new Error('Enter the six-character room code from the host.')
  return 'http://' + parts[1] + ':8080/?room=' + room
}
