/**
 * onlyjobs-98qr: iOS Safari zooms the page on focus when a field computes below 16px.
 * Uses the REAL ChakraProvider and the app theme (no @chakra-ui/react mock).
 */
import { render } from "@testing-library/react";
import { ChakraProvider, Input, Select, Textarea } from "@chakra-ui/react";

import theme from "@/theme/theme";

const cssFor = (el: Element): string => {
  const classes = Array.from(el.classList);
  let css = "";
  document.querySelectorAll("style").forEach((s) => {
    const text = s.textContent || "";
    // emotion in jsdom may insert rules via CSSOM (sheet.cssRules) rather than text
    css += text;
    const sheet = (s as HTMLStyleElement).sheet;
    if (sheet) {
      for (const r of Array.from(sheet.cssRules)) css += r.cssText;
    }
  });
  return classes.map((c) => css.split("}").filter((r) => r.includes(`.${c}`)).join("}")).join("}");
};

const renderAll = (size: "xs" | "sm" | "md") =>
  render(
    <ChakraProvider theme={theme}>
      <Input size={size} data-testid="input" />
      <Textarea size={size} data-testid="textarea" />
      <Select size={size} data-testid="select">
        <option>a</option>
      </Select>
    </ChakraProvider>
  );

describe("98qr: fields never compute below 16px", () => {
  for (const size of ["xs", "sm"] as const) {
    it(`size=${size}: Input, Textarea, Select resolve to 1rem / 16px`, () => {
      const { getByTestId } = renderAll(size);
      for (const id of ["input", "textarea", "select"]) {
        const el = getByTestId(id);
        const css = cssFor(el);
        const resolved = window.getComputedStyle(el).fontSize;
        const ok =
          resolved === "1rem" ||
          resolved === "16px" ||
          /font-size:\s*(1rem|16px)/.test(css) ||
          /--input-font-size:\s*(1rem|16px)/.test(css);
        expect({ id, size, resolved, ok }).toEqual({ id, size, resolved, ok: true });
        // and never the Chakra 12/14px values
        expect(css).not.toMatch(/font-size:\s*(0\.875rem|0\.75rem)/);
      }
    });
  }
});
