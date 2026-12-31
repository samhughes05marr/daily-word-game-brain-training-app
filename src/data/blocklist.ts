/**
 * Supplementary safety lists (the main profanity list is LDNOOBW, applied at build time).
 *
 * HARD_SUBSTRINGS: no word containing these is ever in the dictionary at all. We would rather
 *   lose an innocent word like "niggle" than ever show or accept a slur.
 * FAKE_SUBSTRINGS: aggressive list for *non-words* the player reads (Bluff fakes, Tangle weaves).
 *   Real words are never filtered by these (that would kill "diet", "shell", "document").
 * SENSITIVE: real, non-profane words that are still not appropriate as playful morning puzzle
 *   content. Accepted as player input, never shown as puzzle content.
 */
export const HARD_SUBSTRINGS = [
  'fuck', 'shit', 'cunt', 'nigg', 'nigr', 'fagg', 'slut', 'twat', 'wank', 'jizz', 'dildo',
  'whore', 'bitch', 'rapist', 'porn',
];

export const FAKE_SUBSTRINGS = [
  'fuck', 'shit', 'cunt', 'nigg', 'nigr', 'fagg', 'slut', 'twat', 'wank', 'jizz', 'dildo',
  'whore', 'bitch', 'bollock', 'rapist', 'porn', 'penis', 'vagin', 'anus', 'anal', 'cock',
  'dick', 'pussy', 'tits', 'titty', 'boob', 'spunk', 'cum', 'semen', 'sperm', 'puss', 'piss',
  'arse', 'butt', 'crap', 'turd', 'fag', 'kike', 'spic', 'chink', 'gook', 'coon', 'jap',
  'paki', 'wop', 'dago', 'kyke', 'homo', 'tranny', 'retard', 'nazi', 'hitler', 'sex', 'rape',
  'nude', 'naked', 'orgasm', 'orgy', 'erotic', 'horny', 'kill', 'dead', 'die', 'gay', 'lesb',
  'negro', 'slave', 'jihad', 'isis', 'bomb', 'gun', 'god', 'jesus', 'allah', 'pedo', 'molest',
  'incest', 'bugger', 'bum', 'poo', 'pee', 'fart', 'hell', 'damn', 'hoe', 'skank', 'tard',
  'pimp', 'concub', 'lynch', 'stab', 'wench', 'harlot', 'smut', 'lewd', 'perv', 'kink',
];

export const SENSITIVE = [
  'abortion', 'abuse', 'abused', 'abuser', 'addict', 'alcoholic', 'assault', 'bastard',
  'behead', 'bigot', 'bloodbath', 'bondage', 'brothel', 'cadaver', 'cancer', 'carnage',
  'casualty', 'concubine', 'corpse', 'crucify', 'cyanide', 'decapitate', 'disembowel',
  'drunk', 'drunkard', 'dwarf', 'eunuch', 'euthanasia', 'execute', 'execution', 'fascist',
  'fetish', 'genocide', 'gestapo', 'harlot', 'heroin', 'holocaust', 'hooker', 'idiot',
  'imbecile', 'infanticide', 'junkie', 'kidnap', 'lunatic', 'lynch', 'madam', 'massacre',
  'midget', 'mistress', 'moron', 'murder', 'murderer', 'noose', 'opium', 'overdose',
  'pimp', 'poison', 'prostitute', 'psycho', 'savage', 'seduce', 'servant', 'slaughter',
  'slavery', 'stab', 'strangle', 'stripper', 'suicide', 'swastika', 'terror', 'terrorist',
  'torture', 'wench', 'widow', 'gallows', 'grave', 'coffin', 'tumor', 'tumour', 'disease',
  'virus', 'plague', 'leper', 'cripple', 'spastic', 'lame', 'dumb', 'insane', 'mental',
  'manic', 'freak', 'ugly', 'fat', 'obese', 'skinny', 'stupid', 'loser', 'hussy', 'tramp',
  'trollop', 'floozy', 'gypsy', 'gyp', 'eskimo', 'oriental', 'mongol', 'savage', 'tribe',
  'redskin', 'squaw', 'coolie', 'papist', 'heathen', 'infidel', 'pagan', 'vixen', 'bimbo',
  'booze', 'vodka', 'whisky', 'whiskey', 'cocaine', 'marijuana', 'cannabis', 'gamble',
  'casino', 'weapon', 'rifle', 'pistol', 'grenade', 'missile', 'warfare', 'war', 'bullet',
  'knife', 'sword', 'dagger', 'blood', 'gore', 'wound', 'injury', 'die', 'death', 'dying',
  'kill', 'killer', 'killing', 'shoot', 'hang', 'hanged', 'bury', 'burial', 'funeral',
  'deceased', 'mortuary', 'morgue', 'suicidal', 'divorce', 'orphan', 'prison', 'jail',
  'crime', 'criminal', 'thief', 'steal', 'robber', 'smuggle', 'drug', 'drugs', 'pill',
  'bra', 'bikini', 'panties', 'lingerie', 'thong', 'kinky', 'sexy', 'lust', 'lewd', 'nipple',
  'breast', 'buttock', 'groin', 'crotch', 'scrotum', 'testicle', 'womb', 'urine', 'feces',
  'faeces', 'vomit', 'diarrhea', 'diarrhoea', 'enema', 'laxative', 'snot', 'pus', 'sewage',
  'fornicate', 'fornication', 'fornicator', 'debauch', 'debauchery', 'masochist', 'masochism',
  'sadist', 'sadism', 'menarche', 'menstruate', 'menstruation', 'menstrual', 'naturist', 'nudist',
  'paraplegia', 'paraplegic', 'quadriplegic', 'thuggee', 'excrete', 'excretion', 'adultery',
  'adulterer', 'adulteress', 'concubinage', 'harem', 'eunuchs', 'castrate', 'gelding', 'impotent',
  'impotence', 'syphilis', 'gonorrhea', 'herpes', 'lice', 'louse', 'leprosy', 'mobster', 'gangster',
  'assassin', 'arsenic', 'strychnine', 'manslaughter', 'homicide', 'patricide', 'matricide',
  'regicide', 'fratricide', 'cannibal', 'cannibalism', 'flagellate', 'flagellation', 'scourge',
  'inbred', 'inbreeding', 'sodomy', 'lecher', 'lechery', 'lecherous', 'libido', 'libidinous',
  'voluptuous', 'seductress', 'temptress', 'courtesan', 'paramour', 'amour', 'carnal', 'coitus',
  'puberty', 'pubescent', 'urinal', 'urinate', 'defecate', 'flatulence', 'flatulent', 'belch', 'napalm', 'napalmed', 'firebomb', 'landmine', 'shrapnel',
];

/** Inflectional endings used when expanding block lists. */
export const INFLECTIONS = ['', 's', 'es', 'ed', 'd', 'ing', 'er', 'ers', 'y', 'ier', 'iest', 'ies', 'ish', 'ly'];
