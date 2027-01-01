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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      course_enrollments: {
        Row: {
          course_id: string
          enrolled_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          enrolled_at?: string
          id?: string
          user_id: string
        }
        Update: {
          course_id?: string
          enrolled_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_lessons: {
        Row: {
          body: string
          course_id: string
          created_at: string
          id: string
          position: number
          resource_url: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          course_id: string
          created_at?: string
          id?: string
          position?: number
          resource_url?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          course_id?: string
          created_at?: string
          id?: string
          position?: number
          resource_url?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_shares: {
        Row: {
          course_id: string
          created_at: string
          created_by: string | null
          id: string
          revoked_at: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          revoked_at?: string | null
          token: string
        }
        Update: {
          course_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          revoked_at?: string | null
          token?: string
        }
        Relationships: []
      }
      courses: {
        Row: {
          audio_station: string | null
          audio_url: string | null
          banner_url: string | null
          body_html: string
          content_format: string
          created_at: string
          created_by: string | null
          currency: string
          description: string
          id: string
          is_active: boolean
          price: number
          title: string
          updated_at: string
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          audio_station?: string | null
          audio_url?: string | null
          banner_url?: string | null
          body_html?: string
          content_format?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          id?: string
          is_active?: boolean
          price?: number
          title: string
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          audio_station?: string | null
          audio_url?: string | null
          banner_url?: string | null
          body_html?: string
          content_format?: string
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string
          id?: string
          is_active?: boolean
          price?: number
          title?: string
          updated_at?: string
          video_url?: string | null
        }
        Relationships: []
      }
      event_occurrence_exceptions: {
        Row: {
          created_at: string
          created_by: string
          display_ends_at: string | null
          display_starts_at: string | null
          event_id: string
          exception_type: string
          occurrence_date: string
          reason: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          display_ends_at?: string | null
          display_starts_at?: string | null
          event_id: string
          exception_type?: string
          occurrence_date: string
          reason?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          display_ends_at?: string | null
          display_starts_at?: string | null
          event_id?: string
          exception_type?: string
          occurrence_date?: string
          reason?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_occurrence_exceptions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          created_at: string
          destination_url: string | null
          display_end_time: string | null
          display_start_time: string | null
          ends_at: string | null
          event_timezone: string
          icon: string
          id: string
          occurrence_ends_at: string | null
          occurrence_starts_at: string | null
          publication_status: string
          recurrence: string
          recurrence_days: number[]
          recurrence_interval: number
          recurrence_until: string | null
          schedule_text: string
          starts_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination_url?: string | null
          display_end_time?: string | null
          display_start_time?: string | null
          ends_at?: string | null
          event_timezone?: string
          icon?: string
          id?: string
          occurrence_ends_at?: string | null
          occurrence_starts_at?: string | null
          publication_status?: string
          recurrence?: string
          recurrence_days?: number[]
          recurrence_interval?: number
          recurrence_until?: string | null
          schedule_text?: string
          starts_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          destination_url?: string | null
          display_end_time?: string | null
          display_start_time?: string | null
          ends_at?: string | null
          event_timezone?: string
          icon?: string
          id?: string
          occurrence_ends_at?: string | null
          occurrence_starts_at?: string | null
          publication_status?: string
          recurrence?: string
          recurrence_days?: number[]
          recurrence_interval?: number
          recurrence_until?: string | null
          schedule_text?: string
          starts_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      finance_entries: {
        Row: {
          amount: number
          category: string
          created_at: string
          created_by: string | null
          created_by_name: string
          id: string
          kind: string
          note: string
          occurred_on: string
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          id?: string
          kind: string
          note?: string
          occurred_on?: string
          source?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          id?: string
          kind?: string
          note?: string
          occurred_on?: string
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      finance_savings_goal: {
        Row: {
          created_at: string
          id: boolean
          saved_amount: number
          target_amount: number
          target_date: string | null
          title: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: boolean
          saved_amount?: number
          target_amount: number
          target_date?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          id?: boolean
          saved_amount?: number
          target_amount?: number
          target_date?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      finance_summary_sends: {
        Row: {
          created_at: string
          failed_count: number
          id: string
          month: string
          recipient_count: number
          sent_by: string | null
          status: string
          subject: string
          trigger_source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          failed_count?: number
          id?: string
          month: string
          recipient_count?: number
          sent_by?: string | null
          status?: string
          subject: string
          trigger_source?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          failed_count?: number
          id?: string
          month?: string
          recipient_count?: number
          sent_by?: string | null
          status?: string
          subject?: string
          trigger_source?: string
          updated_at?: string
        }
        Relationships: []
      }
      hero_images: {
        Row: {
          caption: string
          created_at: string
          id: string
          image_url: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          created_at?: string
          id?: string
          image_url: string
          updated_at?: string
        }
        Update: {
          caption?: string
          created_at?: string
          id?: string
          image_url?: string
          updated_at?: string
        }
        Relationships: []
      }
      member_approvals: {
        Row: {
          created_at: string
          id: string
          notification_error: string | null
          notification_request_id: number | null
          notification_status: string | null
          notified_at: string | null
          registration_number: number
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["member_approval_state"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notification_error?: string | null
          notification_request_id?: number | null
          notification_status?: string | null
          notified_at?: string | null
          registration_number?: number
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["member_approval_state"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notification_error?: string | null
          notification_request_id?: number | null
          notification_status?: string | null
          notified_at?: string | null
          registration_number?: number
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["member_approval_state"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      member_inbox_reads: {
        Row: {
          last_read_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          last_read_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      member_inbox_ticket_reads: {
        Row: {
          last_read_at: string
          ticket_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_at?: string
          ticket_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          last_read_at?: string
          ticket_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_inbox_ticket_reads_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      member_notifications: {
        Row: {
          body: string
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          notification_type: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          notification_type: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          notification_type?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      member_profiles: {
        Row: {
          age: number | null
          approval_status: Database["public"]["Enums"]["member_approval_state"]
          country: string
          created_at: string
          email: string
          email_verified_at: string | null
          first_name: string
          gender: string
          last_name: string
          phone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          approval_status?: Database["public"]["Enums"]["member_approval_state"]
          country?: string
          created_at?: string
          email?: string
          email_verified_at?: string | null
          first_name?: string
          gender?: string
          last_name?: string
          phone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          age?: number | null
          approval_status?: Database["public"]["Enums"]["member_approval_state"]
          country?: string
          created_at?: string
          email?: string
          email_verified_at?: string | null
          first_name?: string
          gender?: string
          last_name?: string
          phone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      member_reminders: {
        Row: {
          category: string
          created_at: string
          created_by: string
          description: string
          id: string
          member_user_id: string | null
          notify_all_members: boolean
          recurrence: string
          recurrence_days: number[]
          recurrence_interval: number
          recurrence_until: string | null
          reminder_date: string
          reminder_time: string | null
          status: string
          timezone: string
          title: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          created_by: string
          description?: string
          id?: string
          member_user_id?: string | null
          notify_all_members?: boolean
          recurrence?: string
          recurrence_days?: number[]
          recurrence_interval?: number
          recurrence_until?: string | null
          reminder_date: string
          reminder_time?: string | null
          status?: string
          timezone?: string
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          member_user_id?: string | null
          notify_all_members?: boolean
          recurrence?: string
          recurrence_days?: number[]
          recurrence_interval?: number
          recurrence_until?: string | null
          reminder_date?: string
          reminder_time?: string | null
          status?: string
          timezone?: string
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_reminders_member_user_id_fkey"
            columns: ["member_user_id"]
            isOneToOne: false
            referencedRelation: "member_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      network_group_members: {
        Row: {
          group_id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "network_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "network_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      network_group_messages: {
        Row: {
          attachment_mime: string | null
          attachment_name: string | null
          attachment_path: string | null
          attachment_size: number | null
          body: string
          created_at: string
          group_id: string
          id: string
          reply_to_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_mime?: string | null
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          body: string
          created_at?: string
          group_id: string
          id?: string
          reply_to_id?: string | null
          user_id: string
        }
        Update: {
          attachment_mime?: string | null
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          reply_to_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "network_group_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "network_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      network_groups: {
        Row: {
          created_at: string
          created_by: string
          description: string
          id: string
          is_active: boolean
          is_private: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string
          id?: string
          is_active?: boolean
          is_private?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          is_active?: boolean
          is_private?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          cover_url: string
          created_at: string
          description: string
          destination_url: string
          id: string
          placement: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_url: string
          created_at?: string
          description: string
          destination_url: string
          id?: string
          placement?: string
          title: string
          updated_at?: string
        }
        Update: {
          cover_url?: string
          created_at?: string
          description?: string
          destination_url?: string
          id?: string
          placement?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      purchase_tickets: {
        Row: {
          amount: number
          course_id: string | null
          created_at: string
          currency: string
          id: string
          item_title: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          course_id?: string | null
          created_at?: string
          currency: string
          id?: string
          item_title: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          course_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          item_title?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_tickets_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_attempts: {
        Row: {
          id: string
          quiz_id: string
          score: number
          submitted_at: string
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          quiz_id: string
          score: number
          submitted_at?: string
          total: number
          user_id: string
        }
        Update: {
          id?: string
          quiz_id?: string
          score?: number
          submitted_at?: string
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
      quiz_questions: {
        Row: {
          choices: NonNullable<Json>
          correct_index: number
          created_at: string
          id: string
          position: number
          prompt: string
          quiz_id: string
        }
        ComputedFields: never
        Insert: {
          choices: NonNullable<Json>
          correct_index: number
          created_at?: string
          id?: string
          position?: number
          prompt: string
          quiz_id: string
        }
        Update: {
          choices?: NonNullable<Json>
          correct_index?: number
          created_at?: string
          id?: string
          position?: number
          prompt?: string
          quiz_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_quiz_id_fkey"
            columns: ["quiz_id"]
            isOneToOne: false
            referencedRelation: "quizzes"
            referencedColumns: ["id"]
          },
        ]
      }
      quizzes: {
        Row: {
          course_id: string
          created_at: string
          description: string
          id: string
          is_active: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          description?: string
          id?: string
          is_active?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quizzes_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_notification_deliveries: {
        Row: {
          delivered_at: string
          id: string
          notification_id: string | null
          occurrence_date: string
          recipient_user_id: string
          reminder_id: string
          warning_level: string
        }
        ComputedFields: never
        Insert: {
          delivered_at?: string
          id?: string
          notification_id?: string | null
          occurrence_date: string
          recipient_user_id: string
          reminder_id: string
          warning_level: string
        }
        Update: {
          delivered_at?: string
          id?: string
          notification_id?: string | null
          occurrence_date?: string
          recipient_user_id?: string
          reminder_id?: string
          warning_level?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_notification_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "member_notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_notification_deliveries_reminder_id_fkey"
            columns: ["reminder_id"]
            isOneToOne: false
            referencedRelation: "member_reminders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_notification_deliveries_reminder_id_fkey"
            columns: ["reminder_id"]
            isOneToOne: false
            referencedRelation: "public_member_reminders"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          attachment_mime: string | null
          attachment_name: string | null
          attachment_path: string | null
          attachment_size: number | null
          body: string
          created_at: string
          id: string
          reply_to_id: string | null
          sender_id: string
          sender_role: Database["public"]["Enums"]["support_sender_role"]
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_mime?: string | null
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          body: string
          created_at?: string
          id?: string
          reply_to_id?: string | null
          sender_id: string
          sender_role: Database["public"]["Enums"]["support_sender_role"]
          ticket_id: string
        }
        Update: {
          attachment_mime?: string | null
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          body?: string
          created_at?: string
          id?: string
          reply_to_id?: string | null
          sender_id?: string
          sender_role?: Database["public"]["Enums"]["support_sender_role"]
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          created_at: string
          id: string
          status: Database["public"]["Enums"]["support_ticket_state"]
          subject: string
          ticket_number: number
          ticket_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          status?: Database["public"]["Enums"]["support_ticket_state"]
          subject: string
          ticket_number?: number
          ticket_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          status?: Database["public"]["Enums"]["support_ticket_state"]
          subject?: string
          ticket_number?: number
          ticket_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      updates_ads: {
        Row: {
          created_at: string
          description: string
          destination_url: string
          ends_at: string
          id: string
          image_url: string
          starts_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          destination_url: string
          ends_at: string
          id?: string
          image_url: string
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          destination_url?: string
          ends_at?: string
          id?: string
          image_url?: string
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      public_member_reminders: {
        Row: {
          category: string | null
          description: string | null
          id: string | null
          recurrence: string | null
          recurrence_days: number[] | null
          recurrence_interval: number | null
          recurrence_until: string | null
          reminder_date: string | null
          reminder_time: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          description?: string | null
          id?: string | null
          recurrence?: string | null
          recurrence_days?: number[] | null
          recurrence_interval?: number | null
          recurrence_until?: string | null
          reminder_date?: string | null
          reminder_time?: string | null
          title?: string | null
        }
        Update: {
          category?: string | null
          description?: string | null
          id?: string | null
          recurrence?: string | null
          recurrence_days?: number[] | null
          recurrence_interval?: number | null
          recurrence_until?: string | null
          reminder_date?: string | null
          reminder_time?: string | null
          title?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      shared_course: {
        Args: {
          _token: string
        }
        Returns: Record<string, unknown> | null
      }
      admin_list_user_roles: {
        Args: Record<PropertyKey, never>
        Returns: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }[]
      }
      admin_reply_to_support_ticket: {
        Args: {
          p_message: string
          p_resolve?: boolean
          p_ticket_id: string
          p_attachment_path?: string | null
          p_attachment_name?: string | null
          p_attachment_mime?: string | null
          p_attachment_size?: number | null
          p_reply_to?: string | null
        }
        Returns: string
      }
      admin_save_quiz: {
        Args: {
          p_course_id: string
          p_description: string
          p_id: string
          p_is_active: boolean
          p_questions: Json
          p_title: string
        }
        Returns: string
      }
      admin_set_user_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user_id: string
        }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      claim_member_join_notification: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      create_member_support_ticket: {
        Args: {
          p_message: string
          p_subject: string
          p_attachment_path?: string | null
          p_attachment_name?: string | null
          p_attachment_mime?: string | null
          p_attachment_size?: number | null
        }
        Returns: string
      }
      get_public_events: {
        Args: Record<PropertyKey, never>
        Returns: {
          destination_url: string
          ends_at: string
          icon: string
          id: string
          schedule_text: string
          starts_at: string
          title: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      member_approval_email_result: {
        Args: { p_user_id: string }
        Returns: Json
      }
      member_has_approved_access: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      member_inbox_list: { Args: Record<PropertyKey, never>; Returns: Json }
      member_inbox_mark_read: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      member_inbox_mark_ticket_read: {
        Args: { p_ticket_id: string }
        Returns: string
      }
      member_quiz_questions: { Args: { p_quiz_id: string }; Returns: Json }
      process_member_reminder_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      release_member_join_notification: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reply_to_member_support_ticket: {
        Args: {
          p_message: string
          p_ticket_id: string
          p_attachment_path?: string | null
          p_attachment_name?: string | null
          p_attachment_mime?: string | null
          p_attachment_size?: number | null
          p_reply_to?: string | null
        }
        Returns: string
      }
      submit_member_quiz: {
        Args: { p_answers: Json; p_quiz_id: string }
        Returns: {
          attempt_id: string
          score: number
          total: number
        }[]
      }
      support_team_list_tickets: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      support_team_reply_to_ticket: {
        Args: {
          p_message: string
          p_resolve?: boolean
          p_ticket_id: string
          p_attachment_path?: string | null
          p_attachment_name?: string | null
          p_attachment_mime?: string | null
          p_attachment_size?: number | null
          p_reply_to?: string | null
        }
        Returns: string
      }
      team_create_member_ticket: {
        Args: {
          p_message: string
          p_subject: string
          p_ticket_type?: string
          p_user_id: string
        }
        Returns: Json
      }
      team_member_activity: {
        Args: { p_offset?: number; p_user_id: string }
        Returns: Json
      }
      team_member_directory: { Args: Record<PropertyKey, never>; Returns: Json }
      update_member_profile: {
        Args: {
          p_age: number
          p_country: string
          p_first_name: string
          p_gender: string
          p_last_name: string
          p_phone: string
        }
        Returns: {
          age: number | null
          approval_status: Database["public"]["Enums"]["member_approval_state"]
          country: string
          created_at: string
          email: string
          email_verified_at: string | null
          first_name: string
          gender: string
          last_name: string
          phone: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "member_profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role: "admin" | "user" | "staff" | "support"
      member_approval_state: "pending" | "approved" | "rejected"
      support_sender_role: "member" | "admin" | "staff" | "support"
      support_ticket_state: "open" | "awaiting_member" | "resolved"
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
      app_role: ["admin", "user", "staff", "support"],
      member_approval_state: ["pending", "approved", "rejected"],
      support_sender_role: ["member", "admin", "staff", "support"],
      support_ticket_state: ["open", "awaiting_member", "resolved"],
    },
  },
} as const
