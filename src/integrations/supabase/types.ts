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
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id: string;
          name?: string | null;
          avatar_url?: string | null;
          plan?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          name?: string | null;
          avatar_url?: string | null;
          plan?: string | null;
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
    };
    Views: {};
    Functions: {};
    Enums: {};
    CompositeTypes: {};
  };
}