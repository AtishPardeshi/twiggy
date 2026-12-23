/**
 * Maps cuisine & dish names to real local food photography generated in public/images/.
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
  if (name.includes('biryani') || name.includes('pulao') || name.includes('rice') || c.includes('biryani')) {
    return '/images/biryani.jpg';
  }
  return '/images/paneer.jpg';
}
