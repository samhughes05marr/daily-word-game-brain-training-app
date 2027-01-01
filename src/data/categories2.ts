/**
 * Categories added in the 2027 edition (original content, MIT). Kept apart from CATEGORIES so
 * the frozen 2026 generators, and every event that reads CATEGORIES, are untouched.
 * Words the lexicon does not know, or rates as unfair, are dropped at runtime.
 */
import type { Category } from './categories';

const w = (s: string) => s.trim().split(/\s+/);

export const CATEGORIES2: Category[] = [
  {
    id: 'drinks', label: 'drinks', singular: 'drink', tangle: true,
    members: w(`tea coffee cocoa juice milk water soda cider wine beer lager stout punch lemonade
      smoothie shake latte mocha espresso sherry brandy whisky gin rum vodka tonic cordial squash`),
  },
  {
    id: 'insects', label: 'insects', singular: 'insect', tangle: true,
    members: w(`ant bee wasp moth gnat flea beetle cricket hornet locust mantis termite weevil
      aphid midge firefly ladybird cicada earwig mayfly mosquito dragonfly butterfly`),
  },
  {
    id: 'gems', label: 'gems and stones', singular: 'gem', tangle: true,
    members: w(`ruby opal pearl jade onyx agate topaz garnet amber coral diamond emerald sapphire
      quartz amethyst jasper crystal granite marble slate flint`),
  },
  {
    id: 'fabrics', label: 'fabrics', singular: 'fabric', tangle: true,
    members: w(`silk wool cotton linen denim satin velvet tweed suede lace nylon felt fleece canvas
      muslin chiffon flannel corduroy leather cashmere jersey calico gingham`),
  },
  {
    id: 'dances', label: 'dances', singular: 'dance', tangle: true,
    members: w(`waltz tango salsa polka samba rumba ballet disco jive reel jig minuet conga foxtrot
      quickstep mambo twist bolero flamenco hula limbo`),
  },
  {
    id: 'buildings', label: 'buildings', singular: 'building', tangle: true,
    members: w(`house castle palace temple church chapel tower cabin hut barn shed garage cottage
      mansion manor villa bungalow abbey museum library theatre hotel hospital school prison
      factory warehouse stadium lighthouse windmill igloo pagoda`),
  },
  {
    id: 'games', label: 'games', singular: 'game', tangle: true,
    members: w(`chess poker bridge rummy snap bingo darts pool snooker tennis golf rugby hockey
      cricket croquet bowls skittles marbles dominoes draughts charades tag hopscotch`),
  },
  {
    id: 'spices', label: 'spices', singular: 'spice', tangle: true,
    members: w(`pepper ginger nutmeg clove cumin paprika saffron cinnamon turmeric mustard chilli
      vanilla cardamom fennel anise mace`),
  },
  {
    id: 'rooms', label: 'rooms', singular: 'room', tangle: true,
    members: w(`kitchen bedroom bathroom attic cellar lounge hall study office pantry larder
      library nursery parlour porch landing loft basement garage conservatory`),
  },
  {
    id: 'planets', label: 'things in the sky', singular: 'thing in the sky', tangle: true,
    members: w(`sun moon star comet planet meteor cloud rainbow galaxy nebula aurora eclipse
      asteroid satellite rocket kite balloon`),
  },
  {
    id: 'cheeses', label: 'dairy and bakery', singular: 'dairy or bakery item', tangle: true,
    members: w(`bread bagel muffin scone crumpet croissant brioche pretzel waffle pancake biscuit
      cracker butter cheese cream yogurt custard`),
  },
  {
    id: 'seaside', label: 'seaside things', singular: 'seaside thing', tangle: true,
    members: w(`beach sand shell wave tide pier rock pool crab gull bucket spade deckchair
      lifeguard harbour cliff dune pebble seaweed surf sandcastle`),
  },
];
