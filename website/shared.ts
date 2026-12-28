import {
 ArrowUpRight, ArrowRight, ArrowLeft,ArrowDown,ArrowUp,ArrowBigUp,ChevronLeft,ChevronRight,ChevronDown,ChevronsRight,ChevronsUp,ChevronsDown,
 Monitor,Menu,X,Play,Pause,Maximize,Minimize,Volume2,VolumeX,Music2,Settings,Mouse,MousePointer2,Keyboard,Gamepad2,Lightbulb,
 Zap,Waves,Box,Orbit,Sparkles,Star,Gem,Coins,Flame,Sun,Wind,Cloud,Globe2,Wrench,Compass,Map,MapPin,Flag,Goal,Timer,Clock3,
 Trophy,Medal,Lock,LockOpen,Check,CheckCheck,BookOpen,Info,TriangleAlert,HelpCircle,Upload,Download,Save,Copy,RefreshCw,
 Plus,Minus,RotateCcw,Undo2,Home,SquareArrowOutUpRight,FileText,SlidersHorizontal,Search,Trash2,Eye,EyeOff,Bot,Waypoints,Route,
 Footprints,FastForward,HandCoins,Gauge,PackagePlus,MemoryStick,Factory,Pickaxe,Layers,Rocket,CircuitBoard,Network,Workflow,
 Boxes,ChartNoAxesCombined,Cable,RadioTower,Target,Award,Milestone,Move3d,Construction,Scan,MountainSnow,Landmark,Palette,Infinity as Infinite,
 Radar,CalendarDays,MapPinned,Users,ArrowDownToLine,Shield,ScrollText,Expand,PencilLine,Settings2,MousePointerClick,Disc3,Send, type IconNode
} from 'lucide'
const icons:Record<string,IconNode>={
 ArrowUpRight,ArrowRight,ArrowLeft,ArrowDown,ArrowUp,ArrowBigUp,ChevronLeft,ChevronRight,ChevronDown,ChevronsRight,ChevronsUp,ChevronsDown,
 Monitor,Menu,X,Play,Pause,Maximize,Minimize,Volume2,VolumeX,Music2,Settings,Mouse,MousePointer2,Keyboard,Gamepad2,Lightbulb,
 Zap,Waves,Box,Orbit,Sparkles,Star,Gem,Coins,Flame,Sun,Wind,Cloud,Globe2,Wrench,Compass,Map,MapPin,Flag,Goal,Timer,Clock3,
 Trophy,Medal,Lock,LockOpen,Check,CheckCheck,BookOpen,Info,TriangleAlert,HelpCircle,Upload,Download,Save,Copy,RefreshCw,
 Plus,Minus,RotateCcw,Undo2,Home,SquareArrowOutUpRight,FileText,SlidersHorizontal,Search,Trash2,Eye,EyeOff,Bot,Waypoints,Route,
 Footprints,FastForward,HandCoins,Gauge,PackagePlus,MemoryStick,Factory,Pickaxe,Layers,Rocket,CircuitBoard,Network,Workflow,
 Boxes,ChartNoAxesCombined,Cable,RadioTower,Target,Award,Milestone,Move3d,Construction,Scan,MountainSnow,Landmark,Palette,Infinite,
 Radar,CalendarDays,MapPinned,Users,ArrowDownToLine,Shield,ScrollText,Expand,PencilLine,Settings2,MousePointerClick,Disc3,Send
}
const svgCache:Record<string,string>={}
export function icon(name:string,size=20,extra=''){
 const key=name.replace(/(^|-)([a-z0-9])/g,(_,a,b)=>b.toUpperCase())
 const node=icons[key]??icons.Sparkles
 const body=svgCache[key]??=node.map(([tag,a])=>'<'+tag+' '+Object.entries(a).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')
 return `<svg aria-hidden="true" class="ic ${extra}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
}
export function escapeText(value:unknown){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))}
export function crystal(size=22){
 return `<svg class="crystal" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 26"><path d="m12 1 10 12-10 12L2 13z" fill="#fa9b0d" stroke="#fff3a6" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 1v12H2z" fill="#ffffbe"/><path d="M12 1v12h10z" fill="#ffda32"/><path d="M2 13h10v12z" fill="#ffb914"/><path d="M8 13 12 3l4 10-4 8z" fill="#ffef77"/></svg>`
}
export const asset=(name:string)=>import.meta.env.BASE_URL+name
export const site=()=>import.meta.env.BASE_URL
export const playUrl=()=>site()+'play/'
export const github='https://github.com/nearbycoder/sky-relay'
export function brand(){return `<a class="brand" href="${site()}" aria-label="Sky Relay home"><img alt="" src="${asset('mark.svg')}"/><span>Sky<em>Relay</em></span></a>`}
export const $=<E extends Element=HTMLElement>(selector:string,root:ParentNode=document)=>root.querySelector<E>(selector)!
export const $$=<E extends Element=HTMLElement>(selector:string,root:ParentNode=document)=>Array.from(root.querySelectorAll<E>(selector))
export function popupId(id:string){return 'dialog-'+id.replace(/[^a-z0-9_-]/g,'')}
