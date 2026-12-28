/**
 * Station notation. Each character is a landing, not an obligatory checkpoint.
 * . deck, i precision, ^ climb, d drop, = belt, ~ ferry, + lift, ! rotor,
 * g gravity, p phase, w wall, @ hook, _ open air, r rail, o tunnel, s switch.
 * A route may require all pickups (chain), the brass switch, a cargo pod or a par time.
 */
export type Rule='speed'|'cargo'|'switch'|'chain'
type Spec=[string,number,string,Rule?]
export const books:Spec[][]=[
 [
  ['Sunrise Steps',0,'...'],
  ['Kestrel Bend',1,'..^d..'],
  ['Ribbon Creek',2,'.i..i..','chain'],
  ['Twin Silos',3,'..^s.d.','switch'],
  ['Paper Plane',8,'.~.i^..','speed'],
  ['The Post Road',4,'.^..~..i','cargo'],
  ['Fern Hollow',5,'..o.oi..'],
  ['Weather Vane',6,'.^.~.i.^.','chain'],
  ['North Spillway',7,'.~i.^^di.','speed'],
  ['The First Beacon',9,'.^.~is.d~.','switch']
 ],[
  ['Beltline',0,'.==..=.'],
  ['Crate Parade',1,'=.~.=.~.','cargo'],
  ['Forklift Alley',2,'.+.^.+=.'],
  ['Stamping Ground',4,'.=.!..~!.'],
  ['Freight Spiral',6,'+.^.s.=~.','switch'],
  ['Boiler Tunnel',7,'.o=o.!o=.','chain'],
  ['Switch Yard',8,'=.~+^..=!d.','cargo'],
  ['Foundry Sprint',5,'=~.=!r.=..','speed'],
  ['Twin Pulleys',3,'.+!~^~!.+=.'],
  ['Assembly Crown',9,'..~!.s=+!=~.','switch']
 ],[
  ['First Branch',1,'.^w.+.w.'],
  ['Vine Lift',5,'.+^..@.^.'],
  ['The Long Fall',4,'.^^+d~d.+d.','cargo'],
  ['Woodpecker',2,'..w.i^w.i.','chain'],
  ['Green Ribbon',8,'.i^.r..ri^','speed'],
  ['Nest Spiral',6,'.ww^+.s.^.+','switch'],
  ['Leaf Line',0,'.@.._.@.~..'],
  ['Glasshouse',7,'~^o..+o^ow.','cargo'],
  ['Pollen Run',9,'.ii@.d.^^r^i','speed'],
  ['Skyroot',3,'..w+^~s@^+^..','switch']
 ],[
  ['Hot Start',0,'.!=.!.=!.'],
  ['Cooling Loop',6,'~.!+.^!.d~.','chain'],
  ['Fuel Exchange',8,'.=!~=.!~~!.','cargo'],
  ['Magnetic North',1,'.r!r.~.r!r.','speed'],
  ['Neon Backbone',5,'..^@=o.!.^..!'],
  ['The Flywheel',3,'=.!!.s.!~!r.','switch'],
  ['Twin Pulses',2,'.p=p~..p!.p.'],
  ['Noon Shift',7,'=!.=..@~p~!..','speed'],
  ['Core Chamber',4,'o^.o!oo=.d~^!','cargo'],
  ['Redline',9,'.^!=@~!s+^=.!!','switch']
 ],[
  ['Air Mail',1,'.._~.._..'],
  ['Quiet Drift',7,'..@_..~_..','cargo'],
  ['Wind Chimes',4,'.i~.i_..@.i','chain'],
  ['Sun Dog',3,'^~@.d_~..^.'],
  ['Slipstream',8,'=._=..r._.=.','speed'],
  ['Lone Pine',2,'~+^_d..w@^..'],
  ['Petal Chain',5,'.._~s~.@._~.','switch'],
  ['Soft Landing',6,'.^^@d_+~d_~..','cargo'],
  ['Cloud Relay',9,'.+_@.r^.~_!r.','speed'],
  ['Last Updraft',0,'~i.._@~s=.._~!','switch']
 ],[
  ['Low Orbit',0,'.g_.g_.g..'],
  ['Kepler Lift',8,'.+g^.@g^d..','chain'],
  ['Counterweight',1,'~g^d~g^d..+.','cargo'],
  ['Heavy Water',4,'=..g_d.=g_..','speed'],
  ['Blue Vector',3,'.g^w.o..g^@.'],
  ['The Pendulum',6,'..~g!~s+^!g..','switch'],
  ['Escape Speed',5,'r.r=g__g..rp..','speed'],
  ['Inversion Bay',7,'..g+^gd.@g_o.','cargo'],
  ['Float Chamber',2,'go..~.g_^p..+g'],
  ['The Long Turn',9,'g.+_~p.g!s_@g..','switch']
 ],[
  ['Tick Tock',0,'.p.p=.~p!.p.'],
  ['Time Deposit',8,'~p~.!!..p.=..','cargo'],
  ['Night Watch',2,'.=p..p!p.i^p.','chain'],
  ['Brass Escapement',3,'+!~~p.s.!p+.~','switch'],
  ['Window Seat',7,'.o=po.@o.!=o.'],
  ['Split Second',5,'=_=.p.rp!r.=p.','speed'],
  ['Second Hand',6,'.^!^.p!p.~.p!^.','cargo'],
  ['Overtime',4,'=~.gp.p_!r!.^p.'],
  ['Tomorrow Line',9,'.=~p!.=r@.~p=.!.','speed'],
  ['Midnight Bell',1,'+p.g_!r~s.!p^g+!.','switch']
 ],[
  ['Event Horizon',0,'.g_~.^!~_..+.'],
  ['Ghost Freight',4,'p.._=gp.@~_!=.','cargo'],
  ['Signal Lost',3,'g+~..!p@s.p_~i.','switch'],
  ['Deep Field',8,'.^r_g@!d.r=_p..'],
  ['Gravity Lens',1,'g^.@~i!.gi.+^p.','chain'],
  ['Vanishing Point',2,'~.o_~p.=!.p_~^...','speed'],
  ['Echo Spiral',6,'..^p^g!=^p@~g^_..'],
  ['Light Years',7,'+.r~g_~.p~!d_..=..','cargo'],
  ['Last Dispatch',5,'=p!!..r_g_!=p.d^..','speed'],
  ['Homeward',9,'..p^_@.g=~s.+g..o!~_..','switch']
 ]
]
export const payouts=[42,108,330,1230,4100,17400,81200,478000]
export const currencies=[
 [0,0,1,0,1,0,0,1,1,0],
 [2,2,0,2,1,2,0,1,2,2],
 [1,1,2,0,1,1,2,1,1,0],
 [3,0,2,1,3,3,1,0,2,3],
 [1,2,3,1,0,1,2,3,1,0],
 [2,3,2,1,0,3,1,2,2,3],
 [3,2,0,1,2,1,0,3,3,3],
 [3,0,1,3,2,1,3,2,0,3]
]
