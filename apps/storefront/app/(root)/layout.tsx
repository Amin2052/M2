import "../globals.css";

/**
 * The bare root used only for the `/` redirect. All storefront pages live under
 * `[locale]`, whose layout owns the document so `<html lang>` matches the copy.
 */
export default function RootRedirectLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
