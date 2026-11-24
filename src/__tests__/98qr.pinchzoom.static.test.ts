/**
 * onlyjobs-98qr: Chakra 2.8 Modal/Drawer default allowPinchZoom=false, which makes
 * react-remove-scroll swallow pinch gestures on iOS. Every production <Drawer>/<Modal>
 * must opt in at the call site (theme defaultProps are not honoured for this prop).
 */
import fs from "fs";
import path from "path";

const SRC = path.resolve(__dirname, "..");

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : walk(full);
    return /\.tsx$/.test(e.name) ? [full] : [];
  });

describe("98qr: every Drawer/Modal sets allowPinchZoom", () => {
  const files = walk(SRC);

  it("scans a non-trivial number of source files", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it("finds the known Drawer/Modal call sites (guards against a broken scan)", () => {
    const count = files.reduce(
      (n, f) => n + (fs.readFileSync(f, "utf8").match(/<(Drawer|Modal)[\s>]/g) || []).length,
      0
    );
    expect(count).toBeGreaterThanOrEqual(25);
  });

  it("no <Drawer ...> / <Modal ...> JSX element omits allowPinchZoom", () => {
    const offenders: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      // Opening tag props can contain `=>` (arrow fns) so scan to the tag end by brace depth.
      // exec loop, not [...matchAll]: ts-jest targets ES5 and spreads an iterator to [].
      const startRe = /<(Drawer|Modal)(?=[\s>])/g;
      let start: RegExpExecArray | null;
      while ((start = startRe.exec(src)) !== null) {
        let i = (start.index as number) + start[0].length;
        let depth = 0;
        for (; i < src.length; i++) {
          const c = src[i];
          if (c === "{") depth++;
          else if (c === "}") depth--;
          else if (c === ">" && depth === 0) break;
        }
        const tag = src.slice(start.index as number, i);
        if (!/\ballowPinchZoom\b/.test(tag)) {
          const line = src.slice(0, start.index as number).split("\n").length;
          offenders.push(`${path.relative(SRC, f)}:${line}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
