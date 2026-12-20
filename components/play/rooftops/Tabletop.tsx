import { SITE_COPY } from "@/lib/copy";
import styles from "./Tabletop.module.css";

const copy = SITE_COPY.play;
// Draw each of the 20 marks on the shared Namecode board on the same grid.
// Same one-turn fixture as visual-2026/tabletop/symbols.py. The hidden
// colors are local game data. Only the selected tile is uncovered.
const ring = "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18";
type Tile = { id: string; owner: "blue" | "red" | "neutral" | "assassin"; d: string; solid?: boolean };
const board = [
  { id: "diamond", owner: "red", d: "M12 2 22 12 12 22 2 12Z" },
  { id: "cross", owner: "neutral", d: "M9 4h6v5h5v6h-5v5H9v-5H4V9h5Z", solid: true },
  { id: "triangle", owner: "blue", d: "M12 3 22 20H2Z" },
  { id: "barcode", owner: "blue", d: "M4 4v16M7 4v16M11 4v16M14 4v16M20 4v16" },
  { id: "square", owner: "red", d: "M4 4h16v16H4Z" },
  { id: "circle", owner: "neutral", d: ring },
  { id: "clover", owner: "red", d: "M12 6C6-2-2 6 6 12c-8 6 0 14 6 6 6 8 14 0 6-6 8-6 0-14-6-6Z", solid: true },
  { id: "pick", owner: "blue", d: ring + "M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8" },
  { id: "honeycomb", owner: "red", d: "M2 12 7 4h10l5 8-5 8H7Z" },
  { id: "spark", owner: "blue", d: "M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2Z", solid: true },
  { id: "moon", owner: "blue", d: ring + "M12 3v18a9 9 0 0 1 0-18", solid: true },
  { id: "kite", owner: "red", d: "M12 2 19 9 12 22 5 9ZM5 9h14M12 2v20" },
  { id: "grid", owner: "neutral", d: "M3 3h18v18H3ZM9 3v18M15 3v18M3 9h18M3 15h18" },
  { id: "funnel", owner: "blue", d: "M3 4h18l-9 16Z" },
  { id: "peaks", owner: "assassin", d: "M2 19 8 7 14 19ZM10 11l4-7 8 15h-8" },
  { id: "arrow", owner: "red", d: "M4 20 20 4M6 4h14v14" },
  { id: "wave", owner: "neutral", d: "M2 15q5-12 10-3t10-3" },
  { id: "sunset", owner: "blue", d: "M3 15a9 9 0 0 1 18 0ZM5 19h14" },
  { id: "gem", owner: "blue", d: "M3 9 7 4H17L21 9ZM3 13h18l-9 8Z", solid: true },
  { id: "window", owner: "red", d: "M3 3h18v18H3ZM3 12h18M12 3v18" },
] as const satisfies readonly Tile[];

const outcomes = [
  ["confirm", "done", "reveal"],
  ["miss", "miss", "neutral"],
  ["red", "red", "opponent"],
  ["assassin", "assassin", "loss"],
] as const;

function Captain() {
  return (
    <svg aria-hidden="true" viewBox="0 0 156 148" fill="none" stroke="currentColor"
      strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M82 54 119 11" />
      <circle fill="#ff805d" cx="119" cy="11" r="8" />
      <path fill="#ff7851" d="M20 49Q19 32 40 32h73q17 0 23 12l10 17v59q0 19-21 19H44l-22-15Z" />
      <rect x="12" y="36" width="119" height="94" rx="19" fill="#fff6df" />
      <rect x="23" y="48" width="97" height="53" rx="15" fill="currentColor" />
      <path stroke="#fef3cf" strokeWidth="10" d="M47 65v13m47-13v13" />
      <path stroke="#fef3cf" strokeWidth="3.5" d="M65 82q6 7 12 0" />
      <path d="M32 111h27m-27 9h27" strokeWidth="4" />
      <circle fill="#ff7653" cx="103" cy="115" r="9" />
      <path d="m103 115 4-4" strokeWidth="3" />
    </svg>
  );
}

function Board() {
  return (
    <fieldset className={styles.board}>
      <legend>{copy["projects-namecode-board"]}</legend>
      {board.map(tile => {
        const name = copy[`projects-namecode-${tile.id}`];
        return (
          <label key={tile.id} className={styles.card} htmlFor={`namecode-${tile.id}`} title={name}>
            <input type="radio" id={`namecode-${tile.id}`} name="namecode" value={tile.id}
              data-sky-value={tile.id} data-owner={tile.owner} aria-label={name} />
            <svg aria-hidden="true" viewBox="0 0 24 24"
              fill={"solid" in tile ? "currentColor" : "none"} fillRule="evenodd"
              stroke="currentColor" strokeWidth="2.15" strokeLinejoin="round">
              <path d={tile.d} />
            </svg>
          </label>
        );
      })}
    </fieldset>
  );
}

// The native form resets both the mark and its confirmation. No player,
// device or server is connected to this local, two-role example.
export function Namecode({ standalone = false }: { standalone?: boolean } = {}) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <div className={styles.game}>
      <header className={styles.heading}>
        <div>
          <span>{copy["projects-boxjack"]}</span>
          <Heading id="rooftop-title">{copy["projects-namecode"]}</Heading>
        </div>
        <p>{copy["projects-namecode-intro"]}</p>
      </header>
      <form className={styles.turn} autoComplete="off">
        <div className={styles.clue}>
          <Captain />
          <div>
            <span>{copy["projects-namecode-title"]}</span>
            <strong>{copy["projects-namecode-clue"]}</strong>
          </div>
        </div>
        <Board />
        <div className={styles.panel}>
          <span>{copy["projects-namecode-blue-team"]}</span>
          <div role="status" aria-atomic="true">
            <div data-step="clue"><strong>{copy["projects-namecode-first"]}</strong>{copy["projects-namecode-hint"]}</div>
            <div data-step="pending"><strong>{copy["projects-namecode-wait"]}</strong>{copy["projects-namecode-pending"]}</div>
            {outcomes.map(([id, status, hint]) => (
              <div key={id} data-step={id}>
                <strong>{copy[`projects-namecode-${status}`]}</strong>
                {copy[`projects-namecode-${hint}`]}
              </div>
            ))}
          </div>
          {outcomes.map(([id]) => (
            <label key={id} data-action={id}>
              <input type="checkbox" data-sky-value={id === "confirm" ? "confirm" : "miss"} />
              <span>{copy["projects-namecode-confirm"]}</span>
            </label>
          ))}
          <button type="reset">{copy["projects-namecode-start"]}</button>
        </div>
      </form>
    </div>
  );
}

export { Lantern } from "./Commander";
