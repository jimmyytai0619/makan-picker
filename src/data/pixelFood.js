// The app's own food drawings, 16 x 16 squares, in the style of the bowl mascot.
// One letter = one coloured square, '.' = empty. A row of 8 is the left half:
// the right half is its mirror image.

export const FOOD_COLORS = {
  k: '#4b3350', // outline (plum)
  w: '#ffffff',
  r: '#e2483d',
  p: '#e8487f',
  o: '#f2a541',
  a: '#ff8a65', // salmon
  y: '#ffd95e',
  g: '#9b6fd0',
  d: '#7448a8',
  b: '#8a4b2d',
  n: '#5a2f1f',
  t: '#f0c98c',
  s: '#5db4f5',
  l: '#b79cf0',
}

export const FOOD_ART = {
  rice: ['................', '................', '.....kkkkkk.....', '....kwwwwwwk....', '...kwwwwwwwwk...', '..kwwwwwwwwook..', '..kwwwwwwwoook..', '.kwwgwwwwoorook.', '.kgggwwwoorrook.', 'kkkkkkkkkkkkkkkk', 'kppppppppppppppk', '.kpwppwppwppwpk.', '.kppppppppppppk.', '..kppppppppppk..', '...kkkkkkkkkk...', '................'],
  noodles: ['..........kk.kk.', '.........kk.kk..', '........kk.kk...', '...kkkkkkkkkkk..', '..kyyyyyyyyyyyk.', '.kywwyyryyggyyyk', '.kywowyyyyygyyyk', '.kyyyyyyryyyyyyk', 'kkkkkkkkkkkkkkkk', 'krrrrrrrrrrrrrrk', 'krywryywryywryrk', '.krrrrrrrrrrrrk.', '.krrrrrrrrrrrrk.', '..krrrrrrrrrrk..', '...kkkkkkkkkk...', '................'],
  satay: ['................', '..kk...kk...kk..', '.kbbk.kbbk.kbbk.', '.kobk.kobk.kobk.', '..kk...kk...kk..', '.kbbk.kbbk.kbbk.', '.kobk.kobk.kobk.', '..kk...kk...kk..', '.kbbk.kbbk.kbbk.', '.kobk.kobk.kobk.', '..kk...kk...kk..', '..tk...tk...tk..', '..tk...tk...tk..', '..tk...tk...tk..', '..tk...tk...tk..', '................'],
  burger: ['........', '....kkkk', '...koooo', '..koowoo', '.koooooo', '.kkkkkkk', 'kggggggg', '.kyygyyy', '.kbbbbbb', '.kbbbbbb', '.krrrrrr', '.kkkkkkk', '.koooooo', '..kooooo', '...kkkkk', '........'],
  pizza: ['........', '....kkkk', '..kktttt', '.kttottt', '.kkkkkkk', '.kyyyyyy', '..kyrryy', '..kyrryg', '...kyyyy', '...kygyy', '....kyyr', '....kyyr', '.....kyy', '.....kyy', '......ky', '.......k'],
  sushi: ['........', '........', '........', '....kkkk', '..kkaakk', '.kaaaakk', '.kawaakk', 'kaaawakk', 'kaaawakk', 'kkkkkkkk', 'kwwwwwkk', 'kwwwwwkk', '.kwwwwkk', '..kkkkkk', '........', '........'],
  dimsum: ['........', '........', '....kkk.', '...kwwwk', '..kwwkww', '..kwkwww', '..kwwwww', 'kkkkkkkk', 'kttttttt', 'ktbttbtt', 'kkkkkkkk', 'kttttttt', 'ktbttbtt', 'kkkkkkkk', '........', '........'],
  roti: ['........', '........', '....kkkk', '..kktttt', '.kttoott', '.ktotttt', 'kttttooo', 'ktootttt', 'kttttoot', 'ktootttt', '.ktttooo', '.kttottt', '..kktttt', '....kkkk', '........', '........'],
  boba: ['.......k', '......kp', '......kp', '..kkkkkk', '..kwwwww', '..kkkkkk', '...ktttt', '...ktttt', '...ktktt', '...ktktt', '...kpttk', '...ktttt', '...kkttk', '....ktkt', '....kkkk', '........'],
  kopi: ['................', '...b..b..b......', '....b..b..b.....', '...b..b..b......', '................', '.kkkkkkkkkkkk...', '.knnnnnnnnnnkkk.', '.kwwwwwwwwwwk.k.', '.kwggwwwwggwk.k.', '.kwgdgwwgdgwkkk.', '.kwwgwwwwgwwk...', '..kwwwwwwwwk....', '...kkkkkkkk.....', 'kkkkkkkkkkkkkk..', '.kwwwwwwwwwwk...', '..kkkkkkkkkk....'],
  iceCream: ['.....kkk', '....kppp', '...kpwpp', '...kpppp', '..kppppp', '..kppppp', '..kppkpp', '..kkkkkk', '...kottt', '...ktott', '....ktot', '....ktto', '.....kto', '.....ktt', '......kt', '.......k'],
  cake: ['.......d', '......kr', '.....krr', '.....krr', '..kkkkkk', '.kwwwwww', '.kwwwwww', '.kpwwpww', '.kpppppp', '.ktttttt', '.ktttttt', '.krrrrrr', '.ktttttt', '.kkkkkkk', 'kwwwwwww', 'kkkkkkkk'],
  chicken: ['................', '......kkkkkk....', '.....koooooook..', '....kooowoooook.', '....koowooooook.', '....koooooooobk.', '....koooooooobk.', '....kooooooobbk.', '.....koooobbbk..', '.....kkbbbbkk...', '....kwwkkkk.....', '...kwwk.........', '.kkwwk..........', '.kwwwk..........', '.kkwk...........', '...k............'],
  fish: ['................', '................', '................', '.....kkkkk......', '...kksssssk...kk', '..ksssssssskkssk', '.ksksssssssssssk', '.kssssswwwssssk.', '.kssssssssssssk.', '..kwwwwwwwkkkssk', '...kkwwwwk...kkk', '.....kkkk.......', '................', '................', '................', '................'],
  salad: ['........', '....kkk.', '...kgggk', '..kggdgg', '.krrgggg', '.krrggdg', '.kggdggg', 'kkkkkkkk', 'kwwwwwww', 'kwwswwsw', '.kwwwwww', '.kwwwwww', '..kwwwww', '...kkkkk', '........', '........'],
  bread: ['........', '........', '........', '....kkkk', '..kkoooo', '.kooooot', '.kootooo', 'koottooo', 'kootoooo', 'kooooooo', 'kooooooo', 'kttttttt', '.kkkkkkk', '........', '........', '........'],
  hotpot: ['....b..b', '.....b..', '....b..b', '........', '..kkkkkk', '.kooowwo', '.koggwwo', 'kkkkkkkk', 'krrrrrrr', 'kkrrrryy', '.krrrryy', '.krrrrrr', '..krrrrr', '...kkkkk', '...kk...', '........'],
  steak: ['................', '................', '...kkkkkkkkk....', '..kbbbbbbbbbkk..', '.kbrrrrrrrrbbbk.', '.kbrrwwrrrrrrbk.', '.kbrwwwwrrrrrbk.', '.kbrrwwrrrrrrbk.', '.kbrrrrrrrwrrbk.', '..kbrrrrrwrrrbk.', '...kbbrrrrrrbk..', '....kkbbbbbbk...', '......kkkkkk....', '................', '................', '................'],
  wrap: ['........', '........', '..kkkkkk', '.kgrggrr', '.kggbbgg', '.kwgbbgw', 'kkkkkkkk', 'kttttttt', 'kttottto', 'kttttttt', '.kttttot', '.ktotttt', '..kttttt', '...ktttt', '....kkkk', '........'],
  bingsu: ['.......kkk......', '......kpppk.....', '.....kkprpkk....', '....kwwkkkwwk...', '...kwwwwwwwwwk..', '..kwwowwwwbwwwk.', '..kwoowwwbbwwwk.', '.kwwwwwrwwwwoowk', '.kwbwwwwwwwwowwk', 'kkkkkkkkkkkkkkkk', 'kssssssssssssssk', '.kswsswsswsswsk.', '..kssssssssssk..', '...kkkkkkkkkk...', '.....kssssk.....', '....kkkkkkkk....'],
  cendol: ['........', '......kk', '.....kww', '....kwwr', '...kwwrr', '..kwwwwr', '..kgwgww', '.kwgwggw', 'kkkkkkkk', 'klllllll', '.kllwlll', '..klllll', '...kkkkk', '......kl', '....kkkk', '........'],
  heart: ['........', '........', '..kkk...', '.kpppk..', 'kpwppppk', 'kpwppppp', 'kppppppp', 'kppppppp', '.kpppppp', '..kppppp', '...kpppp', '....kppp', '.....kpp', '......kp', '.......k', '........'],
  // Only for the home screen toy; the lobster is its rare find.
  charKueyTeow: ['................', '................', '................', '................', '.....kkkkkk.....', '...kkttbttbkk...', '..ktaatttbwttk..', '.ktaattbbtttatk.', '.kbtttyyttbaatk.', 'kttbbtyyttttbttk', 'kbttttwttbbttttk', 'kkkkkkkkkkkkkkkk', '.kwwwwwwwwwwwwk.', '..kkkkkkkkkkkk..', '................', '................'],
  chickenRice: ['................', '................', '................', '................', '...kkkk.........', '..kyyyyk..kkkk..', '.kyywyyykkttook.', 'kyyyywyykoowoowk', 'kyywyyyykwwkwwkk', 'kyyyyyyykwwkwwrk', 'kyyywyyykwwkwrrk', 'kkkkkkkkkkkkkkkk', '.kwwwwwwwwwwwwk.', '..kkkkkkkkkkkk..', '................', '................'],
  lobster: ['........', '.kkk....', 'krrk.k..', 'krkrk.k.', 'krrrk..k', '.krrk.kk', '..krkkrr', '...krrrr', '...krwkr', '..kkrrrr', '.krkrrrr', '..kkraaa', '.krkrrrr', '..kkraaa', '...krrrr', '..kkkkkk'],
  // Not on cards: a steamed bun friend for the home page, and a sauce bottle for the table.
  pau: ['........', '........', '......kk', '....kkww', '...kwwkw', '..kwwwwk', '.kwwwwww', '.kwwwwww', 'kwwwkwww', 'kwwwkwww', 'kwppwwwk', 'kwwwwwww', '.kwwwwww', '..kkkkkk', '........', '........'],
  sauce: ['.......k', '......kg', '......kg', '.....kkk', '.....krr', '....krrr', '...krrrr', '...krrrr', '...kwwww', '...kwwrr', '...kwwrr', '...kwwww', '...krrrr', '...krrrr', '...kkkkk', '........'],
}

/** The full 16 squares of a row. */
export function fullRow(row) {
  return row.length === 8 ? row + [...row].reverse().join('') : row
}

/**
 * One SVG path per colour (instead of up to 256 squares), made once per drawing.
 *
 * @param {string} name  a key of FOOD_ART
 * @returns {Array<{ color: string, d: string }>}
 */
const cache = new Map()
export function foodPaths(name) {
  if (!cache.has(name)) {
    const paths = {}
    FOOD_ART[name].map(fullRow).forEach((row, y) => {
      for (const run of row.matchAll(/([a-z])\1*/g)) {
        paths[run[1]] = `${paths[run[1]] ?? ''}M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`
      }
    })
    cache.set(name, Object.entries(paths).map(([letter, d]) => ({ color: FOOD_COLORS[letter], d })))
  }
  return cache.get(name)
}
