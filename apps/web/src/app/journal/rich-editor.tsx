"use client";

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect } from "react";
import { journalDocumentText, plainTextDocument, readJournalDocument, type JournalDocument } from "./document";
import styles from "./journal.module.css";

const extensions = [StarterKit.configure({
  heading: { levels: [2, 3] },
  code: false,
  codeBlock: false,
  horizontalRule: false,
  link: false,
  strike: false,
  trailingNode: false,
  underline: false,
})];

const formatting = [
  { label: "Bold", text: "Bold", active: (e: Editor) => e.isActive("bold"), run: (e: Editor) => e.chain().focus().toggleBold().run() },
  { label: "Italic", text: "Italic", active: (e: Editor) => e.isActive("italic"), run: (e: Editor) => e.chain().focus().toggleItalic().run() },
  { label: "Heading 2", text: "H2", active: (e: Editor) => e.isActive("heading", { level: 2 }), run: (e: Editor) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { label: "Heading 3", text: "H3", active: (e: Editor) => e.isActive("heading", { level: 3 }), run: (e: Editor) => e.chain().focus().toggleHeading({ level: 3 }).run() },
  { label: "Bulleted list", text: "Bullets", active: (e: Editor) => e.isActive("bulletList"), run: (e: Editor) => e.chain().focus().toggleBulletList().run() },
  { label: "Numbered list", text: "Numbers", active: (e: Editor) => e.isActive("orderedList"), run: (e: Editor) => e.chain().focus().toggleOrderedList().run() },
  { label: "Blockquote", text: "Quote", active: (e: Editor) => e.isActive("blockquote"), run: (e: Editor) => e.chain().focus().toggleBlockquote().run() },
];

export function RichJournalEditor({ body, document, editable, onChange }: {
  body: string;
  document?: JournalDocument | null;
  editable: boolean;
  onChange: (body: string, document: JournalDocument | null) => void;
}) {
  const editor = useEditor({
    extensions,
    content: document ?? plainTextDocument(body),
    editable,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        id: "journal-body",
        class: styles.writingArea,
        role: "textbox",
        "aria-labelledby": "journal-body-label",
        "aria-multiline": "true",
      },
    },
    onUpdate: ({ editor }) => {
      const nextDocument = readJournalDocument(editor.getJSON());
      onChange(nextDocument ? journalDocumentText(nextDocument) : editor.getText({ blockSeparator: "\n" }), nextDocument);
    },
  });

  useEffect(() => {
    if (editor && editor.isEditable !== editable) editor.setEditable(editable, false);
  }, [editable, editor]);

  const controls = useEditorState({
    editor,
    selector: ({ editor }) => editor && ({
      active: formatting.map((control) => control.active(editor)),
      undo: editor.can().undo(),
      redo: editor.can().redo(),
    }),
  });
  const words = body.trim().split(/\s+/u).filter(Boolean).length;
  const characters = Array.from(body).length;

  return (
    <div className={styles.field}>
      <label id="journal-body-label" htmlFor="journal-body">Entry</label>
      <div className={styles.richEditor}>
        <div className={styles.formatting} role="group" aria-label="Entry formatting">
          {formatting.map((control, index) => (
            <button
              key={control.label}
              type="button"
              title={control.label}
              aria-label={control.label}
              aria-pressed={controls?.active[index] ?? false}
              disabled={!editable || !editor}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => editor && control.run(editor)}
            >
              {control.text}
            </button>
          ))}
          <button type="button" disabled={!editable || !controls?.undo}
            onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().undo().run()}>
            Undo
          </button>
          <button type="button" disabled={!editable || !controls?.redo}
            onMouseDown={(event) => event.preventDefault()} onClick={() => editor?.chain().focus().redo().run()}>
            Redo
          </button>
        </div>
        {editor ? <EditorContent editor={editor} className={styles.prose} /> :
          <p className={styles.writingArea} role="status">Loading editor…</p>}
      </div>
      <p className={styles.writingCount}>
        {words} {words === 1 ? "word" : "words"} · {characters} {characters === 1 ? "character" : "characters"}
      </p>
    </div>
  );
}
