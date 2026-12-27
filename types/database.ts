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
      account_deletions: {
        Row: {
          created_at: string
          document_count: number | null
          email: string | null
          full_name: string | null
          id: string
          initiated_by: string
          ip_address: string | null
          plan_id: string | null
          reason: string | null
          storage_used_bytes: number | null
          stripe_cancelled: boolean
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          subscription_status: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          document_count?: number | null
          email?: string | null
          full_name?: string | null
          id?: string
          initiated_by?: string
          ip_address?: string | null
          plan_id?: string | null
          reason?: string | null
          storage_used_bytes?: number | null
          stripe_cancelled?: boolean
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscription_status?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          document_count?: number | null
          email?: string | null
          full_name?: string | null
          id?: string
          initiated_by?: string
          ip_address?: string | null
          plan_id?: string | null
          reason?: string | null
          storage_used_bytes?: number | null
          stripe_cancelled?: boolean
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscription_status?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      accounts: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          parent_id: string | null
          sub_type: string | null
          type: string
          user_id: string
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          parent_id?: string | null
          sub_type?: string | null
          type: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          parent_id?: string | null
          sub_type?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      activities: {
        Row: {
          completed_at: string | null
          contact_id: string | null
          created_at: string
          deal_id: string | null
          description: string | null
          due_date: string | null
          id: string
          priority: string
          scheduled_at: string | null
          status: string
          title: string
          type: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          scheduled_at?: string | null
          status?: string
          title: string
          type?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string
          scheduled_at?: string | null
          status?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activities_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_tasks: {
        Row: {
          claimed_at: string | null
          claimed_by_agent: string | null
          completed_at: string | null
          created_at: string
          created_by_agent: string | null
          description: string | null
          id: string
          metadata: Json
          notes: Json
          priority: string
          result: Json | null
          status: string
          target_agent: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          claimed_at?: string | null
          claimed_by_agent?: string | null
          completed_at?: string | null
          created_at?: string
          created_by_agent?: string | null
          description?: string | null
          id?: string
          metadata?: Json
          notes?: Json
          priority?: string
          result?: Json | null
          status?: string
          target_agent?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          claimed_at?: string | null
          claimed_by_agent?: string | null
          completed_at?: string | null
          created_at?: string
          created_by_agent?: string | null
          description?: string | null
          id?: string
          metadata?: Json
          notes?: Json
          priority?: string
          result?: Json | null
          status?: string
          target_agent?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      api_tokens: {
        Row: {
          agent_kind: string | null
          allowed_tools: string[] | null
          created_at: string | null
          description: string | null
          expires_at: string | null
          id: string
          last_used_at: string | null
          name: string
          rate_limit_per_min: number
          revoked: boolean | null
          scopes: string[] | null
          token_hash: string
          token_prefix: string
          user_id: string
        }
        Insert: {
          agent_kind?: string | null
          allowed_tools?: string[] | null
          created_at?: string | null
          description?: string | null
          expires_at?: string | null
          id?: string
          last_used_at?: string | null
          name?: string
          rate_limit_per_min?: number
          revoked?: boolean | null
          scopes?: string[] | null
          token_hash: string
          token_prefix: string
          user_id: string
        }
        Update: {
          agent_kind?: string | null
          allowed_tools?: string[] | null
          created_at?: string | null
          description?: string | null
          expires_at?: string | null
          id?: string
          last_used_at?: string | null
          name?: string
          rate_limit_per_min?: number
          revoked?: boolean | null
          scopes?: string[] | null
          token_hash?: string
          token_prefix?: string
          user_id?: string
        }
        Relationships: []
      }
      attendance_records: {
        Row: {
          clock_in: string | null
          clock_out: string | null
          created_at: string
          date: string
          employee_id: string
          id: string
          notes: string | null
          status: string
          user_id: string
        }
        Insert: {
          clock_in?: string | null
          clock_out?: string | null
          created_at?: string
          date: string
          employee_id: string
          id?: string
          notes?: string | null
          status?: string
          user_id: string
        }
        Update: {
          clock_in?: string | null
          clock_out?: string | null
          created_at?: string
          date?: string
          employee_id?: string
          id?: string
          notes?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_statements: {
        Row: {
          account_number: string | null
          bank_name: string | null
          created_at: string | null
          currency: string | null
          file_name: string
          file_url: string | null
          id: string
          matched_count: number | null
          period_from: string | null
          period_to: string | null
          status: string | null
          total_transactions: number | null
          unmatched_count: number | null
          user_id: string
        }
        Insert: {
          account_number?: string | null
          bank_name?: string | null
          created_at?: string | null
          currency?: string | null
          file_name: string
          file_url?: string | null
          id?: string
          matched_count?: number | null
          period_from?: string | null
          period_to?: string | null
          status?: string | null
          total_transactions?: number | null
          unmatched_count?: number | null
          user_id: string
        }
        Update: {
          account_number?: string | null
          bank_name?: string | null
          created_at?: string | null
          currency?: string | null
          file_name?: string
          file_url?: string | null
          id?: string
          matched_count?: number | null
          period_from?: string | null
          period_to?: string | null
          status?: string | null
          total_transactions?: number | null
          unmatched_count?: number | null
          user_id?: string
        }
        Relationships: []
      }
      bank_transactions: {
        Row: {
          amount: number
          balance: number | null
          confidence: number | null
          confirmed_account_id: string | null
          confirmed_category: string | null
          confirmed_contact_id: string | null
          created_at: string | null
          description: string
          id: string
          match_status: string | null
          matched_journal_id: string | null
          matched_payment_id: string | null
          reference: string | null
          statement_id: string
          transaction_date: string
          user_id: string
          user_notes: string | null
        }
        Insert: {
          amount: number
          balance?: number | null
          confidence?: number | null
          confirmed_account_id?: string | null
          confirmed_category?: string | null
          confirmed_contact_id?: string | null
          created_at?: string | null
          description: string
          id?: string
          match_status?: string | null
          matched_journal_id?: string | null
          matched_payment_id?: string | null
          reference?: string | null
          statement_id: string
          transaction_date: string
          user_id: string
          user_notes?: string | null
        }
        Update: {
          amount?: number
          balance?: number | null
          confidence?: number | null
          confirmed_account_id?: string | null
          confirmed_category?: string | null
          confirmed_contact_id?: string | null
          created_at?: string | null
          description?: string
          id?: string
          match_status?: string | null
          matched_journal_id?: string | null
          matched_payment_id?: string | null
          reference?: string | null
          statement_id?: string
          transaction_date?: string
          user_id?: string
          user_notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_transactions_confirmed_account_id_fkey"
            columns: ["confirmed_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_transactions_matched_journal_id_fkey"
            columns: ["matched_journal_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_transactions_matched_payment_id_fkey"
            columns: ["matched_payment_id"]
            isOneToOne: false
            referencedRelation: "payment_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bank_transactions_statement_id_fkey"
            columns: ["statement_id"]
            isOneToOne: false
            referencedRelation: "bank_statements"
            referencedColumns: ["id"]
          },
        ]
      }
      calls: {
        Row: {
          contact_id: string | null
          created_at: string
          direction: string
          duration: number | null
          id: string
          phone_number: string | null
          recording_url: string | null
          status: string
          transcript: string | null
          twilio_call_sid: string | null
          user_id: string
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          direction?: string
          duration?: number | null
          id?: string
          phone_number?: string | null
          recording_url?: string | null
          status?: string
          transcript?: string | null
          twilio_call_sid?: string | null
          user_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          direction?: string
          duration?: number | null
          id?: string
          phone_number?: string | null
          recording_url?: string | null
          status?: string
          transcript?: string | null
          twilio_call_sid?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calls_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_attachments: {
        Row: {
          claim_id: string
          created_at: string
          file_name: string
          file_type: string | null
          file_url: string
          id: string
          size_bytes: number | null
          user_id: string
        }
        Insert: {
          claim_id: string
          created_at?: string
          file_name: string
          file_type?: string | null
          file_url: string
          id?: string
          size_bytes?: number | null
          user_id: string
        }
        Update: {
          claim_id?: string
          created_at?: string
          file_name?: string
          file_type?: string | null
          file_url?: string
          id?: string
          size_bytes?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_attachments_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_events: {
        Row: {
          claim_id: string
          created_at: string
          event_type: string
          from_status: string | null
          id: string
          notes: string | null
          to_status: string | null
          user_id: string
        }
        Insert: {
          claim_id: string
          created_at?: string
          event_type: string
          from_status?: string | null
          id?: string
          notes?: string | null
          to_status?: string | null
          user_id: string
        }
        Update: {
          claim_id?: string
          created_at?: string
          event_type?: string
          from_status?: string | null
          id?: string
          notes?: string | null
          to_status?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_events_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_lines: {
        Row: {
          amount: number | null
          claim_id: string
          created_at: string
          description: string
          id: string
          item_id: string | null
          notes: string | null
          product_id: string | null
          qty: number
          unit_price: number
          user_id: string
        }
        Insert: {
          amount?: number | null
          claim_id: string
          created_at?: string
          description: string
          id?: string
          item_id?: string | null
          notes?: string | null
          product_id?: string | null
          qty?: number
          unit_price?: number
          user_id: string
        }
        Update: {
          amount?: number | null
          claim_id?: string
          created_at?: string
          description?: string
          id?: string
          item_id?: string | null
          notes?: string | null
          product_id?: string | null
          qty?: number
          unit_price?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_lines_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      claim_settlements: {
        Row: {
          amount: number
          claim_id: string
          created_at: string
          currency: string
          id: string
          inventory_item_id: string | null
          notes: string | null
          payment_method: string | null
          qty_returned: number | null
          reference: string | null
          settled_at: string
          settlement_type: string
          user_id: string
        }
        Insert: {
          amount?: number
          claim_id: string
          created_at?: string
          currency?: string
          id?: string
          inventory_item_id?: string | null
          notes?: string | null
          payment_method?: string | null
          qty_returned?: number | null
          reference?: string | null
          settled_at?: string
          settlement_type?: string
          user_id: string
        }
        Update: {
          amount?: number
          claim_id?: string
          created_at?: string
          currency?: string
          id?: string
          inventory_item_id?: string | null
          notes?: string | null
          payment_method?: string | null
          qty_returned?: number | null
          reference?: string | null
          settled_at?: string
          settlement_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "claim_settlements_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claim_settlements_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      claims: {
        Row: {
          amount_approved: number | null
          amount_claimed: number
          approved_at: string | null
          approved_by: string | null
          base_currency: string | null
          base_currency_total: number | null
          claim_number: string
          claim_reason: string
          claim_type: string
          claimant_email: string | null
          claimant_name: string | null
          contact_id: string | null
          created_at: string
          currency: string
          description: string | null
          employee_id: string | null
          expense_category: string | null
          expense_date: string | null
          fx_rate_to_base: number | null
          id: string
          internal_notes: string | null
          merchant_name: string | null
          payroll_item_id: string | null
          project_id: string | null
          receipt_image_url: string | null
          reference_id: string | null
          reference_type: string | null
          reimbursement_method: string
          reviewed_at: string | null
          reviewed_by: string | null
          service_job_id: string | null
          settled_at: string | null
          settled_by: string | null
          status: string
          submitted_at: string | null
          submitted_by: string | null
          supplier_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_approved?: number | null
          amount_claimed?: number
          approved_at?: string | null
          approved_by?: string | null
          base_currency?: string | null
          base_currency_total?: number | null
          claim_number: string
          claim_reason?: string
          claim_type?: string
          claimant_email?: string | null
          claimant_name?: string | null
          contact_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          employee_id?: string | null
          expense_category?: string | null
          expense_date?: string | null
          fx_rate_to_base?: number | null
          id?: string
          internal_notes?: string | null
          merchant_name?: string | null
          payroll_item_id?: string | null
          project_id?: string | null
          receipt_image_url?: string | null
          reference_id?: string | null
          reference_type?: string | null
          reimbursement_method?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_job_id?: string | null
          settled_at?: string | null
          settled_by?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          supplier_id?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_approved?: number | null
          amount_claimed?: number
          approved_at?: string | null
          approved_by?: string | null
          base_currency?: string | null
          base_currency_total?: number | null
          claim_number?: string
          claim_reason?: string
          claim_type?: string
          claimant_email?: string | null
          claimant_name?: string | null
          contact_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          employee_id?: string | null
          expense_category?: string | null
          expense_date?: string | null
          fx_rate_to_base?: number | null
          id?: string
          internal_notes?: string | null
          merchant_name?: string | null
          payroll_item_id?: string | null
          project_id?: string | null
          receipt_image_url?: string | null
          reference_id?: string | null
          reference_type?: string | null
          reimbursement_method?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_job_id?: string | null
          settled_at?: string | null
          settled_by?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          supplier_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "claims_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_payroll_item_id_fkey"
            columns: ["payroll_item_id"]
            isOneToOne: false
            referencedRelation: "payroll_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_service_job_id_fkey"
            columns: ["service_job_id"]
            isOneToOne: false
            referencedRelation: "service_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "claims_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      communications: {
        Row: {
          channel: string
          contact_id: string | null
          content: string
          created_at: string
          direction: string
          id: string
          metadata: Json
          user_id: string
        }
        Insert: {
          channel: string
          contact_id?: string | null
          content: string
          created_at?: string
          direction?: string
          id?: string
          metadata?: Json
          user_id: string
        }
        Update: {
          channel?: string
          contact_id?: string | null
          content?: string
          created_at?: string
          direction?: string
          id?: string
          metadata?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "communications_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_documents: {
        Row: {
          contact_id: string
          created_at: string
          file_name: string
          file_size: number | null
          file_type: string
          file_url: string
          id: string
        }
        Insert: {
          contact_id: string
          created_at?: string
          file_name: string
          file_size?: number | null
          file_type: string
          file_url: string
          id?: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          file_name?: string
          file_size?: number | null
          file_type?: string
          file_url?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_documents_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_rag_chunks: {
        Row: {
          contact_id: string
          content: string
          created_at: string
          embedding: string | null
          id: string
          metadata: Json
        }
        Insert: {
          contact_id: string
          content: string
          created_at?: string
          embedding?: string | null
          id?: string
          metadata?: Json
        }
        Update: {
          contact_id?: string
          content?: string
          created_at?: string
          embedding?: string | null
          id?: string
          metadata?: Json
        }
        Relationships: [
          {
            foreignKeyName: "contact_rag_chunks_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_social_handles: {
        Row: {
          contact_id: string
          created_at: string
          handle: string
          id: string
          platform: string
        }
        Insert: {
          contact_id: string
          created_at?: string
          handle: string
          id?: string
          platform: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          handle?: string
          id?: string
          platform?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_social_handles_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          address: string | null
          address_line_1: string | null
          address_line_2: string | null
          avatar_url: string | null
          city: string | null
          company: string | null
          country: string | null
          country_code: string | null
          created_at: string
          date_of_birth: string | null
          email: string | null
          erp_project_id: string | null
          id: string
          industry: string | null
          is_business: boolean | null
          login_password: string | null
          login_url: string | null
          login_username: string | null
          name: string
          notes: string | null
          office_phone: string | null
          phone: string | null
          postal_code: string | null
          preferred_currency: string | null
          preferred_language: string | null
          psychology_profile: Json | null
          source: string | null
          state: string | null
          state_region: string | null
          status: string
          tags: string[] | null
          tax_id: string | null
          tax_id_country: string | null
          tax_id_valid: boolean | null
          tax_id_validated_at: string | null
          timezone: string | null
          title: string | null
          updated_at: string
          user_id: string
          website: string | null
          whatsapp: string | null
        }
        Insert: {
          address?: string | null
          address_line_1?: string | null
          address_line_2?: string | null
          avatar_url?: string | null
          city?: string | null
          company?: string | null
          country?: string | null
          country_code?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          erp_project_id?: string | null
          id?: string
          industry?: string | null
          is_business?: boolean | null
          login_password?: string | null
          login_url?: string | null
          login_username?: string | null
          name: string
          notes?: string | null
          office_phone?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_currency?: string | null
          preferred_language?: string | null
          psychology_profile?: Json | null
          source?: string | null
          state?: string | null
          state_region?: string | null
          status?: string
          tags?: string[] | null
          tax_id?: string | null
          tax_id_country?: string | null
          tax_id_valid?: boolean | null
          tax_id_validated_at?: string | null
          timezone?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          address_line_1?: string | null
          address_line_2?: string | null
          avatar_url?: string | null
          city?: string | null
          company?: string | null
          country?: string | null
          country_code?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          erp_project_id?: string | null
          id?: string
          industry?: string | null
          is_business?: boolean | null
          login_password?: string | null
          login_url?: string | null
          login_username?: string | null
          name?: string
          notes?: string | null
          office_phone?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_currency?: string | null
          preferred_language?: string | null
          psychology_profile?: Json | null
          source?: string | null
          state?: string | null
          state_region?: string | null
          status?: string
          tags?: string[] | null
          tax_id?: string | null
          tax_id_country?: string | null
          tax_id_valid?: boolean | null
          tax_id_validated_at?: string | null
          timezone?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      conversations: {
        Row: {
          channel: string
          contact_id: string | null
          created_at: string
          id: string
          last_message: string | null
          last_message_at: string | null
          status: string
          unread_count: number | null
          updated_at: string
          user_id: string
          whatsapp_number: string | null
        }
        Insert: {
          channel?: string
          contact_id?: string | null
          created_at?: string
          id?: string
          last_message?: string | null
          last_message_at?: string | null
          status?: string
          unread_count?: number | null
          updated_at?: string
          user_id: string
          whatsapp_number?: string | null
        }
        Update: {
          channel?: string
          contact_id?: string | null
          created_at?: string
          id?: string
          last_message?: string | null
          last_message_at?: string | null
          status?: string
          unread_count?: number | null
          updated_at?: string
          user_id?: string
          whatsapp_number?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          contact_id: string | null
          created_at: string
          currency: string
          description: string | null
          expected_close_date: string | null
          id: string
          notes: string | null
          pipeline_id: string | null
          probability: number | null
          stage_id: string
          status: string
          title: string
          updated_at: string
          user_id: string
          value: number | null
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          expected_close_date?: string | null
          id?: string
          notes?: string | null
          pipeline_id?: string | null
          probability?: number | null
          stage_id: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
          value?: number | null
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          expected_close_date?: string | null
          id?: string
          notes?: string | null
          pipeline_id?: string | null
          probability?: number | null
          stage_id?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "deals_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_pipeline_id_fkey"
            columns: ["pipeline_id"]
            isOneToOne: false
            referencedRelation: "pipelines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          created_at: string
          head_employee_id: string | null
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          head_employee_id?: string | null
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          head_employee_id?: string | null
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_dept_head"
            columns: ["head_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      document_chunks: {
        Row: {
          chunk_index: number | null
          chunk_text: string
          contact_id: string | null
          created_at: string
          deal_id: string | null
          document_id: string | null
          embedding: string | null
          id: string
          lead_id: string | null
          metadata: Json | null
          user_id: string
        }
        Insert: {
          chunk_index?: number | null
          chunk_text: string
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          document_id?: string | null
          embedding?: string | null
          id?: string
          lead_id?: string | null
          metadata?: Json | null
          user_id: string
        }
        Update: {
          chunk_index?: number | null
          chunk_text?: string
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          document_id?: string | null
          embedding?: string | null
          id?: string
          lead_id?: string | null
          metadata?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_chunks_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_chunks_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      document_folders: {
        Row: {
          color: string | null
          created_at: string | null
          id: string
          name: string
          parent_id: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          color?: string | null
          created_at?: string | null
          id?: string
          name: string
          parent_id?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_folders_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "document_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          claim_id: string | null
          contact_id: string | null
          created_at: string
          deal_id: string | null
          description: string | null
          doc_category: string | null
          embedded: boolean | null
          embedded_at: string | null
          file_type: string | null
          folder_id: string | null
          id: string
          lead_id: string | null
          name: string
          order_id: string | null
          purchase_id: string | null
          size_bytes: number | null
          storage_path: string
          supplier_id: string | null
          tags: string[] | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          claim_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          description?: string | null
          doc_category?: string | null
          embedded?: boolean | null
          embedded_at?: string | null
          file_type?: string | null
          folder_id?: string | null
          id?: string
          lead_id?: string | null
          name: string
          order_id?: string | null
          purchase_id?: string | null
          size_bytes?: number | null
          storage_path: string
          supplier_id?: string | null
          tags?: string[] | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          claim_id?: string | null
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          description?: string | null
          doc_category?: string | null
          embedded?: boolean | null
          embedded_at?: string | null
          file_type?: string | null
          folder_id?: string | null
          id?: string
          lead_id?: string | null
          name?: string
          order_id?: string | null
          purchase_id?: string | null
          size_bytes?: number | null
          storage_path?: string
          supplier_id?: string | null
          tags?: string[] | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "claims"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "document_folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_pay_components: {
        Row: {
          amount: number
          consumed_by_item_id: string | null
          created_at: string
          effective_from: string | null
          effective_to: string | null
          employee_id: string
          id: string
          is_active: boolean
          kind: string
          label: string
          notes: string | null
          recurring: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          amount?: number
          consumed_by_item_id?: string | null
          created_at?: string
          effective_from?: string | null
          effective_to?: string | null
          employee_id: string
          id?: string
          is_active?: boolean
          kind?: string
          label: string
          notes?: string | null
          recurring?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          consumed_by_item_id?: string | null
          created_at?: string
          effective_from?: string | null
          effective_to?: string | null
          employee_id?: string
          id?: string
          is_active?: boolean
          kind?: string
          label?: string
          notes?: string | null
          recurring?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_pay_components_consumed_by_item_id_fkey"
            columns: ["consumed_by_item_id"]
            isOneToOne: false
            referencedRelation: "payroll_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_pay_components_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          avatar_url: string | null
          bank_account: string | null
          bank_name: string | null
          basic_salary: number
          created_at: string
          department: string | null
          department_id: string | null
          email: string | null
          emergency_contact: string | null
          emergency_phone: string | null
          employee_id: string
          employment_type: string
          ic_number: string | null
          id: string
          join_date: string | null
          name: string
          notes: string | null
          phone: string | null
          position: string | null
          status: string
          tax_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          bank_account?: string | null
          bank_name?: string | null
          basic_salary?: number
          created_at?: string
          department?: string | null
          department_id?: string | null
          email?: string | null
          emergency_contact?: string | null
          emergency_phone?: string | null
          employee_id: string
          employment_type?: string
          ic_number?: string | null
          id?: string
          join_date?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          position?: string | null
          status?: string
          tax_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          bank_account?: string | null
          bank_name?: string | null
          basic_salary?: number
          created_at?: string
          department?: string | null
          department_id?: string | null
          email?: string | null
          emergency_contact?: string | null
          emergency_phone?: string | null
          employee_id?: string
          employment_type?: string
          ic_number?: string | null
          id?: string
          join_date?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          position?: string | null
          status?: string
          tax_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      fixed_assets: {
        Row: {
          accumulated_depreciation: number
          asset_number: string
          category: string
          created_at: string
          currency: string
          depreciation_method: string
          description: string | null
          disposed_amount: number | null
          disposed_date: string | null
          id: string
          location: string | null
          name: string
          net_book_value: number
          notes: string | null
          purchase_date: string
          purchase_price: number
          residual_value: number
          status: string
          supplier_id: string | null
          updated_at: string
          useful_life_months: number
          user_id: string
        }
        Insert: {
          accumulated_depreciation?: number
          asset_number: string
          category?: string
          created_at?: string
          currency?: string
          depreciation_method?: string
          description?: string | null
          disposed_amount?: number | null
          disposed_date?: string | null
          id?: string
          location?: string | null
          name: string
          net_book_value?: number
          notes?: string | null
          purchase_date: string
          purchase_price: number
          residual_value?: number
          status?: string
          supplier_id?: string | null
          updated_at?: string
          useful_life_months?: number
          user_id: string
        }
        Update: {
          accumulated_depreciation?: number
          asset_number?: string
          category?: string
          created_at?: string
          currency?: string
          depreciation_method?: string
          description?: string | null
          disposed_amount?: number | null
          disposed_date?: string | null
          id?: string
          location?: string | null
          name?: string
          net_book_value?: number
          notes?: string | null
          purchase_date?: string
          purchase_price?: number
          residual_value?: number
          status?: string
          supplier_id?: string | null
          updated_at?: string
          useful_life_months?: number
          user_id?: string
        }
        Relationships: []
      }
      fx_rates: {
        Row: {
          as_of: string
          base: string
          fetched_at: string
          quote: string
          rate: number
          source: string
        }
        Insert: {
          as_of: string
          base: string
          fetched_at?: string
          quote: string
          rate: number
          source?: string
        }
        Update: {
          as_of?: string
          base?: string
          fetched_at?: string
          quote?: string
          rate?: number
          source?: string
        }
        Relationships: []
      }
      inventory_items: {
        Row: {
          average_cost: number
          barcode: string | null
          category: string | null
          cost_price: number | null
          created_at: string
          currency: string | null
          id: string
          is_active: boolean | null
          lead_time_days: number | null
          location: string | null
          max_stock_level: number | null
          name: string
          on_hand_qty: number | null
          product_id: string | null
          reorder_point: number | null
          reserved_qty: number | null
          sku: string | null
          supplier_id: string | null
          uom: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          average_cost?: number
          barcode?: string | null
          category?: string | null
          cost_price?: number | null
          created_at?: string
          currency?: string | null
          id?: string
          is_active?: boolean | null
          lead_time_days?: number | null
          location?: string | null
          max_stock_level?: number | null
          name: string
          on_hand_qty?: number | null
          product_id?: string | null
          reorder_point?: number | null
          reserved_qty?: number | null
          sku?: string | null
          supplier_id?: string | null
          uom?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          average_cost?: number
          barcode?: string | null
          category?: string | null
          cost_price?: number | null
          created_at?: string
          currency?: string | null
          id?: string
          is_active?: boolean | null
          lead_time_days?: number | null
          location?: string | null
          max_stock_level?: number | null
          name?: string
          on_hand_qty?: number | null
          product_id?: string | null
          reorder_point?: number | null
          reserved_qty?: number | null
          sku?: string | null
          supplier_id?: string | null
          uom?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          created_at: string
          id: string
          item_id: string
          notes: string | null
          project_id: string | null
          qty: number
          qty_after: number
          qty_before: number
          service_job_id: string | null
          source_id: string | null
          source_type: string | null
          type: string
          unit_cost: number | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          notes?: string | null
          project_id?: string | null
          qty: number
          qty_after?: number
          qty_before?: number
          service_job_id?: string | null
          source_id?: string | null
          source_type?: string | null
          type: string
          unit_cost?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          notes?: string | null
          project_id?: string | null
          qty?: number
          qty_after?: number
          qty_before?: number
          service_job_id?: string | null
          source_id?: string | null
          source_type?: string | null
          type?: string
          unit_cost?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_service_job_id_fkey"
            columns: ["service_job_id"]
            isOneToOne: false
            referencedRelation: "service_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          created_at: string
          description: string
          discount: number
          id: string
          invoice_id: string
          product_id: string | null
          quantity: number
          sort_order: number
          subtotal: number
          tax_rate: number
          unit_price: number
        }
        Insert: {
          created_at?: string
          description: string
          discount?: number
          id?: string
          invoice_id: string
          product_id?: string | null
          quantity?: number
          sort_order?: number
          subtotal?: number
          tax_rate?: number
          unit_price?: number
        }
        Update: {
          created_at?: string
          description?: string
          discount?: number
          id?: string
          invoice_id?: string
          product_id?: string | null
          quantity?: number
          sort_order?: number
          subtotal?: number
          tax_rate?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_paid: number
          contact_company: string | null
          contact_email: string | null
          contact_id: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          currency: string
          deal_id: string | null
          discount_type: string
          discount_value: number
          due_date: string | null
          footer_html: string | null
          header_html: string | null
          id: string
          invoice_number: string
          notes: string | null
          paid_at: string | null
          payment_method: string | null
          payment_reference: string | null
          quotation_id: string | null
          sent_at: string | null
          status: string
          subtotal: number
          tax_amount: number
          tax_rate: number
          template: string
          terms: string | null
          title: string | null
          total: number
          updated_at: string
          user_id: string
          valid_until: string | null
          viewed_at: string | null
        }
        Insert: {
          amount_paid?: number
          contact_company?: string | null
          contact_email?: string | null
          contact_id?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string
          deal_id?: string | null
          discount_type?: string
          discount_value?: number
          due_date?: string | null
          footer_html?: string | null
          header_html?: string | null
          id?: string
          invoice_number: string
          notes?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          quotation_id?: string | null
          sent_at?: string | null
          status?: string
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          template?: string
          terms?: string | null
          title?: string | null
          total?: number
          updated_at?: string
          user_id: string
          valid_until?: string | null
          viewed_at?: string | null
        }
        Update: {
          amount_paid?: number
          contact_company?: string | null
          contact_email?: string | null
          contact_id?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          currency?: string
          deal_id?: string | null
          discount_type?: string
          discount_value?: number
          due_date?: string | null
          footer_html?: string | null
          header_html?: string | null
          id?: string
          invoice_number?: string
          notes?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          quotation_id?: string | null
          sent_at?: string | null
          status?: string
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          template?: string
          terms?: string | null
          title?: string | null
          total?: number
          updated_at?: string
          user_id?: string
          valid_until?: string | null
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          created_at: string
          description: string
          entry_date: string
          entry_number: string
          id: string
          notes: string | null
          source_id: string | null
          source_type: string | null
          status: string | null
          total_credit: number | null
          total_debit: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description: string
          entry_date?: string
          entry_number: string
          id?: string
          notes?: string | null
          source_id?: string | null
          source_type?: string | null
          status?: string | null
          total_credit?: number | null
          total_debit?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          entry_date?: string
          entry_number?: string
          id?: string
          notes?: string | null
          source_id?: string | null
          source_type?: string | null
          status?: string | null
          total_credit?: number | null
          total_debit?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      journal_entry_lines: {
        Row: {
          account_id: string
          contact_id: string | null
          created_at: string
          credit: number | null
          debit: number | null
          description: string | null
          id: string
          journal_entry_id: string
          project_id: string | null
          service_job_id: string | null
          user_id: string
        }
        Insert: {
          account_id: string
          contact_id?: string | null
          created_at?: string
          credit?: number | null
          debit?: number | null
          description?: string | null
          id?: string
          journal_entry_id: string
          project_id?: string | null
          service_job_id?: string | null
          user_id: string
        }
        Update: {
          account_id?: string
          contact_id?: string | null
          created_at?: string
          credit?: number | null
          debit?: number | null
          description?: string | null
          id?: string
          journal_entry_id?: string
          project_id?: string | null
          service_job_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_entry_lines_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_journal_entry_id_fkey"
            columns: ["journal_entry_id"]
            isOneToOne: false
            referencedRelation: "journal_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entry_lines_service_job_id_fkey"
            columns: ["service_job_id"]
            isOneToOne: false
            referencedRelation: "service_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          assigned_to: string | null
          company: string | null
          contact_id: string | null
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_name: string | null
          notes: string | null
          phone: string | null
          score: number | null
          source: string | null
          status: string
          tags: string[] | null
          updated_at: string
          user_id: string
        }
        Insert: {
          assigned_to?: string | null
          company?: string | null
          contact_id?: string | null
          created_at?: string
          email?: string | null
          first_name: string
          id?: string
          last_name?: string | null
          notes?: string | null
          phone?: string | null
          score?: number | null
          source?: string | null
          status?: string
          tags?: string[] | null
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_to?: string | null
          company?: string | null
          contact_id?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string | null
          notes?: string | null
          phone?: string | null
          score?: number | null
          source?: string | null
          status?: string
          tags?: string[] | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_balances: {
        Row: {
          annual_entitled: number
          annual_used: number
          created_at: string
          employee_id: string
          id: string
          other_used: number
          sick_entitled: number
          sick_used: number
          unpaid_used: number
          updated_at: string
          user_id: string
          year: number
        }
        Insert: {
          annual_entitled?: number
          annual_used?: number
          created_at?: string
          employee_id: string
          id?: string
          other_used?: number
          sick_entitled?: number
          sick_used?: number
          unpaid_used?: number
          updated_at?: string
          user_id: string
          year: number
        }
        Update: {
          annual_entitled?: number
          annual_used?: number
          created_at?: string
          employee_id?: string
          id?: string
          other_used?: number
          sick_entitled?: number
          sick_used?: number
          unpaid_used?: number
          updated_at?: string
          user_id?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "leave_balances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_requests: {
        Row: {
          approved_by: string | null
          created_at: string
          days: number
          employee_id: string
          end_date: string
          id: string
          leave_type: string
          reason: string | null
          start_date: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          approved_by?: string | null
          created_at?: string
          days?: number
          employee_id: string
          end_date: string
          id?: string
          leave_type?: string
          reason?: string | null
          start_date: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_by?: string | null
          created_at?: string
          days?: number
          employee_id?: string
          end_date?: string
          id?: string
          leave_type?: string
          reason?: string | null
          start_date?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          interest_portion: number
          loan_id: string
          notes: string | null
          payment_date: string
          principal_portion: number
          remaining_balance: number
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          interest_portion?: number
          loan_id: string
          notes?: string | null
          payment_date: string
          principal_portion?: number
          remaining_balance?: number
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          interest_portion?: number
          loan_id?: string
          notes?: string | null
          payment_date?: string
          principal_portion?: number
          remaining_balance?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_payments_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      loans: {
        Row: {
          account_code: string | null
          created_at: string
          currency: string
          id: string
          interest_rate: number
          lender: string
          loan_number: string
          loan_type: string
          maturity_date: string | null
          monthly_payment: number
          name: string
          notes: string | null
          outstanding_balance: number
          payment_day: number | null
          principal_amount: number
          start_date: string
          status: string
          term_months: number
          total_interest_paid: number
          updated_at: string
          user_id: string
        }
        Insert: {
          account_code?: string | null
          created_at?: string
          currency?: string
          id?: string
          interest_rate?: number
          lender: string
          loan_number: string
          loan_type?: string
          maturity_date?: string | null
          monthly_payment?: number
          name: string
          notes?: string | null
          outstanding_balance: number
          payment_day?: number | null
          principal_amount: number
          start_date: string
          status?: string
          term_months?: number
          total_interest_paid?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          account_code?: string | null
          created_at?: string
          currency?: string
          id?: string
          interest_rate?: number
          lender?: string
          loan_number?: string
          loan_type?: string
          maturity_date?: string | null
          monthly_payment?: number
          name?: string
          notes?: string | null
          outstanding_balance?: number
          payment_day?: number | null
          principal_amount?: number
          start_date?: string
          status?: string
          term_months?: number
          total_interest_paid?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mcp_tool_calls: {
        Row: {
          agent_kind: string | null
          arguments: Json | null
          created_at: string
          duration_ms: number | null
          error_message: string | null
          id: string
          status: string
          token_id: string | null
          tool_name: string
          user_id: string
        }
        Insert: {
          agent_kind?: string | null
          arguments?: Json | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          status: string
          token_id?: string | null
          tool_name: string
          user_id: string
        }
        Update: {
          agent_kind?: string | null
          arguments?: Json | null
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          status?: string
          token_id?: string | null
          tool_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_tool_calls_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "api_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          contact_id: string | null
          created_at: string
          daily_room_name: string | null
          daily_room_url: string | null
          ended_at: string | null
          id: string
          mom: string | null
          started_at: string | null
          status: string
          transcript: string | null
          user_id: string
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          daily_room_name?: string | null
          daily_room_url?: string | null
          ended_at?: string | null
          id?: string
          mom?: string | null
          started_at?: string | null
          status?: string
          transcript?: string | null
          user_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          daily_room_name?: string | null
          daily_room_url?: string | null
          ended_at?: string | null
          id?: string
          mom?: string | null
          started_at?: string | null
          status?: string
          transcript?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetings_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          contact_id: string | null
          content: string
          created_at: string
          deal_id: string | null
          id: string
          lead_id: string | null
          note_type: string | null
          source: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          contact_id?: string | null
          content: string
          created_at?: string
          deal_id?: string | null
          id?: string
          lead_id?: string | null
          note_type?: string | null
          source?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          contact_id?: string | null
          content?: string
          created_at?: string
          deal_id?: string | null
          id?: string
          lead_id?: string | null
          note_type?: string | null
          source?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_access_tokens: {
        Row: {
          access_token_expires_at: string
          access_token_hash: string
          client_id: string
          created_at: string
          id: string
          last_used_at: string | null
          refresh_token_expires_at: string | null
          refresh_token_hash: string | null
          resource: string | null
          revoked: boolean
          scope: string
          user_id: string
        }
        Insert: {
          access_token_expires_at: string
          access_token_hash: string
          client_id: string
          created_at?: string
          id?: string
          last_used_at?: string | null
          refresh_token_expires_at?: string | null
          refresh_token_hash?: string | null
          resource?: string | null
          revoked?: boolean
          scope?: string
          user_id: string
        }
        Update: {
          access_token_expires_at?: string
          access_token_hash?: string
          client_id?: string
          created_at?: string
          id?: string
          last_used_at?: string | null
          refresh_token_expires_at?: string | null
          refresh_token_hash?: string | null
          resource?: string | null
          revoked?: boolean
          scope?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oauth_access_tokens_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "oauth_clients"
            referencedColumns: ["client_id"]
          },
        ]
      }
      oauth_authorization_codes: {
        Row: {
          client_id: string
          code_challenge: string
          code_challenge_method: string
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          redirect_uri: string
          resource: string | null
          scope: string | null
          used_at: string | null
          user_id: string
        }
        Insert: {
          client_id: string
          code_challenge: string
          code_challenge_method?: string
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          redirect_uri: string
          resource?: string | null
          scope?: string | null
          used_at?: string | null
          user_id: string
        }
        Update: {
          client_id?: string
          code_challenge?: string
          code_challenge_method?: string
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          redirect_uri?: string
          resource?: string | null
          scope?: string | null
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oauth_authorization_codes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "oauth_clients"
            referencedColumns: ["client_id"]
          },
        ]
      }
      oauth_clients: {
        Row: {
          client_id: string
          client_name: string | null
          client_secret_hash: string | null
          client_uri: string | null
          created_at: string
          grant_types: string[]
          id: string
          logo_uri: string | null
          policy_uri: string | null
          redirect_uris: string[]
          registration_access_token_hash: string | null
          response_types: string[]
          scope: string | null
          software_id: string | null
          software_version: string | null
          token_endpoint_auth_method: string
          tos_uri: string | null
          updated_at: string
        }
        Insert: {
          client_id: string
          client_name?: string | null
          client_secret_hash?: string | null
          client_uri?: string | null
          created_at?: string
          grant_types?: string[]
          id?: string
          logo_uri?: string | null
          policy_uri?: string | null
          redirect_uris: string[]
          registration_access_token_hash?: string | null
          response_types?: string[]
          scope?: string | null
          software_id?: string | null
          software_version?: string | null
          token_endpoint_auth_method?: string
          tos_uri?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          client_name?: string | null
          client_secret_hash?: string | null
          client_uri?: string | null
          created_at?: string
          grant_types?: string[]
          id?: string
          logo_uri?: string | null
          policy_uri?: string | null
          redirect_uris?: string[]
          registration_access_token_hash?: string | null
          response_types?: string[]
          scope?: string | null
          software_id?: string | null
          software_version?: string | null
          token_endpoint_auth_method?: string
          tos_uri?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          contact_id: string | null
          created_at: string
          deal_id: string | null
          id: string
          items: Json | null
          notes: string | null
          order_number: string
          source: string | null
          status: string
          subtotal: number | null
          tax: number | null
          total: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          id?: string
          items?: Json | null
          notes?: string | null
          order_number: string
          source?: string | null
          status?: string
          subtotal?: number | null
          tax?: number | null
          total?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          deal_id?: string | null
          id?: string
          items?: Json | null
          notes?: string | null
          order_number?: string
          source?: string | null
          status?: string
          subtotal?: number | null
          tax?: number | null
          total?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_records: {
        Row: {
          amount: number
          base_currency: string | null
          base_currency_total: number | null
          contact_id: string | null
          created_at: string
          currency: string | null
          direction: string
          fx_rate_to_base: number | null
          id: string
          method: string | null
          notes: string | null
          paid_at: string | null
          project_id: string | null
          reference: string | null
          service_job_id: string | null
          slip_storage_path: string | null
          slip_url: string | null
          source_id: string | null
          source_type: string
          supplier_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          base_currency?: string | null
          base_currency_total?: number | null
          contact_id?: string | null
          created_at?: string
          currency?: string | null
          direction: string
          fx_rate_to_base?: number | null
          id?: string
          method?: string | null
          notes?: string | null
          paid_at?: string | null
          project_id?: string | null
          reference?: string | null
          service_job_id?: string | null
          slip_storage_path?: string | null
          slip_url?: string | null
          source_id?: string | null
          source_type: string
          supplier_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          base_currency?: string | null
          base_currency_total?: number | null
          contact_id?: string | null
          created_at?: string
          currency?: string | null
          direction?: string
          fx_rate_to_base?: number | null
          id?: string
          method?: string | null
          notes?: string | null
          paid_at?: string | null
          project_id?: string | null
          reference?: string | null
          service_job_id?: string | null
          slip_storage_path?: string | null
          slip_url?: string | null
          source_id?: string | null
          source_type?: string
          supplier_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_records_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_records_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_records_service_job_id_fkey"
            columns: ["service_job_id"]
            isOneToOne: false
            referencedRelation: "service_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_records_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_items: {
        Row: {
          allowance_breakdown: Json
          allowances: number
          basic_salary: number
          country_code: string | null
          created_at: string
          deductions: Json | null
          eis_employee: number
          eis_employer: number
          employee_id: string
          employer_deductions: Json | null
          epf_employee: number
          epf_employer: number
          gross: number
          id: string
          net_pay: number
          other_deductions: number
          overtime: number
          payroll_run_id: string
          pcb_tax: number
          socso_employee: number
          socso_employer: number
          updated_at: string
        }
        Insert: {
          allowance_breakdown?: Json
          allowances?: number
          basic_salary?: number
          country_code?: string | null
          created_at?: string
          deductions?: Json | null
          eis_employee?: number
          eis_employer?: number
          employee_id: string
          employer_deductions?: Json | null
          epf_employee?: number
          epf_employer?: number
          gross?: number
          id?: string
          net_pay?: number
          other_deductions?: number
          overtime?: number
          payroll_run_id: string
          pcb_tax?: number
          socso_employee?: number
          socso_employer?: number
          updated_at?: string
        }
        Update: {
          allowance_breakdown?: Json
          allowances?: number
          basic_salary?: number
          country_code?: string | null
          created_at?: string
          deductions?: Json | null
          eis_employee?: number
          eis_employer?: number
          employee_id?: string
          employer_deductions?: Json | null
          epf_employee?: number
          epf_employer?: number
          gross?: number
          id?: string
          net_pay?: number
          other_deductions?: number
          overtime?: number
          payroll_run_id?: string
          pcb_tax?: number
          socso_employee?: number
          socso_employer?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_items_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_items_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            isOneToOne: false
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_runs: {
        Row: {
          created_at: string
          id: string
          notes: string | null
          period_end: string
          period_start: string
          run_date: string | null
          status: string
          total_deductions: number
          total_gross: number
          total_net: number
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          notes?: string | null
          period_end: string
          period_start: string
          run_date?: string | null
          status?: string
          total_deductions?: number
          total_gross?: number
          total_net?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notes?: string | null
          period_end?: string
          period_start?: string
          run_date?: string | null
          status?: string
          total_deductions?: number
          total_gross?: number
          total_net?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pipeline_stages: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          order_index: number | null
          pipeline_id: string
          position: number
          type: string | null
          user_id: string | null
        }
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          order_index?: number | null
          pipeline_id: string
          position?: number
          type?: string | null
          user_id?: string | null
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          order_index?: number | null
          pipeline_id?: string
          position?: number
          type?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pipeline_stages_pipeline_id_fkey"
            columns: ["pipeline_id"]
            isOneToOne: false
            referencedRelation: "pipelines"
            referencedColumns: ["id"]
          },
        ]
      }
      pipelines: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      post_checkout_tokens: {
        Row: {
          action_link: string
          consumed_at: string | null
          created_at: string
          email: string | null
          expires_at: string
          id: string
          stripe_customer_id: string
          stripe_session_id: string | null
          user_id: string | null
        }
        Insert: {
          action_link: string
          consumed_at?: string | null
          created_at?: string
          email?: string | null
          expires_at?: string
          id?: string
          stripe_customer_id: string
          stripe_session_id?: string | null
          user_id?: string | null
        }
        Update: {
          action_link?: string
          consumed_at?: string | null
          created_at?: string
          email?: string | null
          expires_at?: string
          id?: string
          stripe_customer_id?: string
          stripe_session_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      product_brochures: {
        Row: {
          created_at: string
          file_type: string | null
          file_url: string | null
          id: string
          name: string
          product_id: string
          size_bytes: number | null
          storage_path: string
          user_id: string
        }
        Insert: {
          created_at?: string
          file_type?: string | null
          file_url?: string | null
          id?: string
          name: string
          product_id: string
          size_bytes?: number | null
          storage_path: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_type?: string | null
          file_url?: string | null
          id?: string
          name?: string
          product_id?: string
          size_bytes?: number | null
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_brochures_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_rag_chunks: {
        Row: {
          content: string
          created_at: string
          embedding: string | null
          id: string
          metadata: Json
          product_id: string
        }
        Insert: {
          content: string
          created_at?: string
          embedding?: string | null
          id?: string
          metadata?: Json
          product_id: string
        }
        Update: {
          content?: string
          created_at?: string
          embedding?: string | null
          id?: string
          metadata?: Json
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_rag_chunks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category: string | null
          created_at: string
          currency: string
          description: string | null
          documents: string[]
          id: string
          is_active: boolean
          name: string
          photos: string[]
          price: number | null
          sku: string | null
          specifications: string | null
          tags: string[] | null
          updated_at: string
          user_id: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          documents?: string[]
          id?: string
          is_active?: boolean
          name: string
          photos?: string[]
          price?: number | null
          sku?: string | null
          specifications?: string | null
          tags?: string[] | null
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          documents?: string[]
          id?: string
          is_active?: boolean
          name?: string
          photos?: string[]
          price?: number | null
          sku?: string | null
          specifications?: string | null
          tags?: string[] | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      project_cost_items: {
        Row: {
          actual_amount: number
          category: string
          created_at: string
          description: string
          estimated_amount: number
          id: string
          notes: string | null
          project_id: string
          purchase_order_id: string | null
          sort_order: number
          supplier_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          actual_amount?: number
          category?: string
          created_at?: string
          description: string
          estimated_amount?: number
          id?: string
          notes?: string | null
          project_id: string
          purchase_order_id?: string | null
          sort_order?: number
          supplier_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_amount?: number
          category?: string
          created_at?: string
          description?: string
          estimated_amount?: number
          id?: string
          notes?: string | null
          project_id?: string
          purchase_order_id?: string | null
          sort_order?: number
          supplier_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_cost_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_cost_items_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_cost_items_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      project_members: {
        Row: {
          contact_id: string | null
          employee_id: string | null
          id: string
          is_lead: boolean
          joined_at: string
          member_type: string
          project_id: string
          role: string
          user_id: string
        }
        Insert: {
          contact_id?: string | null
          employee_id?: string | null
          id?: string
          is_lead?: boolean
          joined_at?: string
          member_type: string
          project_id: string
          role?: string
          user_id: string
        }
        Update: {
          contact_id?: string | null
          employee_id?: string | null
          id?: string
          is_lead?: boolean
          joined_at?: string
          member_type?: string
          project_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_milestones: {
        Row: {
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          id: string
          project_id: string
          sort_order: number
          title: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          project_id: string
          sort_order?: number
          title: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          project_id?: string
          sort_order?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_tasks: {
        Row: {
          assignee_contact_id: string | null
          assignee_employee_id: string | null
          assignee_type: string | null
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          estimated_hours: number | null
          id: string
          milestone_id: string | null
          parent_task_id: string | null
          priority: string
          project_id: string
          sort_order: number
          start_date: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          assignee_contact_id?: string | null
          assignee_employee_id?: string | null
          assignee_type?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          id?: string
          milestone_id?: string | null
          parent_task_id?: string | null
          priority?: string
          project_id: string
          sort_order?: number
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assignee_contact_id?: string | null
          assignee_employee_id?: string | null
          assignee_type?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          estimated_hours?: number | null
          id?: string
          milestone_id?: string | null
          parent_task_id?: string | null
          priority?: string
          project_id?: string
          sort_order?: number
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_tasks_assignee_contact_id_fkey"
            columns: ["assignee_contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_assignee_employee_id_fkey"
            columns: ["assignee_employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "project_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_parent_task_id_fkey"
            columns: ["parent_task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_time_entries: {
        Row: {
          billable: boolean
          created_at: string
          description: string | null
          employee_id: string | null
          entry_date: string
          hours: number
          id: string
          project_id: string
          task_id: string | null
          user_id: string
        }
        Insert: {
          billable?: boolean
          created_at?: string
          description?: string | null
          employee_id?: string | null
          entry_date?: string
          hours: number
          id?: string
          project_id: string
          task_id?: string | null
          user_id: string
        }
        Update: {
          billable?: boolean
          created_at?: string
          description?: string | null
          employee_id?: string | null
          entry_date?: string
          hours?: number
          id?: string
          project_id?: string
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_time_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_time_entries_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "project_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          actual_end_date: string | null
          budget_actual: number | null
          budget_estimated: number | null
          contact_id: string | null
          created_at: string
          currency: string
          description: string | null
          id: string
          priority: string
          progress: number
          project_number: string
          sales_order_id: string | null
          start_date: string | null
          status: string
          tags: string[] | null
          target_end_date: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          actual_end_date?: string | null
          budget_actual?: number | null
          budget_estimated?: number | null
          contact_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          priority?: string
          progress?: number
          project_number: string
          sales_order_id?: string | null
          start_date?: string | null
          status?: string
          tags?: string[] | null
          target_end_date?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_end_date?: string | null
          budget_actual?: number | null
          budget_estimated?: number | null
          contact_id?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          priority?: string
          progress?: number
          project_number?: string
          sales_order_id?: string | null
          start_date?: string | null
          status?: string
          tags?: string[] | null
          target_end_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_sales_order_id_fkey"
            columns: ["sales_order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_items: {
        Row: {
          created_at: string
          description: string
          discount_pct: number | null
          id: string
          item_id: string | null
          purchase_order_id: string
          qty: number
          received_qty: number | null
          tax_code: string | null
          tax_rate: number | null
          total: number | null
          unit_price: number
          user_id: string
        }
        Insert: {
          created_at?: string
          description: string
          discount_pct?: number | null
          id?: string
          item_id?: string | null
          purchase_order_id: string
          qty?: number
          received_qty?: number | null
          tax_code?: string | null
          tax_rate?: number | null
          total?: number | null
          unit_price?: number
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          discount_pct?: number | null
          id?: string
          item_id?: string | null
          purchase_order_id?: string
          qty?: number
          received_qty?: number | null
          tax_code?: string | null
          tax_rate?: number | null
          total?: number | null
          unit_price?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          amount_paid: number
          approval_status: string
          approved_at: string | null
          approved_at_ts: string | null
          approved_by: string | null
          approved_by_name: string | null
          base_currency: string | null
          base_currency_total: number | null
          budget_code: string | null
          cost_center: string | null
          created_at: string
          currency: string | null
          expected_date: string | null
          freight_charges: number | null
          fx_rate_to_base: number | null
          id: string
          notes: string | null
          order_date: string | null
          po_number: string
          project_id: string | null
          service_job_id: string | null
          shipping_address: string | null
          status: string
          subtotal: number | null
          supplier_id: string | null
          tax: number | null
          total: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_paid?: number
          approval_status?: string
          approved_at?: string | null
          approved_at_ts?: string | null
          approved_by?: string | null
          approved_by_name?: string | null
          base_currency?: string | null
          base_currency_total?: number | null
          budget_code?: string | null
          cost_center?: string | null
          created_at?: string
          currency?: string | null
          expected_date?: string | null
          freight_charges?: number | null
          fx_rate_to_base?: number | null
          id?: string
          notes?: string | null
          order_date?: string | null
          po_number: string
          project_id?: string | null
          service_job_id?: string | null
          shipping_address?: string | null
          status?: string
          subtotal?: number | null
          supplier_id?: string | null
          tax?: number | null
          total?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_paid?: number
          approval_status?: string
          approved_at?: string | null
          approved_at_ts?: string | null
          approved_by?: string | null
          approved_by_name?: string | null
          base_currency?: string | null
          base_currency_total?: number | null
          budget_code?: string | null
          cost_center?: string | null
          created_at?: string
          currency?: string | null
          expected_date?: string | null
          freight_charges?: number | null
          fx_rate_to_base?: number | null
          id?: string
          notes?: string | null
          order_date?: string | null
          po_number?: string
          project_id?: string | null
          service_job_id?: string | null
          shipping_address?: string | null
          status?: string
          subtotal?: number | null
          supplier_id?: string | null
          tax?: number | null
          total?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_service_job_id_fkey"
            columns: ["service_job_id"]
            isOneToOne: false
            referencedRelation: "service_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      quotation_items: {
        Row: {
          created_at: string
          description: string
          discount: number | null
          id: string
          product_id: string | null
          quantity: number
          quotation_id: string
          sort_order: number | null
          subtotal: number
          tax_rate: number | null
          unit_price: number
        }
        Insert: {
          created_at?: string
          description: string
          discount?: number | null
          id?: string
          product_id?: string | null
          quantity?: number
          quotation_id: string
          sort_order?: number | null
          subtotal?: number
          tax_rate?: number | null
          unit_price?: number
        }
        Update: {
          created_at?: string
          description?: string
          discount?: number | null
          id?: string
          product_id?: string | null
          quantity?: number
          quotation_id?: string
          sort_order?: number | null
          subtotal?: number
          tax_rate?: number | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "quotation_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotation_items_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotations: {
        Row: {
          accepted_at: string | null
          base_currency: string | null
          base_currency_total: number | null
          contact_company: string | null
          contact_email: string | null
          contact_id: string | null
          contact_name: string | null
          contact_phone: string | null
          converted_to_so_id: string | null
          created_at: string
          currency: string
          discount_type: string | null
          discount_value: number | null
          footer_html: string | null
          fx_rate_to_base: number | null
          header_html: string | null
          id: string
          notes: string | null
          project_id: string | null
          quotation_number: string
          rejected_at: string | null
          sent_at: string | null
          service_job_id: string | null
          status: string
          subtotal: number
          tax_amount: number | null
          tax_rate: number | null
          template: string | null
          terms: string | null
          title: string
          total: number
          updated_at: string
          user_id: string
          valid_until: string | null
          viewed_at: string | null
        }
        Insert: {
          accepted_at?: string | null
          base_currency?: string | null
          base_currency_total?: number | null
          contact_company?: string | null
          contact_email?: string | null
          contact_id?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          converted_to_so_id?: string | null
          created_at?: string
          currency?: string
          discount_type?: string | null
          discount_value?: number | null
          footer_html?: string | null
          fx_rate_to_base?: number | null
          header_html?: string | null
          id?: string
          notes?: string | null
          project_id?: string | null
          quotation_number: string
          rejected_at?: string | null
          sent_at?: string | null
          service_job_id?: string | null
          status?: string
          subtotal?: number
          tax_amount?: number | null
          tax_rate?: number | null
          template?: string | null
          terms?: string | null
          title: string
          total?: number
          updated_at?: string
          user_id: string
          valid_until?: string | null
          viewed_at?: string | null
        }
        Update: {
          accepted_at?: string | null
          base_currency?: string | null
          base_currency_total?: number | null
          contact_company?: string | null
          contact_email?: string | null
          contact_id?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          converted_to_so_id?: string | null
          created_at?: string
          currency?: string
          discount_type?: string | null
          discount_value?: number | null
          footer_html?: string | null
          fx_rate_to_base?: number | null
          header_html?: string | null
          id?: string
          notes?: string | null
          project_id?: string | null
          quotation_number?: string
          rejected_at?: string | null
          sent_at?: string | null
          service_job_id?: string | null
          status?: string
          subtotal?: number
          tax_amount?: number | null
          tax_rate?: number | null
          template?: string | null
          terms?: string | null
          title?: string
          total?: number
          updated_at?: string
          user_id?: string
          valid_until?: string | null
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_converted_to_so_id_fkey"
            columns: ["converted_to_so_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_service_job_id_fkey"
            columns: ["service_job_id"]
            isOneToOne: false
            referencedRelation: "service_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      reconciliation_rules: {
        Row: {
          account_id: string | null
          category: string | null
          contact_id: string | null
          created_at: string | null
          id: string
          is_active: boolean | null
          pattern: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          category?: string | null
          contact_id?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          pattern: string
          user_id: string
        }
        Update: {
          account_id?: string | null
          category?: string | null
          contact_id?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          pattern?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconciliation_rules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_expenses: {
        Row: {
          account_code: string | null
          amount: number
          auto_create_claim: boolean
          auto_create_payment: boolean
          category: string
          created_at: string
          currency: string
          description: string | null
          end_date: string | null
          frequency: string
          id: string
          is_active: boolean
          last_processed_date: string | null
          name: string
          next_due_date: string | null
          notes: string | null
          payment_method: string | null
          project_id: string | null
          start_date: string
          supplier_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          account_code?: string | null
          amount: number
          auto_create_claim?: boolean
          auto_create_payment?: boolean
          category?: string
          created_at?: string
          currency?: string
          description?: string | null
          end_date?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          last_processed_date?: string | null
          name: string
          next_due_date?: string | null
          notes?: string | null
          payment_method?: string | null
          project_id?: string | null
          start_date: string
          supplier_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          account_code?: string | null
          amount?: number
          auto_create_claim?: boolean
          auto_create_payment?: boolean
          category?: string
          created_at?: string
          currency?: string
          description?: string | null
          end_date?: string | null
          frequency?: string
          id?: string
          is_active?: boolean
          last_processed_date?: string | null
          name?: string
          next_due_date?: string | null
          notes?: string | null
          payment_method?: string | null
          project_id?: string | null
          start_date?: string
          supplier_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_expenses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_expenses_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_order_items: {
        Row: {
          created_at: string
          description: string
          discount_pct: number | null
          id: string
          item_id: string | null
          product_id: string | null
          qty: number
          sales_order_id: string
          total: number | null
          unit_price: number
          user_id: string
        }
        Insert: {
          created_at?: string
          description: string
          discount_pct?: number | null
          id?: string
          item_id?: string | null
          product_id?: string | null
          qty?: number
          sales_order_id: string
          total?: number | null
          unit_price?: number
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          discount_pct?: number | null
          id?: string
          item_id?: string | null
          product_id?: string | null
          qty?: number
          sales_order_id?: string
          total?: number | null
          unit_price?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_order_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_order_items_sales_order_id_fkey"
            columns: ["sales_order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_orders: {
        Row: {
          amount_paid: number
          automation_flags: Json | null
          base_currency: string | null
          base_currency_total: number | null
          billing_address: string | null
          carrier: string | null
          contact_id: string | null
          created_at: string
          currency: string | null
          customer_po_number: string | null
          deal_id: string | null
          delivery_date: string | null
          dining_mode: string | null
          discount: number | null
          freight_charges: number
          fx_rate_to_base: number | null
          guest_count: number | null
          id: string
          notes: string | null
          order_date: string | null
          order_source: string
          paid_at: string | null
          payment_slip_path: string | null
          payment_slip_url: string | null
          payment_terms: string | null
          priority: string | null
          reference_number: string | null
          salesperson: string | null
          shipping_address: string | null
          so_number: string
          stage_id: string | null
          status: string
          subtotal: number | null
          table_code: string | null
          tax: number | null
          total: number | null
          tracking_number: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_paid?: number
          automation_flags?: Json | null
          base_currency?: string | null
          base_currency_total?: number | null
          billing_address?: string | null
          carrier?: string | null
          contact_id?: string | null
          created_at?: string
          currency?: string | null
          customer_po_number?: string | null
          deal_id?: string | null
          delivery_date?: string | null
          dining_mode?: string | null
          discount?: number | null
          freight_charges?: number
          fx_rate_to_base?: number | null
          guest_count?: number | null
          id?: string
          notes?: string | null
          order_date?: string | null
          order_source?: string
          paid_at?: string | null
          payment_slip_path?: string | null
          payment_slip_url?: string | null
          payment_terms?: string | null
          priority?: string | null
          reference_number?: string | null
          salesperson?: string | null
          shipping_address?: string | null
          so_number: string
          stage_id?: string | null
          status?: string
          subtotal?: number | null
          table_code?: string | null
          tax?: number | null
          total?: number | null
          tracking_number?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_paid?: number
          automation_flags?: Json | null
          base_currency?: string | null
          base_currency_total?: number | null
          billing_address?: string | null
          carrier?: string | null
          contact_id?: string | null
          created_at?: string
          currency?: string | null
          customer_po_number?: string | null
          deal_id?: string | null
          delivery_date?: string | null
          dining_mode?: string | null
          discount?: number | null
          freight_charges?: number
          fx_rate_to_base?: number | null
          guest_count?: number | null
          id?: string
          notes?: string | null
          order_date?: string | null
          order_source?: string
          paid_at?: string | null
          payment_slip_path?: string | null
          payment_slip_url?: string | null
          payment_terms?: string | null
          priority?: string | null
          reference_number?: string | null
          salesperson?: string | null
          shipping_address?: string | null
          so_number?: string
          stage_id?: string | null
          status?: string
          subtotal?: number | null
          table_code?: string | null
          tax?: number | null
          total?: number | null
          tracking_number?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_orders_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      service_assignments: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          role: string
          service_job_id: string
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          role?: string
          service_job_id: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          role?: string
          service_job_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_assignments_service_job_id_fkey"
            columns: ["service_job_id"]
            isOneToOne: false
            referencedRelation: "service_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      service_jobs: {
        Row: {
          actual_end: string | null
          actual_start: string | null
          contact_id: string | null
          created_at: string
          description: string | null
          id: string
          notes: string | null
          priority: string
          project_id: string | null
          sales_order_id: string | null
          scheduled_date: string | null
          scheduled_end: string | null
          scheduled_start: string | null
          service_address: string | null
          service_type: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          actual_end?: string | null
          actual_start?: string | null
          contact_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          notes?: string | null
          priority?: string
          project_id?: string | null
          sales_order_id?: string | null
          scheduled_date?: string | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          service_address?: string | null
          service_type?: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_end?: string | null
          actual_start?: string | null
          contact_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          notes?: string | null
          priority?: string
          project_id?: string | null
          sales_order_id?: string | null
          scheduled_date?: string | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          service_address?: string | null
          service_type?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_jobs_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_jobs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_jobs_sales_order_id_fkey"
            columns: ["sales_order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      shipment_trackings: {
        Row: {
          carrier: string
          carrier_code: string | null
          created_at: string
          current_status: string
          estimated_delivery: string | null
          id: string
          last_checked_at: string | null
          raw_response: Json | null
          sales_order_id: string
          tracking_events: Json
          tracking_number: string
          tracking_url: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          carrier: string
          carrier_code?: string | null
          created_at?: string
          current_status?: string
          estimated_delivery?: string | null
          id?: string
          last_checked_at?: string | null
          raw_response?: Json | null
          sales_order_id: string
          tracking_events?: Json
          tracking_number: string
          tracking_url?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          carrier?: string
          carrier_code?: string | null
          created_at?: string
          current_status?: string
          estimated_delivery?: string | null
          id?: string
          last_checked_at?: string | null
          raw_response?: Json | null
          sales_order_id?: string
          tracking_events?: Json
          tracking_number?: string
          tracking_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipment_trackings_sales_order_id_fkey"
            columns: ["sales_order_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_count_items: {
        Row: {
          counted_qty: number | null
          created_at: string
          expected_qty: number | null
          id: string
          item_id: string
          notes: string | null
          stock_count_id: string
          user_id: string
        }
        Insert: {
          counted_qty?: number | null
          created_at?: string
          expected_qty?: number | null
          id?: string
          item_id: string
          notes?: string | null
          stock_count_id: string
          user_id: string
        }
        Update: {
          counted_qty?: number | null
          created_at?: string
          expected_qty?: number | null
          id?: string
          item_id?: string
          notes?: string | null
          stock_count_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_count_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_count_items_stock_count_id_fkey"
            columns: ["stock_count_id"]
            isOneToOne: false
            referencedRelation: "stock_counts"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_counts: {
        Row: {
          count_date: string | null
          count_number: string
          created_at: string
          id: string
          notes: string | null
          status: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          count_date?: string | null
          count_number: string
          created_at?: string
          id?: string
          notes?: string | null
          status?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          count_date?: string | null
          count_number?: string
          created_at?: string
          id?: string
          notes?: string | null
          status?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      stripe_webhook_events: {
        Row: {
          created_at: string
          error_message: string | null
          event_id: string
          event_type: string
          processed_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          event_id: string
          event_type: string
          processed_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          event_id?: string
          event_type?: string
          processed_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      subscription_plans: {
        Row: {
          credits: number
          id: string
          name: string
          price_usd: number
          stripe_price_id: string
        }
        Insert: {
          credits: number
          id: string
          name: string
          price_usd: number
          stripe_price_id: string
        }
        Update: {
          credits?: number
          id?: string
          name?: string
          price_usd?: number
          stripe_price_id?: string
        }
        Relationships: []
      }
      supplier_products: {
        Row: {
          created_at: string
          id: string
          product_id: string
          supplier_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          supplier_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          supplier_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          address_line_1: string | null
          address_line_2: string | null
          bank_account: string | null
          category: string | null
          city: string | null
          code: string | null
          contact_name: string | null
          country: string | null
          country_code: string | null
          created_at: string
          credit_limit: number | null
          currency: string | null
          email: string | null
          id: string
          is_active: boolean | null
          lead_time_days: number | null
          name: string
          notes: string | null
          payment_terms: string | null
          phone: string | null
          postal_code: string | null
          preferred_language: string | null
          state_region: string | null
          tax_id: string | null
          tax_id_country: string | null
          tax_id_valid: boolean | null
          tax_id_validated_at: string | null
          updated_at: string
          user_id: string
          website: string | null
        }
        Insert: {
          address?: string | null
          address_line_1?: string | null
          address_line_2?: string | null
          bank_account?: string | null
          category?: string | null
          city?: string | null
          code?: string | null
          contact_name?: string | null
          country?: string | null
          country_code?: string | null
          created_at?: string
          credit_limit?: number | null
          currency?: string | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          lead_time_days?: number | null
          name: string
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_language?: string | null
          state_region?: string | null
          tax_id?: string | null
          tax_id_country?: string | null
          tax_id_valid?: boolean | null
          tax_id_validated_at?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
        }
        Update: {
          address?: string | null
          address_line_1?: string | null
          address_line_2?: string | null
          bank_account?: string | null
          category?: string | null
          city?: string | null
          code?: string | null
          contact_name?: string | null
          country?: string | null
          country_code?: string | null
          created_at?: string
          credit_limit?: number | null
          currency?: string | null
          email?: string | null
          id?: string
          is_active?: boolean | null
          lead_time_days?: number | null
          name?: string
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
          postal_code?: string | null
          preferred_language?: string | null
          state_region?: string | null
          tax_id?: string | null
          tax_id_country?: string | null
          tax_id_valid?: boolean | null
          tax_id_validated_at?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
        }
        Relationships: []
      }
      tax_id_verifications: {
        Row: {
          address_match: string | null
          country_code: string
          id: string
          is_valid: boolean
          name_match: string | null
          raw_response: Json | null
          scope: string
          scope_id: string | null
          source: string
          tax_id: string
          user_id: string
          verified_at: string
        }
        Insert: {
          address_match?: string | null
          country_code: string
          id?: string
          is_valid: boolean
          name_match?: string | null
          raw_response?: Json | null
          scope: string
          scope_id?: string | null
          source: string
          tax_id: string
          user_id: string
          verified_at?: string
        }
        Update: {
          address_match?: string | null
          country_code?: string
          id?: string
          is_valid?: boolean
          name_match?: string | null
          raw_response?: Json | null
          scope?: string
          scope_id?: string | null
          source?: string
          tax_id?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
      tax_invoice_lines: {
        Row: {
          classification: string | null
          created_at: string
          description: string
          discount_amount: number | null
          discount_pct: number | null
          id: string
          line_number: number
          metadata: Json | null
          product_id: string | null
          qty: number
          subtotal: number
          tax_amount: number | null
          tax_invoice_id: string
          tax_rate: number | null
          tax_rate_code: string | null
          total: number
          unit_price: number
          user_id: string
        }
        Insert: {
          classification?: string | null
          created_at?: string
          description: string
          discount_amount?: number | null
          discount_pct?: number | null
          id?: string
          line_number?: number
          metadata?: Json | null
          product_id?: string | null
          qty?: number
          subtotal?: number
          tax_amount?: number | null
          tax_invoice_id: string
          tax_rate?: number | null
          tax_rate_code?: string | null
          total?: number
          unit_price?: number
          user_id: string
        }
        Update: {
          classification?: string | null
          created_at?: string
          description?: string
          discount_amount?: number | null
          discount_pct?: number | null
          id?: string
          line_number?: number
          metadata?: Json | null
          product_id?: string | null
          qty?: number
          subtotal?: number
          tax_amount?: number | null
          tax_invoice_id?: string
          tax_rate?: number | null
          tax_rate_code?: string | null
          total?: number
          unit_price?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tax_invoice_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tax_invoice_lines_tax_invoice_id_fkey"
            columns: ["tax_invoice_id"]
            isOneToOne: false
            referencedRelation: "tax_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      tax_invoices: {
        Row: {
          base_currency: string | null
          base_currency_total: number | null
          buyer_address: string | null
          buyer_email: string | null
          buyer_name: string | null
          buyer_registration: string | null
          buyer_tin: string | null
          cancelled_at: string | null
          country_code: string
          created_at: string
          currency: string | null
          due_date: string | null
          exchange_rate: number | null
          fx_rate_to_base: number | null
          govt_long_id: string | null
          govt_status: string | null
          govt_submission_url: string | null
          govt_uuid: string | null
          govt_validation_message: string | null
          id: string
          invoice_date: string | null
          invoice_number: string
          invoice_type: string
          metadata: Json | null
          notes: string | null
          project_id: string | null
          reference_invoice_id: string | null
          seller_address: string | null
          seller_msic: string | null
          seller_name: string | null
          seller_registration: string | null
          seller_tin: string | null
          service_job_id: string | null
          source_id: string | null
          source_type: string | null
          submitted_at: string | null
          subtotal: number
          tax_type: string
          total: number
          total_discount: number | null
          total_tax: number
          updated_at: string
          user_id: string
          validated_at: string | null
        }
        Insert: {
          base_currency?: string | null
          base_currency_total?: number | null
          buyer_address?: string | null
          buyer_email?: string | null
          buyer_name?: string | null
          buyer_registration?: string | null
          buyer_tin?: string | null
          cancelled_at?: string | null
          country_code: string
          created_at?: string
          currency?: string | null
          due_date?: string | null
          exchange_rate?: number | null
          fx_rate_to_base?: number | null
          govt_long_id?: string | null
          govt_status?: string | null
          govt_submission_url?: string | null
          govt_uuid?: string | null
          govt_validation_message?: string | null
          id?: string
          invoice_date?: string | null
          invoice_number: string
          invoice_type?: string
          metadata?: Json | null
          notes?: string | null
          project_id?: string | null
          reference_invoice_id?: string | null
          seller_address?: string | null
          seller_msic?: string | null
          seller_name?: string | null
          seller_registration?: string | null
          seller_tin?: string | null
          service_job_id?: string | null
          source_id?: string | null
          source_type?: string | null
          submitted_at?: string | null
          subtotal?: number
          tax_type: string
          total?: number
          total_discount?: number | null
          total_tax?: number
          updated_at?: string
          user_id: string
          validated_at?: string | null
        }
        Update: {
          base_currency?: string | null
          base_currency_total?: number | null
          buyer_address?: string | null
          buyer_email?: string | null
          buyer_name?: string | null
          buyer_registration?: string | null
          buyer_tin?: string | null
          cancelled_at?: string | null
          country_code?: string
          created_at?: string
          currency?: string | null
          due_date?: string | null
          exchange_rate?: number | null
          fx_rate_to_base?: number | null
          govt_long_id?: string | null
          govt_status?: string | null
          govt_submission_url?: string | null
          govt_uuid?: string | null
          govt_validation_message?: string | null
          id?: string
          invoice_date?: string | null
          invoice_number?: string
          invoice_type?: string
          metadata?: Json | null
          notes?: string | null
          project_id?: string | null
          reference_invoice_id?: string | null
          seller_address?: string | null
          seller_msic?: string | null
          seller_name?: string | null
          seller_registration?: string | null
          seller_tin?: string | null
          service_job_id?: string | null
          source_id?: string | null
          source_type?: string | null
          submitted_at?: string | null
          subtotal?: number
          tax_type?: string
          total?: number
          total_discount?: number | null
          total_tax?: number
          updated_at?: string
          user_id?: string
          validated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tax_invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tax_invoices_reference_invoice_id_fkey"
            columns: ["reference_invoice_id"]
            isOneToOne: false
            referencedRelation: "tax_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tax_invoices_service_job_id_fkey"
            columns: ["service_job_id"]
            isOneToOne: false
            referencedRelation: "service_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      tax_rates: {
        Row: {
          applies_to: string | null
          code: string
          country_code: string
          created_at: string
          id: string
          is_active: boolean | null
          metadata: Json | null
          name: string
          rate: number
          tax_type: string
          user_id: string
        }
        Insert: {
          applies_to?: string | null
          code: string
          country_code: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          metadata?: Json | null
          name: string
          rate?: number
          tax_type: string
          user_id: string
        }
        Update: {
          applies_to?: string | null
          code?: string
          country_code?: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          metadata?: Json | null
          name?: string
          rate?: number
          tax_type?: string
          user_id?: string
        }
        Relationships: []
      }
      tax_registrations: {
        Row: {
          business_activity_desc: string | null
          business_address: string | null
          business_name: string
          country_code: string
          created_at: string
          id: string
          is_active: boolean | null
          metadata: Json | null
          msic_code: string | null
          registration_number: string
          tax_type: string
          updated_at: string
          user_id: string
        }
        Insert: {
          business_activity_desc?: string | null
          business_address?: string | null
          business_name: string
          country_code: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          metadata?: Json | null
          msic_code?: string | null
          registration_number: string
          tax_type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          business_activity_desc?: string | null
          business_address?: string | null
          business_name?: string
          country_code?: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          metadata?: Json | null
          msic_code?: string | null
          registration_number?: string
          tax_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tax_returns: {
        Row: {
          country_code: string
          created_at: string
          due_date: string | null
          filed_at: string | null
          filing_status: string | null
          id: string
          invoice_count: number | null
          metadata: Json | null
          net_tax_payable: number | null
          notes: string | null
          period_end: string
          period_start: string
          reference_number: string | null
          tax_type: string
          total_input_tax: number | null
          total_output_tax: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          country_code: string
          created_at?: string
          due_date?: string | null
          filed_at?: string | null
          filing_status?: string | null
          id?: string
          invoice_count?: number | null
          metadata?: Json | null
          net_tax_payable?: number | null
          notes?: string | null
          period_end: string
          period_start: string
          reference_number?: string | null
          tax_type: string
          total_input_tax?: number | null
          total_output_tax?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          country_code?: string
          created_at?: string
          due_date?: string | null
          filed_at?: string | null
          filing_status?: string | null
          id?: string
          invoice_count?: number | null
          metadata?: Json | null
          net_tax_payable?: number | null
          notes?: string | null
          period_end?: string
          period_start?: string
          reference_number?: string | null
          tax_type?: string
          total_input_tax?: number | null
          total_output_tax?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tax_submissions: {
        Row: {
          action: string
          country_code: string
          created_at: string
          error_message: string | null
          http_status: number | null
          id: string
          request_payload: Json | null
          response_payload: Json | null
          status: string
          tax_invoice_id: string
          user_id: string
        }
        Insert: {
          action: string
          country_code: string
          created_at?: string
          error_message?: string | null
          http_status?: number | null
          id?: string
          request_payload?: Json | null
          response_payload?: Json | null
          status?: string
          tax_invoice_id: string
          user_id: string
        }
        Update: {
          action?: string
          country_code?: string
          created_at?: string
          error_message?: string | null
          http_status?: number | null
          id?: string
          request_payload?: Json | null
          response_payload?: Json | null
          status?: string
          tax_invoice_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tax_submissions_tax_invoice_id_fkey"
            columns: ["tax_invoice_id"]
            isOneToOne: false
            referencedRelation: "tax_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      user_calendar_events: {
        Row: {
          all_day: boolean
          calendar_id: string
          created_at: string
          description: string | null
          end_at: string | null
          id: string
          location: string | null
          start_at: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          all_day?: boolean
          calendar_id: string
          created_at?: string
          description?: string | null
          end_at?: string | null
          id?: string
          location?: string | null
          start_at: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          all_day?: boolean
          calendar_id?: string
          created_at?: string
          description?: string | null
          end_at?: string | null
          id?: string
          location?: string | null
          start_at?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_calendar_events_calendar_id_fkey"
            columns: ["calendar_id"]
            isOneToOne: false
            referencedRelation: "user_calendars"
            referencedColumns: ["id"]
          },
        ]
      }
      user_calendars: {
        Row: {
          color: string
          created_at: string
          id: string
          is_default: boolean
          is_visible: boolean
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          is_default?: boolean
          is_visible?: boolean
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          is_default?: boolean
          is_visible?: boolean
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_integrations: {
        Row: {
          created_at: string
          credentials: Json | null
          id: string
          is_active: boolean | null
          provider: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          credentials?: Json | null
          id?: string
          is_active?: boolean | null
          provider: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          credentials?: Json | null
          id?: string
          is_active?: boolean | null
          provider?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read: boolean
          title: string
          type: string | null
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          type?: string | null
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title?: string
          type?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          ai_api_key_encrypted: string | null
          ai_custom_base_url: string | null
          ai_custom_embedding_model: string | null
          ai_custom_model: string | null
          ai_model_preference: string | null
          ai_provider: string | null
          automation_settings: Json | null
          avatar_url: string | null
          business_type: string | null
          company_address: string | null
          company_country_code: string | null
          company_email: string | null
          company_logo_url: string | null
          company_name: string | null
          company_phone: string | null
          company_registration: string | null
          company_tax_id: string | null
          country_code: string | null
          created_at: string
          custom_ai_prompt: string | null
          default_advisor: string | null
          default_currency: string | null
          document_settings: Json
          email_ai_prompt: string | null
          employee_size: string | null
          fiscal_year_start_month: number | null
          full_name: string | null
          id: string
          industry: string | null
          is_admin: boolean
          lang_pref: string | null
          locale: string | null
          module_settings: Json | null
          must_change_password: boolean
          notification_settings: Json | null
          onboarding_completed: boolean
          payment_gateway_credentials: Json | null
          payment_gateway_id: string | null
          quotation_settings: Json | null
          rag_top_k: number | null
          storage_addon_gb: number
          storage_addon_subscription_id: string | null
          storage_quota_gb: number
          storage_used_bytes: number
          tax_api_config: Json | null
          tax_inclusive_pricing: boolean | null
          timezone: string | null
          whatsapp_ai_prompt: string | null
        }
        Insert: {
          ai_api_key_encrypted?: string | null
          ai_custom_base_url?: string | null
          ai_custom_embedding_model?: string | null
          ai_custom_model?: string | null
          ai_model_preference?: string | null
          ai_provider?: string | null
          automation_settings?: Json | null
          avatar_url?: string | null
          business_type?: string | null
          company_address?: string | null
          company_country_code?: string | null
          company_email?: string | null
          company_logo_url?: string | null
          company_name?: string | null
          company_phone?: string | null
          company_registration?: string | null
          company_tax_id?: string | null
          country_code?: string | null
          created_at?: string
          custom_ai_prompt?: string | null
          default_advisor?: string | null
          default_currency?: string | null
          document_settings?: Json
          email_ai_prompt?: string | null
          employee_size?: string | null
          fiscal_year_start_month?: number | null
          full_name?: string | null
          id: string
          industry?: string | null
          is_admin?: boolean
          lang_pref?: string | null
          locale?: string | null
          module_settings?: Json | null
          must_change_password?: boolean
          notification_settings?: Json | null
          onboarding_completed?: boolean
          payment_gateway_credentials?: Json | null
          payment_gateway_id?: string | null
          quotation_settings?: Json | null
          rag_top_k?: number | null
          storage_addon_gb?: number
          storage_addon_subscription_id?: string | null
          storage_quota_gb?: number
          storage_used_bytes?: number
          tax_api_config?: Json | null
          tax_inclusive_pricing?: boolean | null
          timezone?: string | null
          whatsapp_ai_prompt?: string | null
        }
        Update: {
          ai_api_key_encrypted?: string | null
          ai_custom_base_url?: string | null
          ai_custom_embedding_model?: string | null
          ai_custom_model?: string | null
          ai_model_preference?: string | null
          ai_provider?: string | null
          automation_settings?: Json | null
          avatar_url?: string | null
          business_type?: string | null
          company_address?: string | null
          company_country_code?: string | null
          company_email?: string | null
          company_logo_url?: string | null
          company_name?: string | null
          company_phone?: string | null
          company_registration?: string | null
          company_tax_id?: string | null
          country_code?: string | null
          created_at?: string
          custom_ai_prompt?: string | null
          default_advisor?: string | null
          default_currency?: string | null
          document_settings?: Json
          email_ai_prompt?: string | null
          employee_size?: string | null
          fiscal_year_start_month?: number | null
          full_name?: string | null
          id?: string
          industry?: string | null
          is_admin?: boolean
          lang_pref?: string | null
          locale?: string | null
          module_settings?: Json | null
          must_change_password?: boolean
          notification_settings?: Json | null
          onboarding_completed?: boolean
          payment_gateway_credentials?: Json | null
          payment_gateway_id?: string | null
          quotation_settings?: Json | null
          rag_top_k?: number | null
          storage_addon_gb?: number
          storage_addon_subscription_id?: string | null
          storage_quota_gb?: number
          storage_used_bytes?: number
          tax_api_config?: Json | null
          tax_inclusive_pricing?: boolean | null
          timezone?: string | null
          whatsapp_ai_prompt?: string | null
        }
        Relationships: []
      }
      user_subscriptions: {
        Row: {
          created_at: string
          current_period_end: string | null
          id: string
          plan_id: string | null
          status: string
          stripe_account_id: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan_id?: string | null
          status?: string
          stripe_account_id?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan_id?: string | null
          status?: string
          stripe_account_id?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cleanup_mcp_audit: { Args: never; Returns: Json }
      cleanup_orphan_signups: { Args: never; Returns: Json }
      create_confirmed_user: {
        Args: { p_display_name?: string; p_email: string; p_password: string }
        Returns: undefined
      }
      grant_limited_lifetime_access: {
        Args: {
          p_stripe_customer_id: string
          p_total?: number
          p_user_id: string
        }
        Returns: {
          granted: boolean
          reason: string
          remaining: number
          sold: number
        }[]
      }
      increment_storage_used: {
        Args: { p_bytes: number; p_user_id: string }
        Returns: undefined
      }
      match_contact_rag: {
        Args: {
          match_contact_id: string
          match_count: number
          match_threshold: number
          query_embedding: string
        }
        Returns: {
          content: string
          id: string
          metadata: Json
          similarity: number
        }[]
      }
      match_product_rag: {
        Args: {
          match_count: number
          match_threshold: number
          match_user_id: string
          query_embedding: string
        }
        Returns: {
          content: string
          id: string
          metadata: Json
          similarity: number
        }[]
      }
      purge_expired_oauth_codes: { Args: never; Returns: undefined }
      search_documents: {
        Args: {
          p_contact_id?: string
          p_match_count?: number
          p_query_embedding: string
          p_user_id: string
        }
        Returns: {
          chunk_text: string
          id: string
          metadata: Json
          similarity: number
        }[]
      }
      search_products: {
        Args: {
          p_match_count?: number
          p_query_embedding: string
          p_user_id: string
        }
        Returns: {
          content: string
          id: string
          metadata: Json
          product_id: string
          similarity: number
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
