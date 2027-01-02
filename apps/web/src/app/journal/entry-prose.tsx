import type { ReactNode } from "react";
import type { JournalBlock, JournalDocument, JournalInline } from "./document";
import styles from "./journal.module.css";

function inlineContent(content?: JournalInline[]) {
  return content?.length ? content.map((inline, index) => {
    let text: ReactNode = inline.type === "hardBreak" ? <br /> : inline.text;
    for (const mark of inline.marks ?? []) {
      text = mark.type === "bold" ? <strong>{text}</strong> : <em>{text}</em>;
    }
    return <span key={index}>{text}</span>;
  }) : <br />;
}

function blocks(content: JournalBlock[]): ReactNode {
  return content.map((block, index) => {
    switch (block.type) {
      case "paragraph":
        return <p key={index}>{inlineContent(block.content)}</p>;
      case "heading": {
        const Heading = block.attrs.level === 2 ? "h2" : "h3";
        return <Heading key={index}>{inlineContent(block.content)}</Heading>;
      }
      case "blockquote":
        return <blockquote key={index}>{blocks(block.content)}</blockquote>;
      case "bulletList":
      case "orderedList": {
        const items = block.content.map((item, index) => <li key={index}>{blocks(item.content)}</li>);
        return block.type === "bulletList" ? <ul key={index}>{items}</ul> :
          <ol key={index} start={block.attrs.start}>{items}</ol>;
      }
    }
  });
}

export function EntryProse({ body, document }: { body: string; document: JournalDocument | null }) {
  return <div className={`${styles.entryBody} ${styles.prose}`}>{document ? blocks(document.content) : <p>{body}</p>}</div>;
}
