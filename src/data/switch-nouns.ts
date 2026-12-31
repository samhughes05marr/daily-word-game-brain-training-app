/**
 * Switcheroo meaning labels (original content, MIT).
 * Only items with an unarguable answer to BOTH questions are included:
 *   alive:  is it a living thing? (animals and growing plants yes; objects, food, materials no)
 *   big:    is it bigger than a shoebox? (borderline sizes such as cat, rabbit, chicken are excluded)
 * Format: word:A|N (alive / not) + B|S (big / small)
 */
const RAW = `
elephant:AB whale:AB horse:AB giraffe:AB tiger:AB bear:AB camel:AB shark:AB cow:AB gorilla:AB
moose:AB zebra:AB dolphin:AB lion:AB rhino:AB hippo:AB buffalo:AB kangaroo:AB ostrich:AB
crocodile:AB walrus:AB donkey:AB deer:AB wolf:AB panda:AB leopard:AB sheep:AB pig:AB goat:AB
redwood:AB willow:AB bison:AB llama:AB alligator:AB cheetah:AB reindeer:AB
ant:AS bee:AS mouse:AS frog:AS snail:AS ladybug:AS butterfly:AS beetle:AS spider:AS worm:AS
moth:AS hamster:AS sparrow:AS goldfish:AS cricket:AS mosquito:AS flea:AS caterpillar:AS
gecko:AS shrimp:AS tadpole:AS daisy:AS clover:AS moss:AS minnow:AS wasp:AS termite:AS
hummingbird:AS dandelion:AS tulip:AS seahorse:AS guppy:AS firefly:AS germ:AS gnat:AS
bumblebee:AS grasshopper:AS earthworm:AS hornet:AS snowdrop:AS buttercup:AS
piano:NB truck:NB house:NB fridge:NB bus:NB sofa:NB boat:NB castle:NB mountain:NB bridge:NB
tower:NB wardrobe:NB bed:NB ship:NB train:NB tractor:NB rocket:NB lighthouse:NB boulder:NB
iceberg:NB bathtub:NB door:NB table:NB car:NB airplane:NB elevator:NB volcano:NB canoe:NB
tent:NB ladder:NB couch:NB desk:NB oven:NB bookcase:NB helicopter:NB caravan:NB barn:NB
skyscraper:NB submarine:NB windmill:NB trampoline:NB
coin:NS key:NS pencil:NS button:NS ring:NS spoon:NS marble:NS pebble:NS stamp:NS eraser:NS
thimble:NS sock:NS earring:NS needle:NS teaspoon:NS crayon:NS lipstick:NS whistle:NS
domino:NS cork:NS raindrop:NS snowflake:NS teacup:NS fork:NS paperclip:NS thumbtack:NS
dice:NS envelope:NS walnut:NS toothbrush:NS
`;

export interface SwitchNoun {
  word: string;
  alive: boolean;
  big: boolean;
}

export const SWITCH_NOUNS: SwitchNoun[] = RAW.trim()
  .split(/\s+/)
  .map((tok) => {
    const [word, code] = tok.split(':');
    return { word, alive: code[0] === 'A', big: code[1] === 'B' };
  });
