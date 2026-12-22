// One look per kind of place: a drawing (see pixelFood.js), a short label and a pastel colour.
// Shared by the swipe card, the picks list and the result screen.
// (The `bg-…` names are Tailwind colours defined in index.css.)

export const CATEGORY_STYLE = {
  cafe: { food: 'kopi', label: 'Cafe', bg: 'bg-candy-peach' },
  coffee_shop: { food: 'kopi', label: 'Coffee shop', bg: 'bg-candy-peach' },
  restaurant: { food: 'rice', label: 'Restaurant', bg: 'bg-candy-pink-soft' },
  fast_food: { food: 'burger', label: 'Fast food', bg: 'bg-candy-butter' },
  food_court: { food: 'noodles', label: 'Food court', bg: 'bg-candy-orchid' },
  ice_cream: { food: 'iceCream', label: 'Ice cream', bg: 'bg-candy-sky' },
  bakery: { food: 'bread', label: 'Bakery', bg: 'bg-candy-butter' },
  pastry: { food: 'cake', label: 'Cakes & pastry', bg: 'bg-candy-pink-soft' },
  beverages: { food: 'boba', label: 'Drinks', bg: 'bg-candy-lilac' },
  confectionery: { food: 'cake', label: 'Sweets', bg: 'bg-candy-pink-soft' },
  saved: { food: 'heart', label: 'Saved cafe', bg: 'bg-candy-pink-soft' },
}

/** The style for a category, or the restaurant style if it's unknown. */
export function categoryStyle(category) {
  return CATEGORY_STYLE[category] ?? CATEGORY_STYLE.restaurant
}
