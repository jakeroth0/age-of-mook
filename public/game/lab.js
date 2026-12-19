import {openDev} from './dev.js'
import {openSparring} from './sparring.js'
import {normalizeTuning} from './tuning.js'

// Active rules last for this window only. Saved presets are opt-in and the
// shared lobby / replay code never reads this selection.
export let activeRules=Object.freeze({})
export function editBalance({faction,initialType,values=activeRules,onBack,onApply}){
  openDev({values,initialType,faction,onBack,
    onApply(draft){
      activeRules=Object.freeze(normalizeTuning(draft))
      onApply(activeRules)
    },
    onCompare(draft,back,selected){
      openSparring(draft,back,selected||initialType,faction)
    }
  })
}
