"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

import type { NoteSummary } from "@/content/notes";

type Session = { configured: boolean; authenticated: boolean; user?: string };
type Mode = "url" | "html" | "text";
type ImportResult = { title: string; url: string; images: number };
type StudioPhoto = { id: string; url: string; uploadedAt: string; hidden: boolean };

const modeLabels: Record<Mode, string> = {
  url: "公众号链接",
  html: "完整 HTML",
  text: "纯文本",
};

function formatPhotoDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function StudioPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<Mode>("url");
  const [value, setValue] = useState("");
  const [type, setType] = useState("article");
  const [tags, setTags] = useState("");
  const [imageMode, setImageMode] = useState<"link" | "upload">("upload");
  const [canonicalSelf, setCanonicalSelf] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [mediaMessage, setMediaMessage] = useState("");
  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [photos, setPhotos] = useState<StudioPhoto[]>([]);
  const [photoMessage, setPhotoMessage] = useState("");
  const [deletingPhoto, setDeletingPhoto] = useState("");

  const loadNotes = useCallback(async () => {
    const response = await fetch("/api/studio/notes", { cache: "no-store" });
    if (response.status === 401) {
      setSession({ configured: true, authenticated: false });
      return;
    }
    if (!response.ok) return;
    const data = await response.json() as { notes: NoteSummary[] };
    setNotes(data.notes);
  }, []);

  const loadPhotos = useCallback(async () => {
    const response = await fetch("/api/studio/polaroids", { cache: "no-store" });
    if (response.status === 401) {
      setSession({ configured: true, authenticated: false });
      return;
    }
    if (!response.ok) return;
    const data = await response.json() as { photos: StudioPhoto[] };
    setPhotos(data.photos);
  }, []);

  useEffect(() => {
    fetch("/api/studio/session", { cache: "no-store" })
      .then((response) => response.json() as Promise<Session>)
      .then((data) => {
        setSession(data);
        if (data.authenticated) {
          void loadNotes();
          void loadPhotos();
        }
      })
      .catch(() => setError("无法连接后台服务。"));
  }, [loadNotes, loadPhotos]);

  async function login(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/studio/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ user, password }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "登录失败。");
      setPassword("");
      setSession({ configured: true, authenticated: true, user });
      await loadNotes();
      await loadPhotos();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "登录失败。");
    } finally {
      setBusy(false);
    }
  }

  async function publish(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/studio/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode,
          value,
          type,
          tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
          canonicalSelf,
          imageMode,
        }),
      });
      const data = await response.json() as { error?: string; title?: string; url?: string; images?: number };
      if (response.status === 401) {
        setSession({ configured: true, authenticated: false });
        throw new Error("登录已过期，请重新登录。");
      }
      if (!response.ok) throw new Error(data.error ?? "发布失败。");
      setResult({ title: data.title ?? "", url: data.url ?? "/notes", images: data.images ?? 0 });
      setValue("");
      await loadNotes();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "发布失败。");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await fetch("/api/studio/logout", { method: "POST" });
    setSession({ configured: true, authenticated: false });
    setNotes([]);
    setPhotos([]);
  }

  async function remove(slug: string, title: string) {
    if (!window.confirm(`删除「${title}」？前台会立即下线。`)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/studio/notes/${encodeURIComponent(slug)}`, { method: "DELETE" });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "删除失败。");
      await loadNotes();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "删除失败。");
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto(photo: StudioPhoto) {
    if (!window.confirm("删除这张照片？照片墙会立即更新，且无法撤销。")) return;
    setDeletingPhoto(photo.id);
    setError("");
    setPhotoMessage("");
    try {
      const response = await fetch("/api/studio/polaroids", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: photo.id }),
      });
      const data = await response.json() as { error?: string };
      if (response.status === 401) {
        setSession({ configured: true, authenticated: false });
        throw new Error("登录已过期，请重新登录。");
      }
      if (!response.ok) throw new Error(data.error ?? "删除失败。");
      setPhotoMessage("照片已删除，照片墙已更新。");
      await loadPhotos();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "删除失败。");
    } finally {
      setDeletingPhoto("");
    }
  }

  async function optimizeMedia() {
    if (!notes.length || !window.confirm("把现有文章的公众号图片压缩并转存到 Blob？只会处理公众号图片，可重复执行。")) return;
    setOptimizing(true);
    setError("");
    setMediaMessage("");
    let images = 0;
    let failed = 0;
    try {
      for (const [index, note] of notes.entries()) {
        setMediaMessage(`正在优化 ${index + 1}/${notes.length}：${note.title}`);
        const response = await fetch("/api/studio/notes/migrate-media", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ slug: note.slug }),
        });
        const data = await response.json() as { error?: string; images?: number; failed?: number };
        if (response.status === 401) {
          setSession({ configured: true, authenticated: false });
          throw new Error("登录已过期，请重新登录。");
        }
        if (!response.ok) throw new Error(data.error ?? "图片优化失败。");
        images += data.images ?? 0;
        failed += data.failed ?? 0;
      }
      setMediaMessage(`已转存 ${images} 张图片${failed ? `，${failed} 张暂时失败` : ""}。`);
      await loadNotes();
    } catch (optimizeError) {
      setError(optimizeError instanceof Error ? optimizeError.message : "图片优化失败。");
    } finally {
      setOptimizing(false);
    }
  }

  const visiblePhotoCount = photos.filter((photo) => !photo.hidden).length;
  const hiddenPhotoCount = photos.length - visiblePhotoCount;
  const orderedPhotos = [...photos].sort((a, b) => (
    Number(a.hidden) - Number(b.hidden)
    || Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt)
  ));

  return (
    <main className="studio-page">
      <header className="studio-header">
        <Link href="/" className="studio-brand">Lex Studio</Link>
        <span>内容发布</span>
        {session?.authenticated ? <button type="button" onClick={logout}>退出</button> : null}
      </header>

      {!session ? (
        <section className="studio-card studio-loading" aria-live="polite">正在连接后台…</section>
      ) : !session.configured ? (
        <section className="studio-card">
          <p className="studio-kicker">SETUP REQUIRED</p>
          <h1>还差登录环境变量</h1>
          <p>在 Vercel 项目设置中添加 <code>STUDIO_USER</code>、<code>STUDIO_PASSWORD</code> 和 <code>STUDIO_SESSION_SECRET</code>，再重新部署。</p>
        </section>
      ) : !session.authenticated ? (
        <section className="studio-card studio-login">
          <p className="studio-kicker">PRIVATE DESK</p>
          <h1>进入发布台</h1>
          <p>输入管理员账号和密码。这里只有你能进入，页面不会被搜索引擎收录。</p>
          <form onSubmit={login}>
            <label>
              账号
              <input
                value={user}
                onChange={(event) => setUser(event.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                autoFocus
                placeholder="lex"
                required
              />
            </label>
            <label>
              管理员密码
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <button type="submit" className="studio-primary" disabled={busy}>{busy ? "验证中…" : "进入后台"}</button>
          </form>
        </section>
      ) : (
        <>
          <section className="studio-card">
            <div className="studio-card-heading">
              <div>
                <p className="studio-kicker">PUBLISH INSTANTLY</p>
                <h1>发布一篇文章</h1>
                <p>粘贴公众号链接或全文，解析后直接写入站点，不触发重新部署。</p>
              </div>
              <span className="studio-live">Blob 已连接</span>
            </div>

            <form className="studio-form" onSubmit={publish}>
              <div className="studio-modes" role="group" aria-label="内容格式">
                {(Object.keys(modeLabels) as Mode[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={mode === item}
                    onClick={() => setMode(item)}
                  >
                    {modeLabels[item]}
                  </button>
                ))}
              </div>

              <label className="studio-field">
                <span>{mode === "url" ? "文章链接" : mode === "html" ? "粘贴完整 HTML" : "粘贴纯文本"}</span>
                {mode === "url" ? (
                  <input
                    type="url"
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    placeholder="https://mp.weixin.qq.com/s/..."
                    required
                  />
                ) : (
                  <textarea
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    rows={mode === "html" ? 12 : 10}
                    placeholder={mode === "html" ? "<div id=\"js_content\">…</div>" : "标题\n\n正文第一段…"}
                    required
                  />
                )}
              </label>

              <div className="studio-fields">
                <label className="studio-field">
                  <span>内容类型</span>
                  <select value={type} onChange={(event) => setType(event.target.value)}>
                    <option value="article">文章</option>
                    <option value="event">活动</option>
                    <option value="video">视频</option>
                    <option value="note">短记</option>
                  </select>
                </label>
                <label className="studio-field">
                  <span>标签，用逗号分隔</span>
                  <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="产品方法, 独立开发" />
                </label>
                <label className="studio-field">
                  <span>正文图片</span>
                  <select value={imageMode} onChange={(event) => setImageMode(event.target.value as "link" | "upload")}>
                    <option value="link">保留公众号链接，不转存</option>
                    <option value="upload">压缩并转存到 Blob，推荐</option>
                  </select>
                </label>
              </div>

              {mode === "url" ? (
                <label className="studio-check">
                  <input type="checkbox" checked={canonicalSelf} onChange={(event) => setCanonicalSelf(event.target.checked)} />
                  以网站作为 canonical，而不是公众号原文
                </label>
              ) : null}

              <div className="studio-submit-row">
                <button type="submit" className="studio-primary" disabled={busy}>
                  {busy ? "正在解析并发布…" : "解析并立即发布"}
                </button>
                <span>{imageMode === "link" ? "图片仍走公众号 CDN，弱网可能较慢" : "自动压缩图片，图片多时可能需要几十秒"}</span>
              </div>
            </form>

            {error ? <p className="studio-message studio-error" role="alert">{error}</p> : null}
            {result ? (
              <div className="studio-message studio-success">
                <span>已发布「{result.title}」，{result.images} 张正文图片。</span>
                <Link href={result.url} target="_blank">查看前台 ↗</Link>
              </div>
            ) : null}
          </section>

          <section className="studio-card">
            <div className="studio-card-heading">
              <div>
                <p className="studio-kicker">PUBLISHED FROM STUDIO</p>
                <h2>后台文章</h2>
              </div>
              <div className="studio-heading-actions">
                <span>{notes.length} 篇</span>
                <button type="button" className="studio-inline-action" onClick={optimizeMedia} disabled={busy || optimizing || !notes.length}>
                  {optimizing ? "正在优化…" : "优化正文图片"}
                </button>
              </div>
            </div>
            {mediaMessage ? <p className="studio-message studio-success" role="status">{mediaMessage}</p> : null}
            {notes.length ? (
              <ul className="studio-note-list">
                {notes.map((note) => (
                  <li key={note.slug}>
                    <div>
                      <Link href={`/notes/${note.slug}`} target="_blank">{note.title}</Link>
                      <span>{note.date} · {note.tags.join(" / ") || "无标签"}</span>
                    </div>
                    <button type="button" onClick={() => remove(note.slug, note.title)} disabled={busy}>删除</button>
                  </li>
                ))}
              </ul>
            ) : <p className="studio-empty">还没有通过后台发布的文章。</p>}
          </section>

          <section className="studio-card">
            <div className="studio-card-heading">
              <div>
                <p className="studio-kicker">POLAROID WALL</p>
                <h2>照片墙</h2>
                <p>删除拍得不好的照片，前台会立即更新，不需要提交或重新部署。</p>
              </div>
              <div className="studio-heading-actions">
                <span>
                  {visiblePhotoCount} 张展示{hiddenPhotoCount ? ` · ${hiddenPhotoCount} 张已隐藏` : ""}
                </span>
                <Link href="/polaroids" target="_blank" className="studio-inline-action">查看照片墙 ↗</Link>
              </div>
            </div>
            {photoMessage ? <p className="studio-message studio-success" role="status">{photoMessage}</p> : null}
            {orderedPhotos.length ? (
              <ul className="studio-photo-list">
                {orderedPhotos.map((photo) => (
                  <li key={photo.id} className={photo.hidden ? "is-hidden" : undefined}>
                    <a href={photo.url} target="_blank" rel="noreferrer" className="studio-photo-preview">
                      <img src={photo.url} alt="" loading="lazy" decoding="async" />
                      {photo.hidden ? <span>仅后台可见</span> : null}
                    </a>
                    <div className="studio-photo-meta">
                      <time dateTime={photo.uploadedAt}>{formatPhotoDate(photo.uploadedAt)}</time>
                      <button
                        type="button"
                        onClick={() => removePhoto(photo)}
                        disabled={Boolean(deletingPhoto)}
                      >
                        {deletingPhoto === photo.id ? "删除中…" : "删除"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="studio-empty">照片墙还没有照片。</p>}
          </section>
        </>
      )}
    </main>
  );
}
