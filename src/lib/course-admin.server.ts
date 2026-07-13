export async function rematchPending(courseId: string, normalizedIds: string[]) {
  if (normalizedIds.length === 0) return { approved: 0 };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: pending } = await (supabaseAdmin as any)
    .from("enrollment_requests")
    .select("id, student_id, normalized_transaction_id")
    .eq("course_id", courseId)
    .in("normalized_transaction_id", normalizedIds)
    .in("status", ["pending", "rejected"]);
  let approved = 0;
  for (const req of (pending ?? []) as any[]) {
    const { data: reserved } = await (supabaseAdmin as any)
      .from("course_transaction_ids")
      .update({ used_by: req.student_id, used_at: new Date().toISOString() })
      .eq("course_id", courseId)
      .eq("normalized_transaction_id", req.normalized_transaction_id)
      .is("used_by", null)
      .select("id")
      .limit(1)
      .maybeSingle();
    if (!reserved?.id) continue;
    const now = new Date().toISOString();
    await supabaseAdmin.from("enrollments").upsert(
      { student_id: req.student_id, course_id: courseId },
      { onConflict: "student_id,course_id", ignoreDuplicates: true },
    );
    await (supabaseAdmin as any)
      .from("enrollment_requests")
      .update({ status: "approved", matched_transaction_id: reserved.id, reviewed_at: now })
      .eq("id", req.id);
    approved++;
  }
  return { approved };
}