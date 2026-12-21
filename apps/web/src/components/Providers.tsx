"use client";

import dynamic from "next/dynamic";
import { LocaleProvider, type Locale } from "@/context/LocaleContext";
import type { PublicLocaleMessages } from "@/lib/publicI18n";

const Toaster = dynamic(
  () => import("sonner").then((m) => m.Toaster),
  { ssr: false }
);

export function Providers({
  children,
  initialLocale = "en",
  initialMessages
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
  initialMessages?: PublicLocaleMessages;
}) {
  return (
    <LocaleProvider initialLocale={initialLocale} initialMessages={initialMessages}>
      {children}
      <Toaster position="bottom-right" theme="dark" richColors />
    </LocaleProvider>
  );
}