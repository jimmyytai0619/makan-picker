// One look per kind of place: an emoji, a short label and a pastel gradient.
// Shared by the swipe card, the picks list and the result screen.
// (The `from-…` / `to-…` names are Tailwind colours defined in index.css.)

export const CATEGORY_STYLE = {
  cafe: { emoji: '☕', label: 'Cafe', bg: 'bg-candy-peach' },
  coffee_shop: { emoji: '☕', label: 'Coffee shop', bg: 'bg-candy-peach' },
  restaurant: { emoji: '🍛', label: 'Restaurant', bg: 'bg-candy-pink-soft' },
  fast_food: { emoji: '🍔', label: 'Fast food', bg: 'bg-candy-butter' },
  food_court: { emoji: '🍜', label: 'Food court', bg: 'bg-candy-mint' },
  ice_cream: { emoji: '🍦', label: 'Ice cream', bg: 'bg-candy-sky' },
  bakery: { emoji: '🥐', label: 'Bakery', bg: 'bg-candy-butter' },
  pastry: { emoji: '🍰', label: 'Cakes & pastry', bg: 'bg-candy-pink-soft' },
  beverages: { emoji: '🧋', label: 'Drinks', bg: 'bg-candy-lilac' },
  confectionery: { emoji: '🍬', label: 'Sweets', bg: 'bg-candy-pink-soft' },
  saved: { emoji: '💖', label: 'Saved cafe', bg: 'bg-candy-pink-soft' },
}

/** The style for a category, or the restaurant style if it's unknown. */
export function categoryStyle(category) {
  return CATEGORY_STYLE[category] ?? CATEGORY_STYLE.restaurant
}
