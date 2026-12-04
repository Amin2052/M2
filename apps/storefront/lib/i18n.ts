import { DEFAULT_LOCALE, isLocale, type Locale } from "@bd/contracts";

export type MessageKey =
  | "nav.home"
  | "nav.categories"
  | "nav.search"
  | "search.placeholder"
  | "search.submit"
  | "search.results"
  | "home.heroTitle"
  | "home.heroBody"
  | "home.newArrivals"
  | "home.browseCategories"
  | "home.noProducts"
  | "category.empty"
  | "product.view"
  | "product.from"
  | "product.variants"
  | "product.variantUnavailable"
  | "product.description"
  | "catalog.error"
  | "catalog.nextPage"
  | "catalog.previousPage"
  | "catalog.notFound"
  | "footer.note"
  | "lang.switch";

const en: Record<MessageKey, string> = {
  "nav.home": "Home",
  "nav.categories": "Categories",
  "nav.search": "Search",
  "search.placeholder": "Search products",
  "search.submit": "Search",
  "search.results": "Results for",
  "home.heroTitle": "Clothes and everyday goods, delivered across Bangladesh.",
  "home.heroBody":
    "Browse by category, compare prices in taka and read the full product details. Cart and checkout arrive in the next phase.",
  "home.newArrivals": "New arrivals",
  "home.browseCategories": "Browse categories",
  "home.noProducts": "No products have been published yet.",
  "category.empty": "There are no products in this category yet.",
  "product.view": "View details",
  "product.from": "from",
  "product.variants": "Options",
  "product.variantUnavailable": "Unavailable",
  "product.description": "Description",
  "catalog.error": "The catalog is unavailable right now. Please try again in a moment.",
  "catalog.nextPage": "Next page",
  "catalog.previousPage": "Previous page",
  "catalog.notFound": "We could not find that page.",
  "footer.note":
    "Prices are shown in Bangladeshi taka. Policies, delivery windows and business identity are published once supplied by the owner.",
  "lang.switch": "বাংলা",
};

const bn: Record<MessageKey, string> = {
  "nav.home": "হোম",
  "nav.categories": "ক্যাটাগরি",
  "nav.search": "খুঁজুন",
  "search.placeholder": "পণ্য খুঁজুন",
  "search.submit": "খুঁজুন",
  "search.results": "ফলাফল",
  "home.heroTitle": "সারা বাংলাদেশে পোশাক ও দৈনন্দিন পণ্য।",
  "home.heroBody":
    "ক্যাটাগরি অনুযায়ী দেখুন, টাকায় দাম তুলনা করুন এবং পণ্যের বিস্তারিত জানুন। কার্ট ও চেকআউট পরের ধাপে আসছে।",
  "home.newArrivals": "নতুন পণ্য",
  "home.browseCategories": "ক্যাটাগরি দেখুন",
  "home.noProducts": "এখনো কোনো পণ্য প্রকাশ করা হয়নি।",
  "category.empty": "এই ক্যাটাগরিতে এখনো কোনো পণ্য নেই।",
  "product.view": "বিস্তারিত দেখুন",
  "product.from": "শুরু",
  "product.variants": "বিকল্প",
  "product.variantUnavailable": "স্টকে নেই",
  "product.description": "বর্ণনা",
  "catalog.error": "ক্যাটালগ এখন পাওয়া যাচ্ছে না। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  "catalog.nextPage": "পরের পাতা",
  "catalog.previousPage": "আগের পাতা",
  "catalog.notFound": "পাতাটি পাওয়া যায়নি।",
  "footer.note":
    "দাম বাংলাদেশি টাকায় দেখানো হয়েছে। নীতিমালা, ডেলিভারির সময় ও ব্যবসার পরিচিতি মালিকের দেওয়া তথ্য অনুযায়ী প্রকাশ করা হবে।",
  "lang.switch": "English",
};

const MESSAGES: Record<Locale, Record<MessageKey, string>> = { en, bn };

export function t(locale: Locale, key: MessageKey): string {
  return MESSAGES[locale][key];
}

/** Resolves a route segment to a supported locale, defaulting to English. */
export function toLocale(segment: string | undefined): Locale {
  return isLocale(segment) ? segment : DEFAULT_LOCALE;
}

/** `/{locale}/{path}` with a single slash. */
export function localePath(locale: Locale, path = ""): string {
  const clean = path.replace(/^\/+/, "");
  return clean.length > 0 ? `/${locale}/${clean}` : `/${locale}`;
}

/** The same page in the other language, for the header switch. */
export function otherLocale(locale: Locale): Locale {
  return locale === "en" ? "bn" : "en";
}
