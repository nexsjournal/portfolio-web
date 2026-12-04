import { Children, isValidElement, type ComponentProps, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { MDXRemote } from "next-mdx-remote/rsc";
import remarkGfm from "remark-gfm";

import { NoteDetail } from "@/components/sections/note-detail";
import { NoteCompare, NotePlatformGrid } from "@/components/sections/note-richtext";
import { toNoteSummary } from "@/content/notes";
import { getAllNotesWithRemote, getNoteWithRemoteBySlug } from "@/content/remote-notes";
import { safeImageSrc } from "@/lib/media";
import { createPageMetadata } from "@/lib/site-metadata";

type NotePageProps = {
  params: Promise<{ slug: string }>;
};

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: NotePageProps) {
  const { slug } = await params;
  const note = await getNoteWithRemoteBySlug(slug);
  if (!note) return {};

  const metadata = createPageMetadata({
    path: `/notes/${note.slug}`,
    title: `${note.title}｜Lex Ray`,
    description: note.excerpt || note.title,
    ...(note.cover ? { image: { url: safeImageSrc(note.cover)!, alt: note.title } } : {}),
  });

  return {
    ...metadata,
    alternates: { canonical: note.canonical ?? `/notes/${note.slug}` },
    openGraph: {
      ...metadata.openGraph,
      type: "article",
      publishedTime: note.date,
    },
  };
}

const mdxComponents = {
  a: ({ href, children, ...props }: ComponentPropsWithoutRef<"a">) => {
    const external = href?.startsWith("http");
    return (
      <a href={href} {...props} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {children}
      </a>
    );
  },
  img: ({ src, alt, className, ...props }: ComponentPropsWithoutRef<"img">) => {
    const source = typeof src === "string" ? safeImageSrc(src) : src;
    if (alt && /^\d{1,2}$/.test(alt.trim())) {
      return null;
    }
    const inlineLogo = Boolean(alt && /logo$/i.test(alt.trim()));
    return (
      <img
        {...props}
        className={[inlineLogo ? "note-inline-logo" : "", className ?? ""].filter(Boolean).join(" ") || undefined}
        src={source}
        alt={alt ?? ""}
        referrerPolicy="no-referrer"
        loading="lazy"
        decoding="async"
      />
    );
  },
  p: ({ children, ...props }: ComponentPropsWithoutRef<"p">) => {
    const meaningful = Children.toArray(children).filter((child) => (
      typeof child !== "string" || child.trim().length > 0
    ));
    const onlyChild = meaningful[0];
    const isImage = meaningful.length === 1
      && isValidElement<{ src?: unknown }>(onlyChild)
      && typeof onlyChild.props.src === "string";
    if (isImage) {
      return <figure className="note-figure">{meaningful[0]}</figure>;
    }
    return <p {...props}>{children}</p>;
  },
  table: ({ children, ...props }: ComponentPropsWithoutRef<"table">) => (
    <div className="note-table-wrap">
      <table {...props}>{children}</table>
    </div>
  ),
  pre: ({ children, ...props }: ComponentPropsWithoutRef<"pre">) => {
    const code = Children.toArray(children)[0];
    if (!isValidElement<{ className?: string; children?: ReactNode }>(code)) {
      return <pre {...props}>{children}</pre>;
    }
    const language = code.props.className?.match(/(?:^|\s)language-([\w-]+)/)?.[1];
    const raw = String(code.props.children ?? "").trim();

    try {
      if (language === "note-platform-grid") {
        const data = JSON.parse(raw) as { cards?: unknown; showSummary?: unknown };
        if (!Array.isArray(data.cards)) return <pre {...props}>{children}</pre>;
        return (
          <NotePlatformGrid
            cards={data.cards as ComponentProps<typeof NotePlatformGrid>["cards"]}
            showSummary={data.showSummary === true}
          />
        );
      }
      if (language === "note-compare") {
        const data = JSON.parse(raw) as { rows?: unknown; headers?: unknown };
        if (!Array.isArray(data.rows)) return <pre {...props}>{children}</pre>;
        return (
          <NoteCompare
            rows={data.rows as ComponentProps<typeof NoteCompare>["rows"]}
            headers={Array.isArray(data.headers) ? data.headers.filter((item): item is string => typeof item === "string") : []}
          />
        );
      }
    } catch {
      return <pre {...props}>{children}</pre>;
    }

    return <pre {...props}>{children}</pre>;
  },
};

export default async function NotePage({ params }: NotePageProps) {
  const { slug } = await params;
  const note = await getNoteWithRemoteBySlug(slug);
  if (!note) notFound();

  const notes = await getAllNotesWithRemote();
  const index = notes.findIndex((item) => item.slug === note.slug);
  const previous = notes[index + 1];
  const next = notes[index - 1];

  return (
    <NoteDetail
      note={toNoteSummary(note)}
      previous={previous ? toNoteSummary(previous) : undefined}
      next={next ? toNoteSummary(next) : undefined}
    >
      <MDXRemote
        source={note.content}
        components={mdxComponents}
        options={{ mdxOptions: { format: "md", remarkPlugins: [remarkGfm] } }}
      />
    </NoteDetail>
  );
}
