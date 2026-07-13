import type { CognitiveSession } from "./cognitive-store";
import { formatStreak, STATE_META } from "./cognitive";

export async function exportCognitiveFingerprint(session: CognitiveSession) {
  const { default: jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();

  // Background
  doc.setFillColor(14, 14, 18);
  doc.rect(0, 0, W, H, "F");

  // Header
  doc.setTextColor(180, 235, 230);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("FLOWSTATE · COGNITIVE FINGERPRINT", 40, 50);

  doc.setTextColor(240, 250, 250);
  doc.setFontSize(28);
  doc.text("Session Report", 40, 90);

  doc.setTextColor(150, 160, 170);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  const date = new Date(session.startedAt).toLocaleString();
  doc.text(`Generated ${date}  ·  Duration ${formatStreak(session.totalSeconds)}`, 40, 110);

  // Divider
  doc.setDrawColor(45, 212, 191);
  doc.setLineWidth(1);
  doc.line(40, 125, W - 40, 125);

  // Metrics grid
  const metrics = [
    ["Longest focus", formatStreak(session.metrics.longestFocus)],
    ["Focused time", formatStreak(session.metrics.focusedTime)],
    ["Confusion spikes", String(session.metrics.confusionSpikes)],
    ["Overload events", String(session.metrics.overloadEvents)],
    ["Stress events", String(session.metrics.stressEvents)],
    ["Total session", formatStreak(session.totalSeconds)],
  ];
  let y = 160;
  doc.setFontSize(11);
  metrics.forEach(([k, v], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 40 + col * ((W - 80) / 2);
    const yy = y + row * 60;
    doc.setDrawColor(40, 50, 60);
    doc.roundedRect(x, yy, (W - 80) / 2 - 12, 50, 8, 8);
    doc.setTextColor(140, 150, 160);
    doc.setFontSize(8);
    doc.text(String(k).toUpperCase(), x + 14, yy + 18);
    doc.setTextColor(240, 250, 250);
    doc.setFontSize(18);
    doc.text(String(v), x + 14, yy + 40);
    doc.setFontSize(11);
  });
  y += 200;

  // Distribution
  doc.setTextColor(180, 235, 230);
  doc.setFontSize(10);
  doc.text("COGNITIVE DISTRIBUTION", 40, y);
  y += 16;
  const total = Math.max(1, session.totalSeconds);
  const dist = [
    ["Focused", session.metrics.focusedTime, [80, 200, 240]],
    ["Confused", session.metrics.confusedTime, [240, 200, 90]],
    ["Overloaded", session.metrics.overloadedTime, [240, 130, 90]],
    ["Stressed", session.metrics.stressedTime, [200, 140, 230]],
  ] as const;
  dist.forEach(([label, val, rgb]) => {
    const pct = val / total;
    doc.setTextColor(220, 230, 240);
    doc.setFontSize(10);
    doc.text(label, 40, y + 12);
    doc.setTextColor(150, 160, 170);
    doc.text(`${(pct * 100).toFixed(0)}%`, W - 60, y + 12, { align: "right" });
    doc.setFillColor(30, 36, 44);
    doc.roundedRect(40, y + 18, W - 80, 6, 3, 3, "F");
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    doc.roundedRect(40, y + 18, (W - 80) * pct, 6, 3, 3, "F");
    y += 38;
  });

  // Timeline ribbon
  y += 20;
  doc.setTextColor(180, 235, 230);
  doc.setFontSize(10);
  doc.text("SESSION TIMELINE", 40, y);
  y += 14;
  const ribbonX = 40, ribbonW = W - 80, ribbonH = 28;
  doc.setFillColor(22, 26, 32);
  doc.roundedRect(ribbonX, y, ribbonW, ribbonH, 6, 6, "F");
  if (session.timeline.length > 0) {
    const t0 = session.timeline[0].t;
    const tEnd = Math.max(session.timeline[session.timeline.length - 1].t, t0 + 1);
    const colorFor = (s: string) => {
      if (s === "focused") return [80, 200, 240];
      if (s === "confused") return [240, 200, 90];
      if (s === "overloaded") return [240, 130, 90];
      return [200, 140, 230];
    };
    for (let i = 0; i < session.timeline.length; i++) {
      const e = session.timeline[i];
      const next = session.timeline[i + 1];
      const startT = e.t - t0;
      const endT = (next ? next.t : tEnd) - t0;
      const x1 = ribbonX + (startT / (tEnd - t0)) * ribbonW;
      const x2 = ribbonX + (endT / (tEnd - t0)) * ribbonW;
      const c = colorFor(e.state);
      doc.setFillColor(c[0], c[1], c[2]);
      doc.rect(x1, y, Math.max(0.5, x2 - x1), ribbonH, "F");
    }
  }
  y += ribbonH + 18;

  // Insights
  doc.setTextColor(180, 235, 230);
  doc.setFontSize(10);
  doc.text("LEARNING PATTERN SUMMARY", 40, y);
  y += 16;
  doc.setTextColor(220, 230, 240);
  doc.setFontSize(10);
  const focusedPct = ((session.metrics.focusedTime / total) * 100).toFixed(0);
  const dominant = (Object.entries(session.metrics) as [string, number][])
    .filter(([k]) => k.endsWith("Time"))
    .sort((a, b) => b[1] - a[1])[0]?.[0]
    .replace("Time", "") as keyof typeof STATE_META;
  const lines = [
    `You spent ${focusedPct}% of the session in a focused state.`,
    `Dominant cognitive mode: ${STATE_META[dominant]?.label ?? "—"}.`,
    `${session.metrics.confusionSpikes} confusion spike(s) triggered Explain Mode.`,
    `${session.metrics.stressEvents} stress event(s) initiated breathing recovery.`,
    `Longest uninterrupted focus streak: ${formatStreak(session.metrics.longestFocus)}.`,
  ];
  lines.forEach((l) => { doc.text(`•  ${l}`, 40, y); y += 16; });

  // Footer
  doc.setTextColor(120, 130, 140);
  doc.setFontSize(8);
  doc.text("FlowState · Cognitive Flow Engine for Adaptive Learning", 40, H - 30);
  doc.text("Generated locally · No data leaves your device", W - 40, H - 30, { align: "right" });

  doc.save(`flowstate-fingerprint-${Date.now()}.pdf`);
}
