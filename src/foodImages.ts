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

export const CATEGORY_ITEMS = [
  { label: 'South Indian', cuisine: 'South Indian', image: '/images/dosa.jpg' },
  { label: 'Biryani', cuisine: 'Biryani', image: '/images/biryani.jpg' },
  { label: 'North Indian', cuisine: 'North Indian', image: '/images/paneer.jpg' },
  { label: 'Chinese', cuisine: 'Chinese', image: '/images/noodles.jpg' },
  { label: 'Street Food', cuisine: 'Street Food', image: '/images/chaat.jpg' },
  { label: 'Healthy', cuisine: 'Healthy', image: '/images/healthy.jpg' },
  { label: 'Desserts', cuisine: 'Desserts', image: '/images/dessert.jpg' },
  { label: 'Seafood', cuisine: 'Seafood', image: '/images/biryani.jpg' },
];
