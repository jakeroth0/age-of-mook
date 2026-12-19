import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import * as lucide from 'lucide-react'
import {writeFileSync} from 'node:fs'
const names='Swords Sword Castle Flag House Pickaxe Anvil Shield ShieldHalf ShieldCheck BowArrow Crosshair Hammer Users UsersRound UserRound Map Mountain MountainSnow MapPin Compass Trees TreePine Waves Bot BookOpen BookOpenText Volume2 VolumeX Maximize Minimize Pause Play Menu RotateCcw Timer Trophy Eye EyeOff Crown Zap FishingHook PawPrint Triangle Camera Aperture Fish Wheat Drumstick Bean CircuitBoard Cpu Grape Gem Axe Logs Coins X Check ChevronDown ChevronLeft ChevronRight Plus Minus Copy Link LogOut Target MousePointer2 Pointer Hand Scan ScanEye Mouse Search Move Group CircleHelp CircleCheck Settings SlidersHorizontal Lightbulb CircleAlert TriangleAlert Clock3 TentTree Dices Skull MapPinned Sparkles CircleDot Infinity CircleFadingPlus Hourglass Navigation List Restart'.split(' ')
const icons={}
for (let n of names) if(lucide[n]) icons[n]=renderToStaticMarkup(createElement(lucide[n],{size:20,strokeWidth:1.8,'aria-hidden':true,focusable:false}));else console.log('Skipping',n)
writeFileSync('public/game/icons.js','// Lucide icons, see /fonts/Lucide-LICENSE.txt\nconst icons='+JSON.stringify(icons)+'\nexport const I=name=>icons[name]||"";\n')
