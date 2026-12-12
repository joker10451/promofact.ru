import assert from "node:assert/strict";
import fs from "node:fs";

// Accessibility regressions that are invisible in review but break keyboard
// and screen-reader users. These checks are cheap and catch the whole class.

const read = (file) => fs.readFileSync(file, "utf-8");

// Every interactive element must show where the keyboard focus is.
// <summary> is listed because a native disclosure widget is still a focusable
// control — it is the only way to open the FAQ accordion without a mouse.
const interactive = [
  "src/components/CouponTicket.tsx",
  "src/components/ExpiringDeals.tsx",
  "src/components/GlobalSearchModal.tsx",
  "src/components/HeaderSearch.tsx",
  "src/components/FaqList.tsx",
];

for (const file of interactive) {
  const source = read(file);
  const blocks = [...source.matchAll(/<(button|input|a|summary)\b[\s\S]*?className=(["`])([\s\S]*?)\2/g)];
  const missing = blocks.filter(([, , , classes]) => !classes.includes("focus-visible"));
  assert.equal(
    missing.length,
    0,
    `${file}: ${missing.length} interactive element(s) without focus-visible styling`,
  );
}

// A regex that silently matches nothing would make the loop above a no-op, so
// pin the count of the file that must always contain disclosure widgets.
const faq = read("src/components/FaqList.tsx");
assert.equal(
  [...faq.matchAll(/<summary\b/g)].length,
  1,
  "FaqList must render a <summary> for every question (template loop)",
);

// The copy toast must be announced; role="status" alone is not enough once
// the node is re-rendered by React.
const ticket = read("src/components/CouponTicket.tsx");
assert.match(ticket, /role="status"[\s\S]{0,120}aria-live="polite"/, "copy toast needs aria-live=polite");

// Contrast: text-ink/45 on white is 3.05:1, below the 4.5:1 AA minimum for
// body text. text-ink/60 is 4.91:1. Do not reintroduce the lighter token.
function lin(c) {
  c /= 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function luminance([r, g, b]) {
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrast(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
const ink = [0x0b, 0x10, 0x2b];
const white = [255, 255, 255];
const mix = (alpha) => ink.map((c, i) => Math.round(c * alpha + white[i] * (1 - alpha)));

assert.ok(contrast(mix(0.6), white) >= 4.5, "ink/60 must meet AA on white");
assert.ok(contrast(mix(0.45), white) < 4.5, "ink/45 must stay below AA — the token is not a valid body colour");

const offenders = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(path);
    else if (/\.tsx?$/.test(entry.name) && read(path).includes("text-ink/45")) offenders.push(path);
  }
}
walk("src");
assert.deepEqual(offenders, [], `text-ink/45 fails contrast AA: ${offenders.join(", ")}`);

console.log("PASS: focus-visible coverage, live copy toast and AA text contrast");
