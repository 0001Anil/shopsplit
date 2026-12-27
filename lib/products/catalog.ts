export const catalog = [
  {
    slug: "iphone-17",
    name: "Apple iPhone 17",
    variant: "256 GB",
    pattern: /^(apple )?iphone 17 (5g )?/,
    floor: 30000,
    source: "https://www.apple.com/in/iphone-17/specs/",
    note: "The 6.3-inch OLED display supports adaptive refresh up to 120 Hz. If you already use an Apple Watch, include the cost of changing accessories when comparing platforms.",
    buying:
      "Check that the invoice lists the base iPhone 17 with 256 GB. Compare the price without exchange first, then subtract the value offered for your old phone.",
  },
  {
    slug: "galaxy-s26",
    name: "Samsung Galaxy S26",
    variant: "256 GB",
    pattern: /^(samsung )?galaxy s26 (5g )?/,
    floor: 30000,
    source:
      "https://www.samsung.com/in/business/smartphones/galaxy-s/galaxy-s26-black-256gb-sm-s942bzkcins/",
    note: "The 120 Hz display and 3× optical zoom make this worth comparing for photos of distant subjects. Try a moving subject indoors before deciding on the camera.",
    buying:
      "Look for the standard S26, then compare the 256 GB offer with and without a bank card. A storage upgrade promotion can change which variant is cheaper.",
  },
  {
    slug: "galaxy-m06",
    name: "Samsung Galaxy M06 5G",
    variant: "4 GB RAM / 128 GB",
    pattern: /^(samsung )?galaxy m06 5g /,
    floor: 4000,
    source:
      "https://www.samsung.com/in/smartphones/galaxy-m/galaxy-m06-5g-black-128gb-sm-m066bzkgins/",
    note: "This configuration pairs 4 GB of RAM with 128 GB of storage. Check how often your most-used apps reload when switching between them before choosing this memory tier.",
    buying:
      "Confirm the physical RAM figure. Storage used as virtual memory is different from installed RAM. Check whether a compatible charger is included in the offer.",
  },
];
export function matchModel(title: string) {
  if (
    typeof title !== "string" ||
    /[+\/]/.test(title.replace(/gb\s*\/\s*128/gi, "gb 128"))
  )
    return;
  const t = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const model = catalog.find((m) => m.pattern.test(t));
  if (
    !model ||
    /\b(pro|max|plus|ultra|edge|fe|air|mini|used|renewed|refurbished|refurb|preowned|pre owned|open box|demo|clone|dummy|case|cover|protector|glass|screen|guard|lens|charger|skin|housing|replacement|adapter|cable|emi|monthly|exchange|combo|bundle|512 ?gb|1 ?tb)\b/.test(
      t,
    )
  )
    return;
  if (model.slug === "galaxy-m06")
    return /\b4 ?gb\b/.test(t) &&
      /\b128 ?gb\b/.test(t) &&
      !/\b(6|8|256) ?gb\b/.test(t)
      ? model
      : undefined;
  return /\b256 ?gb\b/.test(t) && !/\b128 ?gb\b/.test(t) ? model : undefined;
}
export const queryFor = (m: (typeof catalog)[number]) =>
  m.name + " " + m.variant.replace(" / ", " ");
export const searchUrl = (q: string) => "/?q=" + encodeURIComponent(q);
export const dayMs = 86400000;
export const indiaDay = (time: number) => Math.floor((time + 19800000) / dayMs);
export type Row = {
  slug: string;
  day: number;
  store: string;
  price: number;
  observed: number;
};
export function summarise(rows: Row[], now: number) {
  const today = indiaDay(now);
  const daily = new Map<number, number>();
  const current: Row[] = [];
  let updated = 0;
  for (const row of rows) {
    if (row.day > today || row.observed > now) continue;
    updated = Math.max(updated, row.observed);
    daily.set(row.day, Math.min(daily.get(row.day) ?? Infinity, row.price));
    if (row.day === today) current.push(row);
  }
  current.sort((a, b) => a.price - b.price);
  const days = Array.from(daily.entries()).sort(([a], [b]) => b - a);
  const recent = days.filter(([d]) => d >= today - 30 && d < today);
  const average = recent.length
    ? recent.reduce((s, [, p]) => s + p, 0) / recent.length
    : null;
  return {
    current,
    updated,
    days,
    average,
    count: recent.length,
    change:
      average && current.length
        ? (100 * (average - current[0].price)) / average
        : null,
  };
}
