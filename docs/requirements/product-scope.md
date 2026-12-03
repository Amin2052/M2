# Product scope

## In scope

**Storefront (guest checkout only).** Homepage (sticky header, split hero, featured categories, best sellers, promotional collection, new arrivals, lifestyle campaign, reviews, newsletter, footer); search with suggestions, recent/popular queries, typo tolerance and bilingual support; category listing with filters and sorting; product detail with variants, variant media, gallery zoom/fullscreen, video, stock messaging, restock subscription; cart and mini-cart with seven-day persistence; single-column step checkout with COD or online payment; detailed order confirmation; OTP-verified order tracking; OTP-verified returns and refunds; OTP-verified private wishlist; store locator; About, Contact, FAQ and policy pages; newsletter opt-in; cookie preferences; English and Bangla.

**Admin panel.** Staff authentication with 2FA for privileged roles; roles and permissions; dashboard; catalog (products, categories, brands, variants, media, SEO, publishing review); basic stock levels, adjustments and low-stock alerts; orders with notes, status updates, cancellations and printable documents; payments, refunds and reconciliation; shipping zones, rates, couriers and shipments; returns and inspection; coupons and simple promotions; homepage sections, banners, navigation, pages, FAQ and branches; customer contact records and consents; review moderation; inquiries; notification templates and delivery history; staff and roles; branding and settings; basic reports with permission-controlled CSV export; read-only audit log.

## Explicitly out of scope

Suppliers and procurement; purchase requests/orders; goods receiving; supplier invoices and payments; accounts payable; purchase-order matching; multiple warehouses; stock transfers; in-transit stock; stocktakes and cycle counts; barcode scanning and label printing; inventory costing (FIFO/weighted average), landed cost or valuation; financial journals and ledgers; COD settlement or courier remittance accounting; internal financial or profit reporting; generic approval engines; per-user permission overrides; location-scoped permissions; enterprise audit/reporting; product comparison; customer accounts; live chat; online pickup.

## MVP launch vs later

**MVP:** Phases 1–8 core plus homepage, banners, pages, FAQ, contact and inquiries, review moderation, newsletter, store locator, branding/settings, basic reports; one verified payment gateway plus COD where permitted; one courier plus manual fallback; bilingual storefront; BDT charging with display-only conversion; transactional SMS/email; basic returns and refunds; staff roles with audit; backups; monitoring.

**Fast follow (in scope, after launch):** additional gateways and couriers; marketing broadcasts with frequency caps and quiet hours; CMS revision restore; richer banner analytics; review photo uploads; report exports beyond CSV; role-specific dashboard widgets.

**Optional future, not committed:** dedicated search engine if relevance demands it; non-BDT charging if a provider supports it; WhatsApp notifications; abandoned-cart reminders; recommendations.

## Assumptions

Bangladesh market with BDT pricing; courier-based delivery to addresses covered by configured zones; phone-first customer contact; SMS as the primary transactional channel.
