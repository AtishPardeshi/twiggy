/**
 * Maps all 8 dataset cuisines and dish names to local editorial food photography.
 */
export function getFoodImage(cuisine?: string, dishName?: string): string {
  const name = (dishName ?? '').toLowerCase();
  const c = (cuisine ?? '').toLowerCase();

  if (
    name.includes('dosa') ||
    name.includes('idli') ||
    name.includes('uttapam') ||
    name.includes('vada') ||
    name.includes('sambar') ||
    c.includes('south indian')
  ) {
    return '/images/dosa.jpg';
  }
  if (
    name.includes('noodle') ||
    name.includes('hakka') ||
    name.includes('manchurian') ||
    name.includes('fried rice') ||
    name.includes('momo') ||
    c.includes('chinese')
  ) {
    return '/images/noodles.jpg';
  }
  if (
    name.includes('chaat') ||
    name.includes('pani puri') ||
    name.includes('sev puri') ||
    name.includes('samosa') ||
    name.includes('pav bhaji') ||
    name.includes('bhel') ||
    c.includes('street food')
  ) {
    return '/images/chaat.jpg';
  }
  if (
    name.includes('salad') ||
    name.includes('bowl') ||
    name.includes('khichdi') ||
    name.includes('wrap') ||
    name.includes('quinoa') ||
    c.includes('healthy')
  ) {
    return '/images/healthy.jpg';
  }
  if (
    name.includes('gulab') ||
    name.includes('kheer') ||
    name.includes('halwa') ||
    name.includes('cake') ||
    name.includes('brownie') ||
    name.includes('ice cream') ||
    name.includes('sweet') ||
    c.includes('dessert')
  ) {
    return '/images/dessert.jpg';
  }
  if (
    name.includes('biryani') ||
    name.includes('pulao') ||
    name.includes('rice') ||
    c.includes('biryani')
  ) {
    return '/images/biryani.jpg';
  }
  return '/images/paneer.jpg';
}

/** Seven photographs, seven cuisines. Seafood has no photograph, so it is offered as text rather than borrowing the wrong one. */
export const CATEGORY_ITEMS = [
  { label: 'South Indian', cuisine: 'South Indian', image: '/images/sm/dosa.jpg' },
  { label: 'North Indian', cuisine: 'North Indian', image: '/images/sm/paneer.jpg' },
  { label: 'Biryani', cuisine: 'Biryani', image: '/images/sm/biryani.jpg' },
  { label: 'Chinese', cuisine: 'Chinese', image: '/images/sm/noodles.jpg' },
  { label: 'Street Food', cuisine: 'Street Food', image: '/images/sm/chaat.jpg' },
  { label: 'Healthy', cuisine: 'Healthy', image: '/images/sm/healthy.jpg' },
  { label: 'Desserts', cuisine: 'Desserts', image: '/images/sm/dessert.jpg' },
];

/** Header photograph for a restaurant, or null when we have none that is honest for its cuisine. */
export function getCuisinePhoto(cuisine: string): string | null {
  const hit = CATEGORY_ITEMS.find((c) => c.cuisine === cuisine);
  return hit ? hit.image.replace('/sm/', '/') : null;
}
