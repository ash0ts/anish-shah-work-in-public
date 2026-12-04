import { SITE_COPY } from "@/lib/copy";
import type { GearItem } from "@/types/gear";

export function rigCopy(key: string) {
  if (!(key in SITE_COPY.play)) throw new Error(`Unknown rig copy: ${key}`);
  return SITE_COPY.play[key as keyof typeof SITE_COPY.play];
}

// Compact faceplate names. The full model is always available in inspection.
const faceplates: Record<string, string> = {
  "greer-lightspeed": "Lightspeed",
  "empress-paraeq": "ParaEQ",
  "boss-ns2": "NS-2",
  "harmonic-tremolo-unconfirmed": "Harmonic Trem",
  "genx14-adapter": "24 V",
  "schmidt-connector-box": "A–H",
  "schmidt-rear-patchbay": "PATCH",
};

export function faceplateName(item: GearItem) {
  return faceplates[item.id] ?? item.model;
}
