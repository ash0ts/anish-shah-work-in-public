import { useId } from "react";
import { SITE_COPY } from "@/lib/copy";
import comparison from "@/content/presentation/play-cedar-screen.v1.json";
import samples from "@/content/presentation/play-projects.v1.json";
import styles from "./Fieldwork.module.css";

const copy = SITE_COPY.play;
const creek = [[49,185], [88,185], [203,126], [328,127], [526,230], [502,244],
  [320,150], [211,147], [108,202], [60,212], [32,208], [32,239], [49,248]];
const walk = [[149,132], [212,99], [300,146], [344,122], [550,235], [522,251],
  [343,154], [254,203], [327,243], [261,279], [183,237], [210,222], [230,234],
  [255,220], [213,198], [269,167], [213,137], [176,150]];

// Positions are illustrative. Only the number of new units at each of the
// four slots comes from the synthetic SWMM design, never their footprint.
const locations = {
  beds: [[104, 222], [138, 241], [172, 260], [206, 279]],
  pavement: [[302, 183], [265, 203], [228, 223]],
  gardens: [[466, 244], [428, 265], [390, 286], [352, 307]],
  barrels: [[272, 164], [442, 189], [341, 267], [290, 155], [461, 199], [359, 258]],
};

export function Neighborhood({ cover = false } = {}) {
  const id = useId();
  return (
    <figure className={cover ? undefined : styles.village}>
      <svg viewBox="0 0 600 405" role="img" aria-label={copy["projects-cedar-village"]}>
        <defs>
          <g id={id + "house"}>
            <path d="M-65,-7L0,28 110,-31 50,-65Z" fill="#356b52" opacity=".3" />
            <path d="M-62,-57L-31,-77 0,-23V27L-62,-7Z" fill="#fff0bc"/>
            <path d="M0,-23L63,-57V-7L0,27Z" fill="#d6a77a" />
            <path d="M-72,-55L-32,-83 8,-17 71,-51 31,-117 -8,-89Z" fill="#aa4132"/>
            <path d="M-32,-83L31,-117 71,-51 8,-17Z" fill="currentColor"/>
            <path d="M-72,-55L-32,-83 8,-17" stroke="#772f2a" strokeWidth="4" fill="none"/>
            <path d="M-17,-59L46,-93M-5,-39L57,-72" stroke="#fff1c4" strokeWidth="1.8" opacity=".36"/>
            <path d="M-53,-37L-37,-28V7L-53,-2Z M-28,-25L-12,-16V2L-28,-7Z M12,-16L28,-25V-7L12,2Z M39,-31L55,-40V-22L39,-13Z" fill="#153f4d" />
            <path d="M-33,-47L-24,-42V-54L-33,-59Z" fill="#99543d"/>
            <path d="M-64,-9L1,25 63,-8" fill="none" stroke="#b97655" strokeWidth="4"/>
          </g>
          <g id={id + "pine"}>
            <ellipse cx="10" cy="0" rx="22" ry="7" transform="rotate(-20)" fill="#215641" opacity=".27"/>
            <path d="M0,0V-25" stroke="#603f28" strokeWidth="5"/>
            <path d="M0,-75L-21,-17Q0,0 21,-17Z" fill="currentColor"/>
            <path d="M0,-75V-9Q10,-9 21,-17Z" fill="#154f41" opacity=".65"/>
          </g>
          <g id={id + "barrels"}>
            <path d="M-8,-17V0Q0,9 8,0V-17Z" fill="#096ebe"/>
            <path d="M0,-15V4Q6,4 8,0V-17Z" fill="#174777"/>
            <ellipse cy="-17" rx="8" ry="4" fill="#8bd7ff" stroke="#115883" strokeWidth="2"/>
            <path d="M-8,-7Q0,0 8,-7" stroke="#72c6f5" strokeWidth="2" fill="none"/>
          </g>
          <g id={id + "pavement"}>
            <path d="M-36,0L0,-20 36,0 0,20Z" fill="#eee6cf" stroke="#775c4a" strokeWidth="2"/>
            <path d="M-24,7L12,-13M-12,13L24,-7M-18,-10L18,10" stroke="#987e62" strokeWidth="2"/>
          </g>
          <g id={id + "beds"}>
            <path d="M-30,0L4,-19 30,-5V4L-4,23 -30,9Z" fill="#884b31"/>
            <path d="M-30,0L4,-19 30,-5 -4,14Z" fill="#448455" stroke="#ffb364" strokeWidth="4"/>
            <path d="M-8,2L-17,-12 -7,-6 -3,-17 -1,-1 11,-13 6,1Z" fill="#c9e544"/>
          </g>
          <g id={id + "gardens"}>
            <ellipse rx="30" ry="14" fill="#378650" />
            <ellipse cy="-4" rx="24" ry="9" fill="#267052"/>
            <path d="M-11,-2L-19,-17 -7,-11 -3,-28 3,-10 16,-24 12,-2Z" fill="#72b24e"/>
            <circle cx="-18" cy="-16" r="5" fill="#fff1bf"/><circle cx="12" cy="-19" r="6" fill="#fb7157"/>
            <circle cy="-26" r="6" fill="#ffd076"/>
          </g>
        </defs>
        <ellipse cx="307" cy="316" rx="264" ry="64" fill="#40695f" opacity=".09"/>
        <path d="M20,202L300,50 580,202V239L300,390 20,239Z" fill="#b17750"/>
        <path d="M300,390L580,239V202L300,352Z" fill="#855539"/>
        <path d="M20,207L300,358 580,207" stroke="#4e995c" strokeWidth="15" fill="none"/>
        <path d="M19,201L300,48 581,201 300,354Z" fill="#badb7b"/>
        <path d="M20,201L300,48 579,201 471,213 401,175 228,149 92,219Z" fill="#9bc367"/>
        <polygon points={creek.join(" ")} fill="#53b8ca"/>
        <path d="M73,193L104,189 201,137 230,137M367,165L458,212" fill="none" stroke="#beeef2" strokeWidth="3"/>
        <polygon points={walk.join(" ")} fill="#f1d39a"/>
        {[[254,96],[297,79],[330,96],[363,109],[389,127],[427,139],[456,153],[491,176],
          [515,194],[159,161],[126,187],[93,193],[152,204],[197,195],[272,322],[305,340],[327,316]].map(([x,y], i) => (
          <use key={x} href={"#" + id + "pine"} color={["#37864b","#177257","#54a452"][i%3]}
            transform={`translate(${x} ${y}) scale(${.66 + (i % 4) * .12})`} />
        ))}
        <use href={"#" + id + "house"} x="219" y="140" color="#ed6533"/>
        <use href={"#" + id + "house"} x="383" y="165" color="#fa873d"/>
        <use href={"#" + id + "house"} transform="translate(295 250) scale(.82)" color="#f47135"/>
        {comparison.illustrations.map((plan, index) => (!cover || plan.id === "ALT-006") && (
          <g key={plan.id} data-plan={index}>
            {(Object.keys(locations) as (keyof typeof locations)[]).map(type =>
              locations[type].slice(0, plan[type]).map(([x,y]) =>
                <use key={type + x} href={"#" + id + type} x={x} y={y} />
              )
            )}
          </g>
        ))}
      </svg>
      {!cover && comparison.illustrations.map((plan, index) => (
        <dl key={plan.id} data-plan={index} aria-label={copy["projects-cedar-units"]}>
          <div><dt>{copy["projects-cedar-beds"]}</dt><dd>{plan.beds}</dd></div>
          <div><dt>{copy["projects-cedar-paving"]}</dt><dd>{plan.pavement}</dd></div>
          <div><dt>{copy["projects-cedar-gardens"]}</dt><dd>{plan.gardens}</dd></div>
          <div><dt>{copy["projects-cedar-barrels"]}</dt><dd>{plan.barrels}</dd></div>
        </dl>
      ))}
    </figure>
  );
}

