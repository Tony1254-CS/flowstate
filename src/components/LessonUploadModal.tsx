import { useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  addImageGalleryLessonFromClient,
  addPdfLessonFromClient,
  addTextLessonFromClient,
  addUploadedVideoLessonFromClient,
  addYoutubeLessonFromClient,
} from "@/lib/client-classroom";
import { embedLesson } from "@/lib/tutor.functions";

type Kind = "text" | "youtube" | "video" | "pdf" | "images";

export function LessonUploadModal({
  courseId, userId, onClose, onDone,
}: {
  courseId: string; userId: string; onClose: () => void; onDone: () => void;
}) {
  const [kind, setKind] = useState<Kind>("text");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-50 bg-foreground/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-[#0b1016] p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">Add a lesson</h3>
          <button onClick={onClose} className="text-muted-foreground/70 hover:text-foreground text-xl leading-none">×</button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          {(["text","pdf","images","video","youtube"] as Kind[]).map((k) => (
            <button key={k} onClick={() => setKind(k)}
              className={`px-3 py-1.5 rounded-md ${kind === k ? "bg-cyan-400 text-primary-foreground" : "bg-foreground/10 text-muted-foreground hover:bg-foreground/10"}`}>
              {kindLabel(k)}
            </button>
          ))}
        </div>

        <input value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="Lesson title" required
          className="mt-4 w-full h-10 px-3 rounded-lg bg-foreground/10 border border-border" />

        <div className="mt-4">
          {kind === "text" && (
            <TextForm courseId={courseId} title={title} setBusy={setBusy} setProgress={setProgress} setErr={setErr} onDone={onDone} />
          )}
          {kind === "youtube" && (
            <YoutubeForm courseId={courseId} title={title} setBusy={setBusy} setProgress={setProgress} setErr={setErr} onDone={onDone} />
          )}
          {kind === "video" && (
            <VideoUploadForm courseId={courseId} userId={userId} title={title} setBusy={setBusy} setProgress={setProgress} setErr={setErr} onDone={onDone} />
          )}
          {kind === "pdf" && (
            <PdfUploadForm courseId={courseId} userId={userId} title={title} setBusy={setBusy} setProgress={setProgress} setErr={setErr} onDone={onDone} />
          )}
          {kind === "images" && (
            <ImageUploadForm courseId={courseId} userId={userId} title={title} setBusy={setBusy} setProgress={setProgress} setErr={setErr} onDone={onDone} />
          )}
        </div>

        {busy && <div className="mt-4 text-sm text-cyan-300">{progress ?? "Working…"}</div>}
        {err && <div className="mt-4 text-sm text-red-400">{err}</div>}
      </div>
    </div>
  );
}

function kindLabel(k: Kind) {
  return k === "text" ? "Text / notes" : k === "pdf" ? "PDF" : k === "images" ? "Images" : k === "video" ? "Video (upload)" : "YouTube";
}

// ==================== Text ====================
function TextForm(props: Common) {
  const [body, setBody] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!props.title.trim()) { props.setErr("Enter a lesson title"); return; }
    props.setBusy(true); props.setErr(null); props.setProgress("Creating lesson…");
    try {
      const r = await addTextLessonFromClient({ courseId: props.courseId, title: props.title.trim(), body });
      props.setProgress("Indexing for AI tutor…");
      embedLesson({ data: { lessonId: r.lessonId } }).catch(() => {});
      props.onDone();
    } catch (e: any) { props.setErr(e?.message ?? String(e)); }
    finally { props.setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} required minLength={20}
        placeholder="Paste your lesson content. It will be split into segments and indexed for the AI tutor."
        rows={10}
        className="w-full px-3 py-2 rounded-lg bg-foreground/10 border border-border font-mono text-sm" />
      <SubmitBtn />
    </form>
  );
}

