import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/branding";
import { getSiteOrigin } from "@/lib/siteUrl";
import { BreadcrumbScript } from "@/lib/schema";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { StrengthChecker } from "./StrengthChecker";

export const metadata = {
  title: `Password Strength Checker (Entropy, Crack Time) | ${APP_NAME}`,
  description:
    "Free password entropy checker. Computes real entropy in bits with dictionary and pattern penalties, and offline crack-time estimates. 100% client-side: nothing is sent or stored.",
  alternates: {
    canonical: "/password-strength-checker",
    languages: {
      "x-default": "/password-strength-checker",
      en: "/password-strength-checker",
      fr: "/fr/testeur-robustesse-mot-de-passe"
    }
  },
  openGraph: { images: [{ url: "/opengraph-image" }],
    type: "website",
    alternateLocale: ["fr_FR"],
    locale: "en_US",
    title: `Password Strength Checker (Entropy, Crack Time) | ${APP_NAME}`,
    description:
      "Real entropy in bits, dictionary and pattern penalties, offline crack time. 100% client-side, nothing is sent or stored.",
    url: "/password-strength-checker"
  },
  twitter: {
    card: "summary_large_image",
    title: `Password Strength Checker (Entropy, Crack Time) | ${APP_NAME}`,
    description:
      "Free entropy checker with dictionary and pattern penalties. Nothing leaves your browser."
  }
};

export default async function PasswordStrengthCheckerPage() {
  const h = await headers();
  const nonce = h.get("x-nonce") ?? undefined;

  return (
    <>
      <BreadcrumbScript
        nonce={nonce}
        items={[
          { name: "Home", item: "/" },
          { name: "Password Strength Checker", item: "/password-strength-checker" }
        ]}
      />
      <main id="main-content" tabIndex={-1} className="min-h-screen relative bg-[#0a0505] text-white font-sans antialiased selection:bg-emerald-500/30">
        <div className="relative z-10">
          <LandingHeader />
          <section className="mx-auto max-w-3xl px-4 pb-20 pt-14 sm:pt-20">
            <h1 className="text-3xl font-bold sm:text-4xl">
              Password Strength Checker
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-white/60">
              Most checkers score character classes: one uppercase, one digit, done. That model is
              outdated and easy to game. This tool computes the entropy that actually matters:
              charset entropy minus dictionary and pattern penalties, then an offline crack-time
              estimate against a 100-billion-guesses-per-second attacker.
            </p>
            <p className="mt-3 text-lg leading-relaxed text-white/60">
              The estimator is a conservative, offline attacker model. VaultKeepR goes further:
              keys are derived with Argon2id, which multiplies every guess cost, so real-world
              cracking against a vault is far slower than the figures shown here.
            </p>

            <div className="mt-10">
              <StrengthChecker locale="en" />
            </div>

            <div className="mt-12 space-y-6 text-white/70">
              <h2 className="text-xl font-semibold text-white">
                How entropy is computed
              </h2>
              <p>
                A random password over a pool of N characters and length L carries
                L x log2(N) bits of entropy: 8 characters over a 95-symbol keyboard gives about
                52.7 bits. That number alone overstates real security, so it is then reduced:
              </p>
              <ul className="list-disc space-y-2 pl-6">
                <li>
                  <strong>Dictionary penalty:</strong> words from the EFF large wordlist (7776
                  words) and common passwords are detected after common substitutions (a to @, s
                  to $, o to 0). Each match removes bits proportional to the matched length.
                </li>
                <li>
                  <strong>Pattern penalties:</strong> keyboard walks (azerty, qwerty, 123456),
                  alphabetical or numeric runs, repeated characters, and repeated blocks all
                  remove bits.
                </li>
                <li>
                  <strong>Crack time:</strong> effective bits are converted to time at 10^11
                  guesses per second, the order of magnitude of an offline GPU attack against a
                  fast hash. VaultKeepR derives keys with Argon2id, which slows every guess
                  dramatically more; the estimate shown is deliberately conservative.
                </li>
              </ul>
              <p>
                The practical takeaway matches NIST SP 800-63B guidance: length beats
                composition rules. A five-word passphrase from a wordlist outruns a 10-character
                symbol soup.
              </p>
            </div>

            <div className="mt-12 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-6">
              <h2 className="text-lg font-semibold text-white">
                Checking passwords is step one. Storing them is the point.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/70">
                VaultKeepR is a zero-knowledge password manager: your master password never
                leaves your device, vault sync is content-addressed, and recovery is split into
                fragments. No account, no email required.
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href="/download"
                  className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-black hover:bg-emerald-400 transition-colors"
                >
                  Get VaultKeepR
                </a>
                <a
                  href="/password-manager"
                  className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/5 transition-colors"
                >
                  How a password manager works
                </a>
                <a
                  href="https://blog.vaultkeepr.xyz/zero-knowledge-password-manager"
                  className="rounded-xl border border-white/10 px-5 py-2.5 text-sm font-semibold text-white/70 hover:bg-white/5 transition-colors"
                >
                  What is a zero-knowledge password manager?
                </a>
              </div>
            </div>

            <div className="mt-12 space-y-4 text-sm text-white/60">
              <h2 className="text-xl font-semibold text-white">FAQ</h2>
              <div>
                <h3 className="font-semibold text-white">Is my password sent anywhere?</h3>
                <p className="mt-1">
                  No. The computation runs in JavaScript in your browser tab. You can load the
                  page, disconnect, and keep testing.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-white">
                  Why does my 16-character password score lower than expected?
                </h3>
                <p className="mt-1">
                  It probably contains a dictionary word, a keyboard pattern, or a year. Those
                  are the first things cracking tools try, so the estimate removes the bits they
                  invalidate.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-white">What entropy should I aim for?</h3>
                <p className="mt-1">
                  80 bits and above for a master password, 60 bits minimum for anything
                  important. Passphrases of 5 random words reach 64 bits and stay memorable.
                </p>
              </div>
            </div>
          </section>
          <LandingFooter />
        </div>
      </main>
    </>
  );
}
