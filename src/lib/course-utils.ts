const JOIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function slugify(s: string) {
  return `${s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function genJoinCode() {
  let out = "";
  for (let i = 0; i < 6; i++) out += JOIN_ALPHABET[Math.floor(Math.random() * JOIN_ALPHABET.length)];
  return out;
}

export function chunkText(text: string, target = 800): string[] {
  const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let buf = "";
  for (const p of paras) {
    if ((buf + "\n\n" + p).length > target && buf) { out.push(buf); buf = p; }
    else buf = buf ? `${buf}\n\n${p}` : p;
  }
  if (buf) out.push(buf);
  return out;
}

export function normalizeTransactionId(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function cleanSearch(value: string) {
  return value.trim().replace(/[%,()]/g, "").slice(0, 80);
}

export async function assertOwnsCourse(supabase: any, userId: string, courseId: string) {
  const { data, error } = await supabase
    .from("courses")
    .select("id, teacher_id")
    .eq("id", courseId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.teacher_id !== userId) throw new Error("Not your classroom");
}

export async function assertRole(supabase: any, userId: string, role: "student" | "teacher") {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", role)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error(role === "teacher" ? "Teacher profile required." : "Student profile required.");
}

export async function nextOrderIndex(supabase: any, courseId: string): Promise<number> {
  const { data } = await supabase
    .from("lessons").select("order_index").eq("course_id", courseId)
    .order("order_index", { ascending: false }).limit(1).maybeSingle();
  return (data?.order_index ?? -1) + 1;
}

export function makeWindows(lessonId: string, durationSec: number, transcript?: string) {
  const windows = Math.max(1, Math.ceil(durationSec / 15));
  return Array.from({ length: windows }, (_, i) => {
    const start = i * 15;
    const end = Math.min(durationSec, start + 15);
    const textSlice = transcript
      ? sliceTranscript(transcript, start, end, durationSec)
      : `Video window ${i + 1} (${fmt(start)}–${fmt(end)})`;
    return {
      lesson_id: lessonId,
      order_index: i,
      kind: "video_window" as const,
      start_sec: start,
      end_sec: end,
      text: textSlice,
    };
  });
}

function fmt(n: number) {
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function sliceTranscript(t: string, start: number, end: number, total: number) {
  const from = Math.floor((start / total) * t.length);
  const to = Math.floor((end / total) * t.length);
  return t.slice(from, to).trim() || `[transcript segment ${start}s-${end}s]`;
}

export function average(values: Array<number | null | undefined>) {
  const nums = values.filter((v): v is number => typeof v === "number");
  return nums.length ? nums.reduce((sum, v) => sum + v, 0) / nums.length : null;
}

export function parseTransactionIdsFromCsv(text: string): string[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const splitCsv = (line: string) => {
    const out: string[] = [];
    let cur = ""; let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (inQ && line[i + 1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
      else if (ch === "," && !inQ) { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  const header = splitCsv(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const candidateKeys = ["transactionid","trxid","txnid","txn","trx","transaction","paymentid","refid","reference"];
  let colIdx = header.findIndex((h) => candidateKeys.includes(h));
  const single = header.length === 1;
  if (colIdx === -1 && !single) colIdx = header.findIndex((h) => h === "id");
  const start = (colIdx === -1 && single) ? 0 : 1;
  const useCol = colIdx === -1 ? 0 : colIdx;
  const ids: string[] = [];
  for (let i = start; i < lines.length; i++) {
    const cells = splitCsv(lines[i]);
    const val = (cells[useCol] ?? "").trim();
    if (val) ids.push(val);
  }
  return ids;
}