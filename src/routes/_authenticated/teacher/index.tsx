import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { listMyCourses, createCourse } from "@/lib/courses.functions";
import { useAuth } from "@/lib/use-auth";

export const Route = createFileRoute("/_authenticated/teacher/")({
  component: TeacherHome,
});

function TeacherHome() {
  const { role } = useAuth();
  const nav = useNavigate();
  const [courses, setCourses] = useState<any[] | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [subject, setSubject] = useState("");
  const [level, setLevel] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (role && role !== "teacher") nav({ to: "/learn" }); }, [role, nav]);
  useEffect(() => { listMyCourses().then(setCourses).catch((e) => setErr(e.message)); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const c = await createCourse({ data: {
        title,
        description: desc || undefined,
        subject: subject || undefined,
        level: level || undefined,
      }});
      nav({ to: "/teacher/courses/$courseId", params: { courseId: c.id } });
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Your classrooms</h1>
          <p className="text-white/60 mt-1">Publish lessons, invite students, and see exactly where they lose focus.</p>
        </div>
        <button onClick={() => setShowCreate((v) => !v)}
          className="h-10 px-4 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300">
          {showCreate ? "Cancel" : "+ New classroom"}
        </button>
      </div>

      {showCreate && (
        <form onSubmit={create} className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-5 grid gap-3 sm:grid-cols-2">
          <input required value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder="Classroom name (e.g. Physics 101)"
            className="h-10 px-3 rounded-lg bg-black/40 border border-white/10 sm:col-span-2" />
          <input value={subject} onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject (e.g. Mathematics)"
            className="h-10 px-3 rounded-lg bg-black/40 border border-white/10" />
          <input value={level} onChange={(e) => setLevel(e.target.value)}
            placeholder="Level (e.g. Grade 10, Undergrad)"
            className="h-10 px-3 rounded-lg bg-black/40 border border-white/10" />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)}
            placeholder="Short description (optional)" rows={3}
            className="px-3 py-2 rounded-lg bg-black/40 border border-white/10 sm:col-span-2" />
          <button disabled={busy || !title.trim()}
            className="h-10 px-4 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300 disabled:opacity-50 sm:col-span-2">
            {busy ? "Creating…" : "Create classroom"}
          </button>
          {err && <div className="sm:col-span-2 text-sm text-red-400">{err}</div>}
        </form>
      )}

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {courses === null && <div className="text-white/50">Loading…</div>}
        {courses?.length === 0 && (
          <div className="sm:col-span-2 rounded-xl border border-dashed border-white/10 p-8 text-center text-white/50">
            No classrooms yet — click <span className="text-cyan-300">New classroom</span> to get started.
          </div>
        )}
        {courses?.map((c) => (
          <Link key={c.id} to="/teacher/courses/$courseId" params={{ courseId: c.id }}
            className="block rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] p-4 transition-colors">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold truncate">{c.title}</div>
                <div className="text-xs text-white/40 mt-0.5">
                  {c.subject || "—"}{c.level && ` · ${c.level}`}
                </div>
                <div className="text-sm text-white/60 mt-2 line-clamp-2">{c.description || "No description"}</div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-xs bg-black/40 border border-white/10 px-2 py-1 rounded tracking-widest">
                  {c.join_code}
                </div>
                <div className="text-[10px] mt-1">
                  {c.is_published
                    ? <span className="text-emerald-300">● Published</span>
                    : <span className="text-white/40">Draft</span>}
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
