import { categoryStyle } from './categories'

// What to draw on the plate, from words in the place's name or cuisine.
// The first match wins, so the more exact dishes come first. It's only a
// picture: the label still says what kind of place the map lists.
const DISHES = [
  [/bubble ?tea|\bboba\b|\btealive\b|\bchatime\b|\bgong ?cha\b|\bmixue\b|奶茶/, '🧋', 'bg-candy-lilac'],
  [/dim ?sum|dumpling|\bpau\b|\bbao\b|点心|點心/, '🥟', 'bg-candy-butter'],
  [/\bsushi\b|\bsashimi\b|寿司|壽司/, '🍣', 'bg-candy-sky'],
  [/\bpizza\b|\bpizzeria\b/, '🍕', 'bg-candy-butter'],
  [/\bburgers?\b/, '🍔', 'bg-candy-butter'],
  [/\bsatay\b|\bsate\b|\blok ?lok\b/, '🍢', 'bg-candy-peach'],
  [/\bkebabs?\b|\bshawarma\b/, '🥙', 'bg-candy-mint'],
  [/\broti\b|\bcapati\b|\bchapati\b|\bnaan\b|\bthosai\b|\btosai\b/, '🫓', 'bg-candy-peach'],
  [/\bnasi\b|\bcurry\b|\bkari\b|banana leaf|\bbiryani\b|\bbriyani\b/, '🍛', 'bg-candy-mint'],
  [/\blaksa\b|\bmee\b|\bramen\b|\bnoodles?\b|\budon\b|\bpho\b|\bkway teow\b|\bkuey teow\b|面(?!包)|麵(?!包)/, '🍜', 'bg-candy-pink-soft'],
  [/\bsteak(house)?\b|\bgrill\b|\bbbq\b|\bbarbecue\b/, '🥩', 'bg-candy-peach'],
  [/\bseafood\b|\bikan\b|\bfish\b|海鲜|海鮮/, '🦐', 'bg-candy-sky'],
  [/\bayam\b|\bchicken\b|\bkfc\b|鸡|雞/, '🍗', 'bg-candy-butter'],
  [/\btacos?\b|\bmexican\b/, '🌮', 'bg-candy-butter'],
  [/\bpasta\b|\bitalian\b|\bspaghetti\b/, '🍝', 'bg-candy-mint'],
  [/\bvegetarian\b|\bvegan\b|\bsalad\b|素食/, '🥗', 'bg-candy-mint'],
  [/\bcendol\b|\bais kacang\b|\bdesserts?\b|甜品/, '🍧', 'bg-candy-sky'],
  [/\bice ?cream\b|\bgelato\b/, '🍦', 'bg-candy-sky'],
  [/\bcakes?\b/, '🍰', 'bg-candy-pink-soft'],
  [/\bkopi\b|\bkopitiam\b|\bcoffee\b|咖啡/, '☕', 'bg-candy-peach'],
  [/\bjapanese\b/, '🍱', 'bg-candy-sky'],
  [/\bkorean\b|\bthai\b|\bsteamboat\b|\bhot ?pot\b|火锅|火鍋/, '🍲', 'bg-candy-peach'],
  [/\bindian\b|\bmalay(sian)?\b|\bindonesian\b/, '🍛', 'bg-candy-mint'],
  [/\bchinese\b/, '🥢', 'bg-candy-butter'],
]

// Only these are broad enough to need a closer look. A bakery is a bakery.
const BROAD = new Set(['restaurant', 'fast_food', 'food_court', 'cafe'])

function findDish(text) {
  const words = text?.toLowerCase().replaceAll('_', ' ')
  return words ? DISHES.find(([pattern]) => pattern.test(words)) : undefined
}

/**
 * The picture, colour and label for a place. The name says more than the
 * cuisine ("Satay Kajang", cuisine "malaysian"), so it is checked first.
 *
 * @param {{ name: string, category?: string, cuisine?: string | null }} place
 * @returns {{ emoji: string, bg: string, label: string }}
 */
export function placeLook({ name, category, cuisine }) {
  const style = categoryStyle(category)
  if (!BROAD.has(category)) return style
  const dish = findDish(name) ?? findDish(cuisine)
  return dish ? { ...style, emoji: dish[1], bg: dish[2] } : style
}
