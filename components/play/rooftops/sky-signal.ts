import type { StudyId } from "@/lib/play-side-projects";
import comparison from "../../../content/presentation/play-cedar-screen.v1.json" with { type: "json" };
import samples from "../../../content/presentation/play-projects.v1.json" with { type: "json" };

// A 12 × 6 sign, read from the top left. Negative cells are warnings.
// Only the small result is sent back to the room, never a file or audio stream.
export type SkySignal = {
  study: StudyId;
  lights: number[];
  effect?: "train" | "rain";
};

const { cedar, road, hold } = samples;
const brightest = Math.max(...road.cases.flatMap(c => [...c.candidate, ...c.baseline]));
const ridge = [2, 3, 5, 4, 2, 1, 2, 3, 4, 6, 4, 2];
const grid = (light: (x: number, y: number) => number) =>
  Array.from({ length: 72 }, (_, i) => light(i % 12, 5 - Math.floor(i / 12)));

export function skySignal(study: StudyId, value: string): SkySignal {
  const index = Number(value);
  switch (study) {
    case "naviwatch":
      // The hands, workout, weekly mileage, voice prompt and reply each
      // have a distinct skyline pattern. No sound is sampled.
      return { study, lights: grid((x, y) => {
        if (value === "face") return +(Math.abs(Math.hypot((x - 5.5) / 2, y - 2.5) - 2.5) < .5 || (x === 6 && y >= 2));
        if (value === "today") return +(y < [1, 4, 2, 4, 2, 4, 2, 4, 1, 1, 1, 1][x]);
        if (value === "week") return +(x < 4 && y > 0 && y < 5);
        if (value === "answer") return +(x % 3 !== 2 && y < 4);
        return +(Math.abs(y - 2.5) < [1, 2, 3, 1, 0, 2, 1, 2, 1, 0, 2, 1][x]);
      }) };
    case "pedal-partner": {
      // The bat lifts its wings on the level-up screen.
      if (value === "screen" || value === "pet" || value === "level") {
        const bat = ["000010010000", "000011110000", "001111111100", "011010010110", "100011110001", "000001100000"];
        return { study, lights: grid((x, y) => +bat[(value === "level" && (x < 4 || x > 7)) ? y : 5 - y][x]) };
      }
      return { study, lights: grid((x, y) => {
        if (value === "tune") return +(x === 5 || x === 6 || y === 2);
        if (value === "bend") return +(y === Math.round(2 + 2 * Math.sin(x / 3)));
        if (value === "inside") return +(y % 2 === 1 && x > 0 && x < 11);
        if (value === "jacks") return +(Math.abs(Math.hypot(x % 6 - 2.5, y - 2.5) - 2) < .6);
        const angle = (index || 0) * Math.PI / 12;
        return +((y === 1 || y === 4) && x >= 1 && x <= 10 ||
          x === Math.round(5.5 + 5 * Math.cos(angle)) && y === Math.round(2.5 + 2.5 * Math.sin(angle)));
      }) };
    }
    case "home-pi":
      return { study, lights: grid((x, y) => {
        if (value === "lit" || value === "dark") return +(value === "lit" && Math.hypot((x - 5.5) / 2, y - 2.5) < 2.4);
        if (y < 1 || y > 4 || x % 3 === 2) return 0;
        return index && x >= 3 ? -1 : 1;
      }) };
    case "at-the-station":
      return index === 1
        ? { study, effect: "train", lights: grid((x, y) => +(y === 2 || (y === 4 && x % 4 !== 3))) }
        : { study, lights: grid((x, y) => (Math.abs(x - 5) === y && y < 4 ? -1 : 0)) };
    case "chord-positions": {
      // Two windows per string. Shift the six-fret window for high voicings.
      const offset = /[789]/.test(value) ? 4 : 0;
      return { study, lights: grid((x, y) => {
        const fret = Number(value[Math.floor(x / 2)]);
        return fret === 0 && y === 0 ? .4 : +(fret === y + 1 + offset);
      }) };
    }
    case "orbit": {
      if (value === "left" || value === "right" || value === "center") {
        const center = value === "left" ? 2 : value === "right" ? 9 : 5;
        return { study, lights: grid((x, y) => Math.abs(x - center) > 1 ? 0 :
          value !== "left" && y >= 3 ? -1 : 1) };
      }
      const t = Math.max(0, Math.min(40, index)) / 40;
      const center = 11 * t;
      // A bright moving viewfinder traces the rehearsed camera arc.
      return { study, lights: grid((x, y) => {
        const arc = 1 + 3 * Math.sin(Math.PI * x / 11);
        const distance = Math.hypot(center - x, arc - y);
        return distance < 1.2 ? 1 : x <= center && Math.abs(arc - y) < .6 ? .35 : 0;
      }) };
    }
    case "hero-hold": {
      const seconds = (index ? hold.after : hold.before).durationSeconds;
      return { study, lights: grid((x, y) => +(x >= 2 && x < seconds + 2 && (y === 2 || y === 3))) };
    }
    case "sunrise":
      return { study, lights: grid((x, y) => y >= ridge[x] ? 0 :
        y === ridge[x] - 1 || index === 2 ? 1 : index === 1 && (x + y) % 2 === 0 ? .65 : 0) };
    case "three-keys":
      // Five frames between two rows of sprocket holes.
      return { study, lights: grid((x, y) => y === 0 || y === 5
        ? +(x % 2 === 0) : +(x === 1 + index * 2 || x === 2 + index * 2)) };
    case "drop-d": {
      // Average all 64 recorded envelope bins across the twelve window columns.
      const peaks = Array.from({ length: 12 }, (_, x) => {
        const slice = value.slice(Math.floor(x * value.length / 12), Math.floor((x + 1) * value.length / 12));
        return [...slice].reduce((sum, v) => sum + parseInt(v, 16), 0) / (15 * slice.length);
      });
      return { study, lights: grid((x, y) => Math.min(1, Math.max(0, 6 * peaks[x] - y))) };
    }
    case "psp-listings":
      // Rows of titles, the three most common region tags, and a memory stick.
      return { study, lights: grid((x, y) => {
        if (!index) return +(x % 3 !== 2 && y !== 2);
        if (index === 1) return +(x % 4 !== 3 && y < [6, 4, 3][Math.floor(x / 4)]);
        return +(x >= 3 && x <= 8 && (y < 4 || x % 2 === 0));
      }) };
    case "cedar-trace": {
      const storms = comparison.illustrations[index].peakChanges;
      return { study, effect: "rain", lights: grid((x, y) => {
        if (x % 3 === 2 || y === 0 || y === 5) return 0;
        return storms[Math.floor(x / 3)] > cedar.limits.maximumPeakIncreaseCfs ? -1 : 1;
      }) };
    }
    case "lantern-crew":
      return { study, lights: grid((x, y) => +(y < Number(value[Math.floor(x / 2)]) * 3)) };
    case "namecode":
      return { study, lights: grid((x, y) => {
        const radius = Math.hypot((x - 5.5) / 2, y - 2.5);
        if (radius > 2.9 || radius < 2 && (radius > 1 || value === "circle" || value === "miss")) return 0;
        return value === "miss" ? -1 : 1;
      }) };
    case "ridgeway": {
      const strip = road.cases[index].candidate;
      return { study, lights: grid((x, y) => y > 0 && y < 5 ? Math.sqrt(strip[x * 4 + y - 1] / brightest) : 0) };
    }
  }
}