// ==================== YouTube ====================
function YoutubeForm(props: Common) {
  const [url, setUrl] = useState("");
  const [duration, setDuration] = useState(600);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!props.title.trim()) { props.setErr("Enter a lesson title"); return; }
    props.setBusy(true); props.setErr(null); props.setProgress("Creating lesson…");
    try {
      const r = await addYoutubeLessonFromClient({ courseId: props.courseId, title: props.title.trim(), url, durationSec: duration });
      embedLesson({ data: { lessonId: r.lessonId } }).catch(() => {});
      props.onDone();
    } catch (e: any) { props.setErr(e?.message ?? String(e)); }
    finally { props.setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      <input required value={url} onChange={(e) => setUrl(e.target.value)}
        placeholder="https://youtube.com/watch?v=…"
        className="w-full h-10 px-3 rounded-lg bg-foreground/10 border border-border" />
      <label className="mt-3 block text-xs text-muted-foreground">Video length (seconds)</label>
      <input type="number" min={30} max={21600} value={duration} onChange={(e) => setDuration(+e.target.value)}
        className="mt-1 w-40 h-10 px-3 rounded-lg bg-foreground/10 border border-border" />
      <SubmitBtn />
    </form>
  );
}

// ==================== Video upload ====================
function VideoUploadForm(props: Common & { userId: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState<number>(0);
  const previewRef = useRef<HTMLVideoElement>(null);

  function onPick(f: File) {
    setFile(f);
    const url = URL.createObjectURL(f);
    const v = document.createElement("video");
    v.src = url;
    v.onloadedmetadata = () => {
      if (isFinite(v.duration)) setDuration(Math.round(v.duration));
      URL.revokeObjectURL(url);
    };
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!props.title.trim()) { props.setErr("Enter a lesson title"); return; }
    if (!file) { props.setErr("Pick a video file"); return; }
    if (!duration) { props.setErr("Could not read video duration"); return; }
    props.setBusy(true); props.setErr(null); props.setProgress(`Uploading ${(file.size / (1024*1024)).toFixed(1)} MB…`);
    try {
      const path = `${props.userId}/${crypto.randomUUID()}/${sanitize(file.name)}`;
      const { error } = await supabase.storage.from("lesson-media").upload(path, file, { upsert: false, contentType: file.type });
      if (error) throw new Error(error.message);
      props.setProgress("Creating lesson…");
      const r = await addUploadedVideoLessonFromClient({ courseId: props.courseId, title: props.title.trim(), storagePath: path, durationSec: duration });
      embedLesson({ data: { lessonId: r.lessonId } }).catch(() => {});
      props.onDone();
    } catch (e: any) { props.setErr(e?.message ?? String(e)); }
    finally { props.setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      <input type="file" accept="video/*" required
        onChange={(e) => e.target.files?.[0] && onPick(e.target.files[0])}
        className="w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:bg-foreground/10 file:text-foreground hover:file:bg-foreground/10" />
      {file && (
        <div className="mt-3 text-xs text-muted-foreground">
          {file.name} · {(file.size / (1024*1024)).toFixed(1)} MB · {duration ? `${duration}s` : "reading duration…"}
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground/60">Split into 15-second attention windows so you can pinpoint where students lose focus.</p>
      <SubmitBtn />
    </form>
  );
}

// ==================== PDF upload ====================
function PdfUploadForm(props: Common & { userId: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [notes, setNotes] = useState(""); // optional per-page notes, one paragraph per page separated by blank line

  async function onPick(f: File) {
    setFile(f);
    // Cheap page-count heuristic — count /Type /Page markers in the raw bytes
    try {
      const buf = await f.arrayBuffer();
      const text = new TextDecoder("latin1").decode(new Uint8Array(buf));
      const matches = text.match(/\/Type\s*\/Page[^s]/g);
      setPageCount(matches?.length ?? 0);
    } catch { setPageCount(0); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!props.title.trim()) { props.setErr("Enter a lesson title"); return; }
    if (!file) { props.setErr("Pick a PDF file"); return; }
    if (!pageCount) { props.setErr("Set the page count manually"); return; }
    props.setBusy(true); props.setErr(null); props.setProgress(`Uploading PDF…`);
    try {
      const path = `${props.userId}/${crypto.randomUUID()}/${sanitize(file.name)}`;
      const { error } = await supabase.storage.from("lesson-media").upload(path, file, { upsert: false, contentType: "application/pdf" });
      if (error) throw new Error(error.message);
      const perPage = notes.split(/\n\s*\n/).map((s) => s.trim());
      const pages = Array.from({ length: pageCount }, (_, i) => ({
        page: i + 1,
        text: perPage[i] || `Page ${i + 1}`,
      }));
      props.setProgress("Creating lesson…");
      const r = await addPdfLessonFromClient({ courseId: props.courseId, title: props.title.trim(), storagePath: path, pages });
      embedLesson({ data: { lessonId: r.lessonId } }).catch(() => {});
      props.onDone();
    } catch (e: any) { props.setErr(e?.message ?? String(e)); }
    finally { props.setBusy(false); }
  }

  return (
    <form onSubmit={submit}>
      <input type="file" accept="application/pdf" required
        onChange={(e) => e.target.files?.[0] && onPick(e.target.files[0])}
        className="w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:bg-foreground/10 file:text-foreground hover:file:bg-foreground/10" />
      {file && (
        <>
          <div className="mt-3 text-xs text-muted-foreground">
            {file.name} · {(file.size / (1024*1024)).toFixed(2)} MB
          </div>
          <label className="mt-3 block text-xs text-muted-foreground">Page count</label>
          <input type="number" min={1} max={500} value={pageCount} onChange={(e) => setPageCount(+e.target.value)}
            className="mt-1 w-32 h-10 px-3 rounded-lg bg-foreground/10 border border-border" />
          <label className="mt-3 block text-xs text-muted-foreground">Optional per-page notes (one paragraph per page, separated by blank lines)</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={5}
            placeholder="Notes for page 1&#10;&#10;Notes for page 2&#10;&#10;…"
            className="mt-1 w-full px-3 py-2 rounded-lg bg-foreground/10 border border-border text-sm" />
        </>
      )}
      <SubmitBtn />
    </form>
  );
}

// ==================== Image gallery ====================
function ImageUploadForm(props: Common & { userId: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [captions, setCaptions] = useState<string[]>([]);

  function onPick(list: FileList) {
    const arr = Array.from(list).slice(0, 50);
    setFiles(arr);
    setCaptions(arr.map(() => ""));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!props.title.trim()) { props.setErr("Enter a lesson title"); return; }
    if (files.length === 0) { props.setErr("Pick at least one image"); return; }
    props.setBusy(true); props.setErr(null);
    try {
      const folder = `${props.userId}/${crypto.randomUUID()}`;
      const uploaded: { storagePath: string; caption: string }[] = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        props.setProgress(`Uploading ${i + 1}/${files.length}…`);
        const path = `${folder}/${String(i).padStart(3, "0")}-${sanitize(f.name)}`;
        const { error } = await supabase.storage.from("lesson-media").upload(path, f, { upsert: false, contentType: f.type });
        if (error) throw new Error(error.message);
        uploaded.push({ storagePath: path, caption: captions[i] ?? "" });
      }
      props.setProgress("Creating lesson…");
      const r = await addImageGalleryLessonFromClient({ courseId: props.courseId, title: props.title.trim(), folderPath: folder, images: uploaded });
      embedLesson({ data: { lessonId: r.lessonId } }).catch(() => {});
      props.onDone();
    } catch (e: any) { props.setErr(e?.message ?? String(e)); }
    finally { props.setBusy(false); }
  }

  return (
    <form onSubmit={submit}>
      <input type="file" accept="image/*" multiple required
        onChange={(e) => e.target.files && onPick(e.target.files)}
        className="w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:bg-foreground/10 file:text-foreground hover:file:bg-foreground/10" />
      {files.length > 0 && (
        <div className="mt-3 space-y-2 max-h-72 overflow-y-auto">
          {files.map((f, i) => (
            <div key={i} className="flex gap-3 items-start">
              <div className="text-xs text-muted-foreground/70 shrink-0 w-8">{i + 1}.</div>
              <div className="flex-1 min-w-0">
                <div className="text-xs text-muted-foreground truncate">{f.name}</div>
                <input value={captions[i]} onChange={(e) => {
                  const next = [...captions]; next[i] = e.target.value; setCaptions(next);
                }} placeholder="Caption (helps the AI tutor)"
                  className="mt-1 w-full h-8 px-2 rounded bg-foreground/10 border border-border text-xs" />
              </div>
            </div>
          ))}
        </div>
      )}
      <SubmitBtn />
    </form>
  );
}

function SubmitBtn() {
  return (
    <button className="mt-4 w-full h-10 rounded-lg bg-cyan-400 text-primary-foreground font-semibold hover:bg-cyan-300 disabled:opacity-50">
      Add lesson
    </button>
  );
}

function sanitize(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80);
}

type Common = {
  courseId: string;
  title: string;
  setBusy: (v: boolean) => void;
  setProgress: (v: string | null) => void;
  setErr: (v: string | null) => void;
  onDone: () => void;
};
