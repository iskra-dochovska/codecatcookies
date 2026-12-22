import type { Lang } from './LanguageContext'

type Dict = Record<string, { en: string; mk: string }>

export function t(dict: Dict, key: string, lang: Lang): string {
  return dict[key]?.[lang] ?? key
}

export const scaleLabels: Dict = {
  Sweetness: { en: 'Sweetness', mk: 'Слаткост' },
  Chewiness: { en: 'Chewiness', mk: 'Мекост' },
  Thickness: { en: 'Thickness', mk: 'Дебелина' },
}

export const nutritionLabels: Dict = {
  Calories: { en: 'Calories', mk: 'Калории' },
  'Total fat': { en: 'Total fat', mk: 'Вкупни масти' },
  'Saturated fat': { en: 'Saturated fat', mk: 'Заситени масти' },
  Carbohydrates: { en: 'Carbohydrates', mk: 'Јаглехидрати' },
  Sugars: { en: 'Sugars', mk: 'Шеќери' },
  Fiber: { en: 'Fiber', mk: 'Влакна' },
  Protein: { en: 'Protein', mk: 'Протеини' },
  Sodium: { en: 'Sodium', mk: 'Натриум' },
  Caffeine: { en: 'Caffeine', mk: 'Кофеин' },
}

export const nutritionValues: Dict = {
  Yes: { en: 'Yes', mk: 'Да' },
}

export const allergenLabels: Dict = {
  'Wheat (gluten)': { en: 'Wheat (gluten)', mk: 'Пченица (глутен)' },
  Egg: { en: 'Egg', mk: 'Јајце' },
  Milk: { en: 'Milk', mk: 'Млеко' },
  Peanuts: { en: 'Peanuts', mk: 'Кикирики' },
  Honey: { en: 'Honey', mk: 'Мед' },
}

