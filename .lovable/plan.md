## FlowState — Payment-Verified Enrollment v2 + Homepage Redesign

### 1. Teacher: Payment Receiving Setup

Add a **Payment Methods** section in `teacher/courses.$courseId.tsx` (Payments tab):
- New table `course_payment_methods` (course_id, provider: `bkash | nagad | rocket | upay | bank | other`, account_number, account_name, instructions).
- Teacher can add/edit/delete multiple payment numbers per course.
- Displayed to students during the join flow so they know where to send money.

### 2. Teacher: Bulk Transaction ID Upload (Excel / Google Drive / CSV)

In the same Payments tab, add **"Bulk import transaction IDs"**:
- **Option A — Excel/CSV upload**: drag-drop `.xlsx / .csv`. Parse client-side with `xlsx` npm package. Auto-detect the "transaction id" column (accept headers like `trx_id`, `transaction_id`, `txn`, `TrxID`). Preview rows → confirm → bulk insert into `course_transaction_ids`.
- **Option B — Google Sheet / Drive link**: teacher pastes a public/shared Google Sheet URL. Server function fetches CSV export (`/export?format=csv`) and imports the same way. (No OAuth needed for public sheets — simplest path.)
- **Option C — keep manual single-add** (existing feature stays untouched).
- Duplicate transaction IDs are skipped silently; the import result shows `added / skipped / invalid`.
- **Auto-match on import**: after import, run the matcher against all pending `enrollment_requests` for that course — any waiting student whose typed ID now exists is instantly enrolled and notified.

### 3. Student: Two-Step Join Flow

Rework the join dialog in `learn/index.tsx` and `learn/classrooms.$courseId.tsx`:

```text
Step 1 — Search classroom by teacher username / class name
Step 2 — "Do you already have a transaction ID?"
   ├── YES  → paste transaction ID → submit request
   │           ├─ matches teacher's IDs → auto-enroll → open classroom
   │           └─ no match yet         → request stored as `pending`,
   │                                     shown on dashboard, auto-approves
   │                                     the moment teacher adds/imports it
   └── NO   → show teacher's payment methods (Bkash/Nagad/etc. numbers,
              account name, instructions, course price if set) with
              copy-to-clipboard buttons → "I've paid, paste transaction ID"
              → returns to the YES branch
```

Pending requests already appear on the student dashboard — extend the card to show status (`pending / approved / rejected`) and the teacher's payment methods (in case the student needs to retry).

### 4. Best-Idea Improvements

- **Anti-fraud**: a transaction ID can only match one student. Once consumed it's marked `used_by = student_id` in `course_transaction_ids`, so two students can't share the same ID.
- **Expiry**: teacher-added IDs get an optional `expires_at` (default 30 days) so leaked lists go stale.
- **Amount hint**: teacher can set `expected_amount` on the payment method; shown to student ("Send ৳500 to…").
- **Screenshot upload (optional)**: student can attach a payment screenshot with the request → stored in `lesson-media` bucket → teacher sees it in the Requests tab as extra proof for manual approval when the ID doesn't auto-match.
- **In-app notification**: when a request auto-approves, dashboard shows a toast + green badge on next visit.

### 5. Homepage Redesign (`src/routes/index.tsx`)

Current page is text-heavy and flat. Rebuild into an **impressive, cinematic landing**:

- **Hero**: full-viewport dark canvas with a live animated **neural/particle mesh** background (reuse `NeuralBackground.tsx`) + slow parallax gradient orbs. Headline in oversized display type with a shimmering gradient sweep animation. Sub-headline + dual CTA (Student / Teacher).
- **"See it in action" strip**: animated mock browser showing a fake webcam feed → state badge morphing between Focused → Confused → Overloaded, synced with a highlighted paragraph turning amber. Built with Framer Motion, no real webcam.
- **Feature bento grid** (asymmetric, glassmorphic cards): Real-time sensing, Adaptive tutor, Confusion heatmaps, Spaced-repetition review, Privacy-first (on-device), Payment-verified classrooms.
- **How it works** — 4 numbered steps with scroll-triggered reveals and connecting animated line.
- **Teacher heatmap preview** — screenshot-style mock of the segment heat strip with tooltips.
- **Student vs Teacher split section** — two tall cards side-by-side, each with icon animation on hover.
- **Trust strip**: "Webcam frames never leave your browser · Aggregates require n≥3 · RLS-protected data".
- **Footer** with subtle gradient border, GitHub-style minimal nav.
- Palette stays cyan/blue on near-black; add subtle noise texture overlay for depth.
- All animations use Framer Motion `whileInView` with `viewport={{ once: true }}` so scroll stays smooth.

### Technical Notes

- New migration: `course_payment_methods` table + add `expires_at`, `used_by`, `expected_amount` to `course_transaction_ids`; add `screenshot_url` to `enrollment_requests`. Full GRANTs + RLS (teacher owns rows on their courses; students read payment methods for courses they've requested).
- New server fns in `courses.functions.ts`: `listPaymentMethods`, `upsertPaymentMethod`, `deletePaymentMethod`, `bulkImportTransactionIds` (accepts array), `importFromGoogleSheet` (accepts URL, fetches CSV server-side), `uploadPaymentScreenshot`.
- Install `xlsx` for client-side parsing.
- Matcher (`submitEnrollmentRequest` + new `rematchPendingRequests`) enforces the "one ID → one student" rule via `used_by IS NULL` guard in an atomic update.
- Homepage: no backend changes; pure `src/routes/index.tsx` + a couple of small presentational components in `src/components/landing/`.

### Build Order

1. Migration (payment methods + new columns + policies + grants).
2. Server functions for payment methods, bulk import, Google Sheet import, rematch.
3. Teacher Payments tab UI (methods CRUD + bulk import + keep manual add).
4. Student two-step join dialog + updated dashboard request card.
5. Homepage redesign.
6. Verify: teacher adds method → student sees it → student pastes matching ID → auto-enroll; bulk CSV import auto-approves waiting requests; homepage renders smoothly on mobile + desktop.