// Rotate the public Ridgeway grid a quarter turn to read along the road.
// Guild three has four 3 × 3 habitat cores. Compress the forest vertically,
// keeping the two highway columns and both verges inside the four-row mask.
const { road } = samples;
const maximum = Math.max(...road.cases.flatMap(({ baseline, candidate }) => [...baseline, ...candidate]));
const groves = [[80,60], [500,60], [80,330], [500,330]];
const patches = [[173,92],[245,73],[395,50],[425,102],[41,116],[483,114],[537,121],[574,79],
  [419,308],[376,336],[337,361],[228,317],[167,351],[29,314],[557,269],[473,275]];

export function Highway({ cover = false } = {}) {
  const id = useId();
  return (
    <figure className={cover ? undefined : styles.highway}>
      <svg viewBox="0 0 600 380" role="img" aria-label={copy["projects-road-figure"]}>
        <defs>
          <g id={id + "tree"}>
            <path d="M0,0 21,8 -3,6Z" fill="#0a392f" />
            <path d="M0,0V-12" stroke="#efd5a7" strokeWidth="3"/>
            <path d="M0,-39L-11,-18 -6,-18 -14,-6H14L7,-18 10,-18Z" fill="currentColor"/>
            <path d="M0,-39V-6H14L7,-18H10Z" fill="#174a36" opacity=".65"/>
          </g>
          <g id={id + "grove"}>
            <path d="M-68,-7Q-76,-39 -18,-34Q20,-45 55,-24Q86,10 42,27Q-34,49 -68,-7" fill="#52895a"/>
            {[[0,-3],[-43,4],[-22,13],[23,13],[47,6],[-5,27]].map(([x,y], i) =>
              <use key={x} x={x} y={y} color={i%2 ? "#91b959" : "#b4c957"} href={"#" + id + "tree"} />)}
          </g>
        </defs>
        <rect width="600" height="380" fill="#154737"/>
        <path fill="#205842" d="M0,0H365Q300,5 280,61Q273,97 180,100T0,138Z"/>
        <path fill="#205842" d="M600,380H112C301,325 332,273 370,303S570,255 600,270Z"/>
        <path fill="#205842" d="M356,0H600V135Q485,91 441,107T356,0ZM0,225Q71,303 147,288T286,380H0Z"/>
        {Array.from({length: 6}, (_,i) =>
          <g key={i} transform={`translate(${i*13} ${i*9})`} fill="none" stroke="#90c196" opacity=".24" strokeWidth="1.2">
            <path d="M-120,82Q42,105 158,51 T210,-70 M480,-90Q358,-10 500,38 T632,127"/>
            <path d="M-130,266 Q30,219 126,269 T260,428 M360,450Q295,340 490,300 T640,196"/>
          </g>)}
        {patches.map(([x,y], i) => <use key={x} href={"#" + id + "tree"} x={x} y={y}
          color={i % 2 ? "#458f58" : "#7ba951"}/>)}
        {groves.map(([x,y]) => <use key={x + y} href={"#" + id + "grove"} x={x} y={y} />)}
        <rect y="122" width="600" height="136" fill="#172c2b"/>
        <rect y="149" width="600" height="82" fill="#141f23"/>
        {road.cases.map(({id: scenario, baseline, candidate}, index) => (!cover || index === 0) && (
          <g key={scenario} data-case={index}>
            {[baseline,candidate].map((values, layer) => (!cover || layer === 1) && (
              <g key={layer} data-layer={layer}>
                {values.map((value, cell) => (
                  <rect key={cell} x={Math.floor(cell / 4) * 50 + 1} y={123 + (3 - cell % 4) * 34}
                    width="48" height="32" rx="3" fill="#ffca43" fillOpacity={value / maximum} />
                ))}
              </g>
            ))}
          </g>
        ))}
        <path d="M0,157h600M0,223h600" stroke="#ebffdd" strokeWidth="2"/>
        <path d="M0,190h600" stroke="#fffbcc" strokeWidth="4" strokeDasharray="14 10"/>
      </svg>
      {!cover && <figcaption>{copy["projects-map-key"]}</figcaption>}
    </figure>
  );
}
