import type { ReactNode } from "react";
import { rigShapes } from "@/lib/rig-artwork";
import type { RoomObjectId } from "./room-object-contract";

// Small orthographic impressions of the Room props, not provider logos.
const glyphById = {
  watch: <>
    <path d="M25 9 19 3m6 6 8-6M12 45l-2 4m37-4 2 4" />
    <rect x="5" y="11" width="53" height="34" rx="4" />
    <rect x="10" y="16" width="33" height="23" rx="4" fill="currentColor" fillOpacity=".16" />
    <path d="m15 28 6-2 5 4 5-7 6 3M49 30h4m-4 4h4m-4 4h4" />
    <circle cx="51" cy="20" r="2.4" fill="currentColor" />
  </>,
  read: <>
    <path d="M12 48V13L32 5l20 8v35M9 48h46M13 28h38M13 43h38" />
    <path d="M17 26v-9h6v9m4 0V14h6v12m4-1 4-10 5 2-4 9M17 41V31h5v10m4 0v-8h6v8m5 0V31h6v10m5 0v-8" fill="currentColor" fillOpacity=".22" />
    <path d="M21 19h-3m13-2h-3m11 17h4m-16 2h4" />
  </>,
  listen: <>
    <path d="M21 12V8h20v4m-22 36h26" />
    <rect x="12" y="12" width="40" height="34" rx="3" />
    <rect x="17" y="17" width="30" height="10" rx="2" fill="currentColor" fillOpacity=".22" />
    <path d="M21 22h3l2-2 3 4 3-2h9M23 41h18M20 16v-3m5 3v-3m5 3v-3" />
    <circle cx="25" cy="34" r="2.5" /><circle cx="39" cy="34" r="2.5" />
  </>,
  collect: <>
    <path d="m9 30 6-8h35l6 8-4 17H12z" fill="currentColor" fillOpacity=".14" />
    <path d="M20 26a14 14 0 1 1 28 0" />
    <path d="M16 25a15 15 0 0 1 9-15m19 0a15 15 0 0 1 9 15" />
    <path d="M29 25a5 5 0 0 1 10 0M9 30h47M15 36h34m-33 5h32" />
    <path d="M26 33h12v5H26z" fill="currentColor" />
  </>,
  play: <>
    <rect x="5" y="8" width="33" height="27" rx="3" />
    <rect x="10" y="13" width="23" height="15" rx="2" fill="currentColor" fillOpacity=".22" />
    <path d="m14 17 4 3-4 3m7 0h7m-8 12v5m-8 0h16m-19 8 4-5h22l4 5z" />
    <rect x="43" y="10" width="15" height="37" rx="2" />
    <path d="M47 16h7m-7 5h7m-7 5h7" /><circle cx="50.5" cy="39" r="2" fill="currentColor" />
  </>,
  move: <>
    <path d="m6 42 26-14h22l4 8-26 13H6z" fill="currentColor" fillOpacity=".16" />
    <path d="m8 43 26-11h17L28 45H8m26-17L43 9m9 20 5-16m-25 15 7-12H26" />
    <path d="m38 9 5-5 14 4 1 6z" fill="currentColor" fillOpacity=".22" />
    <path d="M44 8l8 2M14 43l18-9m-12 9 17-9m-11 9 17-9" />
  </>,
  travel: <>
    <circle cx="32" cy="22" r="15" fill="currentColor" fillOpacity=".16" />
    <path d="M19 13c4 2 4 5 8 5l4-3 4 4-3 5-6 2 2 7" />
    <path d="M37 10l4 5-1 5 6 2m-8 5-1 6" />
    <path d="M17 7a21 21 0 1 0 30 30M17 7l3 3m27 27 3 3M32 43v6m-11 1h22" />
  </>,
  rig: <g transform="translate(3 7) scale(.36)" strokeWidth="4">
    {[0, 28].map((x, i) => <g key={x} transform={`translate(${x} ${i * 7})`}><path d={rigShapes.directoryGuitar} fill="currentColor" stroke="none"/><path d="M23 17v62" stroke="var(--room-card-surface)" strokeWidth="3"/></g>)}
    <rect x="76" y="21" width="76" height="25" rx="3" />
    <path d="M80 37h68m-60 0v7m10-7v7m10-7v7m10-7v7m10-7v7m10-7v7" />
    <rect x="113" y="59" width="39" height="42" rx="3" fill="currentColor" fillOpacity=".18" />
    <path d="M123 59v-6h19v6m-25 10h31M70 95h29" />
    <rect x="65" y="67" width="39" height="34" rx="3" />
    {[71, 82, 93].map(x => <rect key={x} x={x} y="73" width="6" height="13" fill="currentColor" stroke="none" />)}
  </g>,
} satisfies Record<RoomObjectId, ReactNode>;

export function RoomObjectGlyph({ id, className }: { id: RoomObjectId; className: string }) {
  return <svg className={className} viewBox="0 0 64 54" aria-hidden="true" focusable="false"
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {glyphById[id]}
  </svg>;
}
