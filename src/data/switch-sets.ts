/**
 * Switcheroo meaning sets for the 2027 edition (original content, MIT).
 * Each set is one either/or question with two word lists. Only words with an unarguable side are
 * listed (no tomato in fruit-or-veg, no bat in bird-or-mammal). Any word in both lists, or not in
 * the lexicon, is dropped at runtime.
 */
export interface SwitchSet {
  id: string;
  question: string;
  left: string;
  right: string;
  leftWords: string[];
  rightWords: string[];
}

const w = (s: string) => s.trim().split(/\s+/);

export const SWITCH_SETS: SwitchSet[] = [
  {
    id: 'hot-cold', question: 'Hot or cold?', left: 'Hot', right: 'Cold',
    leftWords: w(`fire flame lava oven sauna desert furnace kettle toaster candle bonfire volcano
      sun radiator chilli steam summer grill ember blaze heatwave tropics boiler stove coal
      soup cocoa barbecue inferno scorch sunburn kiln`),
    rightWords: w(`ice snow frost glacier igloo freezer iceberg blizzard winter hail sleet penguin
      arctic fridge icicle snowman polar tundra chill frozen sorbet yeti snowball
      avalanche permafrost ski sledge mitten popsicle`),
  },
  {
    id: 'loud-quiet', question: 'Loud or quiet?', left: 'Loud', right: 'Quiet',
    leftWords: w(`thunder siren drum trumpet explosion firework alarm roar scream jet engine
      stadium concert cannon horn shout bellow gong cymbal tuba foghorn klaxon rocket bang
      earthquake chainsaw drill hammer megaphone stampede crash`),
    rightWords: w(`whisper library feather snowfall mime murmur hush tiptoe sigh breeze moth
      candle cloud pillow slipper mouse butterfly secret lullaby sleep dust mist shadow
      silence meditation nap cotton velvet petal`),
  },
  {
    id: 'fast-slow', question: 'Fast or slow?', left: 'Fast', right: 'Slow',
    leftWords: w(`cheetah rocket bullet jet falcon lightning sprint racecar hare express meteor
      dash rush zoom bolt comet greyhound swift hummingbird arrow laser gallop blur torrent
      whirlwind avalanche flash rapid hurricane`),
    rightWords: w(`snail tortoise sloth glacier stroll amble drift turtle slug dawdle crawl
      barge koala manatee saunter plod trudge snooze molasses lazy linger ooze lumber
      treacle canal tide erosion dusk`),
  },
  {
    id: 'happy-sad', question: 'Cheerful or gloomy?', left: 'Cheerful', right: 'Gloomy',
    leftWords: w(`joy delight party sunshine laughter smile giggle birthday holiday festival
      rainbow picnic carnival grin cheer celebration jolly merry glee bliss hooray jubilant
      playful sunny bright hope triumph victory wedding parade`),
    rightWords: w(`grief sorrow tears gloom misery drizzle funeral despair loss sigh dread
      frown sulk mourning heartache lonely gloomy dismal bleak woe regret weep defeat
      storm shadow ache blues melancholy tragedy`),
  },
  {
    id: 'land-sea', question: 'Land or sea?', left: 'Land', right: 'Sea',
    leftWords: w(`lion tiger camel horse zebra giraffe badger fox rabbit deer squirrel hedgehog
      elephant kangaroo gorilla panda wolf bear goat sheep donkey mole llama moose bison
      koala hippo rhino leopard cheetah`),
    rightWords: w(`whale shark dolphin octopus squid jellyfish starfish lobster crab shrimp
      seahorse eel ray clam oyster mussel walrus seal coral anemone plankton urchin
      barracuda tuna cod herring sardine mackerel swordfish narwhal`),
  },
  {
    id: 'fruit-veg', question: 'Fruit or vegetable?', left: 'Fruit', right: 'Veg',
    leftWords: w(`apple banana cherry grape lemon lime mango melon orange peach pear plum kiwi
      apricot papaya guava lychee fig date raspberry strawberry blueberry blackberry
      cranberry grapefruit tangerine pineapple coconut pomegranate nectarine`),
    rightWords: w(`carrot potato onion cabbage lettuce spinach broccoli cauliflower celery leek
      parsnip turnip radish beetroot kale garlic asparagus artichoke sprout swede yam
      cress chard fennel shallot endive okra pea bean`),
  },
  {
    id: 'wear-sit', question: 'Wear it or sit on it?', left: 'Wear it', right: 'Sit on it',
    leftWords: w(`hat scarf glove sock shoe boot coat jacket shirt skirt dress jumper sweater
      cardigan belt tie blouse apron cap beret helmet sandal slipper mitten vest cloak
      poncho tuxedo kilt bonnet`),
    rightWords: w(`chair sofa stool bench couch throne saddle swing bike bicycle horse pony
      armchair deckchair beanbag cushion ottoman pew sledge toboggan hammock seesaw camel
      donkey scooter tractor log`),
  },
  {
    id: 'play-use', question: 'Play it or build with it?', left: 'Play it', right: 'Build with it',
    leftWords: w(`piano guitar violin drum flute trumpet harp cello banjo ukulele clarinet oboe
      tuba trombone saxophone harmonica accordion xylophone chess cards dominoes bingo
      tennis golf rugby hockey darts poker`),
    rightWords: w(`hammer nail saw drill brick cement mortar plank timber screw bolt chisel
      wrench spanner trowel ladder scaffold girder beam concrete steel glue tape clamp
      lumber shovel crane plaster tile stone`),
  },
  {
    id: 'day-night', question: 'Day or night?', left: 'Day', right: 'Night',
    leftWords: w(`sun sunrise noon breakfast lunch daylight sunshine sunbathe picnic dawn
      morning afternoon rooster lark sundial daisy bee butterfly suncream sunglasses
      sunflower siesta brunch playground sunbeam`),
    rightWords: w(`moon star midnight owl bat pyjamas bedtime dream nightmare lantern torch
      firefly moth nocturne dusk curfew lullaby nightcap nightingale telescope fox badger
      hedgehog constellation werewolf`),
  },
  {
    id: 'sweet-savoury', question: 'Sweet or savoury?', left: 'Sweet', right: 'Savoury',
    leftWords: w(`cake candy toffee fudge chocolate honey jam syrup custard pudding trifle
      brownie cookie doughnut muffin sorbet icecream marshmallow caramel meringue
      lollipop sherbet treacle marzipan cupcake gateau eclair`),
    rightWords: w(`bacon sausage cheese pickle gravy ham salami pepperoni crisps pretzel olive
      anchovy omelette burger stew curry chowder noodle pasta pizza kebab toast
      cracker hummus pasty quiche risotto mustard ketchup`),
  },
  {
    id: 'wet-dry', question: 'Wet or dry?', left: 'Wet', right: 'Dry',
    leftWords: w(`rain puddle river lake ocean swamp marsh bog fog dew drizzle flood waterfall
      fountain sponge towel shower bath pond stream waves splash tide mud swimmer
      monsoon rainforest lagoon geyser spray`),
    rightWords: w(`desert sand dust cactus bone toast cracker straw hay parchment biscuit
      chalk flour drought sawdust ash paper raisin prune jerky crisp cork wool
      cardboard tinder pebble brick powder oats`),
  },
  {
    id: 'sky-ground', question: 'Up high or down low?', left: 'Up high', right: 'Down low',
    leftWords: w(`cloud kite balloon eagle airplane rocket satellite moon star rainbow
      helicopter chimney rooftop treetop skyscraper summit peak steeple attic mast hawk
      swallow comet blimp tower spire parachute`),
    rightWords: w(`cellar basement tunnel mine cave burrow root worm mole pothole ditch trench
      carpet doormat floor puddle pebble gravel seabed crypt sewer well tuber stump
      footprint shoe valley canyon`),
  },
  {
    id: 'old-new', question: 'Ancient or modern?', left: 'Ancient', right: 'Modern',
    leftWords: w(`pyramid dinosaur fossil caveman mammoth castle knight scroll chariot toga
      pharaoh sphinx mummy parchment quill sundial abacus catapult gladiator viking
      druid relic ruin tomb amphora papyrus longship`),
    rightWords: w(`laptop smartphone internet robot drone email podcast website selfie
      satellite microwave tablet software algorithm hashtag emoji app blog electric
      hybrid download upload cyber gadget`),
  },
  {
    id: 'soft-hard', question: 'Soft or hard?', left: 'Soft', right: 'Hard',
    leftWords: w(`pillow feather cushion wool cotton velvet fur fleece marshmallow jelly sponge
      moss cloud silk blanket duvet kitten puppy dough butter custard mattress slipper
      towel rug scarf peach bubble foam`),
    rightWords: w(`rock stone brick diamond steel iron granite marble concrete anvil skull
      tooth bone shell nut helmet hammer boulder pebble tile glass walnut crowbar
      cobble slab bullet ingot flint quartz`),
  },
];
