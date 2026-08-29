export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          name: string | null;
          avatar_url: string | null;
          plan: string | null;
          ai_limit_override: number | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id: string;
          name?: string | null;
          avatar_url?: string | null;
          plan?: string | null;
          ai_limit_override?: number | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          name?: string | null;
          avatar_url?: string | null;
          plan?: string | null;
          ai_limit_override?: number | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      plants: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          species: string | null;
          variety: string | null;
          genus: string | null;
          acquired_at: string | null;
          birth_date: string | null;
          health_score: number | null;
          health_status: string | null;
          bloom_status: string | null;
          notes: string | null;
          cover_image_url: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          species?: string | null;
          variety?: string | null;
          genus?: string | null;
          acquired_at?: string | null;
          birth_date?: string | null;
          health_score?: number | null;
          health_status?: string | null;
          bloom_status?: string | null;
          notes?: string | null;
          cover_image_url?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          species?: string | null;
          variety?: string | null;
          genus?: string | null;
          acquired_at?: string | null;
          birth_date?: string | null;
          health_score?: number | null;
          health_status?: string | null;
          bloom_status?: string | null;
          notes?: string | null;
          cover_image_url?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      plant_photos: {
        Row: {
          id: string;
          plant_id: string;
          user_id: string;
          image_url: string;
          caption: string | null;
          taken_at: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          plant_id: string;
          user_id: string;
          image_url: string;
          caption?: string | null;
          taken_at?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          plant_id?: string;
          user_id?: string;
          image_url?: string;
          caption?: string | null;
          taken_at?: string | null;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "plant_photos_plant_id_fkey";
            columns: ["plant_id"];
            referencedRelation: "plants";
            referencedColumns: ["id"];
          }
        ];
      };
      plant_scans: {
        Row: {
          id: string;
          plant_id: string | null;
          user_id: string;
          image_url: string | null;
          scan_type: string;
          health_score: number | null;
          status: string | null;
          analysis: Json | null;
          recommendations: Json | null;
          risk_level: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          plant_id?: string | null;
          user_id: string;
          image_url?: string | null;
          scan_type: string;
          health_score?: number | null;
          status?: string | null;
          analysis?: Json | null;
          recommendations?: Json | null;
          risk_level?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          plant_id?: string | null;
          user_id?: string;
          image_url?: string | null;
          scan_type?: string;
          health_score?: number | null;
          status?: string | null;
          analysis?: Json | null;
          recommendations?: Json | null;
          risk_level?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };
      care_tasks: {
        Row: {
          id: string;
          plant_id: string | null;
          user_id: string;
          task_type: string;
          title: string;
          due_at: string;
          completed: boolean | null;
          source: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          plant_id?: string | null;
          user_id: string;
          task_type: string;
          title: string;
          due_at: string;
          completed?: boolean | null;
          source?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          plant_id?: string | null;
          user_id?: string;
          task_type?: string;
          title?: string;
          due_at?: string;
          completed?: boolean | null;
          source?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };
      plant_events: {
        Row: {
          id: string;
          plant_id: string;
          user_id: string;
          event_type: string;
          title: string | null;
          description: string | null;
          event_date: string | null;
          metadata: Json | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          plant_id: string;
          user_id: string;
          event_type: string;
          title?: string | null;
          description?: string | null;
          event_date?: string | null;
          metadata?: Json | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          plant_id?: string;
          user_id?: string;
          event_type?: string;
          title?: string | null;
          description?: string | null;
          event_date?: string | null;
          metadata?: Json | null;
          created_at?: string | null;
        };
        Relationships: [];
      };
      ai_messages: {
        Row: {
          id: string;
          user_id: string;
          plant_id: string | null;
          role: string;
          content: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          plant_id?: string | null;
          role: string;
          content: string;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          plant_id?: string | null;
          role?: string;
          content?: string;
          created_at?: string | null;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          id: string;
          user_id: string;
          plan: string;
          status: string;
          started_at: string | null;
          expires_at: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          plan: string;
          status: string;
          started_at?: string | null;
          expires_at?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          plan?: string;
          status?: string;
          started_at?: string | null;
          expires_at?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };
      ai_usage: {
        Row: {
          id: string;
          user_id: string;
          period: string;
          scan_count: number | null;
          chat_count: number | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          period: string;
          scan_count?: number | null;
          chat_count?: number | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          period?: string;
          scan_count?: number | null;
          chat_count?: number | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      watering_schedules: {
        Row: {
          id: string;
          user_id: string;
          plant_id: string;
          interval_days: number | null;
          min_interval_days: number | null;
          max_interval_days: number | null;
          reminder_enabled: boolean;
          reminder_time: string | null;
          next_watering_at: string | null;
          last_watered_at: string | null;
          source: 'ai' | 'user' | 'default' | 'adaptive';
          ai_recommendation: string | null;
          notes: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          plant_id: string;
          interval_days?: number | null;
          min_interval_days?: number | null;
          max_interval_days?: number | null;
          reminder_enabled?: boolean;
          reminder_time?: string | null;
          next_watering_at?: string | null;
          last_watered_at?: string | null;
          source?: 'ai' | 'user' | 'default' | 'adaptive';
          ai_recommendation?: string | null;
          notes?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          plant_id?: string;
          interval_days?: number | null;
          min_interval_days?: number | null;
          max_interval_days?: number | null;
          reminder_enabled?: boolean;
          reminder_time?: string | null;
          next_watering_at?: string | null;
          last_watered_at?: string | null;
          source?: 'ai' | 'user' | 'default' | 'adaptive';
          ai_recommendation?: string | null;
          notes?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "watering_schedules_plant_id_fkey";
            columns: ["plant_id"];
            referencedRelation: "plants";
            referencedColumns: ["id"];
          }
        ];
      };
      watering_logs: {
        Row: {
          id: string;
          user_id: string;
          plant_id: string;
          watered_at: string;
          interval_before_days: number | null;
          ai_recommended_interval_days: number | null;
          notes: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          plant_id: string;
          watered_at?: string;
          interval_before_days?: number | null;
          ai_recommended_interval_days?: number | null;
          notes?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          plant_id?: string;
          watered_at?: string;
          interval_before_days?: number | null;
          ai_recommended_interval_days?: number | null;
          notes?: string | null;
          created_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "watering_logs_plant_id_fkey";
            columns: ["plant_id"];
            referencedRelation: "plants";
            referencedColumns: ["id"];
          }
        ];
      };
    };
    Views: {};
    Functions: {
      consume_ai_usage: {
        Args: { p_action: string; p_user_id: string };
        Returns: {
          allowed: boolean;
          chat_count: number;
          plan: string;
          remaining: number | null;
          scan_count: number;
          ai_limit: number;
        }[];
      };
      is_founder: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      admin_founder_status: {
        Args: Record<PropertyKey, never>;
        Returns: {
          is_founder: boolean;
        }[];
      };
      admin_list_users: {
        Args: { p_page?: number; p_per_page?: number; p_search?: string };
        Returns: Json;
      };
      admin_get_user_usage: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      admin_set_user_plan: {
        Args: { p_user_id: string; p_plan: string };
        Returns: undefined;
      };
      admin_set_user_limit: {
        Args: { p_user_id: string; p_limit: number };
        Returns: undefined;
      };
    };
    Enums: {};
    CompositeTypes: {};
  };
}