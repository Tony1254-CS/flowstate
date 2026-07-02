import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { listPublishedCourses, listMyEnrollments, enrollInCourse } from "@/lib/courses.functions";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/learn/")({
  validateSearch: z.object({ course: z.string().uuid().optional() }).parse,
  component: LearnHome,
});

function LearnHome() {
  const search = useSearch({ from: "/_authenticated/learn/" });
  const [enrollments, setEnrollments] = useState<any[] | null>(null);
  const [published, setPublished] = useState<any[] | null>(null);
  const [lessonsByCourse, setLessonsByCourse] = useState<Record<string, any[]>>({});
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    try {
      const [en, pub] = await Promise.all([listMyEnrollments(), listPublishedCourses()]);
      setEnrollments(en); setPublished(pub);
      // Fetch first lesson of each enrolled course
      const ids = en.map((e: any) => e.course_id);
      if (ids.length) {
        const { data: lessons } = await supabase
          .from("lessons").select("id, title, course_id, order_index").in("course_id", ids).order("order_index");
        const byC: Record<string, any[]> = {};
        (lessons ?? []).forEach((l: any) => { (byC[l.course_id] ||= []).push(l); });
        setLessonsByCourse(byC);
      }
    } catch (e: any) { setErr(e?.message ?? String(e)); }
  }
  useEffect(() => { void load(); }, []);

  // Auto-enroll if arriving via share link
  useEffect(() => {
    if (search.course && enrollments) {
      const already = enrollments.some((e: any) => e.course_id === search.course);
      if (!already) {
        enrollInCourse({ data: { courseId: search.course! } }).then(() => load()).catch(() => {});
      }
    }
  }, [search.course, enrollments]);

  const enrolledIds = new Set((enrollments ?? []).map((e: any) => e.course_id));
  const others = (published ?? []).filter((c: any) => !enrolledIds.has(c.id));

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <h1 className="text-3xl font-semibold">Learn</h1>
      <p className="text-white/60 mt-1">Study lessons your teachers publish. FlowState adapts to your focus in real time.</p>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Your courses</h2>
        {enrollments?.length === 0 && <div className="text-white/50 mt-2 text-sm">You're not enrolled in any courses yet. Browse below.</div>}
        <div className="mt-3 grid gap-3">
          {enrollments?.map((e: any) => {
            const first = lessonsByCourse[e.course_id]?.[0];
            return (
              <div key={e.course_id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div>
                    <div className="font-semibold">{e.courses.title}</div>
                    <div className="text-sm text-white/50">by {e.courses.profiles?.display_name ?? "Instructor"}</div>
                    <div className="text-sm text-white/60 mt-1">{e.courses.description}</div>
                  </div>
                  {first ? (
                    <Link to="/learn/lessons/$lessonId" params={{ lessonId: first.id }}
                      className="h-9 px-4 rounded-lg bg-cyan-400 text-black font-semibold hover:bg-cyan-300">
                      Start studying →
                    </Link>
                  ) : (
                    <div className="text-xs text-white/40">No lessons published yet</div>
                  )}
                </div>
                {lessonsByCourse[e.course_id] && lessonsByCourse[e.course_id].length > 1 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {lessonsByCourse[e.course_id].map((l: any) => (
                      <Link key={l.id} to="/learn/lessons/$lessonId" params={{ lessonId: l.id }}
                        className="text-xs px-2 py-1 rounded bg-white/10 hover:bg-white/15">{l.title}</Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Browse courses</h2>
        {others.length === 0 && <div className="text-white/50 mt-2 text-sm">No new courses to browse right now.</div>}
        <div className="mt-3 grid sm:grid-cols-2 gap-3">
          {others.map((c: any) => (
            <div key={c.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="font-semibold">{c.title}</div>
              <div className="text-sm text-white/50">by {c.profiles?.display_name ?? "Instructor"}</div>
              <div className="text-sm text-white/60 mt-1">{c.description}</div>
              <button onClick={async () => { await enrollInCourse({ data: { courseId: c.id } }); void load(); }}
                className="mt-3 h-8 px-3 rounded-md bg-white/10 hover:bg-white/15 text-sm">Enroll</button>
            </div>
          ))}
        </div>
      </section>

      {err && <div className="mt-6 text-red-400 text-sm">{err}</div>}
    </div>
  );
}