export const ui: Dict = {
  currency: { en: 'den', mk: 'ден' },
  addToCart: { en: 'Add to cart', mk: 'Додади во кошничка' },
  nutritionAndAllergens: { en: 'Nutrition & allergens', mk: 'Нутритивна вредност и алергени' },
  nutrition: { en: 'Nutrition', mk: 'Нутритивна вредност' },
  perCookie: { en: 'per cookie', mk: 'по колаче' },
  allergens: { en: 'Allergens', mk: 'Алергени' },
  mayContain: { en: 'May contain', mk: 'Може да содржи' },
  nutritionDisclaimer: {
    en: 'Values are rough estimates, not exact calculations.',
    mk: 'Вредностите се груби проценки, не точни пресметки.',
  },
  loading: { en: 'Loading...', mk: 'Се вчитува...' },
  checkout: { en: 'Checkout', mk: 'Нарачај' },
  checkoutMinNotice: {
    en: 'Minimum order is 4 items, add {n} more to checkout.',
    mk: 'Минималната нарачка е 4 артикли, додадете уште {n} за нарачка.',
  },
  checkoutTitle: { en: 'Complete your order', mk: 'Завршете ја нарачката' },
  orderSummary: { en: 'Order summary', mk: 'Преглед на нарачка' },
  fullName: { en: 'Full name', mk: 'Име и презиме' },
  email: { en: 'Email', mk: 'Е-пошта' },
  invalidEmail: {
    en: 'Please enter a valid email address.',
    mk: 'Ве молиме внесете валидна е-пошта.',
  },
  phone: { en: 'Phone number', mk: 'Телефонски број' },
  pickupDate: { en: 'Pickup date', mk: 'Датум за подигање' },
  pickupTime: { en: 'Pickup time', mk: 'Час за подигање' },
  selectDate: { en: 'Select a date', mk: 'Изберете датум' },
  selectTime: { en: 'Select a time', mk: 'Изберете час' },
  noTimesAvailable: {
    en: 'No pickup times left that day - orders need at least 24h notice. Pick a later date.',
    mk: 'Нема слободни термини тој ден - нарачките бараат најмалку 24ч претходно. Изберете подоцнежен датум.',
  },
  orderNotes: { en: 'Order notes (optional)', mk: 'Забелешки (по желба)' },
  orderNotesPlaceholder: {
    en: 'Allergies, custom requests, anything else we should know…',
    mk: 'Алергии, посебни барања, нешто друго што треба да знаеме…',
  },
  promoCode: { en: 'Promo code (optional)', mk: 'Промо код (по желба)' },
  promoCodePlaceholder: { en: 'Enter code', mk: 'Внесете код' },
  invalidPromoCode: {
    en: 'This promo code is invalid or no longer active.',
    mk: 'Овој промо код е неважечки или веќе не е активен.',
  },
  pickupAddressLabel: { en: 'Pickup address', mk: 'Адреса за подигање' },
  cashPaymentNotice: {
    en: 'Payment: done in cash at pickup',
    mk: 'Плаќање: во готово при подигање',
  },
  fulfillmentPickup: { en: 'Pickup', mk: 'Подигање' },
  fulfillmentDelivery: { en: 'Delivery', mk: 'Достава' },
  deliveryDate: { en: 'Delivery date', mk: 'Датум за достава' },
  deliveryTime: { en: 'Delivery time', mk: 'Час за достава' },
  deliveryAddressLabel: { en: 'Delivery address', mk: 'Адреса за достава' },
  deliveryAddressPlaceholder: {
    en: 'Street and number, Skopje',
    mk: 'Улица и број, Скопје',
  },
  deliveryChecking: { en: 'Checking address…', mk: 'Се проверува адресата…' },
  deliveryFeeLabel: { en: 'Delivery fee', mk: 'Достава' },
  deliveryFeeResult: {
    en: 'Delivery fee: {fee} den ({km} km)',
    mk: 'Достава: {fee} ден ({km} км)',
  },
  deliveryNotFoundNotice: {
    en: "We couldn't find that address automatically — we'll confirm the exact delivery fee by phone before your order is ready.",
    mk: 'Не можевме автоматски да ја пронајдеме адресата - ќе ја потврдиме точната цена за достава по телефон.',
  },
  deliveryOutOfZoneNotice: {
    en: "Sorry, we only deliver within about 15km of central Skopje.",
    mk: 'За жал, доставуваме само во круг од околу 15км од центарот на Скопје.',
  },
  deliveryCashPaymentNotice: {
    en: 'Payment: done in cash on delivery',
    mk: 'Плаќање: во готово при достава',
  },
  placeOrder: { en: 'Place order', mk: 'Потврди нарачка' },
  placingOrder: { en: 'Placing order…', mk: 'Се испраќа…' },
  orderSubmitError: {
    en: "Something went wrong sending your order. Please try again or email us at info@codecatcookies.com.",
    mk: 'Настана грешка при испраќање на нарачката. Обидете се повторно или пишете ни на info@codecatcookies.com.',
  },
  orderConfirmedTitle: { en: 'Order received!', mk: 'Нарачката е примена!' },
  orderConfirmedBody: {
    en: 'Thank you for your order, please check your email for your order confirmation.',
    mk: 'Ви благодариме за нарачката, проверете ја вашата е-пошта за потврда на нарачката.',
  },
  backToCookies: { en: 'Back to cookies', mk: 'Назад кон колачиња' },

  navHome: { en: 'Home', mk: 'Почетна' },
  navCookies: { en: 'Cookies', mk: 'Колачиња' },
  navMerch: { en: 'Merch', mk: 'Џиџи миџи' },

  merchPageTitle: { en: 'Merch', mk: 'Џиџи миџи' },

  yourCart: { en: 'Your cart', mk: 'Вашата кошничка' },
  emptyCartMessage: {
    en: 'Your cart is empty. Add some cookies!',
    mk: 'Вашата кошничка е празна. Додадете колачиња!',
  },
  cookiesCountLabel: { en: 'Cookies', mk: 'Колачиња' },
  total: { en: 'Total', mk: 'Вкупно' },

  allRightsReserved: { en: 'All rights reserved.', mk: 'Сите права задржани.' },

  findYourFavorite: { en: 'Find your favorite', mk: 'Пронајдете го вашето омилено' },

  seeAllCookies: { en: 'See all cookies', mk: 'Погледнете ги сите колачиња' },
  howToBuy: { en: 'How to buy codecatcookies', mk: 'Како да купите codecatcookies' },
  followButton: { en: 'Follow @codecatcookies', mk: 'Следете @codecatcookies' },
}
