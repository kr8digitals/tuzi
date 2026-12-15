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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          admin_emails: string[]
          campaign_ends_at: string | null
          campaign_hours: number
          campaign_name: string
          campaign_planned_at: string | null
          campaign_started_at: string | null
          campaign_started_by: string | null
          id: boolean
          offer_ends_at: string | null
          tester_seats: number
          updated_at: string
          upgrade_cooldown_days: number
          upgrade_tips_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          admin_emails?: string[]
          campaign_ends_at?: string | null
          campaign_hours?: number
          campaign_name?: string
          campaign_planned_at?: string | null
          campaign_started_at?: string | null
          campaign_started_by?: string | null
          id?: boolean
          offer_ends_at?: string | null
          tester_seats?: number
          updated_at?: string
          upgrade_cooldown_days?: number
          upgrade_tips_enabled?: boolean
        }
        Update: {
          admin_emails?: string[]
          campaign_ends_at?: string | null
          campaign_hours?: number
          campaign_name?: string
          campaign_planned_at?: string | null
          campaign_started_at?: string | null
          campaign_started_by?: string | null
          id?: boolean
          offer_ends_at?: string | null
          tester_seats?: number
          updated_at?: string
          upgrade_cooldown_days?: number
          upgrade_tips_enabled?: boolean
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor: string | null
          actor_email: string
          created_at: string
          details: NonNullable<Json>
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          actor_email?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
        }
        Update: {
          action?: string
          actor?: string | null
          actor_email?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          content: string
          course_id: string | null
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          course_id?: string | null
          created_at?: string
          id?: string
          role: string
          user_id?: string
        }
        Update: {
          content?: string
          course_id?: string | null
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          code: string
          created_at: string
          id: string
          lecturer: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code?: string
          created_at?: string
          id?: string
          lecturer?: string
          title: string
          user_id?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          lecturer?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      lectures: {
        Row: {
          course_id: string | null
          created_at: string
          duration_seconds: number
          hidden_at: string | null
          id: string
          lesson: string
          shared: boolean
          shared_at: string | null
          source: string
          status: string
          summary: string
          title: string
          topic: string
          transcript: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id?: string | null
          created_at?: string
          duration_seconds?: number
          hidden_at?: string | null
          id?: string
          lesson?: string
          shared?: boolean
          shared_at?: string | null
          source?: string
          status?: string
          summary?: string
          title?: string
          topic?: string
          transcript?: string
          user_id?: string
        }
        Update: {
          course_id?: string | null
          created_at?: string
          duration_seconds?: number
          hidden_at?: string | null
          id?: string
          lesson?: string
          shared?: boolean
          shared_at?: string | null
          source?: string
          status?: string
          summary?: string
          title?: string
          topic?: string
          transcript?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lectures_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_flags: {
        Row: {
          created_at: string
          id: string
          lecture_id: string
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lecture_id: string
          reason?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          lecture_id?: string
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_flags_lecture_id_fkey"
            columns: ["lecture_id"]
            isOneToOne: false
            referencedRelation: "lectures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_flags_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          created_at: string
          first_paid_at: string | null
          is_tester: boolean
          paid_until: string | null
          plan: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_paid_at?: string | null
          is_tester?: boolean
          paid_until?: string | null
          plan?: string
          user_id: string
        }
        Update: {
          created_at?: string
          first_paid_at?: string | null
          is_tester?: boolean
          paid_until?: string | null
          plan?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_plan_fkey"
            columns: ["plan"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          access_code: string | null
          amount: number
          authorization_url: string | null
          created_at: string
          currency: string
          days: number
          id: string
          launch: boolean
          paid_at: string | null
          paystack_id: string | null
          plan: string
          reference: string
          regular: number
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_code?: string | null
          amount: number
          authorization_url?: string | null
          created_at?: string
          currency?: string
          days?: number
          id?: string
          launch?: boolean
          paid_at?: string | null
          paystack_id?: string | null
          plan: string
          reference: string
          regular: number
          status?: string
          user_id: string
        }
        Update: {
          access_code?: string | null
          amount?: number
          authorization_url?: string | null
          created_at?: string
          currency?: string
          days?: number
          id?: string
          launch?: boolean
          paid_at?: string | null
          paystack_id?: string | null
          plan?: string
          reference?: string
          regular?: number
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_plan_fkey"
            columns: ["plan"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_features: {
        Row: {
          detail: string
          key: string
          label: string
          live: boolean
          min_plan: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          detail?: string
          key: string
          label: string
          live?: boolean
          min_plan: string
          sort?: number
        }
        Update: {
          detail?: string
          key?: string
          label?: string
          live?: boolean
          min_plan?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "plan_features_min_plan_fkey"
            columns: ["min_plan"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          badge: string
          id: string
          launch_price: number
          name: string
          positioning: string
          price: number
          priority: number
          rank: number
          storage_gb: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          badge?: string
          id: string
          launch_price: number
          name: string
          positioning?: string
          price: number
          priority?: number
          rank: number
          storage_gb?: number
          updated_at?: string
        }
        Update: {
          badge?: string
          id?: string
          launch_price?: number
          name?: string
          positioning?: string
          price?: number
          priority?: number
          rank?: number
          storage_gb?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          agent_avatar: string
          agent_name: string
          agent_tone: string
          agent_voice: string
          chosen_plan: string | null
          created_at: string
          department: string
          faculty: string
          full_name: string
          id: string
          institution: string
          level: string
          onboarded: boolean
          onboarding_courses: string
          onboarding_step: number
          preferred_name: string
          program: string
          recording_consent_at: string | null
          semester: string
          study_style: string
          updated_at: string
          upgrade_tips: boolean
          xp: number
        }
        ComputedFields: never
        Insert: {
          agent_avatar?: string
          agent_name?: string
          agent_tone?: string
          agent_voice?: string
          chosen_plan?: string | null
          created_at?: string
          department?: string
          faculty?: string
          full_name?: string
          id: string
          institution?: string
          level?: string
          onboarded?: boolean
          onboarding_courses?: string
          onboarding_step?: number
          preferred_name?: string
          program?: string
          recording_consent_at?: string | null
          semester?: string
          study_style?: string
          updated_at?: string
          upgrade_tips?: boolean
          xp?: number
        }
        Update: {
          agent_avatar?: string
          agent_name?: string
          agent_tone?: string
          agent_voice?: string
          chosen_plan?: string | null
          created_at?: string
          department?: string
          faculty?: string
          full_name?: string
          id?: string
          institution?: string
          level?: string
          onboarded?: boolean
          onboarding_courses?: string
          onboarding_step?: number
          preferred_name?: string
          program?: string
          recording_consent_at?: string | null
          semester?: string
          study_style?: string
          updated_at?: string
          upgrade_tips?: boolean
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "profiles_chosen_plan_fkey"
            columns: ["chosen_plan"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_attempts: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          id: string
          quiz_id: string
          score: number
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          created_at?: string
          id?: string
          quiz_id: string
          score?: number
          total?: number
          user_id?: string
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          id?: string
          quiz_id?: string
          score?: number
          total?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_attempts_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quizzes: {
        Row: {
          created_at: string
          id: string
          lecture_id: string | null
          questions: NonNullable<Json>
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          lecture_id?: string | null
          questions?: NonNullable<Json>
          title: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          lecture_id?: string | null
          questions?: NonNullable<Json>
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quizzes_lecture_id_fkey"
            columns: ["lecture_id"]
            isOneToOne: false
            referencedRelation: "lectures"
            referencedColumns: ["id"]
          },
        ]
      }
      study_plans: {
        Row: {
          created_at: string
          id: string
          plan: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          plan: string
          user_id?: string
          week_start: string
        }
        Update: {
          created_at?: string
          id?: string
          plan?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_plans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_events: {
        Row: {
          actor: string | null
          amount: number
          created_at: string
          id: string
          kind: string
          launch_price: boolean
          plan: string | null
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          amount?: number
          created_at?: string
          id?: string
          kind: string
          launch_price?: boolean
          plan?: string | null
          source?: string
          user_id: string
        }
        Update: {
          actor?: string | null
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          launch_price?: boolean
          plan?: string | null
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_events_plan_fkey"
            columns: ["plan"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      upgrade_prompts: {
        Row: {
          created_at: string
          id: string
          outcome: string
          plan: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          outcome?: string
          plan: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          outcome?: string
          plan?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "upgrade_prompts_plan_fkey"
            columns: ["plan"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upgrade_prompts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_audit: {
        Args: Record<PropertyKey, never>
        Returns: {
          action: string
          actor_email: string
          created_at: string
          details: Json
          id: string
        }[]
      }
      admin_campaign: {
        Args: {
          _action: string
          _hours?: number
          _name?: string
          _planned_at?: string
        }
        Returns: undefined
      }
      admin_catalog: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_manage_access: {
        Args: { _action: string; _plan?: string; _user_id: string }
        Returns: undefined
      }
      admin_moderate_lesson: {
        Args: { _action: string; _lecture_id: string }
        Returns: undefined
      }
      admin_network: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_save_settings: {
        Args: {
          _tester_seats: number
          _upgrade_cooldown_days: number
          _upgrade_tips_enabled: boolean
        }
        Returns: undefined
      }
      admin_shared_lessons: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_students: {
        Args: Record<PropertyKey, never>
        Returns: {
          agent_name: string
          chosen_plan: string
          department: string
          email: string
          id: string
          institution: string
          is_tester: boolean
          joined_at: string
          last_active: string
          lectures: number
          level: string
          onboarded: boolean
          onboarding_step: number
          paid_until: string
          plan: string
          preferred_name: string
          quizzes_taken: number
          tutor_messages: number
        }[]
      }
      admin_update_feature: {
        Args: { _key: string; _live: boolean; _min_plan: string }
        Returns: undefined
      }
      admin_update_plan: {
        Args: {
          _badge: string
          _id: string
          _launch_price: number
          _name: string
          _positioning: string
          _price: number
          _storage_gb: number
        }
        Returns: undefined
      }
      begin_payment: {
        Args: { _plan: string }
        Returns: {
          access_code: string | null
          amount: number
          authorization_url: string | null
          created_at: string
          currency: string
          days: number
          id: string
          launch: boolean
          paid_at: string | null
          paystack_id: string | null
          plan: string
          reference: string
          regular: number
          status: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      campaign_active: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_use_network: { Args: Record<PropertyKey, never>; Returns: boolean }
      complete_payment: {
        Args: { _paystack_id: string; _reference: string }
        Returns: boolean
      }
      flag_shared_lesson: {
        Args: { _lecture_id: string; _reason: string }
        Returns: undefined
      }
      has_feature: { Args: { _key: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      launch_info: { Args: Record<PropertyKey, never>; Returns: Json }
      log_admin: {
        Args: { _action: string; _details: Json }
        Returns: undefined
      }
      mother_agent_lesson: { Args: { _lecture_id: string }; Returns: Json }
      mother_agent_lessons: { Args: { _search?: string }; Returns: Json }
      mother_agent_network: { Args: Record<PropertyKey, never>; Returns: Json }
      my_access: { Args: Record<PropertyKey, never>; Returns: Json }
      my_plan: { Args: Record<PropertyKey, never>; Returns: string }
      price_quote: { Args: { _plan: string }; Returns: Json }
      pricing_info: { Args: Record<PropertyKey, never>; Returns: Json }
      require_admin: { Args: Record<PropertyKey, never>; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "user"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["admin", "user"],
    },
  },
} as const
