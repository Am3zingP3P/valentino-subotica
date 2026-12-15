// Placeholder home — owned by the SITE agent (replace entirely).
import { setRequestLocale } from "next-intl/server";
export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <h1>Valentino</h1>;
}
