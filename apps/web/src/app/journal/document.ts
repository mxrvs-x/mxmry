type Mark = { type: "bold" | "italic" };
export type JournalInline =
  | { type: "text"; text: string; marks?: Mark[] }
  | { type: "hardBreak"; marks?: Mark[] };

type ListItem = { type: "listItem"; content: JournalBlock[] };

export type JournalBlock =
  | { type: "paragraph"; content?: JournalInline[] }
  | { type: "heading"; attrs: { level: 2 | 3 }; content?: JournalInline[] }
  | { type: "blockquote"; content: JournalBlock[] }
  | { type: "bulletList"; content: ListItem[] }
  | { type: "orderedList"; attrs: { start: number }; content: ListItem[] };

export type JournalDocument = { type: "doc"; content: JournalBlock[] };

export const documentByteLimit = 400_000;

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("Invalid document node");
  }
  return value as Record<string, unknown>;
}

function children<T>(value: unknown, read: (child: unknown) => T) {
  if (!Array.isArray(value) || !value.length) throw new TypeError("Missing document content");
  return value.map(read);
}

function readInline(value: unknown): JournalInline {
  const node = asRecord(value);
  const types = node.marks === undefined ? [] : children(node.marks, (value) => asRecord(value).type);
  if (types.some((type) => type !== "bold" && type !== "italic")) throw new TypeError("Invalid mark");
  const marks = (["bold", "italic"] as const).filter((type) => types.includes(type)).map((type) => ({ type }));
  const formatting = marks.length ? { marks } : {};

  if (node.type === "hardBreak") return { type: "hardBreak", ...formatting };
  if (node.type === "text" && typeof node.text === "string" && node.text) {
    return { type: "text", text: node.text, ...formatting };
  }
  throw new TypeError("Invalid inline content");
}

function readBlock(value: unknown, depth: number): JournalBlock {
  if (depth > 32) throw new TypeError("Too much nested formatting");
  const node = asRecord(value);
  const readChild = (child: unknown) => readBlock(child, depth + 1);

  switch (node.type) {
    case "paragraph":
    case "heading": {
      const content = node.content === undefined ? {} : { content: children(node.content, readInline) };
      if (node.type === "paragraph") return { type: "paragraph", ...content };
      const level = asRecord(node.attrs).level;
      if (level !== 2 && level !== 3) throw new TypeError("Invalid heading level");
      return { type: "heading", attrs: { level }, ...content };
    }
    case "blockquote":
      return { type: "blockquote", content: children(node.content, readChild) };
    case "bulletList":
    case "orderedList": {
      const content = children<ListItem>(node.content, (value) => {
        const item = asRecord(value);
        const blocks = children(item.content, readChild);
        if (item.type !== "listItem" || blocks[0].type !== "paragraph") throw new TypeError("Invalid list item");
        return { type: "listItem", content: blocks };
      });
      if (node.type === "bulletList") return { type: "bulletList", content };
      const start = node.attrs === undefined ? 1 : asRecord(node.attrs).start;
      return { type: "orderedList", attrs: { start: typeof start === "number" && Number.isSafeInteger(start) ? start : 1 }, content };
    }
    default:
      throw new TypeError("Invalid block");
  }
}

export function readJournalDocument(value: unknown): JournalDocument | null {
  try {
    const document = asRecord(value);
    if (document.type !== "doc") return null;
    return { type: "doc", content: children(document.content, (value) => readBlock(value, 0)) };
  } catch {
    return null;
  }
}

export function plainTextDocument(body: string): JournalDocument {
  return {
    type: "doc",
    content: body.split(/\r\n|\r|\n/).map((text) => text
      ? { type: "paragraph", content: [{ type: "text", text }] }
      : { type: "paragraph" }),
  };
}

function blockText(blocks: JournalBlock[]): string {
  return blocks.map((block) => {
    switch (block.type) {
      case "paragraph":
      case "heading":
        return block.content?.map((inline) => inline.type === "text" ? inline.text : "\n").join("") ?? "";
      case "blockquote":
        return blockText(block.content);
      case "bulletList":
      case "orderedList":
        return block.content.map((item) => blockText(item.content)).join("\n");
    }
  }).join("\n");
}

export function journalDocumentText(document: JournalDocument) {
  return blockText(document.content);
}

export function journalDocumentForBody(value: unknown, body: string) {
  const document = readJournalDocument(value);
  return document && journalDocumentText(document) === body ? document : null;
}

export function sameJournalDocument(first?: JournalDocument | null, second?: JournalDocument | null) {
  return first === second || JSON.stringify(first ?? null) === JSON.stringify(second ?? null);
}
