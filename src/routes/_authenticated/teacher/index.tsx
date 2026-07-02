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
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role && role !== "teacher") nav({ to: "/learn" });
  }, [role, nav]);

  useEffect(() => {
    listMyCourses().then(setCourses).catch((e) => setErr(e.message));
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const c = await createCourse({ data: { title, description: desc || undefined } });
      nav({ to: "/teacher/courses/$courseId", params: { courseId: c.id } });
    } catch (e: any) { setErr(e?.message ?? String(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-semibold">Your courses</h1>
      <p className="text-white/60 mt-1">Publish lessons and see where students lose focus.</p>

      <form onSubmit={create} className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <input required value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="Course title (e.g. Intro to Algorithms)"
          className="h-10 px-3 rounded-lg bg-black/40 border border-white/10" />
        <input value={desc} onChange={(e) => setDesc(e.target.value)}
          placeholder="Short description (optional)"
          className="h-10 px-3 rounded-lg bg-black/40 border border-white/10" />
        <button disabled={busy || !title.trim()}
          className="h-10 px-4 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300 disabled:opacity-50">
          {busy ? "…" : "Create course"}
        </button>
        {err && <div className="sm:col-span-3 text-sm text-red-400">{err}</div>}
      </form>

      <div className="mt-8 grid gap-3">
        {courses === null && <div className="text-white/50">Loading…</div>}
        {courses?.length === 0 && <div className="text-white/50">No courses yet — create your first one above.</div>}
        {courses?.map((c) => (
          <Link key={c.id} to="/teacher/courses/$courseId" params={{ courseId: c.id }}
            className="block rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold">{c.title}</div>
                <div className="text-sm text-white/50">{c.description || "No description"}</div>
              </div>
              <div className="text-xs">
                {c.is_published
                  ? <span className="text-emerald-300">● Published</span>
                  : <span className="text-white/40">Draft</span>}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
