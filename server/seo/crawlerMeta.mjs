import { learnMetaForPath } from "./learnMeta.mjs";
import { publicOrigin } from "../../shared/publicOrigin.mjs";
import { businessInfoForPath } from "./businessInfo.mjs";

const SITE_ORIGIN = publicOrigin();
const BRAND_FULL = "MyMentalHealthBuddy";
const BRAND_OG_IMAGE = `${SITE_ORIGIN}/brand/og-image.png`;

const PRIVATE_PREFIXES = [
  "/account",
  "/admin",
  "/dashboard",
  "/checkout",
  "/billing",
  "/settings",
  "/upgrade",
];

export const FAQ_ITEMS = [
  {
    question: "What is MyMentalHealthBuddy?",
    answer: "MyMentalHealthBuddy, operated by Aaliyah Draws Art LLC, is an educational mental wellness platform for self-reflection, emotional skills, and personal growth.",
  },
  {
    question: "Is this a substitute for professional care?",
    answer: "No. MyMentalHealthBuddy is a supportive wellness tool, not a substitute for professional mental health care. Crisis resources are available for emergencies.",
  },
  {
    question: "How do I get started?",
    answer: "Create a free account, then explore mood tracking, journaling, and guided reflections.",
  },
];

const PAGE_META = {
  "/glossary": {
    title: "Mental Health Glossary | MyMentalHealthBuddy",
    description: "Plain-language definitions for mental health, psychology, and wellness terms used across MyMentalHealthBuddy.",
  },
  "/wellness-glossary": {
    title: "Wellness Glossary | MyMentalHealthBuddy",
    description: "Key wellness terms and definitions for reflection, grounding, and everyday emotional skills.",
  },
  "/signup": {
    title: "Create a free account | MyMentalHealthBuddy",
    description: "Create a free MyMentalHealthBuddy account for mood tracking, journaling, and guided reflections. No credit card required.",
    robots: "noindex, nofollow",
  },
  "/login": {
    title: "Sign in | MyMentalHealthBuddy",
    description: "Sign in to MyMentalHealthBuddy.",
    robots: "noindex, nofollow",
  },
  "/journal": {
    title: "Journal | MyMentalHealthBuddy",
    description: "Private journal.",
    robots: "noindex, nofollow",
  },
  "/mood": {
    title: "Mood | MyMentalHealthBuddy",
    description: "Private mood tracking.",
    robots: "noindex, nofollow",
  },
  "/chat": {
    title: "Chat | MyMentalHealthBuddy",
    description: "Private chat.",
    robots: "noindex, nofollow",
  },
  "/disclaimer": {
    title: "Disclaimer and AI limitations | MyMentalHealthBuddy",
    description: "Learn what MyMentalHealthBuddy's AI wellness companion can and cannot do, when to seek professional care, and where to get urgent help in the US.",
  },
  "/healing-library": {
    title: "Healing Library | MyMentalHealthBuddy",
    description: "Browse the Healing Library: guides, tools, definitions, and learning paths for gentle self-reflection.",
  },
  "/library": {
    title: "Wellness Library | MyMentalHealthBuddy",
    description: "Learn from the wellness library, including psychology basics, coping skills, and guided concepts.",
  },
  "/learn/library": {
    title: "Wellness Library | MyMentalHealthBuddy",
    description: "Browse wellness library topics, from psychology basics to self-compassion and trauma-informed education.",
  },
  "/faq": {
    title: "FAQ | MyMentalHealthBuddy",
    description: "Frequently asked questions about MyMentalHealthBuddy, wellness tools, privacy, and getting started.",
  },
};

