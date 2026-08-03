export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type SyncRunStatus = "running" | "completed" | "completed_with_errors" | "failed";

export type SyncItemOutcome = "pending" | "processing" | "succeeded" | "failed" | "skipped";

export interface Database {
  public: {
    Tables: {
      catalog_items: {
        Row: {
          category_markup_locked: boolean;
          created_at: string;
          id: string;
          loyverse_item_id: string;
          loyverse_metadata: Json;
          loyverse_variant_id: string;
          markup_percent: number | null;
          product_name: string;
          updated_at: string;
          usd_cost: string | null;
          usd_price: string | null;
          variant_name: string | null;
        };
        Insert: {
          category_markup_locked?: boolean;
          created_at?: string;
          id?: string;
          loyverse_item_id: string;
          loyverse_metadata: Json;
          loyverse_variant_id: string;
          markup_percent?: number | null;
          product_name: string;
          updated_at?: string;
          usd_cost?: string | null;
          usd_price?: string | null;
          variant_name?: string | null;
        };
        Update: {
          category_markup_locked?: boolean;
          created_at?: string;
          id?: string;
          loyverse_item_id?: string;
          loyverse_metadata?: Json;
          loyverse_variant_id?: string;
          markup_percent?: number | null;
          product_name?: string;
          updated_at?: string;
          usd_cost?: string | null;
          usd_price?: string | null;
          variant_name?: string | null;
        };
        Relationships: [];
      };
      exchange_rates: {
        Row: {
          created_at: string;
          id: string;
          notes: string | null;
          rate_date: string;
          source: string;
          updated_at: string;
          usd_to_ves: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          notes?: string | null;
          rate_date: string;
          source?: string;
          updated_at?: string;
          usd_to_ves: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          notes?: string | null;
          rate_date?: string;
          source?: string;
          updated_at?: string;
          usd_to_ves?: string;
        };
        Relationships: [];
      };
      sync_run_items: {
        Row: {
          catalog_item_id: string;
          completed_at: string | null;
          created_at: string;
          error_code: string | null;
          error_message: string | null;
          id: string;
          loyverse_item_id: string;
          loyverse_variant_id: string;
          outcome: SyncItemOutcome;
          product_name: string;
          request_context: Json;
          request_fingerprint: string | null;
          started_at: string | null;
          sync_run_id: string;
          updated_at: string;
          usd_cost: string | null;
          usd_price: string | null;
          variant_name: string | null;
          ves_cost: string | null;
          ves_price: string | null;
        };
        Insert: {
          catalog_item_id: string;
          completed_at?: string | null;
          created_at?: string;
          error_code?: string | null;
          error_message?: string | null;
          id?: string;
          loyverse_item_id: string;
          loyverse_variant_id: string;
          outcome?: SyncItemOutcome;
          product_name: string;
          request_context?: Json;
          request_fingerprint?: string | null;
          started_at?: string | null;
          sync_run_id: string;
          updated_at?: string;
          usd_cost?: string | null;
          usd_price?: string | null;
          variant_name?: string | null;
          ves_cost?: string | null;
          ves_price?: string | null;
        };
        Update: {
          catalog_item_id?: string;
          completed_at?: string | null;
          created_at?: string;
          error_code?: string | null;
          error_message?: string | null;
          id?: string;
          loyverse_item_id?: string;
          loyverse_variant_id?: string;
          outcome?: SyncItemOutcome;
          product_name?: string;
          request_context?: Json;
          request_fingerprint?: string | null;
          started_at?: string | null;
          sync_run_id?: string;
          updated_at?: string;
          usd_cost?: string | null;
          usd_price?: string | null;
          variant_name?: string | null;
          ves_cost?: string | null;
          ves_price?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "sync_run_items_catalog_item_id_fkey";
            columns: ["catalog_item_id"];
            isOneToOne: false;
            referencedRelation: "catalog_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sync_run_items_sync_run_id_fkey";
            columns: ["sync_run_id"];
            isOneToOne: false;
            referencedRelation: "sync_runs";
            referencedColumns: ["id"];
          },
        ];
      };
      sync_runs: {
        Row: {
          completed_at: string | null;
          created_at: string;
          error_summary: string | null;
          failed_items: number;
          id: string;
          idempotency_key: string;
          last_request_at: string | null;
          rate_date: string;
          rate_snapshot: string;
          ready_items: number;
          request_context: Json;
          skipped_items: number;
          step_lock_id: string | null;
          step_locked_at: string | null;
          started_at: string;
          status: SyncRunStatus;
          succeeded_items: number;
          total_items: number;
          updated_at: string;
        };
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          error_summary?: string | null;
          failed_items?: number;
          id?: string;
          idempotency_key: string;
          last_request_at?: string | null;
          rate_date: string;
          rate_snapshot: string;
          ready_items?: number;
          request_context?: Json;
          skipped_items?: number;
          step_lock_id?: string | null;
          step_locked_at?: string | null;
          started_at?: string;
          status?: SyncRunStatus;
          succeeded_items?: number;
          total_items?: number;
          updated_at?: string;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          error_summary?: string | null;
          failed_items?: number;
          id?: string;
          idempotency_key?: string;
          last_request_at?: string | null;
          rate_date?: string;
          rate_snapshot?: string;
          ready_items?: number;
          request_context?: Json;
          skipped_items?: number;
          step_lock_id?: string | null;
          step_locked_at?: string | null;
          started_at?: string;
          status?: SyncRunStatus;
          succeeded_items?: number;
          total_items?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      apply_category_markup: {
        Args: {
          p_category: string;
          p_markup_percent: number;
        };
        Returns: Json;
      };
    };
    Enums: {
      sync_item_outcome: SyncItemOutcome;
      sync_run_status: SyncRunStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}
