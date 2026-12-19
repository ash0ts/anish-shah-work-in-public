import { films, filmAsset } from "../components/play/rooftops/Reabd.films.ts";

// Workers sends Content-Length only when it knows the stream's exact size.
declare const FixedLengthStream: new (length: number) => ReadableWritablePair<Uint8Array, Uint8Array>;

const cuts = new Map<string, number>(films.map(film => [filmAsset(film, "mp4"), film.bytes]));
type Interval = { start: number; end: number };

// Ignore unsupported units and multipart requests. A well-formed single range
// outside the file gets a 416 so the player can recover its position.
export function requestedBytes(range: string | null, size: number): Interval | null | "unsatisfiable" {
  const match = range?.trim().match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start >= size || start > end) return "unsatisfiable";
  return { start, end };
}

// ASSETS supplies the full file. Discard the prefix one chunk at a time and
// stop reading at the last requested byte or as soon as the player disconnects.
function slice(source: ReadableStream<Uint8Array>, { start, end }: Interval) {
  const { readable, writable } = new FixedLengthStream(end - start + 1);
  const reader = source.getReader();
  const writer = writable.getWriter();
  void writer.closed.catch(() => reader.cancel()).catch(() => {});
  async function pump() {
    let offset = 0;
    try {
      while (offset <= end) {
        const { done, value } = await reader.read();
        if (done) throw new Error("Incomplete film asset");
        const next = offset + value.byteLength;
        if (next > start) {
          await writer.write(value.subarray(Math.max(0, start - offset), end + 1 - offset));
        }
        offset = next;
      }
      await writer.close();
    } catch (error) {
      await writer.abort(error);
    } finally {
      await reader.cancel();
    }
  }
  // The response must be returned before writes can drain.
  void pump().catch(() => {});
  return readable;
}

export function reabdMedia(request: Request, pathname: string, assets: Fetcher) {
  const size = cuts.get(pathname);
  if (!size) return null;
  return serveFilm(request, pathname, size, assets);
}

async function serveFilm(request: Request, path: string, size: number, assets: Fetcher) {
  const headers = new Headers({ "cache-control": "private, no-store" });
  if (["sec-purpose", "purpose"].some(key => /\bprefetch\b/i.test(request.headers.get(key) ?? ""))) {
    return new Response(null, { status: 204, headers });
  }

  headers.set("accept-ranges", "bytes");
  headers.set("content-type", "video/mp4");
  if (request.method === "HEAD") {
    headers.set("content-length", String(size));
    return new Response(null, { headers });
  }
  // We do not issue validators. Never combine a cached partial response
  // with bytes from a possibly different export.
  const range = requestedBytes(request.headers.has("if-range") ? null : request.headers.get("range"), size);
  if (range === "unsatisfiable") {
    headers.set("content-range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }

  // Do not forward Access, cookies, query parameters, or Range to the asset binding.
  const source = await assets.fetch(new Request(new URL(path, request.url)));
  const length = source.headers.get("content-length");
  if (source.status !== 200 || !source.body || (length !== null && Number(length) !== size) ||
      source.headers.get("content-type")?.split(";")[0] !== "video/mp4") {
    await source.body?.cancel();
    return new Response(null, { status: 502, headers: { "cache-control": "private, no-store" } });
  }
  if (!range) return new Response(source.body, { headers });
  headers.set("content-range", `bytes ${range.start}-${range.end}/${size}`);
  const body = range.start === 0 && range.end === size - 1 && length !== null
    ? source.body : slice(source.body, range);
  return new Response(body, { status: 206, headers });
}
