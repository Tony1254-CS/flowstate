# FlowState 🧠⚡

> **A Real-Time Cognitive Flow Engine for Adaptive Learning**
> 
> FlowState transforms static educational content into a dynamic, multi-modal learning experience. By inferring a student's cognitive state (`focused`, `confused`, `overloaded`, `stressed`) in real-time via in-browser webcam facial expression telemetry, FlowState powers proactive AI tutoring while providing instructors with aggregated per-segment heatmaps that pinpoint exact content friction points.

---

### 🌐 Live Demo & Quick Links

- **Live Application**: [flowstate12.vercel.app](https://flowstate12.vercel.app)
- **Technical Specification**: [`PROJECT.md`](file:///e:/antigravity/New%20folder/PROJECT.md)
- **Full Architecture & Research Docs**: [`DOCUMENTATION.md`](file:///e:/antigravity/New%20folder/DOCUMENTATION.md)

---

## 🎯 The Core Thesis

> **"If $\ge N\%$ of students ($n \ge 3$) experience cognitive overload or confusion on the exact same content segment, it is objective evidence of a content gap—not per-student noise."**

FlowState proves this thesis by operationalizing a privacy-first, sub-second telemetry pipeline:
1. **Multimodal Ingest**: Course materials (PDFs, videos, markdown/text) are sliced into uniform **Segments** (pages, 15-second video windows, or ~800-character text blocks).
2. **In-Browser Vision Telemetry**: `face-api.js` analyzes webcam frames at 1–4 Hz without streaming video to any server.
3. **Cognitive Signal Processing**: Raw emotion probabilities pass through non-linear neutral suppression, baseline calibration, Exponential Moving Average (EMA) smoothing ($\alpha = 0.35$), and a 5-frame hysteresis promoter.
4. **Adaptive Interventions**: An integrated Gemini-powered RAG AI Tutor proactively intervenes with analogies, summaries, or breathers when persistent confusion or stress is detected.
5. **$k$-Anonymized Aggregation**: Per-segment state telemetry is aggregated into teacher heatmaps subject to a strict privacy floor ($n \ge 3$ distinct students).

---

## 🏗️ System Architecture

```mermaid
flowchart TB
    subgraph TeacherDomain["👩‍🏫 Teacher Domain"]
        T_Upload["Content Ingest\n(PDF / YouTube / Text)"]
        T_Segmenter["Segmenter Engine\n(Pages / 15s Windows / ~800 char Chunks)"]
        T_Embed["Vector Embedder\n(Google Gemini Embedding 001)"]
        T_Heatmap["Insights Dashboard\n(K-Anonymized Heatmaps)"]
    end

    subgraph DatabaseLayer["🗄️ Supabase Postgres & Vector Storage"]
        DB_Courses[("courses & lessons")]
        DB_Segments[("segments")]
        DB_Embeddings[("segment_embeddings\n(pgvector 768-dim)")]
        DB_Samples[("attention_samples\n(State Logs)")]
        DB_View[("segment_attention_stats\n(View: n ≥ 3 Floor)")]
    end

    subgraph StudentDomain["👨‍🎓 Student Domain"]
        S_Webcam["Webcam Telemetry\n(1–4 Hz Frame Sampling)"]
        S_Vision["face-api.js\n(TinyFaceDetector + FaceExpressionNet)"]
        S_Classifier["Signal Processing\n(Baseline Subtraction + Neutral³ Suppression)"]
        S_Hysteresis["Cognitive Store\n(EMA α=0.35 + 5-Frame Hysteresis)"]
        S_Observer["IntersectionObserver\n(Tracks Active Segment)"]
        S_Intervention["Adaptive Interventions\n(Breathing Overlay / Summaries / Analogies)"]
        S_Tutor["RAG AI Tutor\n(Gemini 3 Flash + Live State Context)"]
    end

    %% Flow connections
    T_Upload --> T_Segmenter
    T_Segmenter --> DB_Segments
    T_Segmenter --> T_Embed
    T_Embed --> DB_Embeddings
    T_Segmenter --> DB_Courses

    S_Webcam --> S_Vision
    S_Vision --> S_Classifier
    S_Classifier --> S_Hysteresis
    S_Hysteresis --> S_Observer
    S_Observer --> DB_Samples
    
    S_Hysteresis --> S_Intervention
    S_Hysteresis --> S_Tutor
    DB_Embeddings -->|match_segments RPC| S_Tutor
    S_Tutor -->|Adaptive Hints & Q&A| StudentDomain

    DB_Samples --> DB_View
    DB_View --> T_Heatmap
```

---

## 📊 Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--o{ profiles : "has"
    users ||--o{ user_roles : "assigned"
    users ||--o{ courses : "teaches"
    users ||--o{ enrollments : "enrolled in"
    users ||--o{ study_sessions : "performs"

    courses ||--o{ lessons : "contains"
    lessons ||--o{ segments : "divided into"
    segments ||--o| segment_embeddings : "has vector"
    
    study_sessions ||--o{ attention_samples : "logs"
    study_sessions ||--o{ intervention_events : "triggers"
    study_sessions ||--o{ state_corrections : "records"
    
    segments ||--o{ attention_samples : "received"

    profiles {
        uuid user_id PK
        text display_name
        text avatar_url
        timestamp created_at
    }

    user_roles {
        uuid id PK
        uuid user_id FK
        app_role role
    }

    courses {
        uuid id PK
        uuid teacher_id FK
        text title
        text slug
        boolean is_published
    }

    lessons {
        uuid id PK
        uuid course_id FK
        text title
        int order_index
        lesson_kind kind
        text source_url
    }

    segments {
        uuid id PK
        uuid lesson_id FK
        int order_index
        segment_kind kind
        text text
        int page_number
        int start_sec
        int end_sec
    }

    segment_embeddings {
        uuid segment_id PK, FK
        vector_768 embedding
    }

    study_sessions {
        uuid id PK
        uuid student_id FK
        uuid lesson_id FK
        timestamp started_at
        timestamp ended_at
    }

    attention_samples {
        bigint id PK
        uuid session_id FK
        uuid segment_id FK
        int second_index
        text stable_state
        real confidence
        jsonb raw_scores
    }

    intervention_events {
        uuid id PK
        uuid session_id FK
        uuid segment_id FK
        text trigger_state
        text action
        boolean taken
    }

    state_corrections {
        uuid id PK
        uuid session_id FK
        uuid segment_id FK
        text reported_state
        text sensor_state
    }
```

---

## ⚡ Key Features

### 1. 🧠 Multi-Stage In-Browser Cognitive Signal Pipeline
- **Raw Telemetry**: `face-api.js` processes webcam feeds locally at 250–1000ms intervals. No raw video frames ever leave the student's browser.
- **Neutral Suppression**: Applies non-linear transformation $\text{neutral}' = \text{neutral}^3$ so distinct emotional signals dominate over neutral expressions.
- **Baseline Calibration**: Zeroes out individual facial baseline biases (e.g. resting focus vs resting frown).
- **EMA & Hysteresis Promoters**: Smooths frame-by-frame noise using Exponential Moving Average ($\alpha = 0.35$). Promoting a state to `stableState` requires **5 consecutive winning frames** with $\ge 0.15$ margin and $\ge 0.15$ confidence.

### 2. 🤖 State-Aware RAG AI Tutor
- Powered by **Google Gemini 3 Flash** via Gemini API and **pgvector** (`google/gemini-embedding-001`).
- Performs semantic vector similarity search across course segment embeddings.
- **Dynamic Context Adaptation**: System prompts dynamically adjust response tone, detail level, and formatting based on the student's live `stableState` (e.g., shorter bulleted answers for `overloaded`; step-by-step analogies for `confused`).
- **Proactive Interventions**:
  - `confused` $\ge 20\text{s} \longrightarrow$ Offers interactive analogy chip.
  - `overloaded` $\ge 15\text{s} \longrightarrow$ Offers condensed 4-sentence summary.
  - `stressed` (repeated) $\longrightarrow$ Triggers guided 4-7-8 `BreathingOverlay`.

### 3. 📈 Teacher Heatmaps & Analytics
- **Segment Friction Telemetry**: Color-coded segments (green $\rightarrow$ yellow $\rightarrow$ red) based on confusion and overload ratios.
- **Weakest Segment Ranking**: Ranks top 5 problematic course sections with quick-edit links.
- **Strict Privacy Floor**: Segments with $< 3$ distinct student data points display diagonal stripes with anonymized metrics to guarantee privacy.
- **Exporting Capabilities**: Full JSON telemetry and auto-generated PDF summary reports via `jspdf`.

### 4. 📱 Modern PWA & Offline Support
- Full Progressive Web App support with service worker asset caching ([`public/sw.js`](file:///e:/antigravity/New%20folder/public/sw.js)).
- Offline local storage snapshotting ([`offline-snapshot.ts`](file:///e:/antigravity/New%20folder/src/lib/offline-snapshot.ts)) enabling seamless learning state recovery upon re-connection.

---

## 🛠️ Tech Stack & Architecture

| Layer | Technology | Role |
|---|---|---|
| **Frontend Framework** | **TanStack Start v1** (React 19, Vite 7) | Cloudflare Worker / Vite SSR, file-based routing |
| **Styling & UI** | **Tailwind CSS v4**, **shadcn/ui**, **Framer Motion** | Dark glassmorphism, responsive cinematic design |
| **State Management** | **Zustand** & **React Context** | `cognitive-store` hysteresis engine & session tracking |
| **Backend & DB** | **Supabase** (Postgres + pgvector + Auth + Storage) | RLS policies, vector similarity RPCs |
| **Vision Telemetry** | **face-api.js** | Browser-side face detection & emotion classification |
| **AI / RAG Gateway** | **Gemini 3 Flash** & **Gemini Embedding 001** | Vector search, state-aware AI tutoring |
| **PDF & Export** | **jsPDF**, HTML5 Canvas | Telemetry export & analytics generation |

---

## 🚀 Quick Start & Local Setup

### Prerequisites
- Node.js 18+ or Bun
- npm / yarn / pnpm / bun

### 1. Clone & Install
```bash
git clone https://github.com/Tony1254-CS/flowstate12-72a026bd.git
cd flowstate12-72a026bd
npm install
```

### 2. Environment Setup
Create or update `.env` in the project root:
```env
VITE_SUPABASE_URL="https://<your-project>.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="<your-publishable-key>"
VITE_SUPABASE_PROJECT_ID="<your-project-id>"

SUPABASE_URL="https://<your-project>.supabase.co"
SUPABASE_PUBLISHABLE_KEY="<your-publishable-key>"
SUPABASE_PROJECT_ID="<your-project-id>"
```

### 3. Run Development Server
```bash
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## 🧪 Testing & Verification

```bash
# Run ESLint check
npm run lint

# Prettier format check
npm run format

# Run Playwright E2E smoke tests
npm run smoke:signup
```

---

## 📁 Repository Structure

```
.
├── DOCUMENTATION.md           # Exhaustive technical reference & research paper draft
├── PROJECT.md                 # Complete product specification & schema definitions
├── public/                    # PWA manifest, service worker, static models
├── src/
│   ├── components/            # UI components (WebcamModule, AIChatPanel, Heatmaps, etc.)
│   ├── hooks/                 # Custom React hooks (useStableState, etc.)
│   ├── lib/                   # Core cognitive store, RAG functions, export utilities
│   │   ├── cognitive.ts       # Emotion-to-state classifier & signal processing
│   │   ├── cognitive-store.ts # Zustand store with hysteresis & EMA filter
│   │   ├── tutor.functions.ts # Gemini RAG server functions
│   │   └── samples.functions.ts # Batched attention telemetry flusher
│   └── routes/                # TanStack Router file-based routes
│       ├── __root.tsx         # Root layout & providers
│       ├── index.tsx          # Public landing page
│       ├── auth.tsx           # Supabase Auth page
│       ├── app.tsx            # Solo sandbox demo (no login required)
│       └── _authenticated/    # Protected student & teacher routes
├── supabase/                  # Database migrations & RLS policies
└── vite.config.ts             # Vite & TanStack Start build configuration
```

---

## 🛡️ Privacy & Ethics

FlowState adheres to strict privacy-by-design standards:
- **Local Vision Processing**: Facial detection models run entirely client-side inside Web Assembly / WebGL. No raw camera feed or image is ever uploaded to any server.
- **Data Anonymization**: Attention samples only store numerical emotion score distributions and smoothed state tags.
- **$k$-Anonymity Floor**: Teachers can only view aggregated section statistics when $n \ge 3$ distinct students have completed the segment.

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.
