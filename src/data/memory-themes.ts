/**
 * Flashback themes (original content, MIT), in the style of the Deese–Roediger–McDermott
 * false-memory paradigm: a list of strong associates of a "critical lure" that is never shown.
 * Most people confidently "remember" the lure. Dodging it is the skill.
 * Format: LURE: associate associate ...
 */
const RAW = `
sleep: bed rest awake tired dream snooze blanket doze slumber nap yawn drowsy pillow snore
sweet: sour candy sugar bitter honey soda chocolate cake tart pie dessert syrup treat frosting
chair: table sit legs seat couch desk sofa cushion stool bench recliner armrest swivel
cold: hot snow winter ice wet frigid chilly heat weather freeze frost shiver arctic
mountain: hill valley climb summit top molehill peak plain glacier goat steep ski cliff
needle: thread pin eye sewing sharp point thimble haystack thorn syringe cloth knitting stitch
river: water stream lake flow bank boat tide swim flood fish bridge canoe current creek
music: note sound piano sing radio band melody horn concert instrument symphony jazz orchestra rhythm
bread: butter food eat sandwich rye jam milk flour jelly dough crust slice loaf toast
window: door glass pane shade ledge sill house open curtain frame view breeze shutter
ocean: sea wave salt beach tide shore sand coral surf deep ship island whale
doctor: nurse sick medicine health hospital dentist physician ill patient office stethoscope clinic cure
king: queen crown throne prince castle royal palace reign ruler kingdom emperor monarch duke
garden: flower seed soil weed rake hose spade plant bloom lawn shed compost grow
coffee: cup mug bean brew espresso latte caffeine morning cream roast barista decaf aroma
party: cake balloon guest dance music invite gift candle celebrate games host confetti streamer
school: teacher class pupil lesson homework desk exam chalk bell grade recess test principal
book: page read cover chapter author novel library story shelf spine ink plot paper title
car: drive wheel road engine garage brake seatbelt horn fuel highway parking steering traffic
rain: umbrella cloud drizzle puddle storm wet drops thunder shower downpour raincoat soggy gutter
soft: hard light pillow plush loud cotton fur touch fluffy feather furry downy kitten
light: dark lamp bright sun bulb shade glow beam shine flash ray glare switch
money: cash coin bank wallet rich dollar spend save pay price wealth budget purse credit
city: town crowd street traffic building urban subway taxi skyline downtown mayor noise tower
fruit: apple banana pear orange grape peach cherry lemon plum melon kiwi mango berry
holiday: vacation beach suitcase travel hotel passport sunscreen flight relax tourist trip postcard resort
kitchen: stove oven sink pan pot fridge spoon recipe cook counter kettle apron toaster
foot: shoe hand toe kick sandal soccer yard walk ankle boot inch sock heel
high: low clouds up tall tower jump above building noon cliff sky over airplane
slow: fast sluggish stop snail cautious delay traffic turtle hesitant speed quick wait molasses
butterfly: moth insect wing bird flutter cocoon caterpillar net pretty flower flap monarch nectar
whistle: referee blow train kettle tune lips sound pucker signal coach flute shrill police
pen: pencil ink write paper sign ballpoint cap nib desk letter quill scribble marker
star: sky night shine bright twinkle galaxy planet moon sun comet wish telescope constellation
birthday: cake candles party present wish balloon card age celebrate surprise song friends gift
desert: sand cactus camel dune hot dry oasis mirage thirst arid sun scorpion nomad
space: rocket astronaut planet orbit moon star galaxy alien launch satellite gravity comet shuttle
farm: barn tractor cow hay farmer field crop harvest pig plow chicken silo fence
dog: bark puppy leash bone tail fetch collar kennel paw woof wag loyal pet
circus: clown tent juggler acrobat ring trapeze lion elephant ringmaster popcorn tightrope unicycle magic
pirate: ship treasure parrot plank captain island map anchor flag gold sail hook crew
tree: leaf branch trunk bark root forest oak pine wood acorn twig maple sap
clock: time hand tick alarm watch hour minute face wall chime dial second cuckoo
shoe: lace foot boot heel sole sock sandal sneaker leather slipper polish tongue wear
baby: cry crib bottle rattle infant toddler cradle newborn stroller bib nursery lullaby cute
snow: white flake cold winter sled ski ice frost blizzard snowman shovel powder drift
bee: honey hive sting buzz insect wasp pollen queen swarm flower yellow drone nectar
bath: tub soap bubble towel water shower rubber duck sponge splash foam steam scrub
ice: cream cube cold skate frozen rink hockey slippery cool melt freezer glacier
camera: photo picture lens flash film snap shutter tripod focus zoom album pose selfie
train: track station rail platform ticket engine whistle carriage conductor locomotive tunnel steam passenger
fire: flame heat smoke burn match spark blaze ash ember campfire log hot fireplace
`;

export interface MemoryTheme {
  lure: string;
  associates: string[];
}

export const MEMORY_THEMES: MemoryTheme[] = RAW.trim()
  .split('\n')
  .map((line) => {
    const [lure, rest] = line.split(':');
    return { lure: lure.trim(), associates: rest.trim().split(/\s+/) };
  });
