/**
 * Hand-curated categories (original content, MIT).
 * `members` are fair answers; `extra` are real but obscure members that are never used as answers
 * yet still count when a solver checks for ambiguity (e.g. "erne" hiding in a Stowaways host).
 * Every word is validated against the lexicon at runtime/test time; unknown words are dropped.
 */
export interface Category {
  id: string;
  /** plural label used in UI copy: "Two ___" / "Each word hides one of these: ___" */
  label: string;
  singular: string;
  members: string[];
  extra?: string[];
  /** usable by Tangle (needs 4-8 letter members) */
  tangle?: boolean;
  /** usable by Stowaways (needs short members that hide inside other words) */
  stowaway?: boolean;
}

const w = (s: string) => s.trim().split(/\s+/);

export const CATEGORIES: Category[] = [
  {
    id: 'animals', label: 'animals', singular: 'animal', tangle: true, stowaway: true,
    members: w(`cat dog cow pig rat bat ant bee eel emu elk yak ape owl hen fox ram ewe doe
      bear lion wolf deer goat seal mole frog toad crab duck swan hare mule lamb mouse horse
      sheep tiger zebra camel llama otter panda moose bison koala lemur hippo rhino sloth skunk
      snake whale shark eagle raven robin heron stork crane goose hyena gecko gerbil ferret badger
      beaver monkey donkey rabbit turtle parrot pigeon salmon lizard weasel walrus jaguar cougar
      puffin falcon toucan ostrich giraffe gorilla leopard cheetah buffalo penguin hamster dolphin
      lobster octopus pelican peacock panther raccoon chicken antelope elephant flamingo kangaroo
      squirrel tortoise hedgehog spider beetle moth wasp flea snail worm newt mink lynx puma
      crow dove hawk wren gull lark mite carp bass pike tuna stag boar bull colt foal mare calf
      fawn hog toad orca ibis kiwi vole tern slug gnat lamb seal yak`),
    extra: w(`gnu asp auk kea boa roe sow tom jay cod cub pup kid hart hind buck erne owlet
      teal coot rook kite ape tit nit dace ling orc emu dodo dingo hound`),
  },
  {
    id: 'body', label: 'body parts', singular: 'body part', tangle: true, stowaway: true,
    members: w(`arm leg ear eye lip hip toe rib jaw gum shin chin knee hand foot nose neck back
      head heel palm nail hair skin lung liver heart brain thumb wrist ankle elbow cheek tooth
      throat finger spine thigh skull tongue muscle shoulder kidney stomach forehead eyebrow
      eyelid knuckle`),
    extra: w(`lap sole calf brow lobe iris lid gut cell bone vein pore lash`),
  },
  {
    id: 'shades', label: 'colours', singular: 'colour', tangle: true, stowaway: true,
    members: w(`red tan blue pink gold rose lime teal jade navy ruby plum rust cyan amber ivory
      lilac mauve olive peach coral cream black white green brown beige khaki ochre sepia
      silver orange purple maroon violet indigo crimson scarlet magenta turquoise lavender
      emerald bronze copper charcoal mustard`),
    extra: w(`dun ecru puce fawn buff grey gray sand wine aqua`),
  },
  {
    id: 'numbers', label: 'numbers', singular: 'number',
    members: w(`one two six ten four five nine three seven eight eleven twelve twenty forty fifty
      sixty dozen`),
    extra: w(`zero nil`),
  },
  {
    id: 'food', label: 'foods', singular: 'food', stowaway: true,
    members: w(`pea bun egg ham jam pie fig nut oat rice corn bean pear plum date lime kale leek
      beet yam bread toast cake tart soup stew pasta pizza bacon apple peach grape lemon melon
      mango olive onion bagel crumb honey toffee cheese butter pickle`),
    extra: w(`rye bran roe tea gin ale rum`),
  },
  {
    id: 'fruit', label: 'fruits', singular: 'fruit', tangle: true,
    members: w(`apple banana pear orange grape peach cherry lemon plum melon kiwi mango berry
      lime date fig guava papaya apricot coconut avocado raisin quince cranberry blueberry
      strawberry raspberry pineapple tangerine nectarine grapefruit lychee`),
  },
  {
    id: 'veg', label: 'vegetables', singular: 'vegetable', tangle: true,
    members: w(`carrot potato onion garlic pepper celery spinach cabbage lettuce radish turnip
      parsnip pumpkin squash tomato bean pea leek kale beet corn broccoli zucchini cucumber
      sprout artichoke asparagus shallot okra chard`),
  },
  {
    id: 'instruments', label: 'instruments', singular: 'instrument', tangle: true,
    members: w(`piano guitar violin flute drum cello banjo harp trumpet tuba organ oboe harmonica
      clarinet bugle ukulele accordion saxophone trombone xylophone cymbal viola bagpipe lute
      fiddle piccolo bassoon kazoo triangle tambourine mandolin`),
  },
  {
    id: 'jobs', label: 'jobs', singular: 'job', tangle: true,
    members: w(`baker pilot nurse judge chef farmer doctor artist author singer dancer tailor
      plumber barber lawyer teacher waiter cashier dentist surgeon painter sailor banker actor
      editor poet coach clerk miner architect engineer chemist florist mechanic captain
      pharmacist potter weaver builder carpenter gardener librarian scientist reporter
      astronaut firefighter vet`),
  },
  {
    id: 'sports', label: 'sports', singular: 'sport', tangle: true,
    members: w(`golf tennis rugby hockey soccer cricket rowing skiing polo chess darts judo karate
      archery cycling diving surfing sailing fencing bowling curling squash lacrosse softball
      baseball football swimming netball snooker badminton handball volleyball`),
  },
  {
    id: 'clothes', label: 'clothes', singular: 'item of clothing', tangle: true,
    members: w(`shirt skirt dress scarf glove jacket coat sock shoe boot hat cap vest robe gown
      belt apron cloak blouse sweater jeans shorts sandal slipper mitten beanie poncho kimono
      tuxedo tunic cardigan overalls pajamas trousers bonnet`),
  },
  {
    id: 'weather', label: 'kinds of weather', singular: 'kind of weather', tangle: true,
    members: w(`rain snow hail fog mist sleet storm wind frost cloud sunny thunder drizzle breeze
      gale tornado blizzard monsoon cyclone hurricane typhoon rainbow lightning heatwave
      downpour shower`),
  },
  {
    id: 'kitchen', label: 'kitchen things', singular: 'kitchen thing', tangle: true, stowaway: true,
    members: w(`spoon fork plate bowl whisk ladle kettle toaster oven stove fridge sink pan pot
      grater sieve peeler blender mixer tongs spatula teapot mug cup jug tray napkin colander
      saucepan skillet teaspoon`),
    extra: w(`wok lid urn vat jar can tin hob grill mixer`),
  },
  {
    id: 'furniture', label: 'pieces of furniture', singular: 'piece of furniture', tangle: true,
    members: w(`chair table sofa couch desk bed stool bench shelf dresser cabinet wardrobe
      armchair bookcase ottoman futon cupboard mirror lamp hammock cradle crib`),
  },
  {
    id: 'trees', label: 'trees', singular: 'tree', tangle: true,
    members: w(`oak ash elm pine fir yew birch maple willow cedar palm beech alder aspen poplar
      spruce larch hazel holly cherry walnut sycamore redwood cypress magnolia chestnut`),
    extra: w(`bay box lime teak`),
  },
  {
    id: 'flowers', label: 'flowers', singular: 'flower', tangle: true,
    members: w(`rose lily tulip daisy iris poppy orchid violet lilac pansy lotus peony aster
      dahlia crocus lavender daffodil sunflower marigold jasmine begonia petunia carnation
      bluebell buttercup primrose snowdrop hyacinth`),
  },
  {
    id: 'birds', label: 'birds', singular: 'bird', tangle: true, stowaway: true,
    members: w(`owl hen crow dove duck swan hawk eagle robin finch heron stork crane goose raven
      wren gull parrot pigeon falcon toucan ostrich penguin pelican peacock flamingo sparrow
      magpie puffin canary vulture turkey kiwi emu cuckoo osprey`),
    extra: w(`tit jay auk kea rook kite teal coot erne ibis tern lark rhea skua loon dodo ruff smew
      owlet chick drake`),
  },
  {
    id: 'sea', label: 'sea creatures', singular: 'sea creature', tangle: true,
    members: w(`cod eel tuna carp pike bass trout salmon shark whale squid crab clam oyster mussel
      shrimp lobster octopus dolphin seal walrus starfish jellyfish sardine herring mackerel
      anchovy halibut flounder minnow piranha stingray seahorse urchin coral plankton`),
  },
  {
    id: 'metals', label: 'metals and gems', singular: 'metal or gem', tangle: true,
    members: w(`gold iron zinc tin lead copper silver nickel bronze brass steel ruby opal jade
      pearl topaz amber onyx emerald diamond garnet sapphire quartz platinum cobalt titanium
      mercury crystal`),
  },
  {
    id: 'vehicles', label: 'vehicles', singular: 'vehicle', tangle: true, stowaway: true,
    members: w(`car bus van cab taxi tram truck train plane ship boat yacht canoe kayak ferry
      scooter bicycle tractor rocket jet sled wagon subway glider airship helicopter
      motorbike limousine ambulance caravan trolley`),
    extra: w(`ute bike cart raft barge punt sub ark tug liner coach lorry moped jeep skiff tank
      cycle`),
  },
  {
    id: 'sweets', label: 'desserts', singular: 'dessert', tangle: true,
    members: w(`cake pie tart flan fudge candy cookie muffin brownie pudding custard sorbet
      mousse trifle toffee waffle pancake cupcake gelato sundae caramel macaron meringue
      cheesecake crumble doughnut biscuit strudel`),
  },
  {
    id: 'tools', label: 'tools', singular: 'tool', tangle: true,
    members: w(`hammer saw drill wrench pliers chisel ladder shovel rake mallet screwdriver
      trowel level clamp file tape broom mop bucket spade pickaxe crowbar sander stapler`),
  },
  {
    id: 'shapes', label: 'shapes', singular: 'shape', tangle: true,
    members: w(`circle square oval cube cone sphere star heart diamond triangle pyramid cylinder
      hexagon octagon pentagon rectangle prism crescent spiral arrow`),
  },
  {
    id: 'herbs', label: 'herbs and spices', singular: 'herb or spice', tangle: true,
    members: w(`mint basil sage dill thyme chive parsley oregano rosemary ginger garlic pepper
      nutmeg cumin clove cinnamon paprika saffron vanilla mustard fennel curry coriander
      cardamom turmeric tarragon`),
  },
  {
    id: 'feelings', label: 'feelings', singular: 'feeling', tangle: true,
    members: w(`joy fear anger hope pride shame envy bliss dread glee awe guilt calm worry panic
      delight sorrow relief regret boredom wonder smug happy sad glad cheer`),
  },
];
