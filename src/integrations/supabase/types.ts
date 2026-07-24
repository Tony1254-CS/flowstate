export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      achievements: {
        Row: {
          code: string
          id: string
          meta: Json
          student_id: string
          unlocked_at: string
        }
        Insert: {
          code: string
          id?: string
          meta?: Json
          student_id: string
          unlocked_at?: string
        }
        Update: {
          code?: string
          id?: string
          meta?: Json
          student_id?: string
          unlocked_at?: string
        }
        Relationships: []
      }
      attention_samples: {
        Row: {
          confidence: number
          created_at: string
          id: number
          raw_scores: Json | null
          second_index: number
          segment_id: string
          session_id: string
          stable_state: string
          video_time_sec: number | null
        }
        Insert: {
          confidence?: number
          created_at?: string
          id?: number
          raw_scores?: Json | null
          second_index: number
          segment_id: string
          session_id: string
          stable_state: string
          video_time_sec?: number | null
        }
        Update: {
          confidence?: number
          created_at?: string
          id?: number
          raw_scores?: Json | null
          second_index?: number
          segment_id?: string
          session_id?: string
          stable_state?: string
          video_time_sec?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "attention_samples_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segment_attention_stats"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "attention_samples_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attention_samples_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "study_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      course_payment_methods: {
        Row: {
          account_name: string | null
          account_number: string
          course_id: string
          created_at: string
          currency: string
          display_order: number
          expected_amount: number | null
          id: string
          instructions: string | null
          provider: string
          teacher_id: string
          updated_at: string
        }
        Insert: {
          account_name?: string | null
          account_number: string
          course_id: string
          created_at?: string
          currency?: string
          display_order?: number
          expected_amount?: number | null
          id?: string
          instructions?: string | null
          provider: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          account_name?: string | null
          account_number?: string
          course_id?: string
          created_at?: string
          currency?: string
          display_order?: number
          expected_amount?: number | null
          id?: string
          instructions?: string | null
          provider?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_payment_methods_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "classroom_search"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_payment_methods_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_transaction_ids: {
        Row: {
          course_id: string
          created_at: string
          currency: string | null
          expected_amount: number | null
          id: string
          normalized_transaction_id: string
          note: string | null
          teacher_id: string
          transaction_id: string
          updated_at: string
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          course_id: string
          created_at?: string
          currency?: string | null
          expected_amount?: number | null
          id?: string
          normalized_transaction_id: string
          note?: string | null
          teacher_id: string
          transaction_id: string
          updated_at?: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          course_id?: string
          created_at?: string
          currency?: string | null
          expected_amount?: number | null
          id?: string
          normalized_transaction_id?: string
          note?: string | null
          teacher_id?: string
          transaction_id?: string
          updated_at?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_transaction_ids_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "classroom_search"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_transaction_ids_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          cover_url: string | null
          created_at: string
          description: string | null
          id: string
          is_published: boolean
          join_code: string
          level: string | null
          slug: string
          subject: string | null
          teacher_id: string
          title: string
          updated_at: string
          visibility: string
        }
        Insert: {
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          join_code: string
          level?: string | null
          slug: string
          subject?: string | null
          teacher_id: string
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_published?: boolean
          join_code?: string
          level?: string | null
          slug?: string
          subject?: string | null
          teacher_id?: string
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: []
      }
      enrollment_requests: {
        Row: {
          course_id: string
          created_at: string
          id: string
          matched_transaction_id: string | null
          normalized_transaction_id: string
          reviewed_at: string | null
          screenshot_url: string | null
          status: string
          student_id: string
          transaction_id: string
          updated_at: string
        }
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          matched_transaction_id?: string | null
          normalized_transaction_id: string
          reviewed_at?: string | null
          screenshot_url?: string | null
          status?: string
          student_id: string
          transaction_id: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          matched_transaction_id?: string | null
          normalized_transaction_id?: string
          reviewed_at?: string | null
          screenshot_url?: string | null
          status?: string
          student_id?: string
          transaction_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollment_requests_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "classroom_search"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollment_requests_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollment_requests_matched_transaction_id_fkey"
            columns: ["matched_transaction_id"]
            isOneToOne: false
            referencedRelation: "course_transaction_ids"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          course_id: string
          created_at: string
          id: string
          student_id: string
        }
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          student_id: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "classroom_search"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      intervention_events: {
        Row: {
          action: string
          created_at: string
          id: number
          segment_id: string
          session_id: string
          taken: boolean
          trigger_state: string
        }
        Insert: {
          action: string
          created_at?: string
          id?: number
          segment_id: string
          session_id: string
          taken?: boolean
          trigger_state: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: number
          segment_id?: string
          session_id?: string
          taken?: boolean
          trigger_state?: string
        }
        Relationships: [
          {
            foreignKeyName: "intervention_events_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segment_attention_stats"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "intervention_events_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intervention_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "study_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_progress: {
        Row: {
          completed_at: string | null
          course_id: string
          created_at: string
          focus_rate: number
          id: string
          lesson_id: string
          segments_seen: number
          segments_skipped: number
          segments_total: number
          skipped_seconds: number
          student_id: string
          total_seconds: number
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          course_id: string
          created_at?: string
          focus_rate?: number
          id?: string
          lesson_id: string
          segments_seen?: number
          segments_skipped?: number
          segments_total?: number
          skipped_seconds?: number
          student_id: string
          total_seconds?: number
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          course_id?: string
          created_at?: string
          focus_rate?: number
          id?: string
          lesson_id?: string
          segments_seen?: number
          segments_skipped?: number
          segments_total?: number
          skipped_seconds?: number
          student_id?: string
          total_seconds?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_progress_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "classroom_search"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          course_id: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["lesson_kind"]
          order_index: number
          source_storage_path: string | null
          source_url: string | null
          title: string
          transcript: string | null
          updated_at: string
        }
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["lesson_kind"]
          order_index?: number
          source_storage_path?: string | null
          source_url?: string | null
          title: string
          transcript?: string | null
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["lesson_kind"]
          order_index?: number
          source_storage_path?: string | null
          source_url?: string | null
          title?: string
          transcript?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "classroom_search"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      review_items: {
        Row: {
          archived: boolean
          course_id: string
          created_at: string
          difficulty: number
          due_at: string
          id: string
          interval_days: number
          last_reviewed_at: string | null
          lesson_id: string
          segment_id: string
          streak: number
          student_id: string
          updated_at: string
        }
        Insert: {
          archived?: boolean
          course_id: string
          created_at?: string
          difficulty?: number
          due_at?: string
          id?: string
          interval_days?: number
          last_reviewed_at?: string | null
          lesson_id: string
          segment_id: string
          streak?: number
          student_id: string
          updated_at?: string
        }
        Update: {
          archived?: boolean
          course_id?: string
          created_at?: string
          difficulty?: number
          due_at?: string
          id?: string
          interval_days?: number
          last_reviewed_at?: string | null
          lesson_id?: string
          segment_id?: string
          streak?: number
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_items_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "classroom_search"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_items_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_items_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_items_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segment_attention_stats"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "review_items_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      segment_embeddings: {
        Row: {
          created_at: string
          embedding: string
          segment_id: string
        }
        Insert: {
          created_at?: string
          embedding: string
          segment_id: string
        }
        Update: {
          created_at?: string
          embedding?: string
          segment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "segment_embeddings_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: true
            referencedRelation: "segment_attention_stats"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "segment_embeddings_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: true
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      segments: {
        Row: {
          created_at: string
          end_sec: number | null
          id: string
          kind: Database["public"]["Enums"]["segment_kind"]
          lesson_id: string
          order_index: number
          page_number: number | null
          start_sec: number | null
          text: string | null
          thumbnail_url: string | null
        }
        Insert: {
          created_at?: string
          end_sec?: number | null
          id?: string
          kind: Database["public"]["Enums"]["segment_kind"]
          lesson_id: string
          order_index?: number
          page_number?: number | null
          start_sec?: number | null
          text?: string | null
          thumbnail_url?: string | null
        }
        Update: {
          created_at?: string
          end_sec?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["segment_kind"]
          lesson_id?: string
          order_index?: number
          page_number?: number | null
          start_sec?: number | null
          text?: string | null
          thumbnail_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "segments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      state_corrections: {
        Row: {
          created_at: string
          id: number
          reported_state: string
          segment_id: string | null
          sensor_state: string | null
          session_id: string
        }
        Insert: {
          created_at?: string
          id?: number
          reported_state: string
          segment_id?: string | null
          sensor_state?: string | null
          session_id: string
        }
        Update: {
          created_at?: string
          id?: number
          reported_state?: string
          segment_id?: string | null
          sensor_state?: string | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "state_corrections_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segment_attention_stats"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "state_corrections_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "state_corrections_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "study_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      student_notes: {
        Row: {
          body: string
          course_id: string
          created_at: string
          id: string
          student_id: string
          teacher_id: string
          updated_at: string
        }
        Insert: {
          body: string
          course_id: string
          created_at?: string
          id?: string
          student_id: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          body?: string
          course_id?: string
          created_at?: string
          id?: string
          student_id?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_notes_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "classroom_search"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_notes_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      study_sessions: {
        Row: {
          ended_at: string | null
          id: string
          lesson_id: string
          started_at: string
          student_id: string
        }
        Insert: {
          ended_at?: string | null
          id?: string
          lesson_id: string
          started_at?: string
          student_id: string
        }
        Update: {
          ended_at?: string | null
          id?: string
          lesson_id?: string
          started_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_sessions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      video_skip_events: {
        Row: {
          created_at: string
          from_sec: number
          from_segment_id: string | null
          id: number
          kind: string
          lesson_id: string
          session_id: string
          skipped_sec: number
          student_id: string
          to_sec: number
          to_segment_id: string | null
        }
        Insert: {
          created_at?: string
          from_sec: number
          from_segment_id?: string | null
          id?: number
          kind: string
          lesson_id: string
          session_id: string
          skipped_sec: number
          student_id: string
          to_sec: number
          to_segment_id?: string | null
        }
        Update: {
          created_at?: string
          from_sec?: number
          from_segment_id?: string | null
          id?: number
          kind?: string
          lesson_id?: string
          session_id?: string
          skipped_sec?: number
          student_id?: string
          to_sec?: number
          to_segment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "video_skip_events_from_segment_id_fkey"
            columns: ["from_segment_id"]
            isOneToOne: false
            referencedRelation: "segment_attention_stats"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "video_skip_events_from_segment_id_fkey"
            columns: ["from_segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_skip_events_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_skip_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "study_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_skip_events_to_segment_id_fkey"
            columns: ["to_segment_id"]
            isOneToOne: false
            referencedRelation: "segment_attention_stats"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "video_skip_events_to_segment_id_fkey"
            columns: ["to_segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      classroom_search: {
        Row: {
          cover_url: string | null
          created_at: string | null
          description: string | null
          id: string | null
          level: string | null
          subject: string | null
          teacher_id: string | null
          teacher_name: string | null
          title: string | null
        }
        Relationships: []
      }
      segment_attention_stats: {
        Row: {
          confused_ratio: number | null
          course_id: string | null
          end_sec: number | null
          focused_ratio: number | null
          kind: Database["public"]["Enums"]["segment_kind"] | null
          lesson_id: string | null
          order_index: number | null
          overloaded_ratio: number | null
          page_number: number | null
          sample_count: number | null
          segment_id: string | null
          start_sec: number | null
          stressed_ratio: number | null
          student_count: number | null
          text: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "classroom_search"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segments_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      gen_join_code: { Args: never; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      match_segments: {
        Args: {
          _course_id: string
          _match_count?: number
          _query_embedding: string
        }
        Returns: {
          end_sec: number
          lesson_id: string
          page_number: number
          segment_id: string
          similarity: number
          start_sec: number
          text: string
        }[]
      }
      submit_transaction_enrollment: {
        Args: { _course_id: string; _transaction_id: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "student" | "teacher"
      lesson_kind:
        | "pdf"
        | "slides"
        | "text"
        | "video_youtube"
        | "video_upload"
        | "image_gallery"
      segment_kind:
        | "pdf_page"
        | "slide"
        | "text_chunk"
        | "video_window"
        | "image"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["student", "teacher"],
      lesson_kind: [
        "pdf",
        "slides",
        "text",
        "video_youtube",
        "video_upload",
        "image_gallery",
      ],
      segment_kind: [
        "pdf_page",
        "slide",
        "text_chunk",
        "video_window",
        "image",
      ],
    },
  },
} as const
