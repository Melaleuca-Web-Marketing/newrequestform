"use client";

import {
  useEditor,
  EditorContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { Node, mergeAttributes, type Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { useEffect, useCallback, useRef } from "react";
import { cn } from "@/lib/utils";
import {
  Bold,
  Image as ImageIcon,
  Italic,
  List,
  ListOrdered,
  Link as LinkIcon,
  Unlink,
} from "lucide-react";

function ResizableImageNodeView({ node, selected, updateAttributes }: NodeViewProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const width = typeof node.attrs.width === "string" ? node.attrs.width : null;

  function startResize(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const startWidth =
      imageRef.current?.getBoundingClientRect().width ??
      Number.parseInt(width ?? "", 10) ??
      320;

    function handleMouseMove(moveEvent: MouseEvent) {
      const nextWidth = Math.max(80, Math.round(startWidth + moveEvent.clientX - startX));
      updateAttributes({ width: String(nextWidth) });
    }

    function stopResize() {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", stopResize);
    }

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", stopResize);
  }

  return (
    <NodeViewWrapper
      as="span"
      className={cn(
        "group relative my-2 inline-block max-w-full align-top",
        selected && "ring-2 ring-primaryCol ring-offset-2"
      )}
      contentEditable={false}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- User-pasted editor images are dynamic data URLs, not static optimized assets. */}
      <img
        ref={imageRef}
        src={node.attrs.src}
        alt={node.attrs.alt ?? ""}
        title={node.attrs.title ?? undefined}
        width={width ? Number.parseInt(width, 10) : undefined}
        className="h-auto max-w-full rounded-md border"
        draggable
      />
      <button
        type="button"
        aria-label="Resize image"
        title="Drag to resize"
        onMouseDown={startResize}
        className={cn(
          "absolute bottom-0 right-0 size-4 translate-x-1/2 translate-y-1/2 rounded-sm border border-primaryCol bg-background shadow-sm",
          "opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100",
          selected && "opacity-100"
        )}
      />
    </NodeViewWrapper>
  );
}

const InlineImage = Node.create({
  name: "image",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: null },
      title: { default: null },
      width: {
        default: null,
        parseHTML: (element) =>
          element.getAttribute("width") ??
          element.style.width?.replace("px", "") ??
          null,
        renderHTML: (attributes) =>
          attributes.width ? { width: String(attributes.width) } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "img[src]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "img",
      mergeAttributes(HTMLAttributes, {
        class: "max-w-full rounded-md border",
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageNodeView);
  },
});

function getImageFiles(files: FileList | File[] | null | undefined) {
  return Array.from(files ?? []).filter((file) => file.type.startsWith("image/"));
}

function insertImageFiles(editor: Editor | null, files: FileList | File[] | null | undefined) {
  const imageFiles = getImageFiles(files);
  if (!editor || imageFiles.length === 0) return false;

  imageFiles.forEach((file) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : "";
      if (!src) return;
      editor
        .chain()
        .focus()
        .insertContent({
          type: "image",
          attrs: {
            src,
            alt: file.name,
            title: file.name,
          },
        })
        .run();
    };
    reader.readAsDataURL(file);
  });

  return true;
}

type ToolbarButtonProps = {
  onClick: () => void;
  active?: boolean;
  title: string;
  children: React.ReactNode;
};

