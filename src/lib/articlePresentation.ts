/** Editorial data used by both the visible article and its structured metadata. */
export function articlePublicationDate(value: string | undefined): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

export function formatArticlePublicationDate(value: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

/** An estimate of editorial reading time, not a measured visitor metric. */
export function articleReadingMinutes(paragraphs: readonly string[]): number {
  const words = paragraphs.join(" ").match(/[\p{L}\p{N}]+(?:[-–][\p{L}\p{N}]+)*/gu)?.length ?? 0;
  return Math.max(1, Math.ceil(words / 180));
}

export type ArticleSection = { index: number; title: string; id: string };

/** IDs are derived from heading text, not its position in the article. */
export function articleSections(body: readonly string[]): ArticleSection[] {
  const sections: ArticleSection[] = [];
  const used = new Set<string>();
  for (const [index, paragraph] of body.entries()) {
    if (!paragraph.startsWith("## ")) continue;
    const title = paragraph.slice(3).trim();
    if (!title) continue;
    const stem = title.normalize("NFKC").toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "раздел";
    const base = `article-section-${stem}`;
    let id = base;
    for (let suffix = 2; used.has(id); suffix++) id = `${base}-${suffix}`;
    used.add(id);
    sections.push({ index, title, id });
  }
  return sections;
}
