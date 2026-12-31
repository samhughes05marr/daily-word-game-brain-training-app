/**
 * Bridge compound hubs (original content, MIT).
 * Format: HUB: lefts... | rights...   meaning LEFT+HUB and HUB+RIGHT are closed compounds,
 * e.g. "board: key skate | room walk" gives KEYBOARD, SKATEBOARD, BOARDROOM, BOARDWALK,
 * so KEY ▢▢▢▢▢ ROOM is a bridge whose answer is BOARD.
 * Every compound is re-checked against the lexicon; the solver then proves the middle word is
 * the ONLY dictionary word that fits (including accidental compounds like CAR+PET).
 */
const RAW = `
board: key black card skate snow surf bill clip cup dash floor score switch chalk head side star over | room walk
light: sun moon star day flash head lime spot candle search high side street gas | house weight
house: light green ware dog club farm fire hot power court bath tree play guest store | boat hold work wife fly keeper plant
fire: camp bon wild back cross | work place fly man wood proof ball cracker side house storm
ball: foot base basket hand snow fire eye volley soft dodge meat gum odd pin moth | room park game point
room: bed bath class ball board show store guest mush court dark head news play sun work rest elbow leg | mate
foot: bare | ball print step note path hold wear work bridge hill fall light
hand: back first left right short under second | bag shake writing ball cuff book made rail stand out set some
head: fore bull block air figure hot red egg sleep | ache light line phone band quarter stone way room rest strong
book: hand cook note pass check guide text story scrap sketch work year | case mark shelf worm store keeper end
water: rain salt fresh back under break dish | fall melon proof front way shed mark line
rain: | bow coat drop fall forest storm water
snow: | ball flake man fall storm board drift plow
bed: flower sea sick hot river water sofa | room time side rock spread bug
black: | board bird mail out smith berry jack list
back: hump horse paper half quarter out feed flash set draw fall | bone pack yard fire ground hand lash log stage stroke drop
air: | port plane line craft bag tight way mail
tooth: | brush paste pick ache
hair: | cut brush line pin spray style net
door: back trap | bell knob mat step way
key: turn | board hole note stone pad
life: wild night after | boat guard style time long line
time: bed day night lunch play over half summer spring | table line keeper piece
table: time turn | cloth spoon top
cup: tea butter egg hic | cake board
cake: pan cup cheese short fruit | walk
egg: | shell plant nog head
shell: egg sea nut tortoise | fish
fish: star gold cat shell jelly dog silver cray sword | bowl hook net bone
star: lode super pole | fish light dust board
moon: honey | light beam walk shine stone
night: mid over fort good | fall mare gown life club cap stand
day: birth week mid work some every yester | light dream break time
dream: day | land boat
break: day out heart wind jail | fast through down water
down: count break show melt touch shut sun | town load pour stairs hill fall side size
town: down up home | house ship
work: home house class team frame wood paper fire foot net art brick clock guess | shop out place book load man
shop: work book sweat | lift keeper
gate: tail flood | way keeper crash post
way: gate high run door hall rail drive free path sub walk stair mid | side
horse: race sea work hobby | shoe power back radish play
power: horse man will fire brain super | house
home: | work made sick land town owner stead
land: home main wood farm high dream waste wonder grass heart | mark lord slide scape fill
mark: book land post hall trade water birth | down
show: road side slide peep chat | case room down time boat man piece
green: ever | house back horn
gold: | fish mine smith
tea: | pot cup spoon bag time kettle
pot: tea flower crack jack hot | luck hole holder
corn: pop pepper uni sweet | field bread starch flake
bread: short corn ginger sweet | crumb winner box stick
butter: | fly milk scotch cup nut
fly: butter fire house dragon horse green | wheel paper weight over
milk: butter | shake man maid
shake: milk hand | down
wheel: fly cart pin water | chair barrow
chair: wheel arm high push | man lift
finger: butter fish lady | print nail tip
print: finger foot blue news mis | out
nail: finger toe hang |
tip: finger | toe top
toe: tip | nail cap
top: tip lap desk table hill roof tree | soil coat knot
heart: sweet | beat break burn land felt
wood: drift fire red hard dog sandal ply | land pecker work wind pile shed cut
wind: | mill fall pipe shield surf swept
mill: wind saw | stone pond
stone: key head mile mill hail lime sand tomb cobble brim gem corner flag | wall work ware
wall: stone sea dry fire | paper flower
paper: wall news sand fly | back weight work boy clip
weight: light paper heavy feather counter dead |
lift: shop chair face air | off
off: lift kick take stand play run send | shore side spring set beat hand line
shore: sea off | line
line: air head hair side sky time life shore dead under guide out water |
side: sea bed fire out in road country down up along river | walk ways line show step kick car
car: side street box | pool port sick
pool: car | side
kick: side | off back stand
stand: kick hand news band night | still point off
lap: over | top dog
dog: bull sheep hot watch lap under sea | house fish wood sled
bull: | dog dozer frog horn pen
frog: bull | man
sea: | shell shore side weed food horse gull sick bed port
ship: battle friend member relation court scholar owner hard | wreck yard shape mate
yard: back ship court grave church barn vine junk | stick
bag: hand air sand bean tea rag | pipe
pipe: bag wind drain stove | line
dust: star saw | pan
pan: dust sauce | cake handle
short: | cake bread cut stop fall hand list
cut: hair short wood under | back out
fall: water rain snow night down foot land wind short pit | out
out: black work look hide burn cook print take hand check | side line come door law let fit going run post cast break look put
post: sign gate lamp out goal bed guide | man card mark
card: post score | board
score: | board card
cast: broad fore out down over | away
clock: | work wise
wise: clock other like street | crack
jack: black hi car lumber apple | pot rabbit
hole: key pot man pin port loop button arm peep |
pin: hair | ball wheel point hole cushion stripe
point: ball pin view stand check needle |
glass: hour eye wine | house ware
ware: house silver soft hard kitchen glass table stone | house
soft: | ball ware
hard: | ware wood ship back cover
cover: hard under | age
under: | ground line cut dog wear water
ground: back under play camp fair | work
play: horse | ground house mate time pen off
mate: room play class team ship check |
class: | room mate work
team: | mate work
check: | mate point book list out
list: black check wish short play |
bone: back fish wish jaw cheek trom |
wish: | bone list
step: foot door side | ladder
eye: bull | ball lash lid brow sight witness glass
lash: eye back whip |
brow: eye high | beat
sight: eye fore hind in over | seeing
sun: | flower light rise set shine burn beam dial spot roof stroke
set: sun up out head hand mind | back
shine: sun moon shoe |
flower: sun wall corn may wild | pot bed
rock: bed |
bug: bed lady hum |
lady: | bug bird like
bird: black lady blue jail song humming | cage bath seed song house
bath: bird | room tub robe
tub: bath wash |
robe: bath ward |
drop: rain back dew snow ear tear | out
ear: | drum ring wig mark phone lobe plug muff shot ache
drum: ear | stick beat
ring: ear key | leader side tone
phone: head ear micro tele saxo smart |
band: head arm wrist | stand wagon width
wagon: band station |
arm: | chair band pit rest hole
rest: head arm foot back un | room
chalk: | board
skate: | board
surf: wind | board
switch: | board back
dash: | board
clip: paper | board
bill: | board fold
fold: bill blind mani center |
blind: snow | fold side
spot: sun lime hot | light
lime: | light stone
flash: | light back card bulb point
bulb: light flash |
search: | light
candle: | light stick
stick: candle drum yard broom chop lip slap joy match |
lip: | stick
match: | stick box book maker
box: match lunch shoe sand mail tool juke post | car
mail: black air | box man
shoe: horse snow | lace horn box string shine
lace: shoe neck |
neck: bottle turtle | lace tie line
tie: neck bow |
bow: rain | tie
string: shoe draw heart bow |
brush: tooth hair paint under nail |
paint: | brush ball
pick: tooth pocket ice | pocket
pocket: pick | book
ice: | berg cap box
berg: ice |
cap: knee night ice toe |
knee: | cap
grass: | hopper land
hopper: grass |
lord: land |
slide: land rock mud | show
scape: land sea city |
fill: land |
pepper: | mint corn
mint: pepper spear |
spear: | mint head
straw: | berry
berry: black straw blue rasp goose cran |
blue: | berry bird print bell grass
bell: blue door cow dumb bar | boy hop
boy: paper bell cow tom school | friend hood
friend: boy girl | ship
cow: | boy bell girl hand hide
girl: cow | friend hood
hood: boy girl child neighbor man father mother brother sister knight false like |
child: | hood birth like proof
proof: water fire sound child fool rust | read
read: proof | out
sound: | proof track check
track: sound race side back | suit
suit: track wet space jump law | case
case: suit book brief stair show pillow nut | load
pillow: | case
stair: | case way well
nut: pea wal dough coco chest butter hazel | shell cracker case
cracker: fire nut | jack
dough: | nut
chest: | nut
pea: | nut shooter
word: pass cross by fore after | play smith
pass: | word port book over
port: air pass sea car sup im ex | hole folio
cross: | word road bow walk fire bar
walk: board moon cake side cross sky cat sleep | way out about
cat: | walk fish nap call
sleep: | walk over
over: sleep hang take make left push cross turn walk hand | board coat lap time look cast night head flow all hand pass
flow: over work cash out in | chart
come: out wel be over | back
law: out by | suit maker
tail: pony pig dove | gate light spin bone coat
pony: | tail
pig: | tail pen let sty
pen: pig play bull |
dragon: snap | fly
snap: | dragon shot
shot: snap ear big mug |
mug: | shot
big: | shot foot wig top mouth
wig: ear big |
mouth: big loud | wash piece
wash: mouth white car brain | out room cloth tub
cloth: wash table dish |
dish: | cloth washer water pan
brain: | wash storm wave power child
storm: brain rain snow sand fire thunder wind |
thunder: | storm bolt clap
bolt: thunder | hole
wave: brain heat micro air shock | length
length: wave |
sand: | bag paper stone storm box castle bar pit
castle: sand |
bar: sand cross crow side | bell code tender
crow: scare | bar
scare: | crow
news: | paper print stand letter cast room flash
letter: news | head box
jelly: | fish bean
bean: jelly | bag stalk pole
stalk: bean |
honey: | moon comb bee suckle
comb: honey |
bee: honey bumble | hive line
hive: bee |
dumb: | bell
hop: bell | scotch
scotch: butter hop |
ginger: | bread snap
master: head ring quarter post | mind piece
mind: master | set
piece: master mouth show time center hair | work
quarter: head | back deck
deck: quarter | hand chair
free: care | way hand style lance
care: | free taker giver
style: free hair life |
after: | noon life shock math taste thought shave word
noon: after |
shock: after |
thought: after fore |
fore: | head cast arm sight thought finger ground word most see
`;

export interface Hub {
  hub: string;
  lefts: string[];
  rights: string[];
}

export const HUBS: Hub[] = RAW.trim()
  .split('\n')
  .map((line) => {
    const [hub, rest] = line.split(':');
    const [l, r = ''] = rest.split('|');
    const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
    return { hub: hub.trim(), lefts: words(l), rights: words(r) };
  });
