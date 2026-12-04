"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

/** SVG <a>.target is an SVGAnimatedString, not the HTML link target string. */
export function RigFigureLink({ href, children, ...props }: ComponentProps<"a"> & { href: string }) {
  const router = useRouter();
  return (
    <Link {...props} href={href} replace scroll={false} prefetch={false} onClick={(event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
          event.ctrlKey || event.shiftKey || event.altKey) return;
      // Keep the Room entry directly behind this screen. In particular, a
      // device's fragment link must not add a native extra history entry.
      event.preventDefault();
      router.replace(href, { scroll: false });
    }}>
      {children}
    </Link>
  );
}