function ToolbarButton({ onClick, active, title, children }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={cn(
        "rounded p-1.5 transition-colors",
        active
          ? "bg-foreground text-background"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

type RichTextEditorProps = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  onFocus?: () => void;
  onBlur?: () => void;
};

export default function RichTextEditor({
  value,
  onChange,
  placeholder = "Enter text…",
  className,
  onFocus,
  onBlur,
}: RichTextEditorProps) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const editor = useEditor({
    extensions: [
      StarterKit,
      InlineImage,
      Link.configure({ openOnClick: false, HTMLAttributes: { rel: "noopener noreferrer" } }),
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    onUpdate({ editor }) {
      const html = editor.getHTML();
      onChange(html === "<p></p>" ? "" : html);
    },
    editorProps: {
      attributes: {
        class: "min-h-[120px] px-3 py-2 text-sm focus:outline-none",
      },
      handleDOMEvents: {
        focus: () => { onFocus?.(); return false; },
        blur:  () => { onBlur?.();  return false; },
      },
      handlePaste: (_view, event) => {
        const pastedImages = getImageFiles(event.clipboardData?.files);
        if (pastedImages.length === 0) return false;

        event.preventDefault();
        return insertImageFiles(editorRef.current, pastedImages);
      },
    },
    immediatelyRender: false,
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // Sync external value changes (e.g. form reset)
  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    if (current !== value && value !== undefined) {
      editor.commands.setContent(value || "");
    }
  }, [value, editor]);

  const setLink = useCallback(() => {
    if (!editor) return;
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("URL", prev ?? "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().setLink({ href: url }).run();
  }, [editor]);

  const insertImages = useCallback((files: FileList | null) => {
    insertImageFiles(editor, files);

    if (imageInputRef.current) {
      imageInputRef.current.value = "";
    }
  }, [editor]);

  const blockStyle =
    editor?.isActive("heading", { level: 1 })
      ? "h1"
      : editor?.isActive("heading", { level: 2 })
        ? "h2"
        : editor?.isActive("heading", { level: 3 })
          ? "h3"
          : editor?.isActive("heading", { level: 4 })
            ? "h4"
            : "paragraph";

  function setBlockStyle(value: string) {
    if (!editor) return;
    if (value === "paragraph") {
      editor.chain().focus().setParagraph().run();
      return;
    }

    const level = Number(value.replace("h", "")) as 1 | 2 | 3 | 4;
    editor.chain().focus().toggleHeading({ level }).run();
  }

  return (
    <div className={cn("rounded-md border bg-background", className)}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1">
        <select
          aria-label="Text style"
          title="Text style"
          value={blockStyle}
          onChange={(event) => setBlockStyle(event.currentTarget.value)}
          className="h-7 rounded border bg-background px-2 text-xs font-medium text-foreground"
        >
          <option value="paragraph">Paragraph</option>
          <option value="h1">Large heading</option>
          <option value="h2">Heading</option>
          <option value="h3">Subheading</option>
          <option value="h4">Small heading</option>
        </select>
        <div className="mx-1 h-4 w-px bg-border" />
        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleBold().run()}
          active={editor?.isActive("bold")}
          title="Bold (Ctrl+B)"
        >
          <Bold className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          active={editor?.isActive("italic")}
          title="Italic (Ctrl+I)"
        >
          <Italic className="h-3.5 w-3.5" />
        </ToolbarButton>
        <div className="mx-1 h-4 w-px bg-border" />
        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          active={editor?.isActive("bulletList")}
          title="Bullet list"
        >
          <List className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          active={editor?.isActive("orderedList")}
          title="Numbered list"
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </ToolbarButton>
        <div className="mx-1 h-4 w-px bg-border" />
        <ToolbarButton
          onClick={setLink}
          active={editor?.isActive("link")}
          title="Insert link"
        >
          <LinkIcon className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor?.chain().focus().unsetLink().run()}
          active={false}
          title="Remove link"
        >
          <Unlink className="h-3.5 w-3.5" />
        </ToolbarButton>
        <div className="mx-1 h-4 w-px bg-border" />
        <ToolbarButton
          onClick={() => imageInputRef.current?.click()}
          active={false}
          title="Insert image"
        >
          <ImageIcon className="h-3.5 w-3.5" />
        </ToolbarButton>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(event) => insertImages(event.currentTarget.files)}
        />
      </div>

      {/* Editor area */}
      <EditorContent editor={editor} />
    </div>
  );
}
