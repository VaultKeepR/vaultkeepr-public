import { ImageResponse } from "next/og";
import { getPostBySlug, isBlogSlug } from "@/lib/blogUtils";
import { getBlogSeoTitle } from "@/lib/blogSeo";
import {
  brandOpenGraphImage,
  footLogoDataUri,
  loadFonts,
  OG_COLORS,
} from "@/lib/og-brand-image";

// Post titles are read from disk at request time: a new post gets a branded
// OG card without rebuild or restart.
export const dynamic = "force-dynamic";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "VaultKeepR blog article card";

const { BG, INK, HOOK, MUTED, EMBER } = OG_COLORS;

const PADDING_X = 72;

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function titleSize(len: number): number {
  if (len <= 36) return 68;
  if (len <= 60) return 56;
  return 46;
}

export default async function PostOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = isBlogSlug(slug) ? getPostBySlug(slug) : null;
  if (!post) return brandOpenGraphImage();

  const title = getBlogSeoTitle(post)
    .replace(/ (?:—|\|) VaultKeepR$/, "")
    .trim();
  const description = clip(post.description, 190);
  const eyebrow = [
    post.date.slice(0, 10).toUpperCase(),
    `${post.readingTime} MIN READ`,
  ].join(" · ");

  const fonts = await loadFonts();
  const logo = footLogoDataUri();

  return new ImageResponse(
    <div
      style={{
        position: "relative",
        width: 1200,
        height: 630,
        display: "flex",
        flexDirection: "column",
        background: BG,
        fontFamily: "DM Sans",
        padding: `60px ${PADDING_X}px 40px`,
        overflow: "hidden",
      }}
    >
      {/* Masthead */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
        }}
      >
        <img src={logo} width={34} height={34} style={{ display: "flex" }} />
        <span
          style={{
            color: INK,
            fontSize: 26,
            fontWeight: 700,
            display: "flex",
          }}
        >
          VaultKeepR
        </span>
        <div
          style={{
            flex: 1,
            height: 1,
            background: "rgba(247,241,236,0.12)",
            display: "flex",
          }}
        />
        <span
          style={{
            color: MUTED,
            fontSize: 22,
            fontWeight: 500,
            letterSpacing: "4px",
            display: "flex",
          }}
        >
          BLOG
        </span>
      </div>

      {/* Eyebrow */}
      <div
        style={{
          display: "flex",
          marginTop: 56,
          color: EMBER,
          fontSize: 22,
          fontWeight: 700,
          letterSpacing: "4px",
        }}
      >
        {eyebrow}
      </div>

      {/* Title */}
      <div
        style={{
          display: "flex",
          marginTop: 24,
          maxWidth: 1000,
          color: INK,
          fontSize: titleSize(title.length),
          fontWeight: 700,
          lineHeight: 1.15,
          letterSpacing: "-1px",
        }}
      >
        {title}
      </div>

      {/* Description */}
      <div
        style={{
          display: "flex",
          marginTop: 24,
          maxWidth: 980,
          color: HOOK,
          fontSize: 28,
          lineHeight: 1.5,
        }}
      >
        {description}
      </div>

      {/* Foot */}
      <div
        style={{
          position: "absolute",
          left: PADDING_X,
          right: PADDING_X,
          bottom: 40,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <span
          style={{
            color: MUTED,
            fontSize: 22,
            fontWeight: 500,
            display: "flex",
          }}
        >
          vaultkeepr.xyz/blog
        </span>
        <span
          style={{
            color: MUTED,
            fontSize: 22,
            fontWeight: 500,
            display: "flex",
          }}
        >
          {post.tags.slice(0, 3).join(" · ").toUpperCase()}
        </span>
      </div>
    </div>,
    { width: 1200, height: 630, fonts },
  );
}