import type { BrandInput, CategoryInput, ProductCreateInput } from "@bd/validation";

/**
 * Clearly labelled demo catalog for local review of the storefront.
 *
 * This data is invented on purpose and must never be treated as a real product
 * catalog: names say "Demo", prices are placeholders, and the seed refuses to
 * run unless `SEED_DEMO_CATALOG=yes` outside production. The owner replaces it
 * with the real catalog through the admin panel.
 */

export const DEMO_MARKER = "DEMO";
export const DEMO_SEED_FLAG = "SEED_DEMO_CATALOG";
const CATEGORY_MEN_ID = "0d7b3c65-6f4a-4c2f-9a0e-2b7c1e5d9a01";
const CATEGORY_WOMEN_ID = "0d7b3c65-6f4a-4c2f-9a0e-2b7c1e5d9a02";
const CATEGORY_HOME_ID = "0d7b3c65-6f4a-4c2f-9a0e-2b7c1e5d9a03";

export interface DemoCategory extends CategoryInput {
  /** Fixed so the seed is idempotent across runs. */
  id: string;
}

export const DEMO_CATEGORIES: DemoCategory[] = [
  {
    id: CATEGORY_MEN_ID,
    parentId: null,
    sortOrder: 0,
    translations: [
      {
        locale: "en",
        name: "Men's clothing (demo)",
        slug: "men-demo",
        description: "Sample menswear for reviewing the storefront.",
      },
      {
        locale: "bn",
        name: "পুরুষদের পোশাক (ডেমো)",
        slug: "পুরুষদের-পোশাক-ডেমো",
        description: "স্টোরফ্রন্ট দেখার জন্য নমুনা পোশাক।",
      },
    ],
  },
  {
    id: CATEGORY_WOMEN_ID,
    parentId: null,
    sortOrder: 1,
    translations: [
      {
        locale: "en",
        name: "Women's clothing (demo)",
        slug: "women-demo",
        description: "Sample womenswear for reviewing the storefront.",
      },
      {
        locale: "bn",
        name: "নারীদের পোশাক (ডেমো)",
        slug: "নারীদের-পোশাক-ডেমো",
        description: "স্টোরফ্রন্ট দেখার জন্য নমুনা পোশাক।",
      },
    ],
  },
  {
    id: CATEGORY_HOME_ID,
    parentId: null,
    sortOrder: 2,
    translations: [
      {
        locale: "en",
        name: "Home and living (demo)",
        slug: "home-demo",
        description: "Sample home goods for reviewing the storefront.",
      },
      {
        locale: "bn",
        name: "ঘর ও জীবনযাত্রা (ডেমো)",
        slug: "ঘর-ও-জীবনযাত্রা-ডেমো",
        description: "স্টোরফ্রন্ট দেখার জন্য নমুনা গৃহস্থালি পণ্য।",
      },
    ],
  },
];

export const DEMO_BRAND_ID = "0d7b3c65-6f4a-4c2f-9a0e-2b7c1e5d9a10";

export const DEMO_BRAND: BrandInput & { id: string } = {
  id: DEMO_BRAND_ID,
  logoKey: null,
  websiteUrl: null,
  translations: [
    { locale: "en", name: "Demo House", slug: "demo-house" },
    { locale: "bn", name: "ডেমো হাউস", slug: "ডেমো-হাউস" },
  ],
};

export interface DemoProduct {
  /** Stable key used to skip a product that already exists. */
  code: string;
  input: ProductCreateInput;
}

const SIZE_OPTION = {
  code: "size",
  sortOrder: 0,
  translations: [
    { locale: "en" as const, name: "Size" },
    { locale: "bn" as const, name: "সাইজ" },
  ],
  values: [
    {
      code: "m",
      translations: [
        { locale: "en" as const, name: "Medium" },
        { locale: "bn" as const, name: "মাঝারি" },
      ],
    },
    {
      code: "l",
      translations: [
        { locale: "en" as const, name: "Large" },
        { locale: "bn" as const, name: "বড়" },
      ],
    },
  ],
};

const COLOUR_OPTION = {
  code: "colour",
  sortOrder: 1,
  translations: [
    { locale: "en" as const, name: "Colour" },
    { locale: "bn" as const, name: "রং" },
  ],
  values: [
    {
      code: "navy",
      translations: [
        { locale: "en" as const, name: "Navy" },
        { locale: "bn" as const, name: "নেভি" },
      ],
    },
    {
      code: "white",
      translations: [
        { locale: "en" as const, name: "White" },
        { locale: "bn" as const, name: "সাদা" },
      ],
    },
  ],
};

