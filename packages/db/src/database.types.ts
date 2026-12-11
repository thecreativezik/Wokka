export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      agencies: {
        Row: {
          created_at: string;
          founding_jobs_remaining: number;
          id: string;
          name: string;
          phone: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          founding_jobs_remaining?: number;
          id?: string;
          name: string;
          phone?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          founding_jobs_remaining?: number;
          id?: string;
          name?: string;
          phone?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      agency_members: {
        Row: {
          agency_id: string;
          created_at: string;
          role: Database["public"]["Enums"]["agency_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          agency_id: string;
          created_at?: string;
          role?: Database["public"]["Enums"]["agency_role"];
          user_id: string;
        };
        Update: {
          agency_id?: string;
          created_at?: string;
          role?: Database["public"]["Enums"]["agency_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agency_members_agency_id_fkey";
            columns: ["agency_id"];
            isOneToOne: false;
            referencedRelation: "agencies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "agency_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_role: Database["public"]["Enums"]["staff_role"] | null;
          actor_user_id: string | null;
          at: string;
          changes: NonNullable<Json>;
          entity_id: string | null;
          entity_type: string;
          id: number;
          reason_code: string | null;
          reason_note: string | null;
          request_id: string | null;
          simulated: boolean;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_role?: Database["public"]["Enums"]["staff_role"] | null;
          actor_user_id?: string | null;
          at?: string;
          changes?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type: string;
          id?: never;
          reason_code?: string | null;
          reason_note?: string | null;
          request_id?: string | null;
          simulated?: boolean;
        };
        Update: {
          action?: string;
          actor_role?: Database["public"]["Enums"]["staff_role"] | null;
          actor_user_id?: string | null;
          at?: string;
          changes?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: string;
          id?: never;
          reason_code?: string | null;
          reason_note?: string | null;
          request_id?: string | null;
          simulated?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      business_members: {
        Row: {
          business_id: string;
          created_at: string;
          invited_by: string | null;
          role: Database["public"]["Enums"]["business_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          invited_by?: string | null;
          role?: Database["public"]["Enums"]["business_role"];
          user_id: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          invited_by?: string | null;
          role?: Database["public"]["Enums"]["business_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "business_members_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_members_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      businesses: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          is_demo: boolean;
          name: string;
          phone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_demo?: boolean;
          name: string;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_demo?: boolean;
          name?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "businesses_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      channel_identities: {
        Row: {
          channel: Database["public"]["Enums"]["channel_kind"];
          created_at: string;
          display_name: string | null;
          external_id: string;
          id: string;
          opted_in_at: string | null;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          channel: Database["public"]["Enums"]["channel_kind"];
          created_at?: string;
          display_name?: string | null;
          external_id: string;
          id?: string;
          opted_in_at?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          channel?: Database["public"]["Enums"]["channel_kind"];
          created_at?: string;
          display_name?: string | null;
          external_id?: string;
          id?: string;
          opted_in_at?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "channel_identities_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      commission_rules: {
        Row: {
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["commission_kind"];
          rate_bps: number;
          valid_from: string;
          valid_to: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["commission_kind"];
          rate_bps: number;
          valid_from?: string;
          valid_to?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["commission_kind"];
          rate_bps?: number;
          valid_from?: string;
          valid_to?: string | null;
        };
        Relationships: [];
      };
      incidents: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          job_id: string;
          kind: Database["public"]["Enums"]["incident_kind"];
          outcome: string | null;
          reported_by: string | null;
          reporter_kind: Database["public"]["Enums"]["actor_kind"];
          resolved_at: string | null;
          status: Database["public"]["Enums"]["incident_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description: string;
          id?: string;
          job_id: string;
          kind: Database["public"]["Enums"]["incident_kind"];
          outcome?: string | null;
          reported_by?: string | null;
          reporter_kind: Database["public"]["Enums"]["actor_kind"];
          resolved_at?: string | null;
          status?: Database["public"]["Enums"]["incident_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          job_id?: string;
          kind?: Database["public"]["Enums"]["incident_kind"];
          outcome?: string | null;
          reported_by?: string | null;
          reporter_kind?: Database["public"]["Enums"]["actor_kind"];
          resolved_at?: string | null;
          status?: Database["public"]["Enums"]["incident_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "incidents_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "incidents_reported_by_fkey";
            columns: ["reported_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      job_checkins: {
        Row: {
          at: string;
          id: string;
          job_id: string;
          kind: string;
          latitude: number | null;
          longitude: number | null;
          selfie_path: string | null;
          tasker_id: string;
        };
        ComputedFields: never;
        Insert: {
          at?: string;
          id?: string;
          job_id: string;
          kind: string;
          latitude?: number | null;
          longitude?: number | null;
          selfie_path?: string | null;
          tasker_id: string;
        };
        Update: {
          at?: string;
          id?: string;
          job_id?: string;
          kind?: string;
          latitude?: number | null;
          longitude?: number | null;
          selfie_path?: string | null;
          tasker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "job_checkins_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_checkins_tasker_id_fkey";
            columns: ["tasker_id"];
            isOneToOne: false;
            referencedRelation: "taskers";
            referencedColumns: ["id"];
          },
        ];
      };
      job_events: {
        Row: {
          actor_kind: Database["public"]["Enums"]["actor_kind"];
          actor_user_id: string | null;
          created_at: string;
          data: NonNullable<Json>;
          from_status: Database["public"]["Enums"]["job_status"] | null;
          id: number;
          job_id: string;
          reason: string | null;
          to_status: Database["public"]["Enums"]["job_status"];
        };
        ComputedFields: never;
        Insert: {
          actor_kind: Database["public"]["Enums"]["actor_kind"];
          actor_user_id?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          from_status?: Database["public"]["Enums"]["job_status"] | null;
          id?: never;
          job_id: string;
          reason?: string | null;
          to_status: Database["public"]["Enums"]["job_status"];
        };
        Update: {
          actor_kind?: Database["public"]["Enums"]["actor_kind"];
          actor_user_id?: string | null;
          created_at?: string;
          data?: NonNullable<Json>;
          from_status?: Database["public"]["Enums"]["job_status"] | null;
          id?: never;
          job_id?: string;
          reason?: string | null;
          to_status?: Database["public"]["Enums"]["job_status"];
        };
        Relationships: [
          {
            foreignKeyName: "job_events_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_events_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      job_line_items: {
        Row: {
          description: string;
          id: string;
          job_id: string;
          quantity: number;
          rate_item_id: string | null;
          sort_order: number;
          total_pesewas: number;
          unit: Database["public"]["Enums"]["pricing_unit"];
          unit_price_pesewas: number;
        };
        ComputedFields: never;
        Insert: {
          description: string;
          id?: string;
          job_id: string;
          quantity: number;
          rate_item_id?: string | null;
          sort_order?: number;
          total_pesewas: number;
          unit: Database["public"]["Enums"]["pricing_unit"];
          unit_price_pesewas: number;
        };
        Update: {
          description?: string;
          id?: string;
          job_id?: string;
          quantity?: number;
          rate_item_id?: string | null;
          sort_order?: number;
          total_pesewas?: number;
          unit?: Database["public"]["Enums"]["pricing_unit"];
          unit_price_pesewas?: number;
        };
        Relationships: [
          {
            foreignKeyName: "job_line_items_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_line_items_rate_item_id_fkey";
            columns: ["rate_item_id"];
            isOneToOne: false;
            referencedRelation: "rate_items";
            referencedColumns: ["id"];
          },
        ];
      };
      job_notes: {
        Row: {
          author_user_id: string;
          body: string;
          created_at: string;
          id: string;
          job_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_user_id: string;
          body: string;
          created_at?: string;
          id?: string;
          job_id: string;
        };
        Update: {
          author_user_id?: string;
          body?: string;
          created_at?: string;
          id?: string;
          job_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "job_notes_author_user_id_fkey";
            columns: ["author_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_notes_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      job_photos: {
        Row: {
          id: string;
          job_id: string;
          kind: Database["public"]["Enums"]["photo_kind"];
          storage_path: string | null;
          taken_at: string;
          uploaded_by: string | null;
          url: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          job_id: string;
          kind: Database["public"]["Enums"]["photo_kind"];
          storage_path?: string | null;
          taken_at?: string;
          uploaded_by?: string | null;
          url?: string | null;
        };
        Update: {
          id?: string;
          job_id?: string;
          kind?: Database["public"]["Enums"]["photo_kind"];
          storage_path?: string | null;
          taken_at?: string;
          uploaded_by?: string | null;
          url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "job_photos_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "job_photos_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      jobs: {
        Row: {
          assigned_tasker_id: string | null;
          business_id: string | null;
          cancel_reason: string | null;
          category_id: string;
          commission_pesewas: number | null;
          commission_rule_id: string | null;
          created_at: string;
          created_by: string | null;
          customer_notes: string | null;
          customer_user_id: string;
          id: string;
          is_demo: boolean;
          price_pesewas: number | null;
          quote_expires_at: string | null;
          rate_card_id: string | null;
          ref: string;
          scheduled_end: string | null;
          scheduled_start: string;
          site_id: string;
          source: Database["public"]["Enums"]["channel_kind"];
          status: Database["public"]["Enums"]["job_status"];
          tasker_payout_pesewas: number | null;
          updated_at: string;
          zone_id: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_tasker_id?: string | null;
          business_id?: string | null;
          cancel_reason?: string | null;
          category_id: string;
          commission_pesewas?: number | null;
          commission_rule_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_notes?: string | null;
          customer_user_id: string;
          id?: string;
          is_demo?: boolean;
          price_pesewas?: number | null;
          quote_expires_at?: string | null;
          rate_card_id?: string | null;
          ref?: string;
          scheduled_end?: string | null;
          scheduled_start: string;
          site_id: string;
          source: Database["public"]["Enums"]["channel_kind"];
          status?: Database["public"]["Enums"]["job_status"];
          tasker_payout_pesewas?: number | null;
          updated_at?: string;
          zone_id: string;
        };
        Update: {
          assigned_tasker_id?: string | null;
          business_id?: string | null;
          cancel_reason?: string | null;
          category_id?: string;
          commission_pesewas?: number | null;
          commission_rule_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_notes?: string | null;
          customer_user_id?: string;
          id?: string;
          is_demo?: boolean;
          price_pesewas?: number | null;
          quote_expires_at?: string | null;
          rate_card_id?: string | null;
          ref?: string;
          scheduled_end?: string | null;
          scheduled_start?: string;
          site_id?: string;
          source?: Database["public"]["Enums"]["channel_kind"];
          status?: Database["public"]["Enums"]["job_status"];
          tasker_payout_pesewas?: number | null;
          updated_at?: string;
          zone_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "jobs_assigned_tasker_id_fkey";
            columns: ["assigned_tasker_id"];
            isOneToOne: false;
            referencedRelation: "taskers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "service_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_commission_rule_id_fkey";
            columns: ["commission_rule_id"];
            isOneToOne: false;
            referencedRelation: "commission_rules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_customer_user_id_fkey";
            columns: ["customer_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_rate_card_id_fkey";
            columns: ["rate_card_id"];
            isOneToOne: false;
            referencedRelation: "rate_cards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "jobs_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "zones";
            referencedColumns: ["id"];
          },
        ];
      };
      ledger_accounts: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["ledger_account_kind"];
          name: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["ledger_account_kind"];
          name: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["ledger_account_kind"];
          name?: string;
        };
        Relationships: [];
      };
      ledger_entries: {
        Row: {
          account_id: string;
          amount_pesewas: number;
          created_at: string;
          id: number;
          party_agency_id: string | null;
          party_business_id: string | null;
          party_tasker_id: string | null;
          party_user_id: string | null;
          transaction_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          amount_pesewas: number;
          created_at?: string;
          id?: never;
          party_agency_id?: string | null;
          party_business_id?: string | null;
          party_tasker_id?: string | null;
          party_user_id?: string | null;
          transaction_id: string;
        };
        Update: {
          account_id?: string;
          amount_pesewas?: number;
          created_at?: string;
          id?: never;
          party_agency_id?: string | null;
          party_business_id?: string | null;
          party_tasker_id?: string | null;
          party_user_id?: string | null;
          transaction_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ledger_entries_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "ledger_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_entries_party_agency_id_fkey";
            columns: ["party_agency_id"];
            isOneToOne: false;
            referencedRelation: "agencies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_entries_party_business_id_fkey";
            columns: ["party_business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_entries_party_tasker_id_fkey";
            columns: ["party_tasker_id"];
            isOneToOne: false;
            referencedRelation: "taskers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_entries_party_user_id_fkey";
            columns: ["party_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_entries_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "ledger_transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      ledger_transactions: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          job_id: string | null;
          occurred_at: string;
          payment_id: string | null;
          payout_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description: string;
          id?: string;
          job_id?: string | null;
          occurred_at?: string;
          payment_id?: string | null;
          payout_id?: string | null;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          job_id?: string | null;
          occurred_at?: string;
          payment_id?: string | null;
          payout_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ledger_transactions_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_transactions_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ledger_transactions_payout_id_fkey";
            columns: ["payout_id"];
            isOneToOne: false;
            referencedRelation: "payouts";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount_pesewas: number;
          business_id: string | null;
          created_at: string;
          display_text: string | null;
          failure_reason: string | null;
          fee_pesewas: number | null;
          id: string;
          job_id: string | null;
          method: string | null;
          needs_review: boolean;
          next_action: string | null;
          paid_at: string | null;
          payer_user_id: string | null;
          provider: string;
          provider_reference: string;
          raw: Json | null;
          review_reason: string | null;
          status: Database["public"]["Enums"]["payment_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount_pesewas: number;
          business_id?: string | null;
          created_at?: string;
          display_text?: string | null;
          failure_reason?: string | null;
          fee_pesewas?: number | null;
          id?: string;
          job_id?: string | null;
          method?: string | null;
          needs_review?: boolean;
          next_action?: string | null;
          paid_at?: string | null;
          payer_user_id?: string | null;
          provider?: string;
          provider_reference: string;
          raw?: Json | null;
          review_reason?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
          updated_at?: string;
        };
        Update: {
          amount_pesewas?: number;
          business_id?: string | null;
          created_at?: string;
          display_text?: string | null;
          failure_reason?: string | null;
          fee_pesewas?: number | null;
          id?: string;
          job_id?: string | null;
          method?: string | null;
          needs_review?: boolean;
          next_action?: string | null;
          paid_at?: string | null;
          payer_user_id?: string | null;
          provider?: string;
          provider_reference?: string;
          raw?: Json | null;
          review_reason?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_payer_user_id_fkey";
            columns: ["payer_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      payouts: {
        Row: {
          agency_id: string | null;
          amount_pesewas: number;
          created_at: string;
          failure_reason: string | null;
          fee_pesewas: number | null;
          id: string;
          job_id: string | null;
          kind: Database["public"]["Enums"]["payout_kind"];
          paid_at: string | null;
          provider: string;
          provider_reference: string | null;
          recipient_msisdn: string | null;
          recipient_name: string | null;
          status: Database["public"]["Enums"]["payout_status"];
          tasker_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          agency_id?: string | null;
          amount_pesewas: number;
          created_at?: string;
          failure_reason?: string | null;
          fee_pesewas?: number | null;
          id?: string;
          job_id?: string | null;
          kind: Database["public"]["Enums"]["payout_kind"];
          paid_at?: string | null;
          provider?: string;
          provider_reference?: string | null;
          recipient_msisdn?: string | null;
          recipient_name?: string | null;
          status?: Database["public"]["Enums"]["payout_status"];
          tasker_id?: string | null;
          updated_at?: string;
        };
        Update: {
          agency_id?: string | null;
          amount_pesewas?: number;
          created_at?: string;
          failure_reason?: string | null;
          fee_pesewas?: number | null;
          id?: string;
          job_id?: string | null;
          kind?: Database["public"]["Enums"]["payout_kind"];
          paid_at?: string | null;
          provider?: string;
          provider_reference?: string | null;
          recipient_msisdn?: string | null;
          recipient_name?: string | null;
          status?: Database["public"]["Enums"]["payout_status"];
          tasker_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payouts_agency_id_fkey";
            columns: ["agency_id"];
            isOneToOne: false;
            referencedRelation: "agencies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payouts_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payouts_tasker_id_fkey";
            columns: ["tasker_id"];
            isOneToOne: false;
            referencedRelation: "taskers";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string | null;
          id: string;
          is_ops: boolean;
          phone: string | null;
          photo_url: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name?: string | null;
          id: string;
          is_ops?: boolean;
          phone?: string | null;
          photo_url?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string | null;
          id?: string;
          is_ops?: boolean;
          phone?: string | null;
          photo_url?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      rate_cards: {
        Row: {
          activated_at: string | null;
          created_at: string;
          id: string;
          name: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          activated_at?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          activated_at?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      rate_items: {
        Row: {
          category_id: string;
          code: string;
          created_at: string;
          description: string | null;
          id: string;
          is_addon: boolean;
          max_quantity: number | null;
          min_quantity: number;
          name: string;
          quantity_step: number;
          rate_card_id: string;
          sort_order: number;
          unit: Database["public"]["Enums"]["pricing_unit"];
          unit_price_pesewas: number;
          updated_at: string;
          zone_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          code: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_addon?: boolean;
          max_quantity?: number | null;
          min_quantity?: number;
          name: string;
          quantity_step?: number;
          rate_card_id: string;
          sort_order?: number;
          unit: Database["public"]["Enums"]["pricing_unit"];
          unit_price_pesewas: number;
          updated_at?: string;
          zone_id?: string | null;
        };
        Update: {
          category_id?: string;
          code?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_addon?: boolean;
          max_quantity?: number | null;
          min_quantity?: number;
          name?: string;
          quantity_step?: number;
          rate_card_id?: string;
          sort_order?: number;
          unit?: Database["public"]["Enums"]["pricing_unit"];
          unit_price_pesewas?: number;
          updated_at?: string;
          zone_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "rate_items_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "service_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rate_items_rate_card_id_fkey";
            columns: ["rate_card_id"];
            isOneToOne: false;
            referencedRelation: "rate_cards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rate_items_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "zones";
            referencedColumns: ["id"];
          },
        ];
      };
      ratings: {
        Row: {
          comment: string | null;
          created_at: string;
          direction: Database["public"]["Enums"]["rating_direction"];
          id: string;
          job_id: string;
          rater_user_id: string | null;
          score: number;
        };
        ComputedFields: never;
        Insert: {
          comment?: string | null;
          created_at?: string;
          direction: Database["public"]["Enums"]["rating_direction"];
          id?: string;
          job_id: string;
          rater_user_id?: string | null;
          score: number;
        };
        Update: {
          comment?: string | null;
          created_at?: string;
          direction?: Database["public"]["Enums"]["rating_direction"];
          id?: string;
          job_id?: string;
          rater_user_id?: string | null;
          score?: number;
        };
        Relationships: [
          {
            foreignKeyName: "ratings_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ratings_rater_user_id_fkey";
            columns: ["rater_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      refunds: {
        Row: {
          amount_pesewas: number;
          created_at: string;
          created_by: string;
          from_commission_pesewas: number;
          from_tasker_pesewas: number;
          id: string;
          idempotency_key: string | null;
          job_id: string;
          payment_id: string;
          reason_code: string;
          reason_note: string | null;
          simulated: boolean;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          amount_pesewas: number;
          created_at?: string;
          created_by: string;
          from_commission_pesewas?: number;
          from_tasker_pesewas?: number;
          id?: string;
          idempotency_key?: string | null;
          job_id: string;
          payment_id: string;
          reason_code: string;
          reason_note?: string | null;
          simulated?: boolean;
          status?: string;
        };
        Update: {
          amount_pesewas?: number;
          created_at?: string;
          created_by?: string;
          from_commission_pesewas?: number;
          from_tasker_pesewas?: number;
          id?: string;
          idempotency_key?: string | null;
          job_id?: string;
          payment_id?: string;
          reason_code?: string;
          reason_note?: string | null;
          simulated?: boolean;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "refunds_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "refunds_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "refunds_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
        ];
      };
      service_categories: {
        Row: {
          code: string;
          created_at: string;
          description: string | null;
          enabled: boolean;
          id: string;
          name: string;
          pricing_model: Database["public"]["Enums"]["pricing_model"];
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          description?: string | null;
          enabled?: boolean;
          id?: string;
          name: string;
          pricing_model?: Database["public"]["Enums"]["pricing_model"];
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string | null;
          enabled?: boolean;
          id?: string;
          name?: string;
          pricing_model?: Database["public"]["Enums"]["pricing_model"];
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      settings: {
        Row: {
          description: string | null;
          key: string;
          kind: string;
          label: string;
          placeholder: boolean;
          unit: string | null;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          key: string;
          kind: string;
          label: string;
          placeholder?: boolean;
          unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
          version?: number;
        };
        Update: {
          description?: string | null;
          key?: string;
          kind?: string;
          label?: string;
          placeholder?: boolean;
          unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      settings_versions: {
        Row: {
          audit_id: number | null;
          changed_at: string;
          changed_by: string | null;
          id: number;
          key: string;
          value: NonNullable<Json>;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          audit_id?: number | null;
          changed_at?: string;
          changed_by?: string | null;
          id?: never;
          key: string;
          value: NonNullable<Json>;
          version: number;
        };
        Update: {
          audit_id?: number | null;
          changed_at?: string;
          changed_by?: string | null;
          id?: never;
          key?: string;
          value?: NonNullable<Json>;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "settings_versions_audit_id_fkey";
            columns: ["audit_id"];
            isOneToOne: false;
            referencedRelation: "audit_log";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "settings_versions_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "settings_versions_key_fkey";
            columns: ["key"];
            isOneToOne: false;
            referencedRelation: "settings";
            referencedColumns: ["key"];
          },
        ];
      };
      sites: {
        Row: {
          access_notes: string | null;
          address_text: string | null;
          archived_at: string | null;
          business_id: string | null;
          created_at: string;
          id: string;
          landmark: string | null;
          latitude: number | null;
          longitude: number | null;
          name: string;
          owner_user_id: string | null;
          updated_at: string;
          zone_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          access_notes?: string | null;
          address_text?: string | null;
          archived_at?: string | null;
          business_id?: string | null;
          created_at?: string;
          id?: string;
          landmark?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          name: string;
          owner_user_id?: string | null;
          updated_at?: string;
          zone_id?: string | null;
        };
        Update: {
          access_notes?: string | null;
          address_text?: string | null;
          archived_at?: string | null;
          business_id?: string | null;
          created_at?: string;
          id?: string;
          landmark?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          name?: string;
          owner_user_id?: string | null;
          updated_at?: string;
          zone_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "sites_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sites_owner_user_id_fkey";
            columns: ["owner_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sites_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "zones";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_members: {
        Row: {
          created_at: string;
          invited_by: string | null;
          last_seen_at: string | null;
          role: Database["public"]["Enums"]["staff_role"];
          status: Database["public"]["Enums"]["staff_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          invited_by?: string | null;
          last_seen_at?: string | null;
          role: Database["public"]["Enums"]["staff_role"];
          status?: Database["public"]["Enums"]["staff_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          invited_by?: string | null;
          last_seen_at?: string | null;
          role?: Database["public"]["Enums"]["staff_role"];
          status?: Database["public"]["Enums"]["staff_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_members_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "staff_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_sessions: {
        Row: {
          expires_at: string;
          method: string;
          session_id: string;
          user_id: string;
          verified_at: string;
        };
        ComputedFields: never;
        Insert: {
          expires_at: string;
          method: string;
          session_id: string;
          user_id: string;
          verified_at?: string;
        };
        Update: {
          expires_at?: string;
          method?: string;
          session_id?: string;
          user_id?: string;
          verified_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "staff_sessions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tasker_skills: {
        Row: {
          category_id: string;
          tasker_id: string;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          tasker_id: string;
        };
        Update: {
          category_id?: string;
          tasker_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasker_skills_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "service_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasker_skills_tasker_id_fkey";
            columns: ["tasker_id"];
            isOneToOne: false;
            referencedRelation: "taskers";
            referencedColumns: ["id"];
          },
        ];
      };
      tasker_zones: {
        Row: {
          tasker_id: string;
          zone_id: string;
        };
        ComputedFields: never;
        Insert: {
          tasker_id: string;
          zone_id: string;
        };
        Update: {
          tasker_id?: string;
          zone_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasker_zones_tasker_id_fkey";
            columns: ["tasker_id"];
            isOneToOne: false;
            referencedRelation: "taskers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasker_zones_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "zones";
            referencedColumns: ["id"];
          },
        ];
      };
      taskers: {
        Row: {
          access_level: number;
          agency_id: string | null;
          completed_jobs: number;
          created_at: string;
          id: string;
          is_demo: boolean;
          status: Database["public"]["Enums"]["tasker_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_level?: number;
          agency_id?: string | null;
          completed_jobs?: number;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          status?: Database["public"]["Enums"]["tasker_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          access_level?: number;
          agency_id?: string | null;
          completed_jobs?: number;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          status?: Database["public"]["Enums"]["tasker_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "taskers_agency_id_fkey";
            columns: ["agency_id"];
            isOneToOne: false;
            referencedRelation: "agencies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "taskers_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      zones: {
        Row: {
          code: string;
          created_at: string;
          enabled: boolean;
          id: string;
          name: string;
          sort_order: number;
          transport_advance_pesewas: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          name: string;
          sort_order?: number;
          transport_advance_pesewas?: number;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          name?: string;
          sort_order?: number;
          transport_advance_pesewas?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      apply_payment_result: {
        Args: {
          p_amount_pesewas: number;
          p_fee_pesewas: number;
          p_message: string;
          p_paid_at: string;
          p_raw: Json;
          p_reference: string;
          p_status: Database["public"]["Enums"]["payment_status"];
        };
        Returns: {
          amount_pesewas: number;
          business_id: string | null;
          created_at: string;
          display_text: string | null;
          failure_reason: string | null;
          fee_pesewas: number | null;
          id: string;
          job_id: string | null;
          method: string | null;
          needs_review: boolean;
          next_action: string | null;
          paid_at: string | null;
          payer_user_id: string | null;
          provider: string;
          provider_reference: string;
          raw: Json | null;
          review_reason: string | null;
          status: Database["public"]["Enums"]["payment_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "payments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      assign_job: {
        Args: {
          p_actor_kind: Database["public"]["Enums"]["actor_kind"];
          p_actor_user_id: string;
          p_commission_pesewas: number;
          p_commission_rule_id: string;
          p_job_id: string;
          p_payout_pesewas: number;
          p_reason: string;
          p_tasker_id: string;
        };
        Returns: undefined;
      };
      check_in_job: {
        Args: {
          p_at: string;
          p_before_photo_urls: string[];
          p_job_id: string;
          p_latitude: number;
          p_longitude: number;
          p_selfie_path: string;
        };
        Returns: undefined;
      };
      complete_job: {
        Args: { p_after_photo_urls: string[]; p_at: string; p_job_id: string };
        Returns: undefined;
      };
      confirm_job: {
        Args: {
          p_actor_kind: Database["public"]["Enums"]["actor_kind"];
          p_actor_user_id: string;
          p_comment: string;
          p_job_id: string;
          p_reason: string;
          p_score: number;
        };
        Returns: undefined;
      };
      create_job: {
        Args: {
          p_actor_kind: Database["public"]["Enums"]["actor_kind"];
          p_business_id: string;
          p_category_id: string;
          p_customer_notes: string;
          p_customer_user_id: string;
          p_lines: Json;
          p_price_pesewas: number;
          p_quote_expires_at: string;
          p_rate_card_id: string;
          p_scheduled_start: string;
          p_site_id: string;
          p_source: Database["public"]["Enums"]["channel_kind"];
          p_zone_id: string;
        };
        Returns: string;
      };
      demo_create_job_story: {
        Args: { p_job: Json; p_lines: Json; p_steps: Json };
        Returns: string;
      };
      ops_add_job_note: {
        Args: { p_body: string; p_job_id: string; p_staff: string };
        Returns: number;
      };
      ops_adjust_price: {
        Args: {
          p_job_id: string;
          p_price_pesewas: number;
          p_reason_code: string;
          p_reason_note: string;
          p_staff: string;
        };
        Returns: number;
      };
      ops_assign_job: {
        Args: {
          p_commission_pesewas: number;
          p_commission_rule_id: string;
          p_job_id: string;
          p_payout_pesewas: number;
          p_reason_code: string;
          p_reason_note: string;
          p_staff: string;
          p_tasker_id: string;
        };
        Returns: number;
      };
      ops_cancel_job: {
        Args: {
          p_idempotency_key: string;
          p_job_id: string;
          p_reason_code: string;
          p_reason_note: string;
          p_simulated: boolean;
          p_staff: string;
        };
        Returns: number;
      };
      ops_ledger_balances: {
        Args: Record<PropertyKey, never>;
        Returns: {
          balance_pesewas: number;
          code: string;
          kind: Database["public"]["Enums"]["ledger_account_kind"];
          name: string;
        }[];
      };
      ops_refund_job: {
        Args: {
          p_amount_pesewas: number;
          p_idempotency_key: string;
          p_job_id: string;
          p_reason_code: string;
          p_reason_note: string;
          p_simulated: boolean;
          p_staff: string;
        };
        Returns: number;
      };
      ops_set_staff: {
        Args: {
          p_by: string;
          p_reason_code: string;
          p_reason_note: string;
          p_role: Database["public"]["Enums"]["staff_role"];
          p_status: Database["public"]["Enums"]["staff_status"];
          p_user_id: string;
        };
        Returns: {
          created_at: string;
          invited_by: string | null;
          last_seen_at: string | null;
          role: Database["public"]["Enums"]["staff_role"];
          status: Database["public"]["Enums"]["staff_status"];
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "staff_members";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      ops_standby_job: {
        Args: {
          p_commission_pesewas: number;
          p_commission_rule_id: string;
          p_job_id: string;
          p_payout_pesewas: number;
          p_reason_code: string;
          p_reason_note: string;
          p_staff: string;
          p_standby_tasker_id: string;
        };
        Returns: number;
      };
      ops_update_setting: {
        Args: {
          p_expected_version: number;
          p_key: string;
          p_reason_code: string;
          p_reason_note: string;
          p_staff_user_id: string;
          p_value: Json;
        };
        Returns: {
          description: string | null;
          key: string;
          kind: string;
          label: string;
          placeholder: boolean;
          unit: string | null;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
          version: number;
        };
        SetofOptions: {
          from: "*";
          to: "settings";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      replace_no_show: {
        Args: {
          p_actor_kind: Database["public"]["Enums"]["actor_kind"];
          p_actor_user_id: string;
          p_commission_pesewas: number;
          p_commission_rule_id: string;
          p_job_id: string;
          p_payout_pesewas: number;
          p_standby_tasker_id: string;
        };
        Returns: string;
      };
      report_job_issue: {
        Args: {
          p_actor_kind: Database["public"]["Enums"]["actor_kind"];
          p_actor_user_id: string;
          p_description: string;
          p_job_id: string;
          p_kind: Database["public"]["Enums"]["incident_kind"];
        };
        Returns: string;
      };
      transition_job: {
        Args: {
          p_actor_kind: Database["public"]["Enums"]["actor_kind"];
          p_actor_user_id?: string;
          p_job_id: string;
          p_reason?: string;
          p_to_status: Database["public"]["Enums"]["job_status"];
        };
        Returns: {
          assigned_tasker_id: string | null;
          business_id: string | null;
          cancel_reason: string | null;
          category_id: string;
          commission_pesewas: number | null;
          commission_rule_id: string | null;
          created_at: string;
          created_by: string | null;
          customer_notes: string | null;
          customer_user_id: string;
          id: string;
          is_demo: boolean;
          price_pesewas: number | null;
          quote_expires_at: string | null;
          rate_card_id: string | null;
          ref: string;
          scheduled_end: string | null;
          scheduled_start: string;
          site_id: string;
          source: Database["public"]["Enums"]["channel_kind"];
          status: Database["public"]["Enums"]["job_status"];
          tasker_payout_pesewas: number | null;
          updated_at: string;
          zone_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "jobs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
    };
    Enums: {
      actor_kind: "customer" | "business_member" | "tasker" | "agency" | "ops" | "agent" | "system";
      agency_role: "owner" | "dispatcher";
      business_role: "owner" | "admin" | "member";
      channel_kind: "whatsapp" | "telegram" | "web";
      commission_kind: "one_off_individual" | "one_off_agency" | "recurring";
      incident_kind: "no_show" | "quality" | "damage" | "theft" | "other";
      incident_status: "open" | "investigating" | "resolved";
      job_status:
        | "requested"
        | "quoted"
        | "paid"
        | "assigned"
        | "in_progress"
        | "completed"
        | "confirmed"
        | "paid_out"
        | "disputed"
        | "cancelled";
      ledger_account_kind: "asset" | "liability" | "revenue" | "expense";
      payment_status: "pending" | "succeeded" | "failed" | "refunded" | "partially_refunded";
      payout_kind: "advance" | "balance";
      payout_status: "pending" | "processing" | "paid" | "failed" | "reversed";
      photo_kind: "before" | "after" | "issue";
      pricing_model: "rate_card" | "quote";
      pricing_unit:
        | "per_job"
        | "per_room"
        | "per_sqm"
        | "per_kg"
        | "per_load"
        | "per_item"
        | "per_hour";
      rating_direction: "customer_to_tasker" | "tasker_to_customer";
      staff_role: "super_admin" | "ops" | "finance" | "support" | "read_only";
      staff_status: "invited" | "active" | "suspended";
      tasker_status: "applicant" | "vetting" | "active" | "suspended" | "offboarded";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      actor_kind: ["customer", "business_member", "tasker", "agency", "ops", "agent", "system"],
      agency_role: ["owner", "dispatcher"],
      business_role: ["owner", "admin", "member"],
      channel_kind: ["whatsapp", "telegram", "web"],
      commission_kind: ["one_off_individual", "one_off_agency", "recurring"],
      incident_kind: ["no_show", "quality", "damage", "theft", "other"],
      incident_status: ["open", "investigating", "resolved"],
      job_status: [
        "requested",
        "quoted",
        "paid",
        "assigned",
        "in_progress",
        "completed",
        "confirmed",
        "paid_out",
        "disputed",
        "cancelled",
      ],
      ledger_account_kind: ["asset", "liability", "revenue", "expense"],
      payment_status: ["pending", "succeeded", "failed", "refunded", "partially_refunded"],
      payout_kind: ["advance", "balance"],
      payout_status: ["pending", "processing", "paid", "failed", "reversed"],
      photo_kind: ["before", "after", "issue"],
      pricing_model: ["rate_card", "quote"],
      pricing_unit: [
        "per_job",
        "per_room",
        "per_sqm",
        "per_kg",
        "per_load",
        "per_item",
        "per_hour",
      ],
      rating_direction: ["customer_to_tasker", "tasker_to_customer"],
      staff_role: ["super_admin", "ops", "finance", "support", "read_only"],
      staff_status: ["invited", "active", "suspended"],
      tasker_status: ["applicant", "vetting", "active", "suspended", "offboarded"],
    },
  },
} as const;
