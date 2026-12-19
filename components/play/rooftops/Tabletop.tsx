import { SITE_COPY } from "@/lib/copy";
import styles from "./Tabletop.module.css";

const copy = SITE_COPY.play;
// Draw each of the 20 marks on the shared Namecode board on the same grid.
// Only the two rings belong to this particular clue.
const ring = "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18";
const board = [
  { d: "M12 2 22 12 12 22 2 12Z" },
  { d: "M9 4h6v5h5v6h-5v5H9v-5H4V9h5Z", solid: true },
  { d: "M12 3 22 20H2Z" },
  { d: "M4 4v16M7 4v16M11 4v16M14 4v16M20 4v16" },
  { d: "M4 4h16v16H4Z" },
  { d: ring, choice: "circle" },
  { d: "M12 6C6-2-2 6 6 12c-8 6 0 14 6 6 6 8 14 0 6-6 8-6 0-14-6-6Z", solid: true },
  { d: ring + "M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8", choice: "pick" },
  { d: "M2 12 7 4h10l5 8-5 8H7Z" },
  { d: "M12 2Q13 11 22 12Q13 13 12 22Q11 13 2 12Q11 11 12 2Z", solid: true },
  { d: ring + "M12 3v18a9 9 0 0 1 0-18", solid: true },
  { d: "M12 2 19 9 12 22 5 9ZM5 9h14M12 2v20" },
  { d: "M3 3h18v18H3ZM9 3v18M15 3v18M3 9h18M3 15h18" },
  { d: "M3 4h18l-9 16Z" },
  { d: "M2 19 8 7 14 19ZM10 11l4-7 8 15h-8" },
  { d: "M4 20 20 4M6 4h14v14" },
  { d: "M2 15q5-12 10-3t10-3" },
  { d: "M3 15a9 9 0 0 1 18 0ZM5 19h14" },
  { d: "M3 9 7 4H17L21 9ZM3 13h18l-9 8Z", solid: true },
  { d: "M3 3h18v18H3ZM3 12h18M12 3v18" },
];
// From the clue, two presses in either direction pick and confirm that card.
// Keep the radio group in this order so both branches work without scripting.
const steps = [
  { id: "miss", action: copy["projects-namecode-confirm"], status: copy["projects-namecode-miss"], line: copy["projects-namecode-neutral"] },
  { id: "circle", action: copy["projects-namecode-circle"], status: copy["projects-namecode-wait"], line: copy["projects-namecode-circle-pending"] },
  { id: "clue", action: copy["projects-namecode-start"], status: copy["projects-namecode-first"], line: copy["projects-namecode-hint"] },
  { id: "pick", action: copy["projects-namecode-pick"], status: copy["projects-namecode-wait"], line: copy["projects-namecode-pending"] },
  { id: "confirm", action: copy["projects-namecode-confirm"], status: copy["projects-namecode-done"], line: copy["projects-namecode-reveal"] },
];

export function Namecode() {
  return (
    <div className={styles.turn}>
      <div className={styles.board} aria-hidden="true">
        {board.map(({ d, solid, choice }) => {
          const symbol = (
            <svg viewBox="0 0 24 24" fill={solid ? "currentColor" : "none"} fillRule="evenodd"
              stroke="currentColor" strokeWidth="2.15" strokeLinejoin="round">
              <path d={d} />
            </svg>
          );
          return choice ? (
            <label key={d} className={styles.card} htmlFor={`namecode-${choice}`}>{symbol}</label>
          ) : <span key={d}>{symbol}</span>;
        })}
      </div>
      <fieldset className={styles.steps}>
        <legend>
          <svg viewBox="0 0 48 40" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M27 10 34 2M6 14q-4 6-1 12m37-12q4 6 1 12" />
            <rect x="10" y="9" width="28" height="27" rx="6" fill="#fff8e6" />
            <rect x="14" y="13" width="20" height="12" rx="4" fill="currentColor" />
            <path stroke="#fff8e6" d="M20 17v3m8-3v3" />
            <path d="M15 30h7" /><circle cx="30" cy="30" r="2.5" fill="#ff7956" />
          </svg>
          {copy["projects-namecode-clue"]}
        </legend>
        <div className={styles.actions}>
          {steps.map(({ id, action }) => (
            <label key={id} data-action={id}>
              <input type="radio" name="namecode" value={id} data-sky-value={id} id={`namecode-${id}`}
                defaultChecked={id === "clue"} aria-label={action} />
              <span>{action}</span>
            </label>
          ))}
          <span aria-hidden="true">{copy["projects-namecode-confirm"]}</span>
        </div>
        <div className={styles.messages} aria-live="polite" aria-atomic="true">
          {steps.map(({ id, status, line }) => (
            <div key={id} data-step={id}><strong>{status}</strong>{line}</div>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export { Lantern } from "./Commander";
