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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      marketplace_listings: {
        Row: { id: string; user_id: string; title: string; description: string; price: number; currency: string; photos: string[]; status: string; listing_type: string; desired_exchange: string; linked_plant_id: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; user_id: string; title: string; description?: string; price: number; currency?: string; photos?: string[]; status?: string; listing_type?: string; desired_exchange?: string; linked_plant_id?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; user_id?: string; title?: string; description?: string; price?: number; currency?: string; photos?: string[]; status?: string; listing_type?: string; desired_exchange?: string; linked_plant_id?: string | null; created_at?: string; updated_at?: string }
        Relationships: [
          { foreignKeyName: "marketplace_listings_linked_plant_id_fkey"; columns: ["linked_plant_id"]; isOneToOne: false; referencedRelation: "plants"; referencedColumns: ["id"] }
        ]
      }
      plant_ownership_transfers: {
        Row: { id: string; plant_id: string; from_user_id: string; to_user_id: string; transfer_type: string; marketplace_order_id: string | null; exchange_deal_id: string | null; transferred_at: string }
        Insert: { id?: string; plant_id: string; from_user_id: string; to_user_id: string; transfer_type: string; marketplace_order_id?: string | null; exchange_deal_id?: string | null; transferred_at?: string }
        Update: { id?: string; plant_id?: string; from_user_id?: string; to_user_id?: string; transfer_type?: string; marketplace_order_id?: string | null; exchange_deal_id?: string | null; transferred_at?: string }
        Relationships: [
          { foreignKeyName: "plant_ownership_transfers_plant_id_fkey"; columns: ["plant_id"]; isOneToOne: false; referencedRelation: "plants"; referencedColumns: ["id"] },
          { foreignKeyName: "plant_ownership_transfers_from_user_id_fkey"; columns: ["from_user_id"]; isOneToOne: false; referencedRelation: "users"; referencedColumns: ["id"]; referencedRelation: "users"; referencedColumns: ["id"] },
          { foreignKeyName: "plant_ownership_transfers_to_user_id_fkey"; columns: ["to_user_id"]; isOneToOne: false; referencedRelation: "users"; referencedColumns: ["id"] },
          { foreignKeyName: "plant_ownership_transfers_marketplace_order_id_fkey"; columns: ["marketplace_order_id"]; isOneToOne: false; referencedRelation: "marketplace_orders"; referencedColumns: ["id"] },
          { foreignKeyName: "plant_ownership_transfers_exchange_deal_id_fkey"; columns: ["exchange_deal_id"]; isOneToOne: false; referencedRelation: "marketplace_exchange_deals"; referencedColumns: ["id"] }
        ]
      }
      ai_messages: {
        Row: {
          content: string
          created_at: string | null
          id: string
          plant_id: string | null
          role: string
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string | null
          id?: string
          plant_id?: string | null
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          id?: string
          plant_id?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_plant_id_fkey"
            columns: ["plant_id"]
            isOneToOne: false
            referencedRelation: "plants"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          chat_count: number | null
          created_at: string | null
          id: string
          period: string
          scan_count: number | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          chat_count?: number | null
          created_at?: string | null
          id?: string
          period: string
          scan_count?: number | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          chat_count?: number | null
          created_at?: string | null
          id?: string
          period?: string
          scan_count?: number | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      care_tasks: {
        Row: {
          completed: boolean | null
          created_at: string | null
          due_at: string
          id: string
          plant_id: string
          source: string | null
          task_type: string
          title: string
          user_id: string
        }
        Insert: {
          completed?: boolean | null
          created_at?: string | null
          due_at: string
          id?: string
          plant_id: string
          source?: string | null
          task_type: string
          title: string
          user_id: string
        }
        Update: {
          completed?: boolean | null
          created_at?: string | null
          due_at?: string
          id?: string
          plant_id?: string
          source?: string | null
          task_type?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "care_tasks_plant_id_fkey"
            columns: ["plant_id"]
            isOneToOne: false
            referencedRelation: "plants"
            referencedColumns: ["id"]
          },
        ]
      }
      founder_audit_log: {
        Row: {
          action: string
          created_at: string
          founder_id: string
          id: string
          new_value: string | null
          old_value: string | null
          target_user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          founder_id: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          founder_id?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      knowledge_sources: {
        Row: {
          attribution: string | null
          created_at: string
          id: string
          license: string | null
          source_name: string | null
          source_url: string | null
        }
        Insert: {
          attribution?: string | null
          created_at?: string
          id?: string
          license?: string | null
          source_name?: string | null
          source_url?: string | null
        }
        Update: {
          attribution?: string | null
          created_at?: string
          id?: string
          license?: string | null
          source_name?: string | null
          source_url?: string | null
        }
        Relationships: []
      }
      orchid_care: {
        Row: {
          created_at: string
          fertilizer: string | null
          flowering: string | null
          humidity: string | null
          id: string
          light: string | null
          repotting: string | null
          species_id: string | null
          substrate: string | null
          temperature: string | null
          watering: string | null
        }
        Insert: {
          created_at?: string
          fertilizer?: string | null
          flowering?: string | null
          humidity?: string | null
          id?: string
          light?: string | null
          repotting?: string | null
          species_id?: string | null
          substrate?: string | null
          temperature?: string | null
          watering?: string | null
        }
        Update: {
          created_at?: string
          fertilizer?: string | null
          flowering?: string | null
          humidity?: string | null
          id?: string
          light?: string | null
          repotting?: string | null
          species_id?: string | null
          substrate?: string | null
          temperature?: string | null
          watering?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orchid_care_species_id_fkey"
            columns: ["species_id"]
            isOneToOne: false
            referencedRelation: "orchid_species"
            referencedColumns: ["id"]
          },
        ]
      }
      orchid_problems: {
        Row: {
          created_at: string
          id: string
          possible_causes: string | null
          problem_name: string | null
          severity: string | null
          species_id: string | null
          symptoms: string | null
          treatment: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          possible_causes?: string | null
          problem_name?: string | null
          severity?: string | null
          species_id?: string | null
          symptoms?: string | null
          treatment?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          possible_causes?: string | null
          problem_name?: string | null
          severity?: string | null
          species_id?: string | null
          symptoms?: string | null
          treatment?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orchid_problems_species_id_fkey"
            columns: ["species_id"]
            isOneToOne: false
            referencedRelation: "orchid_species"
            referencedColumns: ["id"]
          },
        ]
      }
      orchid_species: {
        Row: {
          created_at: string
          description: string | null
          distribution: string | null
          family: string | null
          genus: string | null
          habitat: string | null
          id: string
          image_url: string | null
          scientific_name: string
          source: string | null
          source_license: string | null
          species_name: string | null
          synonyms: string[] | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          distribution?: string | null
          family?: string | null
          genus?: string | null
          habitat?: string | null
          id?: string
          image_url?: string | null
          scientific_name: string
          source?: string | null
          source_license?: string | null
          species_name?: string | null
          synonyms?: string[] | null
        }
        Update: {
          created_at?: string
          description?: string | null
          distribution?: string | null
          family?: string | null
          genus?: string | null
          habitat?: string | null
          id?: string
          image_url?: string | null
          scientific_name?: string
          source?: string | null
          source_license?: string | null
          species_name?: string | null
          synonyms?: string[] | null
        }
        Relationships: []
      }
      plant_events: {
        Row: {
          created_at: string | null
          description: string | null
          event_date: string | null
          event_type: string
          id: string
          metadata: Json | null
          plant_id: string
          share_with_next_owner: boolean
          title: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          event_date?: string | null
          event_type: string
          id?: string
          metadata?: Json | null
          plant_id: string
          share_with_next_owner?: boolean
          title?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          event_date?: string | null
          event_type?: string
          id?: string
          metadata?: Json | null
          plant_id?: string
          share_with_next_owner?: boolean
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plant_events_plant_id_fkey"
            columns: ["plant_id"]
            isOneToOne: false
            referencedRelation: "plants"
            referencedColumns: ["id"]
          },
        ]
      }
      plant_photos: {
        Row: {
          caption: string | null
          created_at: string | null
          id: string
          image_url: string
          plant_id: string
          taken_at: string | null
          user_id: string
        }
        Insert: {
          caption?: string | null
          created_at?: string | null
          id?: string
          image_url: string
          plant_id: string
          taken_at?: string | null
          user_id: string
        }
        Update: {
          caption?: string | null
          created_at?: string | null
          id?: string
          image_url?: string
          plant_id?: string
          taken_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plant_photos_plant_id_fkey"
            columns: ["plant_id"]
            isOneToOne: false
            referencedRelation: "plants"
            referencedColumns: ["id"]
          },
        ]
      }
      plant_scans: {
        Row: {
          analysis: Json | null
          created_at: string | null
          health_score: number | null
          id: string
          image_url: string
          plant_id: string
          recommendations: Json | null
          risk_level: string | null
          scan_type: string
          status: string | null
          user_id: string
        }
        Insert: {
          analysis?: Json | null
          created_at?: string | null
          health_score?: number | null
          id?: string
          image_url: string
          plant_id: string
          recommendations?: Json | null
          risk_level?: string | null
          scan_type: string
          status?: string | null
          user_id: string
        }
        Update: {
          analysis?: Json | null
          created_at?: string | null
          health_score?: number | null
          id?: string
          image_url?: string
          plant_id?: string
          recommendations?: Json | null
          risk_level?: string | null
          scan_type?: string
          status?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plant_scans_plant_id_fkey"
            columns: ["plant_id"]
            isOneToOne: false
            referencedRelation: "plants"
            referencedColumns: ["id"]
          },
        ]
      }
      plants: {
        Row: {
          acquired_at: string | null
          birth_date: string | null
          bloom_status: string | null
          cover_image_url: string | null
          created_at: string | null
          genus: string | null
          health_score: number | null
          health_status: string | null
          id: string
          is_public: boolean
          name: string
          notes: string | null
          species: string | null
          updated_at: string | null
          user_id: string
          variety: string | null
          visibility: string
        }
        Insert: {
          acquired_at?: string | null
          birth_date?: string | null
          bloom_status?: string | null
          cover_image_url?: string | null
          created_at?: string | null
          genus?: string | null
          health_score?: number | null
          health_status?: string | null
          id?: string
          is_public?: boolean
          name: string
          notes?: string | null
          species?: string | null
          updated_at?: string | null
          user_id: string
          variety?: string | null
          visibility?: string
        }
        Update: {
          acquired_at?: string | null
          birth_date?: string | null
          bloom_status?: string | null
          cover_image_url?: string | null
          created_at?: string | null
          genus?: string | null
          health_score?: number | null
          health_status?: string | null
          id?: string
          is_public?: boolean
          name?: string
          notes?: string | null
          species?: string | null
          updated_at?: string | null
          user_id?: string
          variety?: string | null
          visibility?: string
        }
        Relationships: []
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string | null
          user_id: string
        }
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          created_at: string
          conversation_id: string
          edited_at: string | null
          id: string
          sender_id: string
        }
        Insert: {
          body: string
          created_at?: string
          conversation_id: string
          edited_at?: string | null
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          conversation_id?: string
          edited_at?: string | null
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_comments: {
        Row: {
          body: string
          created_at: string | null
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string | null
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string | null
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string | null
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_photos: {
        Row: {
          created_at: string | null
          id: string
          image_url: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          image_url: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          image_url?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_photos_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_photos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          body: string
          created_at: string | null
          id: string
          user_id: string
          visibility: string
        }
        Insert: {
          body: string
          created_at?: string | null
          id?: string
          user_id: string
          visibility?: string
        }
        Update: {
          body?: string
          created_at?: string | null
          id?: string
          user_id?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          ai_limit_override: number | null
          avatar_url: string | null
          bio: string | null
          created_at: string | null
          id: string
          name: string | null
          nickname: string | null
          plan: string | null
          profile_visibility: string
          last_seen_at: string | null
          updated_at: string | null
          visibility: string
        }
        Insert: {
          ai_limit_override?: number | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          id: string
          name?: string | null
          nickname?: string | null
          plan?: string | null
          profile_visibility?: string
          last_seen_at?: string | null
          updated_at?: string | null
          visibility?: string
        }
        Update: {
          ai_limit_override?: number | null
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          id?: string
          name?: string | null
          nickname?: string | null
          plan?: string | null
          profile_visibility?: string
          last_seen_at?: string | null
          updated_at?: string | null
          visibility?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string | null
          expires_at: string | null
          id: string
          plan: string
          started_at: string | null
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          plan: string
          started_at?: string | null
          status: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          plan?: string
          started_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      watering_logs: {
        Row: {
          ai_recommended_interval_days: number | null
          created_at: string
          id: string
          interval_before_days: number | null
          notes: string | null
          plant_id: string
          user_id: string
          watered_at: string
        }
        Insert: {
          ai_recommended_interval_days?: number | null
          created_at?: string
          id?: string
          interval_before_days?: number | null
          notes?: string | null
          plant_id: string
          user_id: string
          watered_at?: string
        }
        Update: {
          ai_recommended_interval_days?: number | null
          created_at?: string
          id?: string
          interval_before_days?: number | null
          notes?: string | null
          plant_id?: string
          user_id?: string
          watered_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "watering_logs_plant_id_fkey"
            columns: ["plant_id"]
            isOneToOne: false
            referencedRelation: "plants"
            referencedColumns: ["id"]
          },
        ]
      }
      watering_schedules: {
        Row: {
          ai_recommendation: string | null
          created_at: string
          id: string
          interval_days: number | null
          last_watered_at: string | null
          max_interval_days: number | null
          min_interval_days: number | null
          next_watering_at: string | null
          notes: string | null
          plant_id: string
          reminder_enabled: boolean
          reminder_time: string | null
          source: string
          updated_at: string
          user_id: string
        }
        Insert: {
          ai_recommendation?: string | null
          created_at?: string
          id?: string
          interval_days?: number | null
          last_watered_at?: string | null
          max_interval_days?: number | null
          min_interval_days?: number | null
          next_watering_at?: string | null
          notes?: string | null
          plant_id: string
          reminder_enabled?: boolean
          reminder_time?: string | null
          source?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_recommendation?: string | null
          created_at?: string
          id?: string
          interval_days?: number | null
          last_watered_at?: string | null
          max_interval_days?: number | null
          min_interval_days?: number | null
          next_watering_at?: string | null
          notes?: string | null
          plant_id?: string
          reminder_enabled?: boolean
          reminder_time?: string | null
          source?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "watering_schedules_plant_id_fkey"
            columns: ["plant_id"]
            isOneToOne: true
            referencedRelation: "plants"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_public_site_stats: {
        Args: never
        Returns: { registered_users: number; online_users: number; new_users_30d: number }[]
      }
      ping_user_presence: { Args: never; Returns: undefined }
      admin_founder_status: {
        Args: never
        Returns: {
          is_founder: boolean
        }[]
      }
      admin_get_user_usage: { Args: { p_user_id: string }; Returns: Json }
      admin_list_users: {
        Args: { p_page?: number; p_per_page?: number; p_search?: string }
        Returns: Json
      }
      admin_set_user_limit: {
        Args: { p_limit: number; p_user_id: string }
        Returns: undefined
      }
      admin_set_user_plan: {
        Args: { p_plan: string; p_user_id: string }
        Returns: undefined
      }
      consume_ai_usage: {
        Args: { p_action: string; p_user_id: string }
        Returns: {
          ai_limit: number
          allowed: boolean
          chat_count: number
          plan: string
          remaining: number
          scan_count: number
        }[]
      }
      is_founder: { Args: never; Returns: boolean }
      list_my_conversations: {
        Args: never
        Returns: {
          conversation_id: string
          other_user_id: string
          other_name: string | null
          other_nickname: string | null
          other_avatar_url: string | null
          last_message: string | null
          last_message_at: string | null
        }[]
      }
      start_conversation: { Args: { p_other_user_id: string }; Returns: string }
      get_conversation_messages: {
        Args: { p_conversation_id: string }
        Returns: {
          id: string
          conversation_id: string
          sender_id: string
          sender_name: string | null
          sender_nickname: string | null
          sender_avatar_url: string | null
          body: string
          created_at: string
          edited_at: string | null
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