export const DEMO_PRODUCTS: DemoProduct[] = [
  {
    code: "DEMO-PANJABI-NAVY",
    input: {
      code: "DEMO-PANJABI-NAVY",
      brandId: DEMO_BRAND_ID,
      categoryIds: [CATEGORY_MEN_ID],
      primaryCategoryId: CATEGORY_MEN_ID,
      translations: [
        {
          locale: "en",
          name: "Cotton panjabi (demo)",
          slug: "demo-cotton-panjabi",
          description:
            "A sample panjabi used to review the storefront layout, price formatting and variant picker.\n\nThis is demo data created by `npm run prisma:seed:demo`.",
          metaTitle: "Cotton panjabi (demo)",
          metaDescription: "Demo product used to review the storefront.",
        },
        {
          locale: "bn",
          name: "কটন পাঞ্জাবি (ডেমো)",
          slug: "ডেমো-কটন-পাঞ্জাবি",
          description: "স্টোরফ্রন্টের লেআউট, দামের ফরম্যাট ও ভ্যারিয়েন্ট দেখার জন্য একটি নমুনা পাঞ্জাবি।",
        },
      ],
      options: [SIZE_OPTION, COLOUR_OPTION],
      variants: [
        {
          sku: "DEMO-PANJABI-NAVY-M",
          pricePoisha: 249000,
          compareAtPricePoisha: 299000,
          weightGrams: 400,
          status: "ACTIVE",
          optionKeys: ["size:m", "colour:navy"],
        },
        {
          sku: "DEMO-PANJABI-NAVY-L",
          pricePoisha: 259000,
          compareAtPricePoisha: null,
          weightGrams: 420,
          status: "ACTIVE",
          optionKeys: ["size:l", "colour:navy"],
        },
      ],
    },
  },
  {
    code: "DEMO-TEE-WHITE",
    input: {
      code: "DEMO-TEE-WHITE",
      brandId: DEMO_BRAND_ID,
      categoryIds: [CATEGORY_MEN_ID, CATEGORY_WOMEN_ID],
      primaryCategoryId: CATEGORY_MEN_ID,
      translations: [
        {
          locale: "en",
          name: "Everyday t-shirt (demo)",
          slug: "demo-everyday-t-shirt",
          description:
            "A sample t-shirt in two categories, used to review category filters and breadcrumbs.",
        },
        {
          locale: "bn",
          name: "প্রতিদিনের টি-শার্ট (ডেমো)",
          slug: "ডেমো-প্রতিদিনের-টি-শার্ট",
          description: "দুই ক্যাটাগরিতে থাকা একটি নমুনা টি-শার্ট।",
        },
      ],
      options: [SIZE_OPTION],
      variants: [
        {
          sku: "DEMO-TEE-WHITE-M",
          pricePoisha: 99000,
          compareAtPricePoisha: null,
          weightGrams: 180,
          status: "ACTIVE",
          optionKeys: ["size:m"],
        },
        {
          sku: "DEMO-TEE-WHITE-L",
          pricePoisha: 99000,
          compareAtPricePoisha: null,
          weightGrams: 190,
          status: "ACTIVE",
          optionKeys: ["size:l"],
        },
      ],
    },
  },
  {
    code: "DEMO-HANDLOOM-TOWEL",
    input: {
      code: "DEMO-HANDLOOM-TOWEL",
      brandId: null,
      categoryIds: [CATEGORY_HOME_ID],
      primaryCategoryId: CATEGORY_HOME_ID,
      translations: [
        {
          locale: "en",
          name: "Handloom towel (demo)",
          slug: "demo-handloom-towel",
          description: "A sample home-goods item with a single variant and no options.",
        },
        {
          locale: "bn",
          name: "তাঁতের তোয়ালে (ডেমো)",
          slug: "ডেমো-তাঁতের-তোয়ালে",
          description: "একটি নমুনা গৃহস্থালি পণ্য।",
        },
      ],
      options: [],
      variants: [
        {
          sku: "DEMO-TOWEL-1",
          pricePoisha: 45000,
          compareAtPricePoisha: null,
          weightGrams: 350,
          status: "ACTIVE",
          optionKeys: [],
        },
      ],
    },
  },
];

/**
 * A seed that writes demo products must be explicitly asked for, and must never
 * run against production. Returns the reason it is refused, or `null`.
 */
export function demoSeedRefusal(env: Record<string, string | undefined>): string | null {
  if (env.NODE_ENV === "production") {
    return "Refusing to seed demo catalog data with NODE_ENV=production.";
  }
  if (env[DEMO_SEED_FLAG] !== "yes") {
    return `Set ${DEMO_SEED_FLAG}=yes to seed the demo catalog. It writes labelled demo products.`;
  }
  if (!env.DATABASE_URL) {
    return "DATABASE_URL is required to seed the demo catalog.";
  }
  return null;
}
