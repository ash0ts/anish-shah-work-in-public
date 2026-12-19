import { RIG_OBJECT_CONTRACT, type RigObjectId } from "../../../lib/rig-object-contract.ts";

type Vec3 = [number, number, number];
type Point = [number, number];
export type RigRoomMesh = { indicators: number[]; positions: number[]; colors: number[]; objects: { id: RigObjectId; firstVertex: number; vertexCount: number }[] };

/** Original, unlit low-poly shapes. Editorial proportions, not hardware CAD.
 * One merged mesh, one material, no textures, network reads or inventory preload.
 * Pure arrays also let tests measure the actual geometry without a WebGL context.
 */
export function buildRigRoomMesh(): RigRoomMesh {
  const steps = buildRigRoomSteps();
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}

export function* buildRigRoomSteps(): Generator<void, RigRoomMesh> {
  const positions: number[] = [], colors: number[] = [];
  const indicators: number[] = [];
  const objects: RigRoomMesh["objects"] = [];
  const palette = new Map<number, Vec3>();
  let offset: Vec3 = [0, 0, 0];
  let pose: ((point: Vec3) => Vec3) | undefined;
  function linear(channel: number) {
    const s = channel / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  }
  function lightVertex([, y]: Vec3, r: number, g: number, b: number) {
    // Darken the feet where they meet the baked floor shadows. Use the
    // height above the room floor, including the shelf under the EP-35.
    const h = y + offset[1];
    const exposure = (.91 + .085*h) * (.36 + .64*Math.min(1, h/.155));
    colors.push(Math.min(1, r*exposure), Math.min(1, g*exposure), Math.min(1, b*exposure));
  }
  function triangle(a: Vec3, b: Vec3, c: Vec3, hex: number) {
    if (pose) {
      a = pose(a);
      b = pose(b);
      c = pose(c);
    }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    if (length < 1e-10) throw new Error("Degenerate rig face");
    // Amber on the lamp-facing bevels, a cooler rim from the high window.
    // Calculate both in the posed frame, including each guitar's lean.
    const key = Math.max(0, (-nx*.53 + ny*.67 + nz*.52) / length);
    const rim = Math.max(0, (nx*.39 + ny*.53 - nz*.75) / length);
    let rgb = palette.get(hex);
    if (!rgb) {
      rgb = [linear(hex >> 16 & 255), linear(hex >> 8 & 255), linear(hex & 255)];
      palette.set(hex, rgb);
    }
    // Same triangles and baked lighting, without temporary arrays or
    // repeated color-space conversion per face during the first scene mount.
    positions.push(a[0] + offset[0], a[1] + offset[1], a[2] + offset[2],
      b[0] + offset[0], b[1] + offset[1], b[2] + offset[2],
      c[0] + offset[0], c[1] + offset[1], c[2] + offset[2]);
    const r = rgb[0] * (.39 + .71*key + .17*rim);
    const g = rgb[1] * (.39 + .59*key + .29*rim);
    const bColor = rgb[2] * (.50 + .40*key + .59*rim);
    lightVertex(a,r,g,bColor);
    lightVertex(b,r,g,bColor);
    lightVertex(c,r,g,bColor);
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number, mount?: "base" | "back") {
    const p: Vec3[] = [[x-w/2,y-h/2,z-d/2],[x+w/2,y-h/2,z-d/2],[x+w/2,y+h/2,z-d/2],[x-w/2,y+h/2,z-d/2],
      [x-w/2,y-h/2,z+d/2],[x+w/2,y-h/2,z+d/2],[x+w/2,y+h/2,z+d/2],[x-w/2,y+h/2,z+d/2]];
    if (mount !== "back") strip(p[0],p[3],p[2],p[1],color);
    if (mount !== "base") strip(p[0],p[1],p[5],p[4],color);
    strip(p[4],p[5],p[6],p[7],color);
    strip(p[0],p[4],p[7],p[3],color);
    strip(p[1],p[2],p[6],p[5],color);
    strip(p[3],p[7],p[6],p[2],color);
  }
  // Front-facing strips for fret wire, strings and inlaid markings. The
  // thickness of these parts is below a pixel even when the camera zooms.
  function strip(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: number) {
    triangle(a, b, c, color);
    triangle(a, c, d, color);
  }
  function line(x: number, y: number, z: number, w: number, h: number, color: number) {
    strip([x-w/2,y-h/2,z], [x+w/2,y-h/2,z], [x+w/2,y+h/2,z], [x-w/2,y+h/2,z], color);
  }
  // Recessed backs are hidden inside the instrument or cabinet.
  function dial(x: number, y: number, z: number, radius: number, depth: number, face: number, edge: number, up = false) {
    function rim(i: number, dz: number): Vec3 {
      const angle = i * Math.PI / 4;
      const px = x + Math.cos(angle) * radius, dy = Math.sin(angle) * radius;
      return up ? [px,y+dz,z-dy] : [px,y+dy,z+dz];
    }
    const start = rim(0, depth);
    for (let i = 0; i < 8; i++) {
      const a = rim(i, depth), b = rim(i+1, depth);
      if (i > 0 && i < 7) triangle(start, a, b, face);
      if (depth) strip(rim(i,0), rim(i+1,0), b, a, edge);
    }
  }
  function profile(points: Point[], z:number, depth:number, color:number, bevel = 0, edge = color) {
    // Ear clipping preserves the guitars' concave waists and cutaways.
    const area = points.reduce((s,p,i)=>{const q=points[(i+1)%points.length];return s+p[0]*q[1]-q[0]*p[1];},0);
    const poly = area > 0 ? [...points] : [...points].reverse();
    // Offset along the adjacent edge normals so the carved rim stays the
    // same width through concave cutaways as it does on the lower bout.
    function inward(a: Point, b: Point): Point {
      const dx = b[0]-a[0], dy = b[1]-a[1], length = Math.hypot(dx,dy);
      return [-dy/length, dx/length];
    }
    const top = z + depth/2;
    const cap = !bevel ? poly : poly.map((point, i): Point => {
      const a = inward(poly[(i+poly.length-1)%poly.length],point);
      const b = inward(point,poly[(i+1)%poly.length]);
      const step = bevel / (1 + a[0]*b[0] + a[1]*b[1]);
      return [point[0]+(a[0]+b[0])*step, point[1]+(a[1]+b[1])*step];
    });
    const cross=(a:Point,b:Point,c:Point)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    const left=poly.map((_,i)=>i);
    while(left.length>2) {
      const ear=left.findIndex((b,i)=>{
        const a=left[(i+left.length-1)%left.length], c=left[(i+1)%left.length];
        return cross(cap[a],cap[b],cap[c])>1e-10 && !left.some(k=>k!==a&&k!==b&&k!==c&&
          cross(cap[a],cap[b],cap[k])>=0&&cross(cap[b],cap[c],cap[k])>=0&&cross(cap[c],cap[a],cap[k])>=0);
      });
      if(ear<0) throw new Error("Invalid rig silhouette");
      const a=left[(ear+left.length-1)%left.length],b=left[ear],c=left[(ear+1)%left.length];
      triangle([...cap[a],top],[...cap[b],top],[...cap[c],top],color);
      triangle([...poly[c],z-depth/2],[...poly[b],z-depth/2],[...poly[a],z-depth/2],color);
      left.splice(ear,1);
    }
    for(let i=0;i<poly.length;i++) {
      const j=(i+1)%poly.length, a=poly[i], b=poly[j];
      strip([...a,z-depth/2],[...b,z-depth/2],[...b,top-bevel],[...a,top-bevel],color);
      if (bevel) strip([...a,top-bevel],[...b,top-bevel],[...cap[j],top],[...cap[i],top],edge);
    }
  }
  function guitar(duo: boolean) {
    const finish = duo ? 0xd8b67f : 0x51466a;
    const binding = duo ? 0xf2d7a4 : 0x9286b8;
    const maple = duo ? 0xc39e73 : 0x876148;
    const ink = 0x191927;
    const chrome = 0xafb3c2;

    // Stagger the two cradles to leave a sightline between the instruments.
    // Pivot about the fretboard so the keys, strings and frets stay together.
    const angle = duo ? .19 : .365;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const turn = ([x,y,z]: Vec3): Vec3 => [x*cos+(z-.078)*sin, y, .078+(z-.078)*cos-x*sin];
    pose = turn;
    for (const sign of [-1,1]) {
      const foot = sign*.135;
      box(foot,.024,-.025,.055,.048,.342,0x46495c,"base");
      // A-frame rails converge on the padded rest behind the waist.
      profile([[foot-.018,.043],[foot+.018,.043],[sign*.05+.018,.59],
        [sign*.05-.018,.59]],-.097,.038,0x5a5b70);
      // Side profile of the foam-wrapped hook under each lower bout.
      pose = ([x,y,z]) => turn([z,y,-x]);
      profile([[.062,.045],[.018,.045],[-.041,.132],[-.12,.132],[-.12,.207],
        [-.086,.216],[-.077,.172],[.083,.172],[.083,.132],[.004,.132]],
      foot,.047,0x353347);
      pose = turn;
    }
    box(0,.592,-.091,.195,.053,.058,0x343446);

    const lean = duo ? .069 : .083;
    const c = Math.cos(lean), s = Math.sin(lean);
    pose = (point) => {
      const [x,y,z] = turn(point);
      return [x, .17+(y-.17)*c+z*s, z*c-(y-.17)*s];
    };

    // Rounded offset waist and short horns on the Duo. The FGN has a
    // longer upper horn and a deeper heel cut for the higher frets.
    const horns: Point[] = duo ? [
      [-.044,.759],[-.086,.78],[-.118,.844],[-.144,.869],[-.171,.869],
      [-.192,.843],[-.191,.793],[-.179,.728],[-.178,.679],
    ] : [
      [-.044,.752],[-.082,.774],[-.117,.834],[-.142,.929],[-.162,.971],
      [-.184,.99],[-.203,.945],[-.214,.87],[-.201,.791],[-.169,.695],
    ];
    const cutaway: Point[] = duo ? [
      [.171,.647],[.185,.712],[.186,.765],[.165,.788],[.142,.781],
      [.11,.745],[.074,.732],[.04,.735],
    ] : [
      [.17,.672],[.192,.753],[.19,.835],[.166,.878],[.144,.874],
      [.126,.826],[.104,.763],[.075,.738],[.046,.733],
    ];
    const bout: Point[] = duo ? [
      [-.191,.62],[-.233,.547],[-.259,.478],[-.27,.404],[-.264,.327],
      [-.24,.263],[-.197,.211],[-.139,.178],[-.066,.16],[.012,.151],
      [.078,.157],[.146,.176],[.197,.209],[.237,.26],[.256,.323],
      [.251,.394],[.23,.449],[.19,.515],[.171,.562],[.165,.604],
    ] : [
      [-.159,.631],[-.18,.58],[-.235,.493],[-.26,.425],
      [-.266,.36],[-.255,.301],[-.225,.242],[-.181,.199],[-.12,.166],
      [-.056,.153],[.018,.15],[.084,.157],[.154,.18],[.204,.216],
      [.239,.263],[.257,.314],[.26,.375],[.25,.432],[.22,.508],
      [.187,.573],[.171,.627],
    ];
    profile([...horns,...bout,...cutaway],.02,.10,finish,.014,binding);
    if (duo) {
      profile([[-.05,.738],[-.126,.813],[-.135,.72],[-.172,.595],[-.14,.526],
        [-.152,.42],[-.131,.352],[-.072,.31],[.011,.303],[.07,.338],
        [.092,.403],[.09,.528],[.141,.57],[.13,.616],[.048,.717]],
      .074,.009,0xf0e5cc,.004,0x997549);
    }

    const bridge = .412, nut = duo ? 1.493 : 1.55;
    profile([[-.05,.719],[.05,.719],[.037,nut],[-.037,nut]],.038,.073,maple);
    profile([[-.044,.721],[.044,.721],[.032,nut],[-.032,nut]],.078,.008,duo ? 0x996535 : 0x282434);
    const fret = (n: number) => bridge + (nut-bridge) * 2 ** (-n/12);
    for (let i = 1; i <= 21; i++) {
      const y = fret(i);
      line(0,y,.083,.089-.024*(y-.72)/(nut-.72),.006,duo ? 0xc39869 : 0x787280);
      if ([3,5,7,9,12,15,17,19,21].includes(i)) {
        for (const x of i === 12 ? [-.015,.015] : [0]) {
          dial(x,(fret(i-1)+y)/2,.083,.007,0,duo ? ink : 0xd0b790,0);
        }
      }
    }
    box(0,nut,.075,.072,.014,.031,0xe1d1b9,"back");
    profile(duo ? [
      [-.037,nut],[-.027,1.622],[-.051,1.739],[-.053,1.78],[-.032,1.807],
      [.011,1.812],[.046,1.783],[.061,1.72],[.074,1.545],[.037,nut],
    ] : [
      [-.037,nut],[-.051,1.82],[.058,1.877],[.076,1.866],[.068,1.596],[.037,nut],
    ],.033,.061,duo ? maple : finish,.009,binding);

    for (const y of [.51,.65]) {
      // Black Fluence covers on the FGN, pale single coils on the Duo.
      box(0,y,.079,.149,duo ? .047 : .083,.018,duo ? 0x715549 : 0x8583a1,"back");
      box(0,y,.089,.127,duo ? .032 : .068,.012,duo ? 0xfff4d8 : ink,"back");
      if (duo) {
        for (let i = 0; i < 6; i++) line((i-2.5)*.016,y,.0955,.009,.01,0x403946);
      } else {
        line(0,y+.027,.0955,.117,.005,0x4a5167);
      }
    }
    box(0,bridge,.08,.147,.052,.022,0x484454,"back");
    box(0,bridge,.092,.131,.045,.009,chrome,"back");
    for (let i = 0; i < 6; i++) {
      const saddle = (i-2.5)*.016, slot = (i-2.5)*.01;
      const y = nut + .046 + (5-i)*.044;
      const x = slot + .012;
      // Screw posts, shafts and keys form one six-in-line tuning bank.
      box((x+.091)/2,y,.037,.091-x,.012,.015,0x9094ac);
      box(.097,y,.037,.025,.027,.028,chrome);
      dial(x,y,.062,.013,.015,chrome,0x656782);
      box(saddle,bridge,.097,.012,.03,.011,i%2 ? 0x82899d : 0x575d70,"back");
      const r = .0016 - i*.00015;
      // Subpixel strings and wire use brushed mid-tones to avoid a row
      // of flashing white samples when the camera moves past the neck.
      const string = duo ? 0xd2b990 : 0x928e9c;
      strip([saddle-r,bridge,.103],[saddle+r,bridge,.103],[slot+r,nut,.091],[slot-r,nut,.091],string);
      strip([slot-r,nut,.091],[slot+r,nut,.091],[x-.01+r,y,.078],[x-.01-r,y,.078],string);
    }
    for (const y of [.37,.473]) {
      dial(.15,y,.069,.026,.033,duo ? chrome : 0x77798a,ink);
      line(.15,y+.011,.103,.005,.016,0xfff1cc);
    }
    dial(.098,.291,.071,.015,.009,ink,chrome);
    pose = undefined;
  }
  function amp(ep: boolean) {
    const w = ep ? .35 : .62, h = ep ? .43 : .58, d = ep ? .23 : .30;
    const face = d/2, side = w/2, top = h*.85;
    const body = ep ? 0xbac9b3 : 0xe27e38;
    const piping = ep ? 0xd2dfc9 : 0xffac54;
    const linen = ep ? 0x596959 : 0xb7986a;
    const weave = ep ? 0x44574f : 0x947551;
    const ivory = 0xf5e3b7;
    profile([[-side+.02,.017],[side-.02,.017],[side,.037],[side,h-.02],
      [side-.02,h],[-side+.02,h],[-side,h-.02],[-side,.037]],
    0,d,body,.012,piping);
    for (const sign of [-1,1]) {
      box(sign*w*.35,.012,0,.054,.024,d*.75,0x21242b,"base");
      box(sign*w*.18,h+.033,0,.025,.072,.033,0x35323b,"base");
      box(sign*w*.18,h+.004,0,.056,.014,.041,0xa8a8a5,"base");
    }
    box(0,h+.071,0,w*.39,.025,.033,0x303641);

    // Recessed grille cloth and contrasting baffle lip.
    line(0,h*.42,face+.001,w*.885,h*.665,weave);
    line(0,h*.42,face+.002,w*.83,h*.61,linen);
    const ribs = ep ? 7 : 13;
    for (let i = 0; i < ribs; i++) {
      const x = w*.77*(i/(ribs-1)-.5);
      line(x,h*.42,face+.003,.009,h*.606,weave);
      line(x+.007,h*.42,face+.003,.004,h*.606,ep ? 0x778775 : 0xceb280);
    }
    for (let i = 1; i < 10; i++) line(0,h*(.115+.061*i),face+.004,w*.824,.005,weave);
    box(ep ? w*.216 : 0,ep ? h*.21 : h*.615,face+.008,w*.31,h*.092,.012,ivory,"back");
    box(0,top,face+.008,w*.879,h*.151,.018,ivory,"back");
    // Amber pilot and pedalboard LEDs share the merged color buffer.
    const pilot = positions.length / 3;
    line(-w * .392, top, face + .020, .022, .024, 0xa04419);
    for (let v = pilot; v < positions.length / 3; v++) indicators.push(v);
    const knobs = ep ? 4 : 8;
    for (let i = 0; i < knobs; i++) {
      const x = w*.77*((i+.5)/knobs-.5);
      dial(x,top,face+.016,.018,.022,ep && i === knobs-1 ? 0xea7438 : 0x242736,0x555961);
      line(x,top+.009,face+.039,.004,.013,ivory);
    }
  }
  const builders: Record<RigObjectId, () => void> = {
    fgn: () => {offset=[-1.005,0,-.12];guitar(false);},
    duo: () => {offset=[-.445,0,-.26];guitar(true);},
    orange: () => {offset=[1.0,0,0];amp(false);},
    ep35: () => {offset=[.9,.71,-.23];amp(true);},
    board: () => {
      offset=[0,0,0];
      box(-.22,.10,.32,1.20,.16,.43,0x464d5f);
      box(-.22,.19,.32,1.15,.025,.40,0xaab0b1,"base");
      for (const x of [-.7,.26]) {
        box(x,.115,.538,.076,.067,.01,0xb5bdd0);
        box(x,.099,.547,.037,.047,.012,0x596274);
      }
      line(-.22,.155,.536,1.19,.009,0x202232);
      const enamel = [0x905f82,0xd69b50,0x428c7c,0x446795,0xb55447,0x695d89];
      for (const [i, color] of enamel.entries()) {
        const x = -.69+i*.18;
        box(x,.245,.22,.14,.085,.15,color,"base");
        dial(x,.287,.257,.017,.018,0xf6deb5,0x838093,true);
        for (const dx of [-.034,.034]) box(x+dx,.299,.184,.026,.026,.026,0x222530,"base");
      }
      box(-.22,.23,.422,1.06,.07,.149,0x292d3b,"base");
      for (let i = 0; i < 7; i++) {
        const x = -.68+i*.15;
        dial(x,.265,.45,.018,.016,0xeee3c8,0x717585,true);
        const start = positions.length / 3;
        line(x,.236,.497,.032,.016,0x675752);
        for (let v = start; v < positions.length / 3; v++) indicators.push(v);
      }
      box(-.35,.269,.389,.16,.008,.04,0x86bdbb,"base");
    },
    op1: () => {
      offset=[.35,0,-.23];box(.2,.7,0,1.2,.055,.34,0x76654f);
      for(const x of [-.3,.7])box(x,.35,0,.04,.7,.22,0x303a46,"base");
      box(-.04,.75,0,.62,.045,.24,0xdadcd6,"base");box(-.25,.776,-.055,.13,.008,.08,0x28424e,"base");
      for (let i = 0; i < 14; i++) {
        const x = -.32+i*.041;
        box(x,.778,.04,.035,.012,.11,0xf1e8d1,"base");
        if (i%7 !== 2 && i%7 !== 6) box(x+.02,.789,.011,.02,.011,.056,0x444854,"base");
      }
      const dials = [0x81aab9,0x72a48b,0xd6b45d,0xca7d65];
      dials.forEach((color,i) => dial(-.12+i*.065,.772,-.06,.021,.033,color,color,true));
    },
    ep127: () => {
      offset=[.68,0,.42];box(0,.045,0,.33,.075,.15,0x95a38e);
      for(const x of [-.1,.1])box(x,.088,0,.09,.018,.11,0x343d37);
      box(0,.09,-.015,.05,.014,.04,0x27464b);
    },
  };
  for(const object of RIG_OBJECT_CONTRACT) {
    const start=positions.length/3;builders[object.id]();
    objects.push({id:object.id,firstVertex:start,vertexCount:positions.length/3-start});
    yield;
  }
  return {positions,colors,objects,indicators};
}
