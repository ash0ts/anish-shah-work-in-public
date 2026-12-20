import { Fragment } from "react";
import { SITE_COPY } from "@/lib/copy";
import { builds, cards, change, limit, packs, quotes } from "./Commander.deck";
import styles from "./Commander.module.css";

const copy = SITE_COPY.play;
const money = (cents: number) => `$${(Math.abs(cents) / 100).toFixed(2)}`;
const prices = Object.keys(quotes) as (keyof typeof quotes)[];
const notes = ["gap", "filled", "watch-filled", "both"] as const;
const bins = ["0–1", "2", "3", "4", "5", "6+"];

type Card = keyof typeof cards;
const roster = Object.keys(cards) as Card[];

function CardPrice({ card }: { card: Card }) {
  if (card !== "wickkeeper") return <span>{money(cards[card].cents)}</span>;
  return prices.map(quote => (
    <span key={quote} data-quote={quote}>{quotes[quote] === null ? copy["projects-lantern-unknown"] : money(quotes[quote])}</span>
  ));
}

function role(card: Card) {
  if (card === "wickkeeper") return copy["projects-commander"];
  if (card === "oilbank") return copy["projects-lantern-land"];
  return `${cards[card].mana} ${copy["projects-lantern-mana"]}`;
}

// Original cut-paper illustrations, in the order of visual-2026/tabletop/art.py.
// Browsing a card never adds it to the deck.
function Artwork({ card }: { card: Card }) {
  const path = card === "wickkeeper" ? card : "lantern/" + card;
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt="" loading="lazy" width="280" height="324" src={`/assets/play/projects/${path}.svg`} />;
}

function Gallery() {
  return (
    <fieldset className={styles.gallery}>
      <legend>{copy["projects-lantern-browse"]}</legend>
      <div className={styles.hand}>
        {roster.map(card => {
          const name = copy[`projects-lantern-${card}`];
          const id = "inspect-" + card;
          return (
            <Fragment key={card}>
              <input type="radio" name="inspect" id={id} defaultChecked={card === "wickkeeper"}
                aria-label={name} aria-describedby={id + "-caption"} />
              <label htmlFor={id} title={name}><Artwork card={card} /></label>
              <figure className={styles.foil} data-portrait={card}>
                <Artwork card={card} />
                <figcaption>
                  {name}
                  <span id={id + "-caption"}>
                    {role(card)} · <CardPrice card={card} />
                    {builds.map(({ held }, index) => (
                      <span key={index} data-build={index}> · {copy[held.has(card) ? "projects-lantern-owned" : "projects-lantern-available"]}</span>
                    ))}
                  </span>
                </figcaption>
              </figure>
            </Fragment>
          );
        })}
      </div>
    </fieldset>
  );
}

function Curve() {
  return (
    <div className={styles.chart}>
      <strong>{copy["projects-lantern-curve"]}</strong>
      {builds.map(({ curve }, index) => (
        <dl key={index} className={styles.curve} data-build={index}
          data-lantern-state={index} data-curve={curve.join("")}>
          {curve.map((count, i) => (
            <div key={bins[i]}>
              <dt>{bins[i]}</dt>
              <dd>{count}<i aria-hidden="true" style={{ height: `${count * 1.2}rem` }} /></dd>
            </div>
          ))}
        </dl>
      ))}
    </div>
  );
}

function Budget() {
  return (
    <div role="status" aria-atomic="true">
      {builds.map(({ price, held }, index) => (
        <div key={index} data-build={index}>
          {prices.map(quote => {
            const { known, balance } = price(quote);
            const over = balance !== null && balance < 0;
            return (
              <div key={quote} data-quote={quote} className={over ? styles.over : undefined}>
                <dl className={styles.totals}>
                  <div><dt>{copy["projects-lantern-budget"]}</dt><dd>{money(limit)}</dd></div>
                  <div><dt>{balance === null ? copy["projects-lantern-known"] : copy["projects-lantern-spent"]}</dt>
                    <dd>{money(known)}</dd></div>
                  <div><dt>{copy["projects-lantern-count"]}</dt><dd>{held.size}</dd></div>
                  <div>
                    <dt>{balance === null ? copy["projects-lantern-balance"] :
                      over ? copy["projects-lantern-over"] : copy["projects-lantern-left"]}</dt>
                    <dd>{balance === null ? copy["projects-lantern-unknown"] : money(balance)}</dd>
                  </div>
                </dl>
                <span className={styles.meter} aria-hidden="true">
                  <i style={{ width: `${Math.min(100, known * 100 / limit)}%` }} />
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function Package({ pack }: { pack: keyof typeof packs }) {
  return (
    <label className={styles.pack} htmlFor={`lantern-${pack}`}>
      <input type="checkbox" id={`lantern-${pack}`} value={pack} data-sky-value={pack} />
      <span>
        <strong>{copy[`projects-lantern-${pack}`]}</strong>
        {packs[pack].map(key => copy[`projects-lantern-${key}`]).join(" · ")}
      </span>
      {builds.map((_, index) => {
        const delta = change(index, pack);
        return <b key={index} data-build={index}>{delta < 0 ? "−" : "+"}{money(delta)}</b>;
      })}
    </label>
  );
}

function PriceSelector() {
  return (
    <fieldset className={styles.price}>
      <legend>{copy["projects-lantern-price"]}</legend>
      {prices.map(quote => (
        <label key={quote} htmlFor={`lantern-${quote}`}>
          <input type="radio" name="lantern-price" id={`lantern-${quote}`} value={quote} defaultChecked={quote === "listed"} />
          <span>{quote === "listed" ? money(quotes.listed) :
            quote === "free" ? copy["projects-lantern-free"] : copy["projects-lantern-unknown"]}</span>
        </label>
      ))}
    </fieldset>
  );
}

function Inventory() {
  return (
    <details className={styles.inventory}>
      <summary>{copy["projects-lantern-start"]}</summary>
      <ul>
        {roster.map(card => (
          <li key={card} data-card={card}>
            <span>{copy[`projects-lantern-${card}`]} <span>· {role(card)}</span></span>
            <CardPrice card={card} />
          </li>
        ))}
      </ul>
      <Curve />
    </details>
  );
}

export function Lantern({ standalone = false }: { standalone?: boolean } = {}) {
  const Heading = standalone ? "h1" : "h2";
  return (
    <div className={styles.deck} data-lantern-deck="">
      <header className={styles.heading}>
        <div>
          <span>{copy["projects-commander"]}</span>
          <Heading id="rooftop-title">{copy["projects-lantern"]}</Heading>
        </div>
        <p>{copy["projects-lantern-about"]}</p>
      </header>
      <div className={styles.layout}>
        <Gallery />
        <div className={styles.ledger}>
          <p className={styles.goal}>{copy["projects-lantern-intro"]}</p>
          <Budget />
          <Package pack="support" />
          <Package pack="watch" />
          <div className={styles.note} aria-live="polite">
            {notes.map((note, index) => <p key={note} data-build={index}>{copy[`projects-lantern-${note}`]}</p>)}
            <p data-quote="missing">{copy["projects-lantern-missing"]}</p>
          </div>
          <PriceSelector />
          <Inventory />
        </div>
      </div>
    </div>
  );
}
