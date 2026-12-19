import { publicBundle } from "@/lib/content";
import { PUBLIC_SITE_ORIGIN } from "@/lib/site-constants";

function escapeText(value: string): string {
  return value.replace(/[\\,;]/gu, "\\$&").replace(/\r\n?|\n/gu, "\\n");
}

export function GET() {
  const { name, links } = publicBundle.profile;
  const [given, ...family] = name.split(" ");
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeText(family.join(" "))};${escapeText(given)};;;`,
    `FN:${escapeText(name)}`,
    `URL:${PUBLIC_SITE_ORIGIN}/`,
  ];

  // Only export clean public profile URLs, even if the footer gains more links.
  for (const [label, pattern] of [
    ["LinkedIn", /^https:\/\/www\.linkedin\.com\/in\/[a-zA-Z0-9_-]+\/?$/u],
    ["GitHub", /^https:\/\/github\.com\/[a-zA-Z0-9-]+\/?$/u],
  ] as const) {
    const href = links.find((link) => link.label === label)?.href;
    if (href && pattern.test(href)) lines.push(`URL:${href}`);
  }
  lines.push("END:VCARD", "");
  return new Response(lines.join("\r\n"), {
    headers: {
      "content-type": "text/vcard; charset=utf-8",
      "content-disposition": 'attachment; filename="anish-shah.vcf"',
      "x-robots-tag": "noindex, nofollow, noarchive",
    },
  });
}
