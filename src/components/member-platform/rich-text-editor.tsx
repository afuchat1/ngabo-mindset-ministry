import { useEffect, useRef } from "react";
import {
  Bold,
  Eraser,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Underline,
} from "lucide-react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  label?: string;
  placeholder?: string;
};

type Command = {
  key: string;
  label: string;
  icon: typeof Bold;
  run: () => void;
};

// A small WYSIWYG editor for administrator messages. It writes plain HTML that
// the server sanitises before it is stored or emailed.
export function RichTextEditor({ value, onChange, id, label, placeholder }: Props) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = editorRef.current;
    if (node && node.innerHTML !== value) node.innerHTML = value;
  }, [value]);

  function apply(command: string, argument?: string) {
    const node = editorRef.current;
    if (!node) return;
    node.focus();
    document.execCommand(command, false, argument);
    onChange(node.innerHTML);
  }

  function addLink() {
    const url = window.prompt("Link address", "https://");
    if (!url || !url.trim()) return;
    const safe = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
    apply("createLink", safe);
  }

  const commands: Command[] = [
    { key: "bold", label: "Bold", icon: Bold, run: () => apply("bold") },
    { key: "italic", label: "Italic", icon: Italic, run: () => apply("italic") },
    { key: "underline", label: "Underline", icon: Underline, run: () => apply("underline") },
    { key: "h2", label: "Heading", icon: Heading2, run: () => apply("formatBlock", "h2") },
    { key: "h3", label: "Subheading", icon: Heading3, run: () => apply("formatBlock", "h3") },
    { key: "p", label: "Body text", icon: Pilcrow, run: () => apply("formatBlock", "p") },
    { key: "ul", label: "Bulleted list", icon: List, run: () => apply("insertUnorderedList") },
    { key: "ol", label: "Numbered list", icon: ListOrdered, run: () => apply("insertOrderedList") },
    { key: "link", label: "Add link", icon: Link2, run: addLink },
    { key: "clear", label: "Clear formatting", icon: Eraser, run: () => apply("removeFormat") },
  ];

  return (
    <div className="ng-editor">
      {label && <span className="mp-label">{label}</span>}
      <div
        className="ng-editor-toolbar"
        role="toolbar"
        aria-label={label ? `${label} formatting` : "Message formatting"}
      >
        {commands.map(({ key, label: commandLabel, icon: Icon, run }) => (
          <button
            key={key}
            type="button"
            className="ng-editor-button"
            title={commandLabel}
            aria-label={commandLabel}
            onMouseDown={(event) => {
              event.preventDefault();
              run();
            }}
          >
            <Icon size={15} />
          </button>
        ))}
      </div>
      <div
        id={id}
        ref={editorRef}
        className="ng-editor-surface"
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-label={label ?? "Message"}
        data-placeholder={placeholder ?? "Write your message…"}
        onInput={(event) => onChange(event.currentTarget.innerHTML)}
        onBlur={(event) => onChange(event.currentTarget.innerHTML)}
      />
    </div>
  );
}