export function isPrivatePath(pathname) {
  return PRIVATE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function humanize(segment) {
  return String(segment || "")
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function metaForPath(pathname) {
  const path = pathname && pathname !== "" ? pathname : "/";
  const learnMeta = learnMetaForPath(path);
  if (learnMeta) return learnMeta;
  if (PAGE_META[path]) {
    return {
      ...PAGE_META[path],
      canonical: `${SITE_ORIGIN}${path === "/" ? "/" : path}`,
      robots: PAGE_META[path].robots || "index, follow",
    };
  }
  if (path.startsWith("/learn/library/")) {
    const leaf = humanize(path.split("/").filter(Boolean).pop());
    return {
      title: `${leaf} | Wellness Library | MyMentalHealthBuddy`,
      description: `${leaf} from the MyMentalHealthBuddy wellness library. Educational reading for reflection and emotional skills.`,
      canonical: `${SITE_ORIGIN}${path}`,
      robots: "index, follow",
    };
  }
  if (isPrivatePath(path)) {
    return {
      title: `Account | ${BRAND_FULL}`,
      description: "Sign in to manage your MyMentalHealthBuddy account.",
      canonical: `${SITE_ORIGIN}${path}`,
      robots: "noindex, nofollow",
    };
  }
  if (path === "/") {
    return {
      title: "MyMentalHealthBuddy | AI wellness companion",
      description: "MyMentalHealthBuddy is an AI wellness companion for self-reflection and wellness education. Explore journaling, mood tracking, and guided check-ins.",
      canonical: `${SITE_ORIGIN}/`,
      robots: "index, follow",
    };
  }
  const leaf = humanize(path.split("/").filter(Boolean).pop() || "MyMentalHealthBuddy");
  return {
    title: `${leaf} | MyMentalHealthBuddy`,
    description: `${leaf} on MyMentalHealthBuddy, an educational wellness companion for reflection and everyday emotional skills.`,
    canonical: `${SITE_ORIGIN}${path}`,
    robots: "index, follow",
  };
}

function escAttr(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function safeJsonLd(obj) {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

export function structuredDataForPath(pathname) {
  const graph = [
    {
      "@type": "Organization",
      name: "MyMentalHealthBuddy",
      legalName: "Aaliyah Draws Art LLC",
      url: SITE_ORIGIN,
      logo: `${SITE_ORIGIN}/brand/logo.png`,
      sameAs: ["https://www.facebook.com/thegenuineloveproject"],
    },
    {
      "@type": "WebSite",
      name: BRAND_FULL,
      url: SITE_ORIGIN,
    },
  ];
  if (pathname === "/faq") {
    graph.push({
      "@type": "FAQPage",
      mainEntity: FAQ_ITEMS.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

export function injectCrawlerMeta(html, pathname) {
  const meta = metaForPath(pathname);
  const title = escAttr(meta.title);
  const description = escAttr(meta.description);
  const canonical = escAttr(meta.canonical);
  const robots = escAttr(meta.robots);
  let out = html
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*(")/i, `$1${description}$2`)
    .replace(/(<meta\s+name="robots"\s+content=")[^"]*(")/i, `$1${robots}$2`)
    .replace(/(<meta\s+property="og:title"\s+content=")[^"]*(")/i, `$1${title}$2`)
    .replace(/(<meta\s+property="og:description"\s+content=")[^"]*(")/i, `$1${description}$2`)
    .replace(/(<meta\s+property="og:url"\s+content=")[^"]*(")/i, `$1${canonical}$2`)
    .replace(/(<meta\s+property="og:image"\s+content=")[^"]*(")/i, `$1${BRAND_OG_IMAGE}$2`)
    .replace(/(<meta\s+name="twitter:title"\s+content=")[^"]*(")/i, `$1${title}$2`)
    .replace(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/i, `$1${description}$2`)
    .replace(/(<meta\s+name="twitter:image"\s+content=")[^"]*(")/i, `$1${BRAND_OG_IMAGE}$2`)
    .replace(/(<link\s+rel="canonical"\s+href=")[^"]*(")/i, `$1${canonical}$2`);

  const jsonLd = `<script type="application/ld+json" data-crawler-seo>${safeJsonLd(structuredDataForPath(pathname))}</script>`;
  out = out.replace("</head>", `${jsonLd}\n</head>`);
  const businessInfo = businessInfoForPath(pathname);
  const summary = businessInfo
    ? `<noscript data-business-info>${businessInfo}</noscript>`
    : `<noscript data-crawler-summary><h1>${title}</h1><p>${description}</p></noscript>`;
  const root = businessInfo
    ? `<div id="root">${businessInfo}</div>`
    : `<div id="root"></div>`;
  out = out.replace('<div id="root"></div>', `${root}${summary}`);
  return out;
}
