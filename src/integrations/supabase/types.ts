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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      ai_repository: {
        Row: {
          appointment_id: string | null
          content: Json
          created_at: string
          created_by: string | null
          id: string
          kind: string
          patient_id: string
          title: string
        }
        Insert: {
          appointment_id?: string | null
          content: Json
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          patient_id: string
          title: string
        }
        Update: {
          appointment_id?: string | null
          content?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          patient_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_repository_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_repository_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "ai_repository_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_name_backup_20260923: {
        Row: {
          captured_at: string | null
          id: string | null
          patient_id: string | null
          patient_name: string | null
        }
        Insert: {
          captured_at?: string | null
          id?: string | null
          patient_id?: string | null
          patient_name?: string | null
        }
        Update: {
          captured_at?: string | null
          id?: string | null
          patient_id?: string | null
          patient_name?: string | null
        }
        Relationships: []
      }
      appointment_sticky_notes: {
        Row: {
          appointment_id: string
          content: string
          created_at: string
          created_by: string | null
          id: string
          sf_id: string | null
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          appointment_id: string
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          sf_id?: string | null
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          appointment_id?: string
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          sf_id?: string | null
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointment_sticky_notes_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_sticky_notes_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
        ]
      }
      appointments: {
        Row: {
          app_edited_at: string | null
          appointment_type: string
          consultation_reasons: string[] | null
          consultation_type: string | null
          created_at: string
          created_by: string | null
          doctor_name: string | null
          end_time: string
          id: string
          is_recurring: boolean | null
          owner_id: string | null
          parent_appointment_id: string | null
          patient_id: string | null
          patient_name: string | null
          problem_area_ids: string[] | null
          reason_for_consultation: string | null
          recurrence_end_date: string | null
          recurrence_pattern: string | null
          service: string
          sf_id: string | null
          source: string | null
          staff_id: string | null
          start_time: string
          status: string
          survey_template_id: string | null
          therapist_id: string | null
          therapist_ids: string[]
          therapist_name: string | null
          updated_at: string
          updated_by: string | null
          visit_status: string | null
        }
        Insert: {
          app_edited_at?: string | null
          appointment_type?: string
          consultation_reasons?: string[] | null
          consultation_type?: string | null
          created_at?: string
          created_by?: string | null
          doctor_name?: string | null
          end_time: string
          id?: string
          is_recurring?: boolean | null
          owner_id?: string | null
          parent_appointment_id?: string | null
          patient_id?: string | null
          patient_name?: string | null
          problem_area_ids?: string[] | null
          reason_for_consultation?: string | null
          recurrence_end_date?: string | null
          recurrence_pattern?: string | null
          service: string
          sf_id?: string | null
          source?: string | null
          staff_id?: string | null
          start_time: string
          status?: string
          survey_template_id?: string | null
          therapist_id?: string | null
          therapist_ids?: string[]
          therapist_name?: string | null
          updated_at?: string
          updated_by?: string | null
          visit_status?: string | null
        }
        Update: {
          app_edited_at?: string | null
          appointment_type?: string
          consultation_reasons?: string[] | null
          consultation_type?: string | null
          created_at?: string
          created_by?: string | null
          doctor_name?: string | null
          end_time?: string
          id?: string
          is_recurring?: boolean | null
          owner_id?: string | null
          parent_appointment_id?: string | null
          patient_id?: string | null
          patient_name?: string | null
          problem_area_ids?: string[] | null
          reason_for_consultation?: string | null
          recurrence_end_date?: string | null
          recurrence_pattern?: string | null
          service?: string
          sf_id?: string | null
          source?: string | null
          staff_id?: string | null
          start_time?: string
          status?: string
          survey_template_id?: string | null
          therapist_id?: string | null
          therapist_ids?: string[]
          therapist_name?: string | null
          updated_at?: string
          updated_by?: string | null
          visit_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_parent_appointment_id_fkey"
            columns: ["parent_appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_parent_appointment_id_fkey"
            columns: ["parent_appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "appointments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_survey_template_id_fkey"
            columns: ["survey_template_id"]
            isOneToOne: false
            referencedRelation: "survey_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_issues: {
        Row: {
          asset_id: string
          cost: number | null
          created_at: string
          description: string | null
          id: string
          priority: string
          reported_by: string | null
          reported_date: string
          resolution_notes: string | null
          resolved_date: string | null
          status: string
          title: string
          updated_at: string
          vendor_id: string | null
        }
        Insert: {
          asset_id: string
          cost?: number | null
          created_at?: string
          description?: string | null
          id?: string
          priority?: string
          reported_by?: string | null
          reported_date?: string
          resolution_notes?: string | null
          resolved_date?: string | null
          status?: string
          title: string
          updated_at?: string
          vendor_id?: string | null
        }
        Update: {
          asset_id?: string
          cost?: number | null
          created_at?: string
          description?: string | null
          id?: string
          priority?: string
          reported_by?: string | null
          reported_date?: string
          resolution_notes?: string | null
          resolved_date?: string | null
          status?: string
          title?: string
          updated_at?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asset_issues_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_issues_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_service_links: {
        Row: {
          asset_id: string
          created_at: string
          id: string
          is_required: boolean | null
          notes: string | null
          service_id: string
          time_taken: number | null
          usage_guideline: string | null
        }
        Insert: {
          asset_id: string
          created_at?: string
          id?: string
          is_required?: boolean | null
          notes?: string | null
          service_id: string
          time_taken?: number | null
          usage_guideline?: string | null
        }
        Update: {
          asset_id?: string
          created_at?: string
          id?: string
          is_required?: boolean | null
          notes?: string | null
          service_id?: string
          time_taken?: number | null
          usage_guideline?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asset_service_links_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_service_links_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          amc_cost: number | null
          amc_end_date: string | null
          amc_start_date: string | null
          amc_terms: string | null
          amc_vendor_id: string | null
          asset_code: string | null
          category: string
          condition: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          invoice_number: string | null
          location: string | null
          manufacturer: string | null
          model_number: string | null
          name: string
          notes: string | null
          purchase_date: string | null
          purchase_price: number | null
          serial_number: string | null
          status: string
          updated_at: string
          updated_by: string | null
          vendor_id: string | null
          warranty_end_date: string | null
          warranty_start_date: string | null
          warranty_terms: string | null
        }
        Insert: {
          amc_cost?: number | null
          amc_end_date?: string | null
          amc_start_date?: string | null
          amc_terms?: string | null
          amc_vendor_id?: string | null
          asset_code?: string | null
          category?: string
          condition?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          invoice_number?: string | null
          location?: string | null
          manufacturer?: string | null
          model_number?: string | null
          name: string
          notes?: string | null
          purchase_date?: string | null
          purchase_price?: number | null
          serial_number?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string | null
          warranty_end_date?: string | null
          warranty_start_date?: string | null
          warranty_terms?: string | null
        }
        Update: {
          amc_cost?: number | null
          amc_end_date?: string | null
          amc_start_date?: string | null
          amc_terms?: string | null
          amc_vendor_id?: string | null
          asset_code?: string | null
          category?: string
          condition?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          invoice_number?: string | null
          location?: string | null
          manufacturer?: string | null
          model_number?: string | null
          name?: string
          notes?: string | null
          purchase_date?: string | null
          purchase_price?: number | null
          serial_number?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string | null
          warranty_end_date?: string | null
          warranty_start_date?: string | null
          warranty_terms?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assets_amc_vendor_id_fkey"
            columns: ["amc_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_config: {
        Row: {
          capture_location: boolean
          face_match_threshold: number
          face_max_attempts: number
          id: string
          regularisation_monthly_limit: number
          require_selfie: boolean
          singleton: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          capture_location?: boolean
          face_match_threshold?: number
          face_max_attempts?: number
          id?: string
          regularisation_monthly_limit?: number
          require_selfie?: boolean
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          capture_location?: boolean
          face_match_threshold?: number
          face_max_attempts?: number
          id?: string
          regularisation_monthly_limit?: number
          require_selfie?: boolean
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      attendance_records: {
        Row: {
          check_in_address: string | null
          check_in_face_confidence: number | null
          check_in_face_status: string | null
          check_in_location: Json | null
          check_in_photo: string | null
          check_in_time: string | null
          check_out_address: string | null
          check_out_face_confidence: number | null
          check_out_face_status: string | null
          check_out_location: Json | null
          check_out_photo: string | null
          check_out_time: string | null
          created_at: string
          date: string
          id: string
          staff_id: string
          status: string
          updated_at: string
        }
        Insert: {
          check_in_address?: string | null
          check_in_face_confidence?: number | null
          check_in_face_status?: string | null
          check_in_location?: Json | null
          check_in_photo?: string | null
          check_in_time?: string | null
          check_out_address?: string | null
          check_out_face_confidence?: number | null
          check_out_face_status?: string | null
          check_out_location?: Json | null
          check_out_photo?: string | null
          check_out_time?: string | null
          created_at?: string
          date?: string
          id?: string
          staff_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          check_in_address?: string | null
          check_in_face_confidence?: number | null
          check_in_face_status?: string | null
          check_in_location?: Json | null
          check_in_photo?: string | null
          check_in_time?: string | null
          check_out_address?: string | null
          check_out_face_confidence?: number | null
          check_out_face_status?: string | null
          check_out_location?: Json | null
          check_out_photo?: string | null
          check_out_time?: string | null
          created_at?: string
          date?: string
          id?: string
          staff_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_regularisations: {
        Row: {
          created_at: string
          date: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          reason: string
          requested_check_in: string | null
          requested_check_out: string | null
          staff_id: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          date: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          reason: string
          requested_check_in?: string | null
          requested_check_out?: string | null
          staff_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          date?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          reason?: string
          requested_check_in?: string | null
          requested_check_out?: string | null
          staff_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_regularisations_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_regularisations_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      bolna_booking_logs: {
        Row: {
          appointment_id: string | null
          created_at: string
          doctor_name: string | null
          error: string | null
          id: string
          message: string | null
          patient_id: string | null
          patient_name: string | null
          patient_phone: string | null
          request_payload: Json
          requested_end: string | null
          requested_start: string | null
          service_name: string | null
          staff_id: string | null
          status_code: number | null
          success: boolean
        }
        Insert: {
          appointment_id?: string | null
          created_at?: string
          doctor_name?: string | null
          error?: string | null
          id?: string
          message?: string | null
          patient_id?: string | null
          patient_name?: string | null
          patient_phone?: string | null
          request_payload: Json
          requested_end?: string | null
          requested_start?: string | null
          service_name?: string | null
          staff_id?: string | null
          status_code?: number | null
          success?: boolean
        }
        Update: {
          appointment_id?: string | null
          created_at?: string
          doctor_name?: string | null
          error?: string | null
          id?: string
          message?: string | null
          patient_id?: string | null
          patient_name?: string | null
          patient_phone?: string | null
          request_payload?: Json
          requested_end?: string | null
          requested_start?: string | null
          service_name?: string | null
          staff_id?: string | null
          status_code?: number | null
          success?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "bolna_booking_logs_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bolna_booking_logs_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "bolna_booking_logs_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bolna_booking_logs_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_updates: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          id: string
          note: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          note: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_updates_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          amount_spent: number
          budget: number
          created_at: string
          created_by: string | null
          end_date: string | null
          goals: string | null
          id: string
          name: string
          start_date: string | null
          status: string
          target_audience: string | null
          type: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          amount_spent?: number
          budget?: number
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          goals?: string | null
          id?: string
          name: string
          start_date?: string | null
          status?: string
          target_audience?: string | null
          type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount_spent?: number
          budget?: number
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          goals?: string | null
          id?: string
          name?: string
          start_date?: string | null
          status?: string
          target_audience?: string | null
          type?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          created_at: string
          id: string
          patient_id: string
          product_id: string
          quantity: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          patient_id: string
          product_id: string
          quantity?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          patient_id?: string
          product_id?: string
          quantity?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
        ]
      }
      category_master: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      clinic_notes: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          deleted_at: string | null
          deleted_by: string | null
          deleted_by_name: string | null
          id: string
          updated_at: string
          updated_by: string | null
          updated_by_name: string | null
        }
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_by_name?: string | null
          id?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deleted_by_name?: string | null
          id?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string | null
        }
        Relationships: []
      }
      clinic_settings: {
        Row: {
          address: string | null
          city: string | null
          created_at: string
          email: string | null
          gst_number: string | null
          id: string
          logo_url: string | null
          name: string
          phone: string | null
          pincode: string | null
          state: string | null
          updated_at: string
          website: string | null
        }
        Insert: {
          address?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          gst_number?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          phone?: string | null
          pincode?: string | null
          state?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          gst_number?: string | null
          id?: string
          logo_url?: string | null
          name?: string
          phone?: string | null
          pincode?: string | null
          state?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      agent_runs: {
        Row: {
          approved_by: string | null
          campaign_id: string | null
          created_at: string
          created_by: string | null
          error: string | null
          id: string
          journey_id: string | null
          model: string | null
          object: string
          plan: Json | null
          prompt: string
          saved_view_id: string | null
          status: string
          tool_calls: Json
          updated_at: string
        }
        Insert: {
          approved_by?: string | null
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          journey_id?: string | null
          model?: string | null
          object?: string
          plan?: Json | null
          prompt: string
          saved_view_id?: string | null
          status?: string
          tool_calls?: Json
          updated_at?: string
        }
        Update: {
          approved_by?: string | null
          campaign_id?: string | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          id?: string
          journey_id?: string | null
          model?: string | null
          object?: string
          plan?: Json | null
          prompt?: string
          saved_view_id?: string | null
          status?: string
          tool_calls?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_runs_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "social_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_journey_id_fkey"
            columns: ["journey_id"]
            isOneToOne: false
            referencedRelation: "comms_journeys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_runs_saved_view_id_fkey"
            columns: ["saved_view_id"]
            isOneToOne: false
            referencedRelation: "list_views"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_agent_settings: {
        Row: {
          ad_spend_cap: number
          audience_cap: number
          cost_per_message: number
          id: boolean
          send_window_end: number
          send_window_start: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          ad_spend_cap?: number
          audience_cap?: number
          cost_per_message?: number
          id?: boolean
          send_window_end?: number
          send_window_start?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ad_spend_cap?: number
          audience_cap?: number
          cost_per_message?: number
          id?: boolean
          send_window_end?: number
          send_window_start?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comms_agent_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_whatsapp_opt_outs: {
        Row: {
          created_at: string
          created_by: string | null
          patient_id: string | null
          phone_last10: string
          reason: string | null
          source: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          patient_id?: string | null
          phone_last10: string
          reason?: string | null
          source?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          patient_id?: string | null
          phone_last10?: string
          reason?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "comms_whatsapp_opt_outs_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_whatsapp_opt_outs_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_email_campaigns: {
        Row: {
          audience_config: Json | null
          audience_snapshot_count: number | null
          bounce_count: number
          click_count: number
          created_at: string
          created_by: string | null
          delivered_count: number
          dropped_count: number
          from_email: string | null
          from_name: string | null
          html: string | null
          id: string
          last_error: string | null
          mailchimp_account_id: string | null
          mailchimp_campaign_id: string | null
          mailchimp_list_id: string | null
          mailchimp_report_synced_at: string | null
          mailchimp_segment_id: number | null
          mailchimp_web_id: number | null
          name: string
          open_count: number
          preview_text: string | null
          processed_count: number
          reply_to: string | null
          scheduled_at: string | null
          sent_count: number
          spam_count: number
          status: string
          subject: string
          timezone: string | null
          unsubscribe_count: number
          updated_at: string
        }
        Insert: {
          audience_config?: Json | null
          audience_snapshot_count?: number | null
          bounce_count?: number
          click_count?: number
          created_at?: string
          created_by?: string | null
          delivered_count?: number
          dropped_count?: number
          from_email?: string | null
          from_name?: string | null
          html?: string | null
          id?: string
          last_error?: string | null
          mailchimp_account_id?: string | null
          mailchimp_campaign_id?: string | null
          mailchimp_list_id?: string | null
          mailchimp_report_synced_at?: string | null
          mailchimp_segment_id?: number | null
          mailchimp_web_id?: number | null
          name: string
          open_count?: number
          preview_text?: string | null
          processed_count?: number
          reply_to?: string | null
          scheduled_at?: string | null
          sent_count?: number
          spam_count?: number
          status?: string
          subject?: string
          timezone?: string | null
          unsubscribe_count?: number
          updated_at?: string
        }
        Update: {
          audience_config?: Json | null
          audience_snapshot_count?: number | null
          bounce_count?: number
          click_count?: number
          created_at?: string
          created_by?: string | null
          delivered_count?: number
          dropped_count?: number
          from_email?: string | null
          from_name?: string | null
          html?: string | null
          id?: string
          last_error?: string | null
          mailchimp_account_id?: string | null
          mailchimp_campaign_id?: string | null
          mailchimp_list_id?: string | null
          mailchimp_report_synced_at?: string | null
          mailchimp_segment_id?: number | null
          mailchimp_web_id?: number | null
          name?: string
          open_count?: number
          preview_text?: string | null
          processed_count?: number
          reply_to?: string | null
          scheduled_at?: string | null
          sent_count?: number
          spam_count?: number
          status?: string
          subject?: string
          timezone?: string | null
          unsubscribe_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comms_email_campaigns_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_email_events: {
        Row: {
          campaign_id: string
          created_at: string
          event_key: string
          event_timestamp: string
          event_type: string
          id: string
          raw: Json | null
          reason: string | null
          recipient_email: string
          url: string | null
        }
        Insert: {
          campaign_id: string
          created_at?: string
          event_key: string
          event_timestamp?: string
          event_type: string
          id?: string
          raw?: Json | null
          reason?: string | null
          recipient_email: string
          url?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string
          event_key?: string
          event_timestamp?: string
          event_type?: string
          id?: string
          raw?: Json | null
          reason?: string | null
          recipient_email?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comms_email_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "comms_email_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_email_recipients: {
        Row: {
          campaign_id: string
          created_at: string
          email: string
          id: string
          merge_vars: Json
          patient_id: string | null
          status: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          email: string
          id?: string
          merge_vars?: Json
          patient_id?: string | null
          status?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          email?: string
          id?: string
          merge_vars?: Json
          patient_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "comms_email_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "comms_email_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_email_recipients_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_email_suppressions: {
        Row: {
          campaign_id: string | null
          created_at: string
          email: string
          id: string
          reason: string | null
        }
        Insert: {
          campaign_id?: string | null
          created_at?: string
          email: string
          id?: string
          reason?: string | null
        }
        Update: {
          campaign_id?: string | null
          created_at?: string
          email?: string
          id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comms_email_suppressions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "comms_email_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_email_templates: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          html: string
          id: string
          name: string
          preview_text: string | null
          subject: string | null
          thumbnail_url: string | null
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          html?: string
          id?: string
          name: string
          preview_text?: string | null
          subject?: string | null
          thumbnail_url?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          html?: string
          id?: string
          name?: string
          preview_text?: string | null
          subject?: string | null
          thumbnail_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comms_email_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_email_test_sends: {
        Row: {
          campaign_id: string
          error_message: string | null
          id: string
          recipients: string[]
          sent_at: string
          sent_by: string | null
          status: string
        }
        Insert: {
          campaign_id: string
          error_message?: string | null
          id?: string
          recipients?: string[]
          sent_at?: string
          sent_by?: string | null
          status?: string
        }
        Update: {
          campaign_id?: string
          error_message?: string | null
          id?: string
          recipients?: string[]
          sent_at?: string
          sent_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "comms_email_test_sends_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "comms_email_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_email_test_sends_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_journey_enrollments: {
        Row: {
          current_node_id: string | null
          enrolled_at: string
          entry_key: string
          id: string
          journey_id: string
          next_action_at: string | null
          patient_id: string
          retry_count: number
          status: string
        }
        Insert: {
          current_node_id?: string | null
          enrolled_at?: string
          entry_key?: string
          id?: string
          journey_id: string
          next_action_at?: string | null
          patient_id: string
          retry_count?: number
          status?: string
        }
        Update: {
          current_node_id?: string | null
          enrolled_at?: string
          entry_key?: string
          id?: string
          journey_id?: string
          next_action_at?: string | null
          patient_id?: string
          retry_count?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "comms_journey_enrollments_journey_id_fkey"
            columns: ["journey_id"]
            isOneToOne: false
            referencedRelation: "comms_journeys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journey_enrollments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_journey_exclusions: {
        Row: {
          excluded_at: string
          excluded_by: string | null
          id: string
          journey_id: string
          patient_id: string
          reason: string | null
        }
        Insert: {
          excluded_at?: string
          excluded_by?: string | null
          id?: string
          journey_id: string
          patient_id: string
          reason?: string | null
        }
        Update: {
          excluded_at?: string
          excluded_by?: string | null
          id?: string
          journey_id?: string
          patient_id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comms_journey_exclusions_excluded_by_fkey"
            columns: ["excluded_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journey_exclusions_journey_id_fkey"
            columns: ["journey_id"]
            isOneToOne: false
            referencedRelation: "comms_journeys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journey_exclusions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_journey_message_log: {
        Row: {
          channel: string
          delivery_status: string | null
          enrollment_id: string | null
          error_code: string | null
          error_message: string | null
          id: string
          journey_id: string
          node_id: string | null
          patient_id: string | null
          sent_at: string
          status: string
          template_id: string | null
          twilio_message_sid: string | null
        }
        Insert: {
          channel?: string
          delivery_status?: string | null
          enrollment_id?: string | null
          error_code?: string | null
          error_message?: string | null
          id?: string
          journey_id: string
          node_id?: string | null
          patient_id?: string | null
          sent_at?: string
          status?: string
          template_id?: string | null
          twilio_message_sid?: string | null
        }
        Update: {
          channel?: string
          delivery_status?: string | null
          enrollment_id?: string | null
          error_code?: string | null
          error_message?: string | null
          id?: string
          journey_id?: string
          node_id?: string | null
          patient_id?: string | null
          sent_at?: string
          status?: string
          template_id?: string | null
          twilio_message_sid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comms_journey_message_log_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "comms_journey_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journey_message_log_journey_id_fkey"
            columns: ["journey_id"]
            isOneToOne: false
            referencedRelation: "comms_journeys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journey_message_log_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journey_message_log_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "comms_whatsapp_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_journey_meta_ad_links: {
        Row: {
          ad_set_id: string
          applied_at: string | null
          applied_budget: number | null
          applied_budget_type: string | null
          applied_end_at: string | null
          applied_start_at: string | null
          audience_id: string
          created_at: string
          created_by: string | null
          id: string
          journey_id: string
          last_error: string | null
          node_id: string
          paused_by_journey: boolean
          pushed_count: number
          spend_amount: number | null
          spend_synced_at: string | null
          updated_at: string
        }
        Insert: {
          ad_set_id: string
          applied_at?: string | null
          applied_budget?: number | null
          applied_budget_type?: string | null
          applied_end_at?: string | null
          applied_start_at?: string | null
          audience_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          journey_id: string
          last_error?: string | null
          node_id: string
          paused_by_journey?: boolean
          pushed_count?: number
          spend_amount?: number | null
          spend_synced_at?: string | null
          updated_at?: string
        }
        Update: {
          ad_set_id?: string
          applied_at?: string | null
          applied_budget?: number | null
          applied_budget_type?: string | null
          applied_end_at?: string | null
          applied_start_at?: string | null
          audience_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          journey_id?: string
          last_error?: string | null
          node_id?: string
          paused_by_journey?: boolean
          pushed_count?: number
          spend_amount?: number | null
          spend_synced_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comms_journey_meta_ad_links_ad_set_id_fkey"
            columns: ["ad_set_id"]
            isOneToOne: false
            referencedRelation: "social_ad_sets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journey_meta_ad_links_audience_id_fkey"
            columns: ["audience_id"]
            isOneToOne: false
            referencedRelation: "social_custom_audiences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journey_meta_ad_links_journey_id_fkey"
            columns: ["journey_id"]
            isOneToOne: false
            referencedRelation: "comms_journeys"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_journey_schedules: {
        Row: {
          created_at: string
          created_by: string | null
          day_of_month: number | null
          days_of_week: number[] | null
          execution_date: string | null
          execution_time: string | null
          frequency: string | null
          id: string
          journey_id: string
          month_of_quarter: number | null
          next_run_at: string | null
          timezone: string
          type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          day_of_month?: number | null
          days_of_week?: number[] | null
          execution_date?: string | null
          execution_time?: string | null
          frequency?: string | null
          id?: string
          journey_id: string
          month_of_quarter?: number | null
          next_run_at?: string | null
          timezone?: string
          type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          day_of_month?: number | null
          days_of_week?: number[] | null
          execution_date?: string | null
          execution_time?: string | null
          frequency?: string | null
          id?: string
          journey_id?: string
          month_of_quarter?: number | null
          next_run_at?: string | null
          timezone?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comms_journey_schedules_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journey_schedules_journey_id_fkey"
            columns: ["journey_id"]
            isOneToOne: true
            referencedRelation: "comms_journeys"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_journeys: {
        Row: {
          budget_cap: number | null
          end_date: string | null
          start_date: string | null
          approval_notes: string | null
          approval_status: string
          approved_at: string | null
          approver_id: string | null
          audience_config: Json | null
          canvas_data: Json
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          reentry: string
          rejection_reason: string | null
          status: string
          submitted_at: string | null
          submitted_by: string | null
          updated_at: string
        }
        Insert: {
          budget_cap?: number | null
          end_date?: string | null
          start_date?: string | null
          approval_notes?: string | null
          approval_status?: string
          approved_at?: string | null
          approver_id?: string | null
          audience_config?: Json | null
          canvas_data?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          reentry?: string
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          budget_cap?: number | null
          end_date?: string | null
          start_date?: string | null
          approval_notes?: string | null
          approval_status?: string
          approved_at?: string | null
          approver_id?: string | null
          audience_config?: Json | null
          canvas_data?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          reentry?: string
          rejection_reason?: string | null
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comms_journeys_approver_id_fkey"
            columns: ["approver_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journeys_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comms_journeys_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_mailchimp_connection: {
        Row: {
          account_id: string | null
          account_name: string | null
          api_key_enc: string | null
          api_key_last4: string | null
          consent_confirmed_at: string | null
          consent_confirmed_by: string | null
          created_at: string
          dc: string | null
          default_list_id: string | null
          default_list_name: string | null
          id: string
          last_error: string | null
          last_ping_at: string | null
          login_email: string | null
          pricing_plan_type: string | null
          status: string
          total_subscribers: number | null
          updated_at: string
          webhook_id: string | null
          webhook_secret: string | null
        }
        Insert: {
          account_id?: string | null
          account_name?: string | null
          api_key_enc?: string | null
          api_key_last4?: string | null
          consent_confirmed_at?: string | null
          consent_confirmed_by?: string | null
          created_at?: string
          dc?: string | null
          default_list_id?: string | null
          default_list_name?: string | null
          id?: string
          last_error?: string | null
          last_ping_at?: string | null
          login_email?: string | null
          pricing_plan_type?: string | null
          status?: string
          total_subscribers?: number | null
          updated_at?: string
          webhook_id?: string | null
          webhook_secret?: string | null
        }
        Update: {
          account_id?: string | null
          account_name?: string | null
          api_key_enc?: string | null
          api_key_last4?: string | null
          consent_confirmed_at?: string | null
          consent_confirmed_by?: string | null
          created_at?: string
          dc?: string | null
          default_list_id?: string | null
          default_list_name?: string | null
          id?: string
          last_error?: string | null
          last_ping_at?: string | null
          login_email?: string | null
          pricing_plan_type?: string | null
          status?: string
          total_subscribers?: number | null
          updated_at?: string
          webhook_id?: string | null
          webhook_secret?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comms_mailchimp_connection_consent_confirmed_by_fkey"
            columns: ["consent_confirmed_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      comms_whatsapp_templates: {
        Row: {
          body: string
          category: string
          content_type: string
          created_at: string
          created_by: string | null
          cta_actions: Json | null
          id: string
          language: string
          media_url: string | null
          name: string
          rejection_reason: string | null
          status: string
          twilio_content_sid: string | null
          twilio_synced_at: string | null
          updated_at: string
          variable_map: Json | null
          variable_samples: Json | null
        }
        Insert: {
          body: string
          category: string
          content_type?: string
          created_at?: string
          created_by?: string | null
          cta_actions?: Json | null
          id?: string
          language?: string
          media_url?: string | null
          name: string
          rejection_reason?: string | null
          status?: string
          twilio_content_sid?: string | null
          twilio_synced_at?: string | null
          updated_at?: string
          variable_map?: Json | null
          variable_samples?: Json | null
        }
        Update: {
          body?: string
          category?: string
          content_type?: string
          created_at?: string
          created_by?: string | null
          cta_actions?: Json | null
          id?: string
          language?: string
          media_url?: string | null
          name?: string
          rejection_reason?: string | null
          status?: string
          twilio_content_sid?: string | null
          twilio_synced_at?: string | null
          updated_at?: string
          variable_map?: Json | null
          variable_samples?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "comms_whatsapp_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      currency_settings: {
        Row: {
          abbreviate: boolean
          created_at: string
          decimal_digits: number
          id: boolean
          number_style: string
          show_decimals: boolean
          symbol: string
          updated_at: string
        }
        Insert: {
          abbreviate?: boolean
          created_at?: string
          decimal_digits?: number
          id?: boolean
          number_style?: string
          show_decimals?: boolean
          symbol?: string
          updated_at?: string
        }
        Update: {
          abbreviate?: boolean
          created_at?: string
          decimal_digits?: number
          id?: boolean
          number_style?: string
          show_decimals?: boolean
          symbol?: string
          updated_at?: string
        }
        Relationships: []
      }
      custom_field_sections: {
        Row: {
          column_count: number
          created_at: string
          description: string | null
          display_order: number
          id: string
          name: string
          object_key: string
          updated_at: string
        }
        Insert: {
          column_count?: number
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          name: string
          object_key: string
          updated_at?: string
        }
        Update: {
          column_count?: number
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          name?: string
          object_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      custom_fields: {
        Row: {
          column_name: string
          created_at: string
          decimal_places: number | null
          default_value: string | null
          display_order: number
          field_type: string
          help_text: string | null
          id: string
          is_active: boolean
          is_required: boolean
          label: string
          max_length: number | null
          object_key: string
          options: Json
          placeholder: string | null
          section_id: string | null
          updated_at: string
        }
        Insert: {
          column_name: string
          created_at?: string
          decimal_places?: number | null
          default_value?: string | null
          display_order?: number
          field_type: string
          help_text?: string | null
          id?: string
          is_active?: boolean
          is_required?: boolean
          label: string
          max_length?: number | null
          object_key: string
          options?: Json
          placeholder?: string | null
          section_id?: string | null
          updated_at?: string
        }
        Update: {
          column_name?: string
          created_at?: string
          decimal_places?: number | null
          default_value?: string | null
          display_order?: number
          field_type?: string
          help_text?: string | null
          id?: string
          is_active?: boolean
          is_required?: boolean
          label?: string
          max_length?: number | null
          object_key?: string
          options?: Json
          placeholder?: string | null
          section_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_fields_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "custom_field_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_components: {
        Row: {
          chart_type: string | null
          config: Json
          created_at: string
          dashboard_id: string
          height: string
          id: string
          position: number
          report_id: string
          title: string | null
          updated_at: string
          width: string
        }
        Insert: {
          chart_type?: string | null
          config?: Json
          created_at?: string
          dashboard_id: string
          height?: string
          id?: string
          position?: number
          report_id: string
          title?: string | null
          updated_at?: string
          width?: string
        }
        Update: {
          chart_type?: string | null
          config?: Json
          created_at?: string
          dashboard_id?: string
          height?: string
          id?: string
          position?: number
          report_id?: string
          title?: string | null
          updated_at?: string
          width?: string
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_components_dashboard_id_fkey"
            columns: ["dashboard_id"]
            isOneToOne: false
            referencedRelation: "dashboards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dashboard_components_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "saved_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboard_pins: {
        Row: {
          created_at: string
          id: string
          position: number
          report_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          position?: number
          report_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          position?: number
          report_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dashboard_pins_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "saved_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      dashboards: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_shared: boolean
          name: string
          owner_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_shared?: boolean
          name: string
          owner_id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_shared?: boolean
          name?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      doctors: {
        Row: {
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          name: string
          phone: string | null
          role_id: string | null
          specialization: string | null
          status: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          role_id?: string | null
          specialization?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          role_id?: string | null
          specialization?: string | null
          status?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "doctors_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "user_roles_config"
            referencedColumns: ["id"]
          },
        ]
      }
      duplicate_alerts: {
        Row: {
          created_at: string
          id: string
          match_record_id: string
          match_record_label: string | null
          matched_fields: Json
          message: string | null
          object_key: string
          record_id: string
          record_label: string | null
          resolved_at: string | null
          resolved_by: string | null
          rule_id: string | null
          rule_name: string | null
          severity: string
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          match_record_id: string
          match_record_label?: string | null
          matched_fields?: Json
          message?: string | null
          object_key: string
          record_id: string
          record_label?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          rule_id?: string | null
          rule_name?: string | null
          severity?: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          match_record_id?: string
          match_record_label?: string | null
          matched_fields?: Json
          message?: string | null
          object_key?: string
          record_id?: string
          record_label?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          rule_id?: string | null
          rule_name?: string | null
          severity?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "duplicate_alerts_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "duplicate_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      duplicate_rules: {
        Row: {
          actions: Json
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          match_fields: Json
          name: string
          notification: Json
          object_key: string
          updated_at: string
        }
        Insert: {
          actions?: Json
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          match_fields?: Json
          name: string
          notification?: Json
          object_key: string
          updated_at?: string
        }
        Update: {
          actions?: Json
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          match_fields?: Json
          name?: string
          notification?: Json
          object_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      expense_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          attachment_name: string | null
          attachment_url: string | null
          category_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          expense_date: string
          id: string
          notes: string | null
          payment_mode: string | null
          reference_number: string | null
          title: string
          updated_at: string
          updated_by: string | null
          vendor_name: string | null
          zoho_expense_id: string | null
          zoho_synced_at: string | null
        }
        Insert: {
          amount?: number
          attachment_name?: string | null
          attachment_url?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          expense_date?: string
          id?: string
          notes?: string | null
          payment_mode?: string | null
          reference_number?: string | null
          title: string
          updated_at?: string
          updated_by?: string | null
          vendor_name?: string | null
          zoho_expense_id?: string | null
          zoho_synced_at?: string | null
        }
        Update: {
          amount?: number
          attachment_name?: string | null
          attachment_url?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          expense_date?: string
          id?: string
          notes?: string | null
          payment_mode?: string | null
          reference_number?: string | null
          title?: string
          updated_at?: string
          updated_by?: string | null
          vendor_name?: string | null
          zoho_expense_id?: string | null
          zoho_synced_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      external_doctors: {
        Row: {
          clinic_name: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          specialization: string | null
          updated_at: string
        }
        Insert: {
          clinic_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          specialization?: string | null
          updated_at?: string
        }
        Update: {
          clinic_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          specialization?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      feedback_questions: {
        Row: {
          builtin: string | null
          created_at: string
          help_text: string
          id: string
          is_active: boolean
          is_required: boolean
          options: Json
          question_text: string
          question_type: string
          score_at_or_below: number | null
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          builtin?: string | null
          created_at?: string
          help_text?: string
          id?: string
          is_active?: boolean
          is_required?: boolean
          options?: Json
          question_text: string
          question_type?: string
          score_at_or_below?: number | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          builtin?: string | null
          created_at?: string
          help_text?: string
          id?: string
          is_active?: boolean
          is_required?: boolean
          options?: Json
          question_text?: string
          question_type?: string
          score_at_or_below?: number | null
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      feedback_rca: {
        Row: {
          answers: Json
          assigned_to: string | null
          created_at: string
          created_by: string | null
          feedback_id: string
          id: string
          nps_score_at_open: number
          opened_question_id: string | null
          opened_reason: string
          patient_id: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          root_cause: string | null
          root_causes: string[]
          service_rating_at_open: number
          status: string
          updated_at: string
        }
        Insert: {
          answers?: Json
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          feedback_id: string
          id?: string
          nps_score_at_open: number
          opened_question_id?: string | null
          opened_reason: string
          patient_id: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          root_cause?: string | null
          root_causes?: string[]
          service_rating_at_open: number
          status?: string
          updated_at?: string
        }
        Update: {
          answers?: Json
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          feedback_id?: string
          id?: string
          nps_score_at_open?: number
          opened_question_id?: string | null
          opened_reason?: string
          patient_id?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          root_cause?: string | null
          root_causes?: string[]
          service_rating_at_open?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_rca_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_rca_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_rca_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: true
            referencedRelation: "patient_feedback"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feedback_rca_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_rca_comments: {
        Row: {
          author_id: string
          author_name: string
          body: string
          created_at: string
          id: string
          rca_id: string
        }
        Insert: {
          author_id?: string
          author_name?: string
          body: string
          created_at?: string
          id?: string
          rca_id: string
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          rca_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_rca_comments_rca_id_fkey"
            columns: ["rca_id"]
            isOneToOne: false
            referencedRelation: "feedback_rca"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_settings: {
        Row: {
          nps_at_or_below: number
          rating_at_or_below: number
          singleton: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          nps_at_or_below?: number
          rating_at_or_below?: number
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          nps_at_or_below?: number
          rating_at_or_below?: number
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      field_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          changed_by_name: string | null
          created_at: string
          field_name: string
          id: string
          new_value: string | null
          object_type: string
          old_value: string | null
          record_id: string
        }
        Insert: {
          changed_at?: string
          changed_by?: string | null
          changed_by_name?: string | null
          created_at?: string
          field_name: string
          id?: string
          new_value?: string | null
          object_type: string
          old_value?: string | null
          record_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          changed_by_name?: string | null
          created_at?: string
          field_name?: string
          id?: string
          new_value?: string | null
          object_type?: string
          old_value?: string | null
          record_id?: string
        }
        Relationships: []
      }
      followup_opens: {
        Row: {
          appointment_id: string | null
          id: string
          kind: string
          opened_at: string
          opened_by: string | null
          patient_id: string
        }
        Insert: {
          appointment_id?: string | null
          id?: string
          kind: string
          opened_at?: string
          opened_by?: string | null
          patient_id: string
        }
        Update: {
          appointment_id?: string | null
          id?: string
          kind?: string
          opened_at?: string
          opened_by?: string | null
          patient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "followup_opens_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "followup_opens_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "followup_opens_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      google_review_opens: {
        Row: {
          appointment_id: string | null
          id: string
          opened_at: string
          opened_by: string | null
          patient_id: string
        }
        Insert: {
          appointment_id?: string | null
          id?: string
          opened_at?: string
          opened_by?: string | null
          patient_id: string
        }
        Update: {
          appointment_id?: string | null
          id?: string
          opened_at?: string
          opened_by?: string | null
          patient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "google_review_opens_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "google_review_opens_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "google_review_opens_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      history_tracking_config: {
        Row: {
          created_at: string
          is_enabled: boolean
          object_key: string
          tracked_fields: string[]
          updated_at: string
        }
        Insert: {
          created_at?: string
          is_enabled?: boolean
          object_key: string
          tracked_fields?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          is_enabled?: boolean
          object_key?: string
          tracked_fields?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      holidays: {
        Row: {
          created_at: string
          created_by: string | null
          date: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          date: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          date?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      hsn_tax_master: {
        Row: {
          active_from: string | null
          cgst: number
          created_at: string
          created_by: string | null
          hsn_code: string
          id: string
          igst: number
          inactive_from: string | null
          is_active: boolean | null
          sgst: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          active_from?: string | null
          cgst?: number
          created_at?: string
          created_by?: string | null
          hsn_code: string
          id?: string
          igst?: number
          inactive_from?: string | null
          is_active?: boolean | null
          sgst?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active_from?: string | null
          cgst?: number
          created_at?: string
          created_by?: string | null
          hsn_code?: string
          id?: string
          igst?: number
          inactive_from?: string | null
          is_active?: boolean | null
          sgst?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      impersonation_log: {
        Row: {
          actor_email: string | null
          actor_user_id: string
          ended_at: string | null
          id: string
          started_at: string
          target_email: string | null
          target_name: string | null
          target_user_id: string
        }
        Insert: {
          actor_email?: string | null
          actor_user_id: string
          ended_at?: string | null
          id?: string
          started_at?: string
          target_email?: string | null
          target_name?: string | null
          target_user_id: string
        }
        Update: {
          actor_email?: string | null
          actor_user_id?: string
          ended_at?: string | null
          id?: string
          started_at?: string
          target_email?: string | null
          target_name?: string | null
          target_user_id?: string
        }
        Relationships: []
      }
      invoice_breakdown_backup_20260922: {
        Row: {
          captured_at: string | null
          cgst_amount: number | null
          id: string | null
          line_items: Json | null
          sgst_amount: number | null
          tax_amount: number | null
        }
        Insert: {
          captured_at?: string | null
          cgst_amount?: number | null
          id?: string | null
          line_items?: Json | null
          sgst_amount?: number | null
          tax_amount?: number | null
        }
        Update: {
          captured_at?: string | null
          cgst_amount?: number | null
          id?: string | null
          line_items?: Json | null
          sgst_amount?: number | null
          tax_amount?: number | null
        }
        Relationships: []
      }
      invoice_hsn_backup_20260922: {
        Row: {
          captured_at: string | null
          id: string | null
          line_items: Json | null
        }
        Insert: {
          captured_at?: string | null
          id?: string | null
          line_items?: Json | null
        }
        Update: {
          captured_at?: string | null
          id?: string | null
          line_items?: Json | null
        }
        Relationships: []
      }
      invoice_hsn_topup_backup_20260922: {
        Row: {
          captured_at: string
          id: string
          line_items: Json | null
        }
        Insert: {
          captured_at?: string
          id: string
          line_items?: Json | null
        }
        Update: {
          captured_at?: string
          id?: string
          line_items?: Json | null
        }
        Relationships: []
      }
      invoice_line_name_corrections: {
        Row: {
          corrected_at: string
          invoice_id: string
          invoice_number: string | null
          now: string | null
          position: number
          was: string | null
        }
        Insert: {
          corrected_at?: string
          invoice_id: string
          invoice_number?: string | null
          now?: string | null
          position: number
          was?: string | null
        }
        Update: {
          corrected_at?: string
          invoice_id?: string
          invoice_number?: string | null
          now?: string | null
          position?: number
          was?: string | null
        }
        Relationships: []
      }
      invoice_name_backup_20260923: {
        Row: {
          captured_at: string | null
          id: string | null
          invoice_number: string | null
          patient_id: string | null
          patient_name: string | null
          total_amount: number | null
        }
        Insert: {
          captured_at?: string | null
          id?: string | null
          invoice_number?: string | null
          patient_id?: string | null
          patient_name?: string | null
          total_amount?: number | null
        }
        Update: {
          captured_at?: string | null
          id?: string | null
          invoice_number?: string | null
          patient_id?: string | null
          patient_name?: string | null
          total_amount?: number | null
        }
        Relationships: []
      }
      invoice_number_series_20260926: {
        Row: {
          created_at: string
          id: string
          mapped_at: string
          new_invoice_number: string
          old_invoice_number: string
        }
        Insert: {
          created_at: string
          id: string
          mapped_at?: string
          new_invoice_number: string
          old_invoice_number: string
        }
        Update: {
          created_at?: string
          id?: string
          mapped_at?: string
          new_invoice_number?: string
          old_invoice_number?: string
        }
        Relationships: []
      }
      invoice_patient_link_corrections: {
        Row: {
          corrected_at: string
          invoice_id: string
          invoice_number: string | null
          name_on_bill: string | null
          now_patient_id: string | null
          reason: string | null
          was_patient_id: string | null
        }
        Insert: {
          corrected_at?: string
          invoice_id: string
          invoice_number?: string | null
          name_on_bill?: string | null
          now_patient_id?: string | null
          reason?: string | null
          was_patient_id?: string | null
        }
        Update: {
          corrected_at?: string
          invoice_id?: string
          invoice_number?: string | null
          name_on_bill?: string | null
          now_patient_id?: string | null
          reason?: string | null
          was_patient_id?: string | null
        }
        Relationships: []
      }
      invoice_service_name_backup_20260923: {
        Row: {
          captured_at: string
          id: string
          line_items: Json | null
          services: string[] | null
        }
        Insert: {
          captured_at?: string
          id: string
          line_items?: Json | null
          services?: string[] | null
        }
        Update: {
          captured_at?: string
          id?: string
          line_items?: Json | null
          services?: string[] | null
        }
        Relationships: []
      }
      invoice_tax_backup_20261009: {
        Row: {
          captured_at: string | null
          cgst_amount: number | null
          id: string | null
          igst_amount: number | null
          invoice_number: string | null
          line_items: Json | null
          sgst_amount: number | null
          tax_amount: number | null
          tax_rate: number | null
          total_amount: number | null
        }
        Insert: {
          captured_at?: string | null
          cgst_amount?: number | null
          id?: string | null
          igst_amount?: number | null
          invoice_number?: string | null
          line_items?: Json | null
          sgst_amount?: number | null
          tax_amount?: number | null
          tax_rate?: number | null
          total_amount?: number | null
        }
        Update: {
          captured_at?: string | null
          cgst_amount?: number | null
          id?: string | null
          igst_amount?: number | null
          invoice_number?: string | null
          line_items?: Json | null
          sgst_amount?: number | null
          tax_amount?: number | null
          tax_rate?: number | null
          total_amount?: number | null
        }
        Relationships: []
      }
      invoice_tax_corrections: {
        Row: {
          corrected_at: string
          invoice_id: string
          invoice_number: string | null
          now_tax: number | null
          reason: string | null
          was_tax: number | null
        }
        Insert: {
          corrected_at?: string
          invoice_id: string
          invoice_number?: string | null
          now_tax?: number | null
          reason?: string | null
          was_tax?: number | null
        }
        Update: {
          corrected_at?: string
          invoice_id?: string
          invoice_number?: string | null
          now_tax?: number | null
          reason?: string | null
          was_tax?: number | null
        }
        Relationships: []
      }
      invoice_tax_wrong_state_20260923: {
        Row: {
          captured_at: string | null
          cgst_amount: number | null
          id: string | null
          invoice_number: string | null
          line_items: Json | null
          sf_id: string | null
          sgst_amount: number | null
          tax_amount: number | null
          tax_rate: number | null
          total_amount: number | null
        }
        Insert: {
          captured_at?: string | null
          cgst_amount?: number | null
          id?: string | null
          invoice_number?: string | null
          line_items?: Json | null
          sf_id?: string | null
          sgst_amount?: number | null
          tax_amount?: number | null
          tax_rate?: number | null
          total_amount?: number | null
        }
        Update: {
          captured_at?: string | null
          cgst_amount?: number | null
          id?: string | null
          invoice_number?: string | null
          line_items?: Json | null
          sf_id?: string | null
          sgst_amount?: number | null
          tax_amount?: number | null
          tax_rate?: number | null
          total_amount?: number | null
        }
        Relationships: []
      }
      invoices: {
        Row: {
          appointment_id: string | null
          billed_by: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by_name: string | null
          cgst_amount: number | null
          created_at: string
          created_by: string | null
          doctor_id: string | null
          due_date: string | null
          id: string
          igst_amount: number | null
          installment_count: number | null
          installment_number: number | null
          invoice_number: string
          line_items: Json | null
          merged_into_invoice_id: string | null
          notes: string | null
          owner_id: string | null
          paid_amount: number
          patient_id: string | null
          patient_name: string | null
          payment_mode: string | null
          payment_splits: Json | null
          payment_type: string
          pdf_url: string | null
          recurring_group_id: string | null
          services: string[]
          sf_id: string | null
          sgst_amount: number | null
          status: string
          tax_amount: number | null
          tax_id: string | null
          tax_rate: number | null
          total_amount: number
          updated_at: string
          updated_by: string | null
          zoho_invoice_id: string | null
          zoho_invoice_synced_at: string | null
        }
        Insert: {
          appointment_id?: string | null
          billed_by?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          cgst_amount?: number | null
          created_at?: string
          created_by?: string | null
          doctor_id?: string | null
          due_date?: string | null
          id?: string
          igst_amount?: number | null
          installment_count?: number | null
          installment_number?: number | null
          invoice_number: string
          line_items?: Json | null
          merged_into_invoice_id?: string | null
          notes?: string | null
          owner_id?: string | null
          paid_amount?: number
          patient_id?: string | null
          patient_name?: string | null
          payment_mode?: string | null
          payment_splits?: Json | null
          payment_type?: string
          pdf_url?: string | null
          recurring_group_id?: string | null
          services?: string[]
          sf_id?: string | null
          sgst_amount?: number | null
          status?: string
          tax_amount?: number | null
          tax_id?: string | null
          tax_rate?: number | null
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
          zoho_invoice_id?: string | null
          zoho_invoice_synced_at?: string | null
        }
        Update: {
          appointment_id?: string | null
          billed_by?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          cgst_amount?: number | null
          created_at?: string
          created_by?: string | null
          doctor_id?: string | null
          due_date?: string | null
          id?: string
          igst_amount?: number | null
          installment_count?: number | null
          installment_number?: number | null
          invoice_number?: string
          line_items?: Json | null
          merged_into_invoice_id?: string | null
          notes?: string | null
          owner_id?: string | null
          paid_amount?: number
          patient_id?: string | null
          patient_name?: string | null
          payment_mode?: string | null
          payment_splits?: Json | null
          payment_type?: string
          pdf_url?: string | null
          recurring_group_id?: string | null
          services?: string[]
          sf_id?: string | null
          sgst_amount?: number | null
          status?: string
          tax_amount?: number | null
          tax_id?: string | null
          tax_rate?: number | null
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
          zoho_invoice_id?: string | null
          zoho_invoice_synced_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "invoices_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_merged_into_invoice_id_fkey"
            columns: ["merged_into_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_merged_into_invoice_id_fkey"
            columns: ["merged_into_invoice_id"]
            isOneToOne: false
            referencedRelation: "material_cost_lines"
            referencedColumns: ["invoice_id"]
          },
          {
            foreignKeyName: "invoices_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_tax_id_fkey"
            columns: ["tax_id"]
            isOneToOne: false
            referencedRelation: "tax_master"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices_dummy_backup_20260922: {
        Row: {
          appointment_id: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by_name: string | null
          cgst_amount: number | null
          created_at: string | null
          created_by: string | null
          doctor_id: string | null
          due_date: string | null
          id: string | null
          igst_amount: number | null
          installment_count: number | null
          installment_number: number | null
          invoice_number: string | null
          line_items: Json | null
          merged_into_invoice_id: string | null
          notes: string | null
          owner_id: string | null
          paid_amount: number | null
          patient_id: string | null
          patient_name: string | null
          payment_mode: string | null
          payment_splits: Json | null
          payment_type: string | null
          pdf_url: string | null
          recurring_group_id: string | null
          services: string[] | null
          sf_id: string | null
          sgst_amount: number | null
          status: string | null
          tax_amount: number | null
          tax_id: string | null
          tax_rate: number | null
          total_amount: number | null
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          appointment_id?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          cgst_amount?: number | null
          created_at?: string | null
          created_by?: string | null
          doctor_id?: string | null
          due_date?: string | null
          id?: string | null
          igst_amount?: number | null
          installment_count?: number | null
          installment_number?: number | null
          invoice_number?: string | null
          line_items?: Json | null
          merged_into_invoice_id?: string | null
          notes?: string | null
          owner_id?: string | null
          paid_amount?: number | null
          patient_id?: string | null
          patient_name?: string | null
          payment_mode?: string | null
          payment_splits?: Json | null
          payment_type?: string | null
          pdf_url?: string | null
          recurring_group_id?: string | null
          services?: string[] | null
          sf_id?: string | null
          sgst_amount?: number | null
          status?: string | null
          tax_amount?: number | null
          tax_id?: string | null
          tax_rate?: number | null
          total_amount?: number | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          appointment_id?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by_name?: string | null
          cgst_amount?: number | null
          created_at?: string | null
          created_by?: string | null
          doctor_id?: string | null
          due_date?: string | null
          id?: string | null
          igst_amount?: number | null
          installment_count?: number | null
          installment_number?: number | null
          invoice_number?: string | null
          line_items?: Json | null
          merged_into_invoice_id?: string | null
          notes?: string | null
          owner_id?: string | null
          paid_amount?: number | null
          patient_id?: string | null
          patient_name?: string | null
          payment_mode?: string | null
          payment_splits?: Json | null
          payment_type?: string | null
          pdf_url?: string | null
          recurring_group_id?: string | null
          services?: string[] | null
          sf_id?: string | null
          sgst_amount?: number | null
          status?: string | null
          tax_amount?: number | null
          tax_id?: string | null
          tax_rate?: number | null
          total_amount?: number | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      knowledge_ai_state: {
        Row: {
          id: string
          reason: string
          status_code: number
          updated_at: string
        }
        Insert: {
          id?: string
          reason: string
          status_code: number
          updated_at?: string
        }
        Update: {
          id?: string
          reason?: string
          status_code?: number
          updated_at?: string
        }
        Relationships: []
      }
      knowledge_article_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      knowledge_article_comments: {
        Row: {
          article_id: string
          author_name: string
          body: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          article_id: string
          author_name?: string
          body: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Update: {
          article_id?: string
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_article_comments_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_article_opens: {
        Row: {
          article_id: string
          id: string
          opened_at: string
          user_id: string
        }
        Insert: {
          article_id: string
          id: string
          opened_at?: string
          user_id?: string
        }
        Update: {
          article_id?: string
          id?: string
          opened_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_article_opens_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_article_revisions: {
        Row: {
          article_id: string
          changed_at: string
          changed_by: string | null
          changed_by_name: string | null
          changes: Json
          id: string
          revision: number
          snapshot: Json
        }
        Insert: {
          article_id: string
          changed_at?: string
          changed_by?: string | null
          changed_by_name?: string | null
          changes?: Json
          id?: string
          revision: number
          snapshot: Json
        }
        Update: {
          article_id?: string
          changed_at?: string
          changed_by?: string | null
          changed_by_name?: string | null
          changes?: Json
          id?: string
          revision?: number
          snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_article_revisions_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_article_votes: {
        Row: {
          article_id: string
          id: string
          updated_at: string
          user_id: string
          vote: number
        }
        Insert: {
          article_id: string
          id?: string
          updated_at?: string
          user_id?: string
          vote: number
        }
        Update: {
          article_id?: string
          id?: string
          updated_at?: string
          user_id?: string
          vote?: number
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_article_votes_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_articles: {
        Row: {
          age_rule: string
          ai_change_summary: string
          ai_generated: boolean
          category_id: string
          clinical_protocol: string
          complications_management: string
          contraindications: string
          cover_image_path: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          deleted_at: string | null
          gender: string
          id: string
          is_active: boolean
          is_critical: boolean
          max_age: number | null
          min_age: number | null
          patient_facts: Json
          patient_summary: string
          pre_post_care: string
          resources: Json
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          service_id: string
          sources: string
          status: string
          summary: string
          title: string
          updated_at: string
          updated_by: string | null
          updated_by_name: string | null
        }
        Insert: {
          age_rule?: string
          ai_change_summary?: string
          ai_generated?: boolean
          category_id: string
          clinical_protocol?: string
          complications_management?: string
          contraindications?: string
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          deleted_at?: string | null
          gender?: string
          id?: string
          is_active?: boolean
          is_critical?: boolean
          max_age?: number | null
          min_age?: number | null
          patient_facts?: Json
          patient_summary?: string
          pre_post_care?: string
          resources?: Json
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          service_id: string
          sources?: string
          status?: string
          summary?: string
          title: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string | null
        }
        Update: {
          age_rule?: string
          ai_change_summary?: string
          ai_generated?: boolean
          category_id?: string
          clinical_protocol?: string
          complications_management?: string
          contraindications?: string
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          deleted_at?: string | null
          gender?: string
          id?: string
          is_active?: boolean
          is_critical?: boolean
          max_age?: number | null
          min_age?: number | null
          patient_facts?: Json
          patient_summary?: string
          pre_post_care?: string
          resources?: Json
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          service_id?: string
          sources?: string
          status?: string
          summary?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          updated_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_articles_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "knowledge_article_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "knowledge_articles_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          city: string | null
          converted_patient_id: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          interest: string | null
          name: string
          notes: string | null
          owner_id: string | null
          phone: string
          source: string | null
          source_ref: string | null
          status: string
          updated_at: string
        }
        Insert: {
          city?: string | null
          converted_patient_id?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          interest?: string | null
          name: string
          notes?: string | null
          owner_id?: string | null
          phone: string
          source?: string | null
          source_ref?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          city?: string | null
          converted_patient_id?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          interest?: string | null
          name?: string
          notes?: string | null
          owner_id?: string | null
          phone?: string
          source?: string | null
          source_ref?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_converted_patient_id_fkey"
            columns: ["converted_patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_applications: {
        Row: {
          approved_by: string | null
          created_at: string
          days: number
          end_date: string
          id: string
          leave_type_id: string
          reason: string | null
          staff_id: string
          start_date: string
          status: string
          updated_at: string
        }
        Insert: {
          approved_by?: string | null
          created_at?: string
          days?: number
          end_date: string
          id?: string
          leave_type_id: string
          reason?: string | null
          staff_id: string
          start_date: string
          status?: string
          updated_at?: string
        }
        Update: {
          approved_by?: string | null
          created_at?: string
          days?: number
          end_date?: string
          id?: string
          leave_type_id?: string
          reason?: string | null
          staff_id?: string
          start_date?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_applications_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_applications_leave_type_id_fkey"
            columns: ["leave_type_id"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_applications_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_types: {
        Row: {
          accrual: string
          created_at: string
          default_days_per_year: number
          description: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          accrual?: string
          created_at?: string
          default_days_per_year?: number
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          accrual?: string
          created_at?: string
          default_days_per_year?: number
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      list_view_defaults: {
        Row: {
          section: string
          updated_at: string
          user_id: string
          view_id: string
        }
        Insert: {
          section: string
          updated_at?: string
          user_id: string
          view_id: string
        }
        Update: {
          section?: string
          updated_at?: string
          user_id?: string
          view_id?: string
        }
        Relationships: []
      }
      list_views: {
        Row: {
          charts: Json
          created_at: string
          display_fields: string[]
          filter_match: string
          filters: Json
          id: string
          is_default: boolean
          is_shared: boolean | null
          name: string
          section: string
          shared_with: string[] | null
          sort_by: string
          sort_direction: string
          updated_at: string
          user_id: string
          visibility: string
        }
        Insert: {
          charts?: Json
          created_at?: string
          display_fields: string[]
          filter_match?: string
          filters?: Json
          id?: string
          is_default?: boolean
          is_shared?: boolean | null
          name: string
          section: string
          shared_with?: string[] | null
          sort_by?: string
          sort_direction?: string
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          charts?: Json
          created_at?: string
          display_fields?: string[]
          filter_match?: string
          filters?: Json
          id?: string
          is_default?: boolean
          is_shared?: boolean | null
          name?: string
          section?: string
          shared_with?: string[] | null
          sort_by?: string
          sort_direction?: string
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: []
      }
      media_dupes_backup_20260922: {
        Row: {
          created_at: string | null
          id: string | null
          notes: string | null
          patient_id: string | null
          sf_id: string | null
          src: string | null
          taken_at: string | null
          url: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string | null
          notes?: string | null
          patient_id?: string | null
          sf_id?: string | null
          src?: string | null
          taken_at?: string | null
          url?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string | null
          notes?: string | null
          patient_id?: string | null
          sf_id?: string | null
          src?: string | null
          taken_at?: string | null
          url?: string | null
        }
        Relationships: []
      }
      meta_api_diagnostic_test_objects: {
        Row: {
          ad_account_id: string | null
          cleaned_up_at: string | null
          connection_id: string | null
          created_at: string
          external_id: string
          id: string
          name: string | null
          object_type: string
          user_id: string | null
        }
        Insert: {
          ad_account_id?: string | null
          cleaned_up_at?: string | null
          connection_id?: string | null
          created_at?: string
          external_id: string
          id?: string
          name?: string | null
          object_type: string
          user_id?: string | null
        }
        Update: {
          ad_account_id?: string | null
          cleaned_up_at?: string | null
          connection_id?: string | null
          created_at?: string
          external_id?: string
          id?: string
          name?: string | null
          object_type?: string
          user_id?: string | null
        }
        Relationships: []
      }
      meta_api_diagnostics: {
        Row: {
          ad_account_id: string | null
          connection_id: string | null
          created_at: string
          duration_ms: number | null
          endpoint: string | null
          http_method: string
          http_status: number | null
          id: string
          meta_error_code: string | null
          meta_error_message: string | null
          records_returned: number | null
          status: string
          test_category: string
          test_name: string
          user_id: string | null
        }
        Insert: {
          ad_account_id?: string | null
          connection_id?: string | null
          created_at?: string
          duration_ms?: number | null
          endpoint?: string | null
          http_method?: string
          http_status?: number | null
          id?: string
          meta_error_code?: string | null
          meta_error_message?: string | null
          records_returned?: number | null
          status: string
          test_category: string
          test_name: string
          user_id?: string | null
        }
        Update: {
          ad_account_id?: string | null
          connection_id?: string | null
          created_at?: string
          duration_ms?: number | null
          endpoint?: string | null
          http_method?: string
          http_status?: number | null
          id?: string
          meta_error_code?: string | null
          meta_error_message?: string | null
          records_returned?: number | null
          status?: string
          test_category?: string
          test_name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          created_by: string | null
          id: string
          is_read: boolean
          link: string | null
          object_type: string | null
          record_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_read?: boolean
          link?: string | null
          object_type?: string | null
          record_id?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_read?: boolean
          link?: string | null
          object_type?: string | null
          record_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      patient_campaigns: {
        Row: {
          campaign_id: string
          created_at: string
          id: string
          linked_by: string | null
          linked_date: string
          notes: string | null
          patient_id: string
        }
        Insert: {
          campaign_id: string
          created_at?: string
          id?: string
          linked_by?: string | null
          linked_date?: string
          notes?: string | null
          patient_id: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          id?: string
          linked_by?: string | null
          linked_date?: string
          notes?: string | null
          patient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_campaigns_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_campaigns_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_dob_backup_20261007: {
        Row: {
          captured_at: string | null
          date_of_birth: string | null
          first_name: string | null
          id: string | null
          last_name: string | null
          phone: string | null
          sf_id: string | null
        }
        Insert: {
          captured_at?: string | null
          date_of_birth?: string | null
          first_name?: string | null
          id?: string | null
          last_name?: string | null
          phone?: string | null
          sf_id?: string | null
        }
        Update: {
          captured_at?: string | null
          date_of_birth?: string | null
          first_name?: string | null
          id?: string | null
          last_name?: string | null
          phone?: string | null
          sf_id?: string | null
        }
        Relationships: []
      }
      patient_dob_corrections: {
        Row: {
          corrected_at: string
          now: string | null
          patient_id: string
          sf_id: string | null
          was: string | null
        }
        Insert: {
          corrected_at?: string
          now?: string | null
          patient_id: string
          sf_id?: string | null
          was?: string | null
        }
        Update: {
          corrected_at?: string
          now?: string | null
          patient_id?: string
          sf_id?: string | null
          was?: string | null
        }
        Relationships: []
      }
      patient_family_members: {
        Row: {
          city: string | null
          created_at: string
          email: string | null
          id: string
          is_primary_contact: boolean | null
          name: string | null
          notes: string | null
          patient_id: string
          phone: string | null
          related_patient_id: string | null
          relationship: string
          state: string | null
        }
        Insert: {
          city?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_primary_contact?: boolean | null
          name?: string | null
          notes?: string | null
          patient_id: string
          phone?: string | null
          related_patient_id?: string | null
          relationship: string
          state?: string | null
        }
        Update: {
          city?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_primary_contact?: boolean | null
          name?: string | null
          notes?: string | null
          patient_id?: string
          phone?: string | null
          related_patient_id?: string | null
          relationship?: string
          state?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_family_members_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_family_members_related_patient_id_fkey"
            columns: ["related_patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_feedback: {
        Row: {
          answers: Json
          appointment_id: string
          comments: string | null
          created_at: string
          id: string
          last_edited_by: string | null
          nps_score: number
          patient_id: string
          patient_name: string | null
          service_rating: number
          updated_at: string | null
        }
        Insert: {
          answers?: Json
          appointment_id: string
          comments?: string | null
          created_at?: string
          id?: string
          last_edited_by?: string | null
          nps_score: number
          patient_id: string
          patient_name?: string | null
          service_rating: number
          updated_at?: string | null
        }
        Update: {
          answers?: Json
          appointment_id?: string
          comments?: string | null
          created_at?: string
          id?: string
          last_edited_by?: string | null
          nps_score?: number
          patient_id?: string
          patient_name?: string | null
          service_rating?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_feedback_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: true
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_feedback_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: true
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
        ]
      }
      patient_feedback_backup_20261029: {
        Row: {
          appointment_id: string
          comments: string | null
          created_at: string
          id: string
          nps_score: number
          patient_id: string
          patient_name: string | null
          service_rating: number
        }
        Insert: {
          appointment_id: string
          comments?: string | null
          created_at?: string
          id?: string
          nps_score: number
          patient_id: string
          patient_name?: string | null
          service_rating: number
        }
        Update: {
          appointment_id?: string
          comments?: string | null
          created_at?: string
          id?: string
          nps_score?: number
          patient_id?: string
          patient_name?: string | null
          service_rating?: number
        }
        Relationships: []
      }
      patient_feedback_backup_20261105: {
        Row: {
          appointment_id: string
          comments: string | null
          created_at: string
          id: string
          last_edited_by: string | null
          nps_score: number
          patient_id: string
          patient_name: string | null
          service_rating: number
          updated_at: string | null
        }
        Insert: {
          appointment_id: string
          comments?: string | null
          created_at?: string
          id?: string
          last_edited_by?: string | null
          nps_score: number
          patient_id: string
          patient_name?: string | null
          service_rating: number
          updated_at?: string | null
        }
        Update: {
          appointment_id?: string
          comments?: string | null
          created_at?: string
          id?: string
          last_edited_by?: string | null
          nps_score?: number
          patient_id?: string
          patient_name?: string | null
          service_rating?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      patient_feedback_backup_20261110: {
        Row: {
          appointment_id: string
          comments: string | null
          created_at: string
          id: string
          last_edited_by: string | null
          nps_score: number
          patient_id: string
          patient_name: string | null
          service_rating: number
          updated_at: string | null
        }
        Insert: {
          appointment_id: string
          comments?: string | null
          created_at?: string
          id?: string
          last_edited_by?: string | null
          nps_score: number
          patient_id: string
          patient_name?: string | null
          service_rating: number
          updated_at?: string | null
        }
        Update: {
          appointment_id?: string
          comments?: string | null
          created_at?: string
          id?: string
          last_edited_by?: string | null
          nps_score?: number
          patient_id?: string
          patient_name?: string | null
          service_rating?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      patient_feedback_revisions: {
        Row: {
          answers: Json | null
          appointment_id: string | null
          comments: string | null
          feedback_id: string
          id: string
          nps_score: number | null
          patient_id: string | null
          recorded_at: string | null
          service_rating: number | null
          superseded_at: string
          superseded_by: string | null
        }
        Insert: {
          answers?: Json | null
          appointment_id?: string | null
          comments?: string | null
          feedback_id: string
          id?: string
          nps_score?: number | null
          patient_id?: string | null
          recorded_at?: string | null
          service_rating?: number | null
          superseded_at?: string
          superseded_by?: string | null
        }
        Update: {
          answers?: Json | null
          appointment_id?: string | null
          comments?: string | null
          feedback_id?: string
          id?: string
          nps_score?: number | null
          patient_id?: string | null
          recorded_at?: string | null
          service_rating?: number | null
          superseded_at?: string
          superseded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_feedback_revisions_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "patient_feedback"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_feedback_revisions_backup_20261105: {
        Row: {
          appointment_id: string | null
          comments: string | null
          feedback_id: string
          id: string
          nps_score: number | null
          patient_id: string | null
          recorded_at: string | null
          service_rating: number | null
          superseded_at: string
          superseded_by: string | null
        }
        Insert: {
          appointment_id?: string | null
          comments?: string | null
          feedback_id: string
          id?: string
          nps_score?: number | null
          patient_id?: string | null
          recorded_at?: string | null
          service_rating?: number | null
          superseded_at?: string
          superseded_by?: string | null
        }
        Update: {
          appointment_id?: string | null
          comments?: string | null
          feedback_id?: string
          id?: string
          nps_score?: number | null
          patient_id?: string | null
          recorded_at?: string | null
          service_rating?: number | null
          superseded_at?: string
          superseded_by?: string | null
        }
        Relationships: []
      }
      patient_feedback_revisions_backup_20261110: {
        Row: {
          appointment_id: string | null
          comments: string | null
          feedback_id: string
          id: string
          nps_score: number | null
          patient_id: string | null
          recorded_at: string | null
          service_rating: number | null
          superseded_at: string
          superseded_by: string | null
        }
        Insert: {
          appointment_id?: string | null
          comments?: string | null
          feedback_id: string
          id?: string
          nps_score?: number | null
          patient_id?: string | null
          recorded_at?: string | null
          service_rating?: number | null
          superseded_at?: string
          superseded_by?: string | null
        }
        Update: {
          appointment_id?: string | null
          comments?: string | null
          feedback_id?: string
          id?: string
          nps_score?: number | null
          patient_id?: string | null
          recorded_at?: string | null
          service_rating?: number | null
          superseded_at?: string
          superseded_by?: string | null
        }
        Relationships: []
      }
      patient_name_backup_20261006: {
        Row: {
          backed_up_at: string
          patient_id: string | null
          previous_patient_name: string | null
          record_id: string
          record_kind: string
        }
        Insert: {
          backed_up_at?: string
          patient_id?: string | null
          previous_patient_name?: string | null
          record_id: string
          record_kind: string
        }
        Update: {
          backed_up_at?: string
          patient_id?: string | null
          previous_patient_name?: string | null
          record_id?: string
          record_kind?: string
        }
        Relationships: []
      }
      patient_pharma_requests: {
        Row: {
          created_at: string | null
          id: string
          notes: string | null
          patient_id: string
          product_id: string | null
          product_name: string
          quantity: number | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          notes?: string | null
          patient_id: string
          product_id?: string | null
          product_name: string
          quantity?: number | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          notes?: string | null
          patient_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_pharma_requests_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_pharma_requests_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_photos: {
        Row: {
          appointment_id: string | null
          created_at: string
          id: string
          notes: string | null
          patient_id: string
          phash: string | null
          photo_type: string
          photo_url: string
          procedure_id: string | null
          sf_id: string | null
          taken_at: string
        }
        Insert: {
          appointment_id?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          patient_id: string
          phash?: string | null
          photo_type?: string
          photo_url: string
          procedure_id?: string | null
          sf_id?: string | null
          taken_at?: string
        }
        Update: {
          appointment_id?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          patient_id?: string
          phash?: string | null
          photo_type?: string
          photo_url?: string
          procedure_id?: string | null
          sf_id?: string | null
          taken_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_photos_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_photos_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "patient_photos_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_photos_procedure_id_fkey"
            columns: ["procedure_id"]
            isOneToOne: false
            referencedRelation: "procedures"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_portal_otps: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          otp_hash: string
          patient_id: string
          used: boolean
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          otp_hash: string
          patient_id: string
          used?: boolean
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          otp_hash?: string
          patient_id?: string
          used?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "patient_portal_otps_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_portal_tokens: {
        Row: {
          created_at: string | null
          expires_at: string
          id: string
          is_used: boolean | null
          otp_code: string
          patient_id: string
          phone: string | null
          session_token: string | null
        }
        Insert: {
          created_at?: string | null
          expires_at: string
          id?: string
          is_used?: boolean | null
          otp_code: string
          patient_id: string
          phone?: string | null
          session_token?: string | null
        }
        Update: {
          created_at?: string | null
          expires_at?: string
          id?: string
          is_used?: boolean | null
          otp_code?: string
          patient_id?: string
          phone?: string | null
          session_token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_portal_tokens_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_referral_doctor_corrections: {
        Row: {
          corrected_at: string
          now: string | null
          patient_id: string | null
          sf_id: string | null
          was: string | null
        }
        Insert: {
          corrected_at?: string
          now?: string | null
          patient_id?: string | null
          sf_id?: string | null
          was?: string | null
        }
        Update: {
          corrected_at?: string
          now?: string | null
          patient_id?: string | null
          sf_id?: string | null
          was?: string | null
        }
        Relationships: []
      }
      patient_source_backup_20261007: {
        Row: {
          captured_at: string | null
          first_name: string | null
          id: string | null
          last_name: string | null
          phone: string | null
          sf_id: string | null
          source: string | null
        }
        Insert: {
          captured_at?: string | null
          first_name?: string | null
          id?: string | null
          last_name?: string | null
          phone?: string | null
          sf_id?: string | null
          source?: string | null
        }
        Update: {
          captured_at?: string | null
          first_name?: string | null
          id?: string | null
          last_name?: string | null
          phone?: string | null
          sf_id?: string | null
          source?: string | null
        }
        Relationships: []
      }
      patient_source_corrections: {
        Row: {
          corrected_at: string
          now: string | null
          patient_id: string
          sf_id: string | null
          was: string | null
        }
        Insert: {
          corrected_at?: string
          now?: string | null
          patient_id: string
          sf_id?: string | null
          was?: string | null
        }
        Update: {
          corrected_at?: string
          now?: string | null
          patient_id?: string
          sf_id?: string | null
          was?: string | null
        }
        Relationships: []
      }
      patient_sync_marker_backup_20260923: {
        Row: {
          captured_at: string | null
          id: string | null
          sf_clinical_synced_at: string | null
        }
        Insert: {
          captured_at?: string | null
          id?: string | null
          sf_clinical_synced_at?: string | null
        }
        Update: {
          captured_at?: string | null
          id?: string | null
          sf_clinical_synced_at?: string | null
        }
        Relationships: []
      }
      patients: {
        Row: {
          address: string | null
          allergies: string | null
          alternate_phone: string | null
          alternate_phone_last10: string | null
          auth_user_id: string | null
          avatar_url: string | null
          blood_group: string | null
          city: string | null
          consultation_reasons: string[] | null
          consultation_type: string | null
          created_at: string
          created_by: string | null
          current_medications: string | null
          date_of_birth: string | null
          days_since_last_visit: number | null
          dietary_advice: string | null
          doctor_id: string | null
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          engagement_compliance: number | null
          engagement_retention_signal: number | null
          engagement_revenue_value: number | null
          engagement_score: number | null
          engagement_tier: string | null
          engagement_treatment_depth: number | null
          engagement_updated_at: string | null
          engagement_visit_frequency: number | null
          facebook_url: string | null
          first_name: string
          follows_facebook: boolean | null
          follows_instagram: boolean | null
          gender: string | null
          id: string
          instagram_url: string | null
          is_vip: boolean
          last_name: string
          last_visit_date: string | null
          lifetime_value: number | null
          medical_history: string | null
          notes: string | null
          owner_id: string | null
          phone: string | null
          phone_last10: string | null
          pincode: string | null
          portal_pin_failed_attempts: number
          portal_pin_hash: string | null
          portal_pin_locked_until: string | null
          previous_treatments: string | null
          registered_at: string | null
          sf_attachments_synced_at: string | null
          sf_clinical_synced_at: string | null
          sf_id: string | null
          sf_pictures_synced_at: string | null
          sf_registered_at: string | null
          skin_concerns: string | null
          skin_type: string | null
          source: string | null
          source_ad_details: string | null
          source_other_text: string | null
          source_referral_doctor: string | null
          state: string | null
          status: string
          total_visits: number | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          address?: string | null
          allergies?: string | null
          alternate_phone?: string | null
          alternate_phone_last10?: string | null
          auth_user_id?: string | null
          avatar_url?: string | null
          blood_group?: string | null
          city?: string | null
          consultation_reasons?: string[] | null
          consultation_type?: string | null
          created_at?: string
          created_by?: string | null
          current_medications?: string | null
          date_of_birth?: string | null
          days_since_last_visit?: number | null
          dietary_advice?: string | null
          doctor_id?: string | null
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          engagement_compliance?: number | null
          engagement_retention_signal?: number | null
          engagement_revenue_value?: number | null
          engagement_score?: number | null
          engagement_tier?: string | null
          engagement_treatment_depth?: number | null
          engagement_updated_at?: string | null
          engagement_visit_frequency?: number | null
          facebook_url?: string | null
          first_name: string
          follows_facebook?: boolean | null
          follows_instagram?: boolean | null
          gender?: string | null
          id?: string
          instagram_url?: string | null
          is_vip?: boolean
          last_name: string
          last_visit_date?: string | null
          lifetime_value?: number | null
          medical_history?: string | null
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          phone_last10?: string | null
          pincode?: string | null
          portal_pin_failed_attempts?: number
          portal_pin_hash?: string | null
          portal_pin_locked_until?: string | null
          previous_treatments?: string | null
          registered_at?: string | null
          sf_attachments_synced_at?: string | null
          sf_clinical_synced_at?: string | null
          sf_id?: string | null
          sf_pictures_synced_at?: string | null
          sf_registered_at?: string | null
          skin_concerns?: string | null
          skin_type?: string | null
          source?: string | null
          source_ad_details?: string | null
          source_other_text?: string | null
          source_referral_doctor?: string | null
          state?: string | null
          status?: string
          total_visits?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          address?: string | null
          allergies?: string | null
          alternate_phone?: string | null
          alternate_phone_last10?: string | null
          auth_user_id?: string | null
          avatar_url?: string | null
          blood_group?: string | null
          city?: string | null
          consultation_reasons?: string[] | null
          consultation_type?: string | null
          created_at?: string
          created_by?: string | null
          current_medications?: string | null
          date_of_birth?: string | null
          days_since_last_visit?: number | null
          dietary_advice?: string | null
          doctor_id?: string | null
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          engagement_compliance?: number | null
          engagement_retention_signal?: number | null
          engagement_revenue_value?: number | null
          engagement_score?: number | null
          engagement_tier?: string | null
          engagement_treatment_depth?: number | null
          engagement_updated_at?: string | null
          engagement_visit_frequency?: number | null
          facebook_url?: string | null
          first_name?: string
          follows_facebook?: boolean | null
          follows_instagram?: boolean | null
          gender?: string | null
          id?: string
          instagram_url?: string | null
          is_vip?: boolean
          last_name?: string
          last_visit_date?: string | null
          lifetime_value?: number | null
          medical_history?: string | null
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          phone_last10?: string | null
          pincode?: string | null
          portal_pin_failed_attempts?: number
          portal_pin_hash?: string | null
          portal_pin_locked_until?: string | null
          previous_treatments?: string | null
          registered_at?: string | null
          sf_attachments_synced_at?: string | null
          sf_clinical_synced_at?: string | null
          sf_id?: string | null
          sf_pictures_synced_at?: string | null
          sf_registered_at?: string | null
          skin_concerns?: string | null
          skin_type?: string | null
          source?: string | null
          source_ad_details?: string | null
          source_other_text?: string | null
          source_referral_doctor?: string | null
          state?: string | null
          status?: string
          total_visits?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patients_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "doctors"
            referencedColumns: ["id"]
          },
        ]
      }
      patients_demographics_backup_20260921: {
        Row: {
          captured_at: string | null
          date_of_birth: string | null
          email: string | null
          gender: string | null
          id: string | null
          sf_id: string | null
        }
        Insert: {
          captured_at?: string | null
          date_of_birth?: string | null
          email?: string | null
          gender?: string | null
          id?: string | null
          sf_id?: string | null
        }
        Update: {
          captured_at?: string | null
          date_of_birth?: string | null
          email?: string | null
          gender?: string | null
          id?: string | null
          sf_id?: string | null
        }
        Relationships: []
      }
      patients_name_backup_20260921: {
        Row: {
          captured_at: string | null
          first_name: string | null
          id: string | null
          last_name: string | null
          sf_id: string | null
        }
        Insert: {
          captured_at?: string | null
          first_name?: string | null
          id?: string | null
          last_name?: string | null
          sf_id?: string | null
        }
        Update: {
          captured_at?: string | null
          first_name?: string | null
          id?: string | null
          last_name?: string | null
          sf_id?: string | null
        }
        Relationships: []
      }
      pharma_bill_items: {
        Row: {
          batch_number: string | null
          bill_id: string
          created_at: string
          id: string
          inventory_id: string | null
          product_id: string | null
          product_name: string
          quantity: number
          total_price: number
          unit_price: number
          uom: string | null
          uom_conversion: number
        }
        Insert: {
          batch_number?: string | null
          bill_id: string
          created_at?: string
          id?: string
          inventory_id?: string | null
          product_id?: string | null
          product_name: string
          quantity?: number
          total_price?: number
          unit_price?: number
          uom?: string | null
          uom_conversion?: number
        }
        Update: {
          batch_number?: string | null
          bill_id?: string
          created_at?: string
          id?: string
          inventory_id?: string | null
          product_id?: string | null
          product_name?: string
          quantity?: number
          total_price?: number
          unit_price?: number
          uom?: string | null
          uom_conversion?: number
        }
        Relationships: [
          {
            foreignKeyName: "pharma_bill_items_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "pharma_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pharma_bill_items_inventory_id_fkey"
            columns: ["inventory_id"]
            isOneToOne: false
            referencedRelation: "pharma_inventory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pharma_bill_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
        ]
      }
      pharma_bills: {
        Row: {
          bill_number: string
          cgst_amount: number | null
          created_at: string
          created_by: string | null
          discount: number
          id: string
          igst_amount: number | null
          net_amount: number
          owner_id: string | null
          patient_id: string | null
          patient_name: string | null
          payment_mode: string
          sgst_amount: number | null
          status: string
          tax_amount: number | null
          tax_id: string | null
          tax_rate: number | null
          total_amount: number
          updated_by: string | null
        }
        Insert: {
          bill_number: string
          cgst_amount?: number | null
          created_at?: string
          created_by?: string | null
          discount?: number
          id?: string
          igst_amount?: number | null
          net_amount?: number
          owner_id?: string | null
          patient_id?: string | null
          patient_name?: string | null
          payment_mode?: string
          sgst_amount?: number | null
          status?: string
          tax_amount?: number | null
          tax_id?: string | null
          tax_rate?: number | null
          total_amount?: number
          updated_by?: string | null
        }
        Update: {
          bill_number?: string
          cgst_amount?: number | null
          created_at?: string
          created_by?: string | null
          discount?: number
          id?: string
          igst_amount?: number | null
          net_amount?: number
          owner_id?: string | null
          patient_id?: string | null
          patient_name?: string | null
          payment_mode?: string
          sgst_amount?: number | null
          status?: string
          tax_amount?: number | null
          tax_id?: string | null
          tax_rate?: number | null
          total_amount?: number
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pharma_bills_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pharma_bills_tax_id_fkey"
            columns: ["tax_id"]
            isOneToOne: false
            referencedRelation: "tax_master"
            referencedColumns: ["id"]
          },
        ]
      }
      pharma_inventory: {
        Row: {
          batch_number: string
          cgst_percent: number
          created_at: string
          expiry_date: string
          gst_percent: number
          hsn_code: string | null
          id: string
          igst_percent: number
          invoice_number: string | null
          mrp: number
          product_id: string
          purchase_price: number
          purchase_quantity: number | null
          purchase_unit: string | null
          quantity: number
          received_date: string
          selling_price: number
          supplier: string | null
        }
        Insert: {
          batch_number: string
          cgst_percent?: number
          created_at?: string
          expiry_date: string
          gst_percent?: number
          hsn_code?: string | null
          id?: string
          igst_percent?: number
          invoice_number?: string | null
          mrp?: number
          product_id: string
          purchase_price?: number
          purchase_quantity?: number | null
          purchase_unit?: string | null
          quantity?: number
          received_date?: string
          selling_price?: number
          supplier?: string | null
        }
        Update: {
          batch_number?: string
          cgst_percent?: number
          created_at?: string
          expiry_date?: string
          gst_percent?: number
          hsn_code?: string | null
          id?: string
          igst_percent?: number
          invoice_number?: string | null
          mrp?: number
          product_id?: string
          purchase_price?: number
          purchase_quantity?: number | null
          purchase_unit?: string | null
          quantity?: number
          received_date?: string
          selling_price?: number
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pharma_inventory_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
        ]
      }
      pharma_product_units: {
        Row: {
          conversion_value: number
          created_at: string
          id: string
          is_active: boolean
          is_default: boolean
          product_id: string
          sort_order: number
          sub_unit: string
          updated_at: string
        }
        Insert: {
          conversion_value?: number
          created_at?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          product_id: string
          sort_order?: number
          sub_unit: string
          updated_at?: string
        }
        Update: {
          conversion_value?: number
          created_at?: string
          id?: string
          is_active?: boolean
          is_default?: boolean
          product_id?: string
          sort_order?: number
          sub_unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pharma_product_units_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
        ]
      }
      pharma_products: {
        Row: {
          base_unit: string | null
          category: string
          cgst_percent: number
          conversion_value: number
          created_at: string
          created_by: string | null
          default_duration: string | null
          default_frequency: string | null
          default_instructions: string | null
          duration: string | null
          expiry_date: string | null
          generic_name: string | null
          gst_percent: number
          hsn_code: string | null
          id: string
          igst_percent: number
          image_url: string | null
          instructions: string | null
          manufacturer: string | null
          mrp: number
          name: string
          purchase_unit: string | null
          qty_per_unit: number | null
          reorder_level: number
          sale_unit: string | null
          salesforce_id: string | null
          selling_price: number
          side_effects: string | null
          storage_instructions: string | null
          sub_unit: string | null
          unit: string
          updated_at: string
          updated_by: string | null
          vendor_id: string | null
        }
        Insert: {
          base_unit?: string | null
          category?: string
          cgst_percent?: number
          conversion_value?: number
          created_at?: string
          created_by?: string | null
          default_duration?: string | null
          default_frequency?: string | null
          default_instructions?: string | null
          duration?: string | null
          expiry_date?: string | null
          generic_name?: string | null
          gst_percent?: number
          hsn_code?: string | null
          id?: string
          igst_percent?: number
          image_url?: string | null
          instructions?: string | null
          manufacturer?: string | null
          mrp?: number
          name: string
          purchase_unit?: string | null
          qty_per_unit?: number | null
          reorder_level?: number
          sale_unit?: string | null
          salesforce_id?: string | null
          selling_price?: number
          side_effects?: string | null
          storage_instructions?: string | null
          sub_unit?: string | null
          unit?: string
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string | null
        }
        Update: {
          base_unit?: string | null
          category?: string
          cgst_percent?: number
          conversion_value?: number
          created_at?: string
          created_by?: string | null
          default_duration?: string | null
          default_frequency?: string | null
          default_instructions?: string | null
          duration?: string | null
          expiry_date?: string | null
          generic_name?: string | null
          gst_percent?: number
          hsn_code?: string | null
          id?: string
          igst_percent?: number
          image_url?: string | null
          instructions?: string | null
          manufacturer?: string | null
          mrp?: number
          name?: string
          purchase_unit?: string | null
          qty_per_unit?: number | null
          reorder_level?: number
          sale_unit?: string | null
          salesforce_id?: string | null
          selling_price?: number
          side_effects?: string | null
          storage_instructions?: string | null
          sub_unit?: string | null
          unit?: string
          updated_at?: string
          updated_by?: string | null
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pharma_products_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_order_items: {
        Row: {
          created_at: string
          id: string
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          total_price: number
          unit_price: number
        }
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          product_id?: string | null
          product_name: string
          quantity?: number
          total_price?: number
          unit_price?: number
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "portal_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "portal_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_orders: {
        Row: {
          address: string | null
          city: string | null
          created_at: string
          delivery_method: string
          id: string
          notes: string | null
          patient_id: string
          patient_name: string | null
          payment_mode: string | null
          payment_status: string
          phone: string | null
          pincode: string | null
          state: string | null
          status: string
          total_amount: number
          tracking_number: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          city?: string | null
          created_at?: string
          delivery_method?: string
          id?: string
          notes?: string | null
          patient_id: string
          patient_name?: string | null
          payment_mode?: string | null
          payment_status?: string
          phone?: string | null
          pincode?: string | null
          state?: string | null
          status?: string
          total_amount?: number
          tracking_number?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          created_at?: string
          delivery_method?: string
          id?: string
          notes?: string | null
          patient_id?: string
          patient_name?: string | null
          payment_mode?: string | null
          payment_status?: string
          phone?: string | null
          pincode?: string | null
          state?: string | null
          status?: string
          total_amount?: number
          tracking_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_orders_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_sessions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          last_used_at: string | null
          patient_id: string
          token_hash: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          last_used_at?: string | null
          patient_id: string
          token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          last_used_at?: string | null
          patient_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_sessions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_settings: {
        Row: {
          ai_bot_enabled: boolean
          appointments_booking_enabled: boolean
          appointments_reschedule_enabled: boolean
          bills_enabled: boolean
          clinic_hours_enabled: boolean
          clinical_photos_enabled: boolean
          created_at: string
          expiring_threshold_days: number
          feedback_enabled: boolean
          hide_expiring_products: boolean
          id: string
          low_stock_threshold: number | null
          our_team_enabled: boolean
          out_of_stock_behavior: string
          outstanding_balance_enabled: boolean
          procedure_history_enabled: boolean
          quick_action_order_medicine_enabled: boolean
          quick_action_request_appointment_enabled: boolean
          shop_enabled: boolean
          surveys_enabled: boolean
          treatment_history_enabled: boolean
          updated_at: string
        }
        Insert: {
          ai_bot_enabled?: boolean
          appointments_booking_enabled?: boolean
          appointments_reschedule_enabled?: boolean
          bills_enabled?: boolean
          clinic_hours_enabled?: boolean
          clinical_photos_enabled?: boolean
          created_at?: string
          expiring_threshold_days?: number
          feedback_enabled?: boolean
          hide_expiring_products?: boolean
          id?: string
          low_stock_threshold?: number | null
          our_team_enabled?: boolean
          out_of_stock_behavior?: string
          outstanding_balance_enabled?: boolean
          procedure_history_enabled?: boolean
          quick_action_order_medicine_enabled?: boolean
          quick_action_request_appointment_enabled?: boolean
          shop_enabled?: boolean
          surveys_enabled?: boolean
          treatment_history_enabled?: boolean
          updated_at?: string
        }
        Update: {
          ai_bot_enabled?: boolean
          appointments_booking_enabled?: boolean
          appointments_reschedule_enabled?: boolean
          bills_enabled?: boolean
          clinic_hours_enabled?: boolean
          clinical_photos_enabled?: boolean
          created_at?: string
          expiring_threshold_days?: number
          feedback_enabled?: boolean
          hide_expiring_products?: boolean
          id?: string
          low_stock_threshold?: number | null
          our_team_enabled?: boolean
          out_of_stock_behavior?: string
          outstanding_balance_enabled?: boolean
          procedure_history_enabled?: boolean
          quick_action_order_medicine_enabled?: boolean
          quick_action_request_appointment_enabled?: boolean
          shop_enabled?: boolean
          surveys_enabled?: boolean
          treatment_history_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      prescriptions: {
        Row: {
          created_at: string
          created_by: string | null
          dosage: string | null
          duration: string | null
          frequency: string | null
          id: string
          instructions: string | null
          medicine_name: string
          procedure_id: string | null
          product_id: string | null
          quantity: number
          sort_order: number | null
          survey_response_id: string | null
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          dosage?: string | null
          duration?: string | null
          frequency?: string | null
          id?: string
          instructions?: string | null
          medicine_name: string
          procedure_id?: string | null
          product_id?: string | null
          quantity?: number
          sort_order?: number | null
          survey_response_id?: string | null
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dosage?: string | null
          duration?: string | null
          frequency?: string | null
          id?: string
          instructions?: string | null
          medicine_name?: string
          procedure_id?: string | null
          product_id?: string | null
          quantity?: number
          sort_order?: number | null
          survey_response_id?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prescriptions_procedure_id_fkey"
            columns: ["procedure_id"]
            isOneToOne: false
            referencedRelation: "procedures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_survey_response_id_fkey"
            columns: ["survey_response_id"]
            isOneToOne: false
            referencedRelation: "survey_responses"
            referencedColumns: ["id"]
          },
        ]
      }
      prescriptions_moved_to_services_20260924: {
        Row: {
          created_at: string | null
          created_by: string | null
          dosage: string | null
          duration: string | null
          frequency: string | null
          id: string | null
          instructions: string | null
          medicine_name: string | null
          procedure_id: string | null
          product_id: string | null
          quantity: number | null
          survey_response_id: string | null
          updated_by: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          dosage?: string | null
          duration?: string | null
          frequency?: string | null
          id?: string | null
          instructions?: string | null
          medicine_name?: string | null
          procedure_id?: string | null
          product_id?: string | null
          quantity?: number | null
          survey_response_id?: string | null
          updated_by?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          dosage?: string | null
          duration?: string | null
          frequency?: string | null
          id?: string | null
          instructions?: string | null
          medicine_name?: string | null
          procedure_id?: string | null
          product_id?: string | null
          quantity?: number | null
          survey_response_id?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      problem_areas: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      procedure_attachments: {
        Row: {
          appointment_id: string | null
          created_at: string
          document_type: string | null
          file_name: string
          file_url: string
          id: string
          notes: string | null
          patient_id: string
          procedure_id: string | null
          sf_id: string | null
        }
        Insert: {
          appointment_id?: string | null
          created_at?: string
          document_type?: string | null
          file_name: string
          file_url: string
          id?: string
          notes?: string | null
          patient_id: string
          procedure_id?: string | null
          sf_id?: string | null
        }
        Update: {
          appointment_id?: string | null
          created_at?: string
          document_type?: string | null
          file_name?: string
          file_url?: string
          id?: string
          notes?: string | null
          patient_id?: string
          procedure_id?: string | null
          sf_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "procedure_attachments_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procedure_attachments_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "procedure_attachments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procedure_attachments_procedure_id_fkey"
            columns: ["procedure_id"]
            isOneToOne: false
            referencedRelation: "procedures"
            referencedColumns: ["id"]
          },
        ]
      }
      procedure_notes_backup_20260923: {
        Row: {
          captured_at: string | null
          consultation_notes: string | null
          id: string | null
          lab_tests: string | null
        }
        Insert: {
          captured_at?: string | null
          consultation_notes?: string | null
          id?: string | null
          lab_tests?: string | null
        }
        Update: {
          captured_at?: string | null
          consultation_notes?: string | null
          id?: string | null
          lab_tests?: string | null
        }
        Relationships: []
      }
      procedure_notes_backup_20260924: {
        Row: {
          id: string | null
          procedure_notes: string | null
          taken_at: string | null
        }
        Insert: {
          id?: string | null
          procedure_notes?: string | null
          taken_at?: string | null
        }
        Update: {
          id?: string | null
          procedure_notes?: string | null
          taken_at?: string | null
        }
        Relationships: []
      }
      procedure_service_backup_20260923: {
        Row: {
          appointment_id: string | null
          captured_at: string | null
          id: string | null
          service_name: string | null
        }
        Insert: {
          appointment_id?: string | null
          captured_at?: string | null
          id?: string | null
          service_name?: string | null
        }
        Update: {
          appointment_id?: string | null
          captured_at?: string | null
          id?: string | null
          service_name?: string | null
        }
        Relationships: []
      }
      procedure_services: {
        Row: {
          created_at: string
          id: string
          material_percent: number | null
          procedure_id: string
          procedure_notes: string | null
          recommendations: string | null
          service_id: string | null
          service_name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          material_percent?: number | null
          procedure_id: string
          procedure_notes?: string | null
          recommendations?: string | null
          service_id?: string | null
          service_name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          material_percent?: number | null
          procedure_id?: string
          procedure_notes?: string | null
          recommendations?: string | null
          service_id?: string | null
          service_name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "procedure_services_procedure_id_fkey"
            columns: ["procedure_id"]
            isOneToOne: false
            referencedRelation: "procedures"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procedure_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      procedure_sticky_notes: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          id: string
          procedure_id: string
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          procedure_id: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          procedure_id?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "procedure_sticky_notes_procedure_id_fkey"
            columns: ["procedure_id"]
            isOneToOne: false
            referencedRelation: "procedures"
            referencedColumns: ["id"]
          },
        ]
      }
      procedures: {
        Row: {
          additional_instructions: string | null
          appointment_id: string | null
          assisted_by: string | null
          assisted_by_ids: string[]
          cf_test: string | null
          consultation_notes: string | null
          created_at: string
          created_by: string | null
          date_not_recorded: boolean
          diagnosis: string | null
          id: string
          lab_tests: string | null
          owner_id: string | null
          patient_id: string
          procedure_date: string
          procedure_notes: string | null
          recommendations: string | null
          recurring_count: number | null
          recurring_dates: string[] | null
          review_notes: string | null
          service_name: string
          sf_id: string | null
          staff_id: string | null
          status: string
          survey_response_id: string | null
          symptoms: string | null
          updated_at: string
          updated_by: string | null
          visit_type: string
        }
        Insert: {
          additional_instructions?: string | null
          appointment_id?: string | null
          assisted_by?: string | null
          assisted_by_ids?: string[]
          cf_test?: string | null
          consultation_notes?: string | null
          created_at?: string
          created_by?: string | null
          date_not_recorded?: boolean
          diagnosis?: string | null
          id?: string
          lab_tests?: string | null
          owner_id?: string | null
          patient_id: string
          procedure_date?: string
          procedure_notes?: string | null
          recommendations?: string | null
          recurring_count?: number | null
          recurring_dates?: string[] | null
          review_notes?: string | null
          service_name: string
          sf_id?: string | null
          staff_id?: string | null
          status?: string
          survey_response_id?: string | null
          symptoms?: string | null
          updated_at?: string
          updated_by?: string | null
          visit_type?: string
        }
        Update: {
          additional_instructions?: string | null
          appointment_id?: string | null
          assisted_by?: string | null
          assisted_by_ids?: string[]
          cf_test?: string | null
          consultation_notes?: string | null
          created_at?: string
          created_by?: string | null
          date_not_recorded?: boolean
          diagnosis?: string | null
          id?: string
          lab_tests?: string | null
          owner_id?: string | null
          patient_id?: string
          procedure_date?: string
          procedure_notes?: string | null
          recommendations?: string | null
          recurring_count?: number | null
          recurring_dates?: string[] | null
          review_notes?: string | null
          service_name?: string
          sf_id?: string | null
          staff_id?: string | null
          status?: string
          survey_response_id?: string | null
          symptoms?: string | null
          updated_at?: string
          updated_by?: string | null
          visit_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "procedures_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procedures_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "procedures_assisted_by_fkey"
            columns: ["assisted_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procedures_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "procedures_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      procedures_date_backup_20260921: {
        Row: {
          appointment_id: string | null
          assisted_by: string | null
          assisted_by_ids: string[] | null
          cf_test: string | null
          consultation_notes: string | null
          created_at: string | null
          created_by: string | null
          diagnosis: string | null
          id: string | null
          lab_tests: string | null
          owner_id: string | null
          patient_id: string | null
          procedure_date: string | null
          procedure_notes: string | null
          recommendations: string | null
          recurring_count: number | null
          recurring_dates: string[] | null
          review_notes: string | null
          service_name: string | null
          sf_id: string | null
          staff_id: string | null
          status: string | null
          survey_response_id: string | null
          symptoms: string | null
          updated_at: string | null
          updated_by: string | null
          visit_type: string | null
        }
        Insert: {
          appointment_id?: string | null
          assisted_by?: string | null
          assisted_by_ids?: string[] | null
          cf_test?: string | null
          consultation_notes?: string | null
          created_at?: string | null
          created_by?: string | null
          diagnosis?: string | null
          id?: string | null
          lab_tests?: string | null
          owner_id?: string | null
          patient_id?: string | null
          procedure_date?: string | null
          procedure_notes?: string | null
          recommendations?: string | null
          recurring_count?: number | null
          recurring_dates?: string[] | null
          review_notes?: string | null
          service_name?: string | null
          sf_id?: string | null
          staff_id?: string | null
          status?: string | null
          survey_response_id?: string | null
          symptoms?: string | null
          updated_at?: string | null
          updated_by?: string | null
          visit_type?: string | null
        }
        Update: {
          appointment_id?: string | null
          assisted_by?: string | null
          assisted_by_ids?: string[] | null
          cf_test?: string | null
          consultation_notes?: string | null
          created_at?: string | null
          created_by?: string | null
          diagnosis?: string | null
          id?: string | null
          lab_tests?: string | null
          owner_id?: string | null
          patient_id?: string | null
          procedure_date?: string | null
          procedure_notes?: string | null
          recommendations?: string | null
          recurring_count?: number | null
          recurring_dates?: string[] | null
          review_notes?: string | null
          service_name?: string | null
          sf_id?: string | null
          staff_id?: string | null
          status?: string | null
          survey_response_id?: string | null
          symptoms?: string | null
          updated_at?: string | null
          updated_by?: string | null
          visit_type?: string | null
        }
        Relationships: []
      }
      procedures_service_backup_20260922: {
        Row: {
          captured_at: string | null
          id: string | null
          service_name: string | null
          sf_id: string | null
        }
        Insert: {
          captured_at?: string | null
          id?: string | null
          service_name?: string | null
          sf_id?: string | null
        }
        Update: {
          captured_at?: string | null
          id?: string | null
          service_name?: string | null
          sf_id?: string | null
        }
        Relationships: []
      }
      procedures_undated_20260925: {
        Row: {
          id: string | null
          original_procedure_date: string | null
          taken_at: string | null
        }
        Insert: {
          id?: string | null
          original_procedure_date?: string | null
          taken_at?: string | null
        }
        Update: {
          id?: string | null
          original_procedure_date?: string | null
          taken_at?: string | null
        }
        Relationships: []
      }
      product_prices: {
        Row: {
          created_at: string
          effective_from: string
          effective_to: string | null
          gst_percent: number
          id: string
          is_active: boolean
          mrp: number
          notes: string | null
          product_id: string
          purchase_price: number
          selling_price: number
        }
        Insert: {
          created_at?: string
          effective_from?: string
          effective_to?: string | null
          gst_percent?: number
          id?: string
          is_active?: boolean
          mrp?: number
          notes?: string | null
          product_id: string
          purchase_price?: number
          selling_price?: number
        }
        Update: {
          created_at?: string
          effective_from?: string
          effective_to?: string | null
          gst_percent?: number
          id?: string
          is_active?: boolean
          mrp?: number
          notes?: string | null
          product_id?: string
          purchase_price?: number
          selling_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
        ]
      }
      rca_questions: {
        Row: {
          ai_generated: boolean
          cause_id: string
          created_at: string
          help_text: string
          id: string
          is_active: boolean
          is_required: boolean
          options: Json
          question_text: string
          question_type: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          ai_generated?: boolean
          cause_id: string
          created_at?: string
          help_text?: string
          id?: string
          is_active?: boolean
          is_required?: boolean
          options?: Json
          question_text: string
          question_type?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ai_generated?: boolean
          cause_id?: string
          created_at?: string
          help_text?: string
          id?: string
          is_active?: boolean
          is_required?: boolean
          options?: Json
          question_text?: string
          question_type?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rca_questions_cause_id_fkey"
            columns: ["cause_id"]
            isOneToOne: false
            referencedRelation: "rca_root_causes"
            referencedColumns: ["id"]
          },
        ]
      }
      rca_root_causes: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          label: string
          sort_order: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          label: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          sort_order?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      report_folders: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      role_module_permissions: {
        Row: {
          can_create: boolean
          can_delete: boolean
          can_edit: boolean
          can_view: boolean
          created_at: string
          id: string
          module_key: string
          role_id: string
        }
        Insert: {
          can_create?: boolean
          can_delete?: boolean
          can_edit?: boolean
          can_view?: boolean
          created_at?: string
          id?: string
          module_key: string
          role_id: string
        }
        Update: {
          can_create?: boolean
          can_delete?: boolean
          can_edit?: boolean
          can_view?: boolean
          created_at?: string
          id?: string
          module_key?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_module_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "user_roles_config"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_reports: {
        Row: {
          chart_type: string
          columns: Json
          created_at: string
          description: string | null
          display_options: Json | null
          filters: Json
          folder_id: string | null
          group_columns: Json
          group_rows: Json
          id: string
          name: string
          primary_object: string
          related_object: string | null
          updated_at: string
        }
        Insert: {
          chart_type?: string
          columns?: Json
          created_at?: string
          description?: string | null
          display_options?: Json | null
          filters?: Json
          folder_id?: string | null
          group_columns?: Json
          group_rows?: Json
          id?: string
          name: string
          primary_object: string
          related_object?: string | null
          updated_at?: string
        }
        Update: {
          chart_type?: string
          columns?: Json
          created_at?: string
          description?: string | null
          display_options?: Json | null
          filters?: Json
          folder_id?: string | null
          group_columns?: Json
          group_rows?: Json
          id?: string
          name?: string
          primary_object?: string
          related_object?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_reports_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "report_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      service_medicines: {
        Row: {
          created_at: string
          duration: string | null
          frequency: string | null
          id: string
          instructions: string | null
          product_id: string
          service_id: string
        }
        Insert: {
          created_at?: string
          duration?: string | null
          frequency?: string | null
          id?: string
          instructions?: string | null
          product_id: string
          service_id: string
        }
        Update: {
          created_at?: string
          duration?: string | null
          frequency?: string | null
          id?: string
          instructions?: string | null
          product_id?: string
          service_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_medicines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_medicines_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          diagnosis: string | null
          duration: number
          gst_percent: number
          hsn_code: string | null
          id: string
          material_percent: number | null
          name: string
          price: number
          problem_area_ids: string[]
          procedure_notes: string | null
          recommendations: string[] | null
          salesforce_id: string | null
          symptoms: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          diagnosis?: string | null
          duration?: number
          gst_percent?: number
          hsn_code?: string | null
          id?: string
          material_percent?: number | null
          name: string
          price?: number
          problem_area_ids?: string[]
          procedure_notes?: string | null
          recommendations?: string[] | null
          salesforce_id?: string | null
          symptoms?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          diagnosis?: string | null
          duration?: number
          gst_percent?: number
          hsn_code?: string | null
          id?: string
          material_percent?: number | null
          name?: string
          price?: number
          problem_area_ids?: string[]
          procedure_notes?: string | null
          recommendations?: string[] | null
          salesforce_id?: string | null
          symptoms?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      sf_backfill_staging: {
        Row: {
          key: string
          kind: string
          value: string | null
        }
        Insert: {
          key: string
          kind: string
          value?: string | null
        }
        Update: {
          key?: string
          kind?: string
          value?: string | null
        }
        Relationships: []
      }
      sf_billing_headers: {
        Row: {
          bill_number: string | null
          discount: number | null
          gst_rate: number | null
          imported_at: string
          sf_created_at: string | null
          sf_id: string
          total_amount: number | null
          total_price: number | null
          total_service_fee: number | null
          total_tax_applicable: number | null
        }
        Insert: {
          bill_number?: string | null
          discount?: number | null
          gst_rate?: number | null
          imported_at?: string
          sf_created_at?: string | null
          sf_id: string
          total_amount?: number | null
          total_price?: number | null
          total_service_fee?: number | null
          total_tax_applicable?: number | null
        }
        Update: {
          bill_number?: string | null
          discount?: number | null
          gst_rate?: number | null
          imported_at?: string
          sf_created_at?: string | null
          sf_id?: string
          total_amount?: number | null
          total_price?: number | null
          total_service_fee?: number | null
          total_tax_applicable?: number | null
        }
        Relationships: []
      }
      sf_billing_line_items: {
        Row: {
          billing_sf_id: string
          cgst_sgst: number | null
          gst_rate: number | null
          imported_at: string
          mrp_per_unit: number | null
          product_name: string | null
          quantity: number | null
          service_name: string | null
          sf_created_at: string | null
          sf_id: string
          tax_amount: number | null
          tax_applicable: string | null
          total_price: number | null
        }
        Insert: {
          billing_sf_id: string
          cgst_sgst?: number | null
          gst_rate?: number | null
          imported_at?: string
          mrp_per_unit?: number | null
          product_name?: string | null
          quantity?: number | null
          service_name?: string | null
          sf_created_at?: string | null
          sf_id: string
          tax_amount?: number | null
          tax_applicable?: string | null
          total_price?: number | null
        }
        Update: {
          billing_sf_id?: string
          cgst_sgst?: number | null
          gst_rate?: number | null
          imported_at?: string
          mrp_per_unit?: number | null
          product_name?: string | null
          quantity?: number | null
          service_name?: string | null
          sf_created_at?: string | null
          sf_id?: string
          tax_amount?: number | null
          tax_applicable?: string | null
          total_price?: number | null
        }
        Relationships: []
      }
      sf_deleted_records: {
        Row: {
          deleted_at: string
          deleted_by: string | null
          object_type: string
          record_label: string | null
          sf_id: string
        }
        Insert: {
          deleted_at?: string
          deleted_by?: string | null
          object_type: string
          record_label?: string | null
          sf_id: string
        }
        Update: {
          deleted_at?: string
          deleted_by?: string | null
          object_type?: string
          record_label?: string | null
          sf_id?: string
        }
        Relationships: []
      }
      sf_price_book_entries: {
        Row: {
          code: string
          gst_rate: number | null
          imported_at: string
          is_active: boolean | null
          price_book_name: string | null
          service_name: string | null
          sf_created_at: string | null
          sf_id: string
          unit_price: number | null
        }
        Insert: {
          code: string
          gst_rate?: number | null
          imported_at?: string
          is_active?: boolean | null
          price_book_name?: string | null
          service_name?: string | null
          sf_created_at?: string | null
          sf_id: string
          unit_price?: number | null
        }
        Update: {
          code?: string
          gst_rate?: number | null
          imported_at?: string
          is_active?: boolean | null
          price_book_name?: string | null
          service_name?: string | null
          sf_created_at?: string | null
          sf_id?: string
          unit_price?: number | null
        }
        Relationships: []
      }
      sf_suppressed_inserts: {
        Row: {
          attempts: number
          first_seen: string
          last_seen: string
          object_type: string
          reason: string
          sf_id: string
        }
        Insert: {
          attempts?: number
          first_seen?: string
          last_seen?: string
          object_type: string
          reason: string
          sf_id: string
        }
        Update: {
          attempts?: number
          first_seen?: string
          last_seen?: string
          object_type?: string
          reason?: string
          sf_id?: string
        }
        Relationships: []
      }
      social_ad_accounts: {
        Row: {
          account_status: string | null
          ad_account_id: string
          connection_id: string
          created_at: string
          currency: string | null
          id: string
          name: string | null
          platform: string
          timezone_name: string | null
          updated_at: string
        }
        Insert: {
          account_status?: string | null
          ad_account_id: string
          connection_id: string
          created_at?: string
          currency?: string | null
          id?: string
          name?: string | null
          platform?: string
          timezone_name?: string | null
          updated_at?: string
        }
        Update: {
          account_status?: string | null
          ad_account_id?: string
          connection_id?: string
          created_at?: string
          currency?: string | null
          id?: string
          name?: string | null
          platform?: string
          timezone_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_ad_accounts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "social_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      social_ad_sets: {
        Row: {
          bid_amount: number | null
          bid_strategy: string | null
          billing_event: string | null
          budget_amount: number | null
          budget_type: string
          campaign_id: string
          created_at: string
          custom_audience_id: string | null
          end_at: string | null
          external_id: string | null
          id: string
          instagram_id: string | null
          last_synced_at: string | null
          name: string
          optimization_goal: string | null
          page_id: string | null
          placements: Json
          platform: string
          published_at: string | null
          start_at: string | null
          status: string
          targeting: Json
          timezone_name: string | null
          updated_at: string
        }
        Insert: {
          bid_amount?: number | null
          bid_strategy?: string | null
          billing_event?: string | null
          budget_amount?: number | null
          budget_type?: string
          campaign_id: string
          created_at?: string
          custom_audience_id?: string | null
          end_at?: string | null
          external_id?: string | null
          id?: string
          instagram_id?: string | null
          last_synced_at?: string | null
          name: string
          optimization_goal?: string | null
          page_id?: string | null
          placements?: Json
          platform?: string
          published_at?: string | null
          start_at?: string | null
          status?: string
          targeting?: Json
          timezone_name?: string | null
          updated_at?: string
        }
        Update: {
          bid_amount?: number | null
          bid_strategy?: string | null
          billing_event?: string | null
          budget_amount?: number | null
          budget_type?: string
          campaign_id?: string
          created_at?: string
          custom_audience_id?: string | null
          end_at?: string | null
          external_id?: string | null
          id?: string
          instagram_id?: string | null
          last_synced_at?: string | null
          name?: string
          optimization_goal?: string | null
          page_id?: string | null
          placements?: Json
          platform?: string
          published_at?: string | null
          start_at?: string | null
          status?: string
          targeting?: Json
          timezone_name?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_ad_sets_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "social_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_ad_sets_custom_audience_id_fkey"
            columns: ["custom_audience_id"]
            isOneToOne: false
            referencedRelation: "social_custom_audiences"
            referencedColumns: ["id"]
          },
        ]
      }
      social_ads: {
        Row: {
          ad_set_id: string
          ai_media: boolean
          call_to_action: string | null
          created_at: string
          creative_external_id: string | null
          creative_type: string
          description: string | null
          destination_enabled: boolean
          destination_url: string | null
          display_link: string | null
          external_id: string | null
          format: string
          headline: string | null
          id: string
          instagram_user_id: string | null
          lead_form_id: string | null
          media: Json
          multi_advertiser: boolean
          name: string
          platform: string
          primary_text: string | null
          status: string
          updated_at: string
          utm_parameters: string | null
        }
        Insert: {
          ad_set_id: string
          ai_media?: boolean
          call_to_action?: string | null
          created_at?: string
          creative_external_id?: string | null
          creative_type?: string
          description?: string | null
          destination_enabled?: boolean
          destination_url?: string | null
          display_link?: string | null
          external_id?: string | null
          format?: string
          headline?: string | null
          id?: string
          instagram_user_id?: string | null
          lead_form_id?: string | null
          media?: Json
          multi_advertiser?: boolean
          name: string
          platform?: string
          primary_text?: string | null
          status?: string
          updated_at?: string
          utm_parameters?: string | null
        }
        Update: {
          ad_set_id?: string
          ai_media?: boolean
          call_to_action?: string | null
          created_at?: string
          creative_external_id?: string | null
          creative_type?: string
          description?: string | null
          destination_enabled?: boolean
          destination_url?: string | null
          display_link?: string | null
          external_id?: string | null
          format?: string
          headline?: string | null
          id?: string
          instagram_user_id?: string | null
          lead_form_id?: string | null
          media?: Json
          multi_advertiser?: boolean
          name?: string
          platform?: string
          primary_text?: string | null
          status?: string
          updated_at?: string
          utm_parameters?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_ads_ad_set_id_fkey"
            columns: ["ad_set_id"]
            isOneToOne: false
            referencedRelation: "social_ad_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      social_campaigns: {
        Row: {
          ad_account_id: string | null
          bid_strategy: string | null
          budget_amount: number
          budget_type: string
          buying_type: string
          connection_id: string | null
          created_at: string
          created_by: string | null
          end_date: string | null
          external_id: string | null
          id: string
          last_synced_at: string | null
          meta_effective_status: string | null
          name: string
          objective: string
          platform: string
          published_at: string | null
          special_ad_categories: string[]
          special_ad_category_country: string[] | null
          spend_cap: number | null
          start_date: string | null
          status: string
          updated_at: string
        }
        Insert: {
          ad_account_id?: string | null
          bid_strategy?: string | null
          budget_amount?: number
          budget_type?: string
          buying_type?: string
          connection_id?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          external_id?: string | null
          id?: string
          last_synced_at?: string | null
          meta_effective_status?: string | null
          name: string
          objective?: string
          platform?: string
          published_at?: string | null
          special_ad_categories?: string[]
          special_ad_category_country?: string[] | null
          spend_cap?: number | null
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          ad_account_id?: string | null
          bid_strategy?: string | null
          budget_amount?: number
          budget_type?: string
          buying_type?: string
          connection_id?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          external_id?: string | null
          id?: string
          last_synced_at?: string | null
          meta_effective_status?: string | null
          name?: string
          objective?: string
          platform?: string
          published_at?: string | null
          special_ad_categories?: string[]
          special_ad_category_country?: string[] | null
          spend_cap?: number | null
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_campaigns_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "social_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      social_connections: {
        Row: {
          access_token_enc: string | null
          business_id: string | null
          business_name: string | null
          connected_by: string | null
          created_at: string
          default_ad_account_id: string | null
          default_ad_instagram_id: string | null
          default_ad_instagram_username: string | null
          default_instagram_id: string | null
          default_page_id: string | null
          external_user_id: string | null
          external_user_name: string | null
          id: string
          last_synced_at: string | null
          platform: string
          scopes: string[] | null
          status: string
          token_expires_at: string | null
          updated_at: string
        }
        Insert: {
          access_token_enc?: string | null
          business_id?: string | null
          business_name?: string | null
          connected_by?: string | null
          created_at?: string
          default_ad_account_id?: string | null
          default_ad_instagram_id?: string | null
          default_ad_instagram_username?: string | null
          default_instagram_id?: string | null
          default_page_id?: string | null
          external_user_id?: string | null
          external_user_name?: string | null
          id?: string
          last_synced_at?: string | null
          platform?: string
          scopes?: string[] | null
          status?: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Update: {
          access_token_enc?: string | null
          business_id?: string | null
          business_name?: string | null
          connected_by?: string | null
          created_at?: string
          default_ad_account_id?: string | null
          default_ad_instagram_id?: string | null
          default_ad_instagram_username?: string | null
          default_instagram_id?: string | null
          default_page_id?: string | null
          external_user_id?: string | null
          external_user_name?: string | null
          id?: string
          last_synced_at?: string | null
          platform?: string
          scopes?: string[] | null
          status?: string
          token_expires_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      social_custom_audiences: {
        Row: {
          ad_account_id: string
          connection_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          duplicate_count: number
          error: string | null
          external_id: string | null
          id: string
          identifier_schema: string[]
          invalid_count: number
          meta_status: Json
          name: string
          origin: string
          origin_ref: string | null
          platform: string
          row_count: number
          source: string
          status: string
          updated_at: string
        }
        Insert: {
          ad_account_id: string
          connection_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          duplicate_count?: number
          error?: string | null
          external_id?: string | null
          id?: string
          identifier_schema?: string[]
          invalid_count?: number
          meta_status?: Json
          name: string
          origin: string
          origin_ref?: string | null
          platform?: string
          row_count?: number
          source?: string
          status?: string
          updated_at?: string
        }
        Update: {
          ad_account_id?: string
          connection_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          duplicate_count?: number
          error?: string | null
          external_id?: string | null
          id?: string
          identifier_schema?: string[]
          invalid_count?: number
          meta_status?: Json
          name?: string
          origin?: string
          origin_ref?: string | null
          platform?: string
          row_count?: number
          source?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      social_insights: {
        Row: {
          clicks: number
          conversions: number
          created_at: string
          entity_id: string | null
          entity_type: string
          external_id: string | null
          id: string
          impressions: number
          leads: number
          platform: string
          purchases: number
          raw: Json | null
          reach: number
          revenue: number
          spend: number
          stat_date: string
          updated_at: string
        }
        Insert: {
          clicks?: number
          conversions?: number
          created_at?: string
          entity_id?: string | null
          entity_type: string
          external_id?: string | null
          id?: string
          impressions?: number
          leads?: number
          platform?: string
          purchases?: number
          raw?: Json | null
          reach?: number
          revenue?: number
          spend?: number
          stat_date: string
          updated_at?: string
        }
        Update: {
          clicks?: number
          conversions?: number
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          external_id?: string | null
          id?: string
          impressions?: number
          leads?: number
          platform?: string
          purchases?: number
          raw?: Json | null
          reach?: number
          revenue?: number
          spend?: number
          stat_date?: string
          updated_at?: string
        }
        Relationships: []
      }
      social_lead_forms: {
        Row: {
          block_display_for_non_targeted_viewer: boolean
          connection_id: string | null
          context_card: Json | null
          created_at: string
          created_by: string | null
          draft_payload: Json | null
          external_id: string | null
          follow_up_action_url: string | null
          id: string
          imported: boolean
          is_optimized_for_quality: boolean
          leads_count: number
          locale: string
          name: string
          page_id: string
          platform: string
          privacy_link_text: string | null
          privacy_policy_url: string | null
          questions: Json
          status: string
          thank_you_page: Json | null
          updated_at: string
        }
        Insert: {
          block_display_for_non_targeted_viewer?: boolean
          connection_id?: string | null
          context_card?: Json | null
          created_at?: string
          created_by?: string | null
          draft_payload?: Json | null
          external_id?: string | null
          follow_up_action_url?: string | null
          id?: string
          imported?: boolean
          is_optimized_for_quality?: boolean
          leads_count?: number
          locale?: string
          name: string
          page_id: string
          platform?: string
          privacy_link_text?: string | null
          privacy_policy_url?: string | null
          questions?: Json
          status?: string
          thank_you_page?: Json | null
          updated_at?: string
        }
        Update: {
          block_display_for_non_targeted_viewer?: boolean
          connection_id?: string | null
          context_card?: Json | null
          created_at?: string
          created_by?: string | null
          draft_payload?: Json | null
          external_id?: string | null
          follow_up_action_url?: string | null
          id?: string
          imported?: boolean
          is_optimized_for_quality?: boolean
          leads_count?: number
          locale?: string
          name?: string
          page_id?: string
          platform?: string
          privacy_link_text?: string | null
          privacy_policy_url?: string | null
          questions?: Json
          status?: string
          thank_you_page?: Json | null
          updated_at?: string
        }
        Relationships: []
      }
      social_lead_submissions: {
        Row: {
          ad_external_id: string | null
          ad_id: string | null
          created_at: string
          created_time: string | null
          external_id: string
          field_data: Json
          form_external_id: string | null
          id: string
          is_organic: boolean | null
          lead_id: string | null
          platform: string
        }
        Insert: {
          ad_external_id?: string | null
          ad_id?: string | null
          created_at?: string
          created_time?: string | null
          external_id: string
          field_data?: Json
          form_external_id?: string | null
          id?: string
          is_organic?: boolean | null
          lead_id?: string | null
          platform?: string
        }
        Update: {
          ad_external_id?: string | null
          ad_id?: string | null
          created_at?: string
          created_time?: string | null
          external_id?: string
          field_data?: Json
          form_external_id?: string | null
          id?: string
          is_organic?: boolean | null
          lead_id?: string | null
          platform?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_lead_submissions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      social_pages: {
        Row: {
          category: string | null
          connection_id: string
          created_at: string
          id: string
          instagram_id: string | null
          instagram_username: string | null
          page_id: string
          page_name: string | null
          page_token_enc: string | null
          picture_url: string | null
          platform: string
          updated_at: string
        }
        Insert: {
          category?: string | null
          connection_id: string
          created_at?: string
          id?: string
          instagram_id?: string | null
          instagram_username?: string | null
          page_id: string
          page_name?: string | null
          page_token_enc?: string | null
          picture_url?: string | null
          platform?: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          connection_id?: string
          created_at?: string
          id?: string
          instagram_id?: string | null
          instagram_username?: string | null
          page_id?: string
          page_name?: string | null
          page_token_enc?: string | null
          picture_url?: string | null
          platform?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_pages_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "social_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      social_posts: {
        Row: {
          connection_id: string | null
          created_at: string
          created_by: string | null
          destination: string
          error_message: string | null
          facebook_post_id: string | null
          id: string
          instagram_id: string | null
          instagram_post_id: string | null
          media_url: string | null
          message: string | null
          page_id: string | null
          platform: string
          post_type: string
          published_at: string | null
          scheduled_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          connection_id?: string | null
          created_at?: string
          created_by?: string | null
          destination?: string
          error_message?: string | null
          facebook_post_id?: string | null
          id?: string
          instagram_id?: string | null
          instagram_post_id?: string | null
          media_url?: string | null
          message?: string | null
          page_id?: string | null
          platform?: string
          post_type?: string
          published_at?: string | null
          scheduled_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          connection_id?: string | null
          created_at?: string
          created_by?: string | null
          destination?: string
          error_message?: string | null
          facebook_post_id?: string | null
          id?: string
          instagram_id?: string | null
          instagram_post_id?: string | null
          media_url?: string | null
          message?: string | null
          page_id?: string | null
          platform?: string
          post_type?: string
          published_at?: string | null
          scheduled_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "social_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      staff: {
        Row: {
          approves_requests: boolean
          auth_user_id: string | null
          consultation_fee: number
          consultation_hsn: string | null
          created_at: string
          created_by: string | null
          email: string | null
          first_name: string
          force_password_change: boolean | null
          id: string
          is_active: boolean | null
          last_name: string
          phone: string | null
          photo_url: string | null
          report_period_limit: string
          role: string
          role_id: string | null
          specialization: string | null
          theme_preference: string
          updated_at: string
          updated_by: string | null
          work_end_time: string | null
          work_start_time: string | null
        }
        Insert: {
          approves_requests?: boolean
          auth_user_id?: string | null
          consultation_fee?: number
          consultation_hsn?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          first_name: string
          force_password_change?: boolean | null
          id?: string
          is_active?: boolean | null
          last_name: string
          phone?: string | null
          photo_url?: string | null
          report_period_limit?: string
          role: string
          role_id?: string | null
          specialization?: string | null
          theme_preference?: string
          updated_at?: string
          updated_by?: string | null
          work_end_time?: string | null
          work_start_time?: string | null
        }
        Update: {
          approves_requests?: boolean
          auth_user_id?: string | null
          consultation_fee?: number
          consultation_hsn?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          first_name?: string
          force_password_change?: boolean | null
          id?: string
          is_active?: boolean | null
          last_name?: string
          phone?: string | null
          photo_url?: string | null
          report_period_limit?: string
          role?: string
          role_id?: string | null
          specialization?: string | null
          theme_preference?: string
          updated_at?: string
          updated_by?: string | null
          work_end_time?: string | null
          work_start_time?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "user_roles_config"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_aspirations: {
        Row: {
          created_at: string
          description: string | null
          id: string
          staff_id: string
          status: string
          target_date: string | null
          title: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          staff_id: string
          status?: string
          target_date?: string | null
          title: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          staff_id?: string
          status?: string
          target_date?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_aspirations_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_education: {
        Row: {
          created_at: string
          degree: string
          end_year: number | null
          field_of_study: string | null
          id: string
          institution: string
          notes: string | null
          staff_id: string
          start_year: number | null
        }
        Insert: {
          created_at?: string
          degree: string
          end_year?: number | null
          field_of_study?: string | null
          id?: string
          institution: string
          notes?: string | null
          staff_id: string
          start_year?: number | null
        }
        Update: {
          created_at?: string
          degree?: string
          end_year?: number | null
          field_of_study?: string | null
          id?: string
          institution?: string
          notes?: string | null
          staff_id?: string
          start_year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_education_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_experience: {
        Row: {
          company: string
          created_at: string
          end_date: string | null
          id: string
          notes: string | null
          staff_id: string
          start_date: string | null
          title: string
        }
        Insert: {
          company: string
          created_at?: string
          end_date?: string | null
          id?: string
          notes?: string | null
          staff_id: string
          start_date?: string | null
          title: string
        }
        Update: {
          company?: string
          created_at?: string
          end_date?: string | null
          id?: string
          notes?: string | null
          staff_id?: string
          start_date?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_experience_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_leave_balances: {
        Row: {
          created_at: string
          id: string
          leave_type_id: string
          opening_balance: number
          staff_id: string
          updated_at: string
          used: number
          year: number
        }
        Insert: {
          created_at?: string
          id?: string
          leave_type_id: string
          opening_balance?: number
          staff_id: string
          updated_at?: string
          used?: number
          year?: number
        }
        Update: {
          created_at?: string
          id?: string
          leave_type_id?: string
          opening_balance?: number
          staff_id?: string
          updated_at?: string
          used?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "staff_leave_balances_leave_type_id_fkey"
            columns: ["leave_type_id"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_leave_balances_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_requests: {
        Row: {
          created_at: string
          description: string | null
          id: string
          priority: string
          resolved_at: string | null
          staff_id: string
          status: string
          title: string
          type: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          priority?: string
          resolved_at?: string | null
          staff_id: string
          status?: string
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          priority?: string
          resolved_at?: string | null
          staff_id?: string
          status?: string
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_requests_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          permissions: string[] | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          permissions?: string[] | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          permissions?: string[] | null
        }
        Relationships: []
      }
      survey_assignments: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          notes: string | null
          patient_id: string
          response_id: string | null
          status: string
          template_id: string
          updated_at: string
        }
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          patient_id: string
          response_id?: string | null
          status?: string
          template_id: string
          updated_at?: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          notes?: string | null
          patient_id?: string
          response_id?: string | null
          status?: string
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_assignments_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "survey_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_questions: {
        Row: {
          created_at: string
          help_text: string
          id: string
          ideal_answer: Json | null
          image_url: string | null
          is_active: boolean
          is_required: boolean
          max_choices: number | null
          max_length: number | null
          options: Json | null
          question_text: string
          question_type: string
          sort_order: number
          template_id: string
        }
        Insert: {
          created_at?: string
          help_text?: string
          id?: string
          ideal_answer?: Json | null
          image_url?: string | null
          is_active?: boolean
          is_required?: boolean
          max_choices?: number | null
          max_length?: number | null
          options?: Json | null
          question_text: string
          question_type?: string
          sort_order?: number
          template_id: string
        }
        Update: {
          created_at?: string
          help_text?: string
          id?: string
          ideal_answer?: Json | null
          image_url?: string | null
          is_active?: boolean
          is_required?: boolean
          max_choices?: number | null
          max_length?: number | null
          options?: Json | null
          question_text?: string
          question_type?: string
          sort_order?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_questions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "survey_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_responses: {
        Row: {
          ai_products: Json | null
          ai_recommendation: Json | null
          ai_services: Json | null
          answers: Json | null
          appointment_id: string | null
          created_at: string
          created_by: string | null
          dr_notes: string | null
          dr_status: string
          id: string
          patient_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          selected_products: Json | null
          selected_services: Json | null
          template_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          ai_products?: Json | null
          ai_recommendation?: Json | null
          ai_services?: Json | null
          answers?: Json | null
          appointment_id?: string | null
          created_at?: string
          created_by?: string | null
          dr_notes?: string | null
          dr_status?: string
          id?: string
          patient_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          selected_products?: Json | null
          selected_services?: Json | null
          template_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          ai_products?: Json | null
          ai_recommendation?: Json | null
          ai_services?: Json | null
          answers?: Json | null
          appointment_id?: string | null
          created_at?: string
          created_by?: string | null
          dr_notes?: string | null
          dr_status?: string
          id?: string
          patient_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          selected_products?: Json | null
          selected_services?: Json | null
          template_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "survey_responses_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_responses_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "survey_responses_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_responses_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_responses_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "survey_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_template_products: {
        Row: {
          advice_text: string | null
          created_at: string
          dosage: string | null
          duration: string | null
          frequency: string | null
          id: string
          instructions: string | null
          product_id: string
          template_id: string
        }
        Insert: {
          advice_text?: string | null
          created_at?: string
          dosage?: string | null
          duration?: string | null
          frequency?: string | null
          id?: string
          instructions?: string | null
          product_id: string
          template_id: string
        }
        Update: {
          advice_text?: string | null
          created_at?: string
          dosage?: string | null
          duration?: string | null
          frequency?: string | null
          id?: string
          instructions?: string | null
          product_id?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_template_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_template_products_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "survey_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_template_services: {
        Row: {
          advice_text: string | null
          created_at: string
          id: string
          service_id: string
          template_id: string
        }
        Insert: {
          advice_text?: string | null
          created_at?: string
          id?: string
          service_id: string
          template_id: string
        }
        Update: {
          advice_text?: string | null
          created_at?: string
          id?: string
          service_id?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "survey_template_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_template_services_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "survey_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      survey_templates: {
        Row: {
          age_range_max: number | null
          age_range_min: number | null
          approval_status: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          problem_area_id: string | null
          questions_per_page: number
          service_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          age_range_max?: number | null
          age_range_min?: number | null
          approval_status?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          problem_area_id?: string | null
          questions_per_page?: number
          service_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          age_range_max?: number | null
          age_range_min?: number | null
          approval_status?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          problem_area_id?: string | null
          questions_per_page?: number
          service_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "survey_templates_problem_area_id_fkey"
            columns: ["problem_area_id"]
            isOneToOne: false
            referencedRelation: "problem_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "survey_templates_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      tax_master: {
        Row: {
          cgst: number | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          igst: number | null
          is_active: boolean
          name: string
          rate: number | null
          sgst: number | null
          updated_by: string | null
        }
        Insert: {
          cgst?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          igst?: number | null
          is_active?: boolean
          name: string
          rate?: number | null
          sgst?: number | null
          updated_by?: string | null
        }
        Update: {
          cgst?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          igst?: number | null
          is_active?: boolean
          name?: string
          rate?: number | null
          sgst?: number | null
          updated_by?: string | null
        }
        Relationships: []
      }
      tax_master_products: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          product_id: string
          tax_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          product_id: string
          tax_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          product_id?: string
          tax_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tax_master_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pharma_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tax_master_products_tax_id_fkey"
            columns: ["tax_id"]
            isOneToOne: false
            referencedRelation: "tax_master"
            referencedColumns: ["id"]
          },
        ]
      }
      tax_master_services: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          service_id: string
          tax_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          service_id: string
          tax_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          service_id?: string
          tax_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tax_master_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tax_master_services_tax_id_fkey"
            columns: ["tax_id"]
            isOneToOne: false
            referencedRelation: "tax_master"
            referencedColumns: ["id"]
          },
        ]
      }
      test_appointments_backup_20260922: {
        Row: {
          appointment_type: string | null
          consultation_reasons: string[] | null
          consultation_type: string | null
          created_at: string | null
          created_by: string | null
          doctor_name: string | null
          end_time: string | null
          id: string | null
          is_recurring: boolean | null
          owner_id: string | null
          parent_appointment_id: string | null
          patient_id: string | null
          patient_name: string | null
          problem_area_ids: string[] | null
          reason_for_consultation: string | null
          recurrence_end_date: string | null
          recurrence_pattern: string | null
          service: string | null
          sf_id: string | null
          source: string | null
          staff_id: string | null
          start_time: string | null
          status: string | null
          survey_template_id: string | null
          updated_at: string | null
          updated_by: string | null
          visit_status: string | null
        }
        Insert: {
          appointment_type?: string | null
          consultation_reasons?: string[] | null
          consultation_type?: string | null
          created_at?: string | null
          created_by?: string | null
          doctor_name?: string | null
          end_time?: string | null
          id?: string | null
          is_recurring?: boolean | null
          owner_id?: string | null
          parent_appointment_id?: string | null
          patient_id?: string | null
          patient_name?: string | null
          problem_area_ids?: string[] | null
          reason_for_consultation?: string | null
          recurrence_end_date?: string | null
          recurrence_pattern?: string | null
          service?: string | null
          sf_id?: string | null
          source?: string | null
          staff_id?: string | null
          start_time?: string | null
          status?: string | null
          survey_template_id?: string | null
          updated_at?: string | null
          updated_by?: string | null
          visit_status?: string | null
        }
        Update: {
          appointment_type?: string | null
          consultation_reasons?: string[] | null
          consultation_type?: string | null
          created_at?: string | null
          created_by?: string | null
          doctor_name?: string | null
          end_time?: string | null
          id?: string | null
          is_recurring?: boolean | null
          owner_id?: string | null
          parent_appointment_id?: string | null
          patient_id?: string | null
          patient_name?: string | null
          problem_area_ids?: string[] | null
          reason_for_consultation?: string | null
          recurrence_end_date?: string | null
          recurrence_pattern?: string | null
          service?: string | null
          sf_id?: string | null
          source?: string | null
          staff_id?: string | null
          start_time?: string | null
          status?: string | null
          survey_template_id?: string | null
          updated_at?: string | null
          updated_by?: string | null
          visit_status?: string | null
        }
        Relationships: []
      }
      test_patients_backup_20260922: {
        Row: {
          address: string | null
          allergies: string | null
          auth_user_id: string | null
          blood_group: string | null
          city: string | null
          consultation_reasons: string[] | null
          consultation_type: string | null
          created_at: string | null
          created_by: string | null
          current_medications: string | null
          date_of_birth: string | null
          days_since_last_visit: number | null
          doctor_id: string | null
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          engagement_compliance: number | null
          engagement_retention_signal: number | null
          engagement_revenue_value: number | null
          engagement_score: number | null
          engagement_tier: string | null
          engagement_treatment_depth: number | null
          engagement_updated_at: string | null
          engagement_visit_frequency: number | null
          facebook_url: string | null
          first_name: string | null
          follows_facebook: boolean | null
          follows_instagram: boolean | null
          gender: string | null
          id: string | null
          instagram_url: string | null
          last_name: string | null
          last_visit_date: string | null
          lifetime_value: number | null
          medical_history: string | null
          notes: string | null
          owner_id: string | null
          phone: string | null
          pincode: string | null
          portal_pin_failed_attempts: number | null
          portal_pin_hash: string | null
          portal_pin_locked_until: string | null
          previous_treatments: string | null
          registered_at: string | null
          sf_attachments_synced_at: string | null
          sf_clinical_synced_at: string | null
          sf_id: string | null
          sf_pictures_synced_at: string | null
          sf_registered_at: string | null
          skin_concerns: string | null
          skin_type: string | null
          source: string | null
          source_ad_details: string | null
          source_other_text: string | null
          source_referral_doctor: string | null
          state: string | null
          status: string | null
          total_visits: number | null
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          address?: string | null
          allergies?: string | null
          auth_user_id?: string | null
          blood_group?: string | null
          city?: string | null
          consultation_reasons?: string[] | null
          consultation_type?: string | null
          created_at?: string | null
          created_by?: string | null
          current_medications?: string | null
          date_of_birth?: string | null
          days_since_last_visit?: number | null
          doctor_id?: string | null
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          engagement_compliance?: number | null
          engagement_retention_signal?: number | null
          engagement_revenue_value?: number | null
          engagement_score?: number | null
          engagement_tier?: string | null
          engagement_treatment_depth?: number | null
          engagement_updated_at?: string | null
          engagement_visit_frequency?: number | null
          facebook_url?: string | null
          first_name?: string | null
          follows_facebook?: boolean | null
          follows_instagram?: boolean | null
          gender?: string | null
          id?: string | null
          instagram_url?: string | null
          last_name?: string | null
          last_visit_date?: string | null
          lifetime_value?: number | null
          medical_history?: string | null
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          pincode?: string | null
          portal_pin_failed_attempts?: number | null
          portal_pin_hash?: string | null
          portal_pin_locked_until?: string | null
          previous_treatments?: string | null
          registered_at?: string | null
          sf_attachments_synced_at?: string | null
          sf_clinical_synced_at?: string | null
          sf_id?: string | null
          sf_pictures_synced_at?: string | null
          sf_registered_at?: string | null
          skin_concerns?: string | null
          skin_type?: string | null
          source?: string | null
          source_ad_details?: string | null
          source_other_text?: string | null
          source_referral_doctor?: string | null
          state?: string | null
          status?: string | null
          total_visits?: number | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          address?: string | null
          allergies?: string | null
          auth_user_id?: string | null
          blood_group?: string | null
          city?: string | null
          consultation_reasons?: string[] | null
          consultation_type?: string | null
          created_at?: string | null
          created_by?: string | null
          current_medications?: string | null
          date_of_birth?: string | null
          days_since_last_visit?: number | null
          doctor_id?: string | null
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          engagement_compliance?: number | null
          engagement_retention_signal?: number | null
          engagement_revenue_value?: number | null
          engagement_score?: number | null
          engagement_tier?: string | null
          engagement_treatment_depth?: number | null
          engagement_updated_at?: string | null
          engagement_visit_frequency?: number | null
          facebook_url?: string | null
          first_name?: string | null
          follows_facebook?: boolean | null
          follows_instagram?: boolean | null
          gender?: string | null
          id?: string | null
          instagram_url?: string | null
          last_name?: string | null
          last_visit_date?: string | null
          lifetime_value?: number | null
          medical_history?: string | null
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          pincode?: string | null
          portal_pin_failed_attempts?: number | null
          portal_pin_hash?: string | null
          portal_pin_locked_until?: string | null
          previous_treatments?: string | null
          registered_at?: string | null
          sf_attachments_synced_at?: string | null
          sf_clinical_synced_at?: string | null
          sf_id?: string | null
          sf_pictures_synced_at?: string | null
          sf_registered_at?: string | null
          skin_concerns?: string | null
          skin_type?: string | null
          source?: string | null
          source_ad_details?: string | null
          source_other_text?: string | null
          source_referral_doctor?: string | null
          state?: string | null
          status?: string | null
          total_visits?: number | null
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      test_procedures_backup_20260922: {
        Row: {
          appointment_id: string | null
          assisted_by: string | null
          assisted_by_ids: string[] | null
          cf_test: string | null
          consultation_notes: string | null
          created_at: string | null
          created_by: string | null
          diagnosis: string | null
          id: string | null
          lab_tests: string | null
          owner_id: string | null
          patient_id: string | null
          procedure_date: string | null
          procedure_notes: string | null
          recommendations: string | null
          recurring_count: number | null
          recurring_dates: string[] | null
          review_notes: string | null
          service_name: string | null
          sf_id: string | null
          staff_id: string | null
          status: string | null
          survey_response_id: string | null
          symptoms: string | null
          updated_at: string | null
          updated_by: string | null
          visit_type: string | null
        }
        Insert: {
          appointment_id?: string | null
          assisted_by?: string | null
          assisted_by_ids?: string[] | null
          cf_test?: string | null
          consultation_notes?: string | null
          created_at?: string | null
          created_by?: string | null
          diagnosis?: string | null
          id?: string | null
          lab_tests?: string | null
          owner_id?: string | null
          patient_id?: string | null
          procedure_date?: string | null
          procedure_notes?: string | null
          recommendations?: string | null
          recurring_count?: number | null
          recurring_dates?: string[] | null
          review_notes?: string | null
          service_name?: string | null
          sf_id?: string | null
          staff_id?: string | null
          status?: string | null
          survey_response_id?: string | null
          symptoms?: string | null
          updated_at?: string | null
          updated_by?: string | null
          visit_type?: string | null
        }
        Update: {
          appointment_id?: string | null
          assisted_by?: string | null
          assisted_by_ids?: string[] | null
          cf_test?: string | null
          consultation_notes?: string | null
          created_at?: string | null
          created_by?: string | null
          diagnosis?: string | null
          id?: string | null
          lab_tests?: string | null
          owner_id?: string | null
          patient_id?: string | null
          procedure_date?: string | null
          procedure_notes?: string | null
          recommendations?: string | null
          recurring_count?: number | null
          recurring_dates?: string[] | null
          review_notes?: string | null
          service_name?: string | null
          sf_id?: string | null
          staff_id?: string | null
          status?: string | null
          survey_response_id?: string | null
          symptoms?: string | null
          updated_at?: string | null
          updated_by?: string | null
          visit_type?: string | null
        }
        Relationships: []
      }
      therapy_notes_retired_20260918: {
        Row: {
          appointment_id: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          note: string
          patient_id: string | null
          updated_at: string
        }
        Insert: {
          appointment_id: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          note: string
          patient_id?: string | null
          updated_at?: string
        }
        Update: {
          appointment_id?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          note?: string
          patient_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "therapy_notes_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "therapy_notes_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
        ]
      }
      trash_items: {
        Row: {
          child_data: Json
          created_at: string
          deleted_at: string
          deleted_by: string | null
          deleted_by_name: string | null
          id: string
          object_type: string
          purged_at: string | null
          purged_by: string | null
          record_data: Json
          record_id: string
          record_label: string | null
          restored_at: string | null
          restored_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          child_data?: Json
          created_at?: string
          deleted_at?: string
          deleted_by?: string | null
          deleted_by_name?: string | null
          id?: string
          object_type: string
          purged_at?: string | null
          purged_by?: string | null
          record_data: Json
          record_id: string
          record_label?: string | null
          restored_at?: string | null
          restored_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          child_data?: Json
          created_at?: string
          deleted_at?: string
          deleted_by?: string | null
          deleted_by_name?: string | null
          id?: string
          object_type?: string
          purged_at?: string | null
          purged_by?: string | null
          record_data?: Json
          record_id?: string
          record_label?: string | null
          restored_at?: string | null
          restored_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      trash_settings: {
        Row: {
          auto_purge: boolean
          created_at: string
          id: boolean
          retention_days: number
          updated_at: string
        }
        Insert: {
          auto_purge?: boolean
          created_at?: string
          id?: boolean
          retention_days?: number
          updated_at?: string
        }
        Update: {
          auto_purge?: boolean
          created_at?: string
          id?: boolean
          retention_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      treatment_names: {
        Row: {
          added_at: string
          name: string
          source: string
        }
        Insert: {
          added_at?: string
          name: string
          source: string
        }
        Update: {
          added_at?: string
          name?: string
          source?: string
        }
        Relationships: []
      }
      unit_master: {
        Row: {
          conversion_qty: number | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          sub_unit_name: string | null
        }
        Insert: {
          conversion_qty?: number | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          sub_unit_name?: string | null
        }
        Update: {
          conversion_qty?: number | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sub_unit_name?: string | null
        }
        Relationships: []
      }
      user_roles_config: {
        Row: {
          appointment_scope: string
          created_at: string
          data_scope: string
          description: string | null
          id: string
          is_system: boolean
          name: string
        }
        Insert: {
          appointment_scope?: string
          created_at?: string
          data_scope?: string
          description?: string | null
          id?: string
          is_system?: boolean
          name: string
        }
        Update: {
          appointment_scope?: string
          created_at?: string
          data_scope?: string
          description?: string | null
          id?: string
          is_system?: boolean
          name?: string
        }
        Relationships: []
      }
      validation_rules: {
        Row: {
          config: Json
          created_at: string
          created_by: string | null
          description: string | null
          execute_when: string
          field_key: string
          id: string
          is_active: boolean
          name: string
          object_key: string
          updated_at: string
          validate_on: string
        }
        Insert: {
          config?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          execute_when?: string
          field_key: string
          id?: string
          is_active?: boolean
          name: string
          object_key: string
          updated_at?: string
          validate_on?: string
        }
        Update: {
          config?: Json
          created_at?: string
          created_by?: string | null
          description?: string | null
          execute_when?: string
          field_key?: string
          id?: string
          is_active?: boolean
          name?: string
          object_key?: string
          updated_at?: string
          validate_on?: string
        }
        Relationships: []
      }
      vendor_contacts: {
        Row: {
          contact_name: string
          created_at: string
          email: string | null
          id: string
          phone: string | null
          vendor_id: string
        }
        Insert: {
          contact_name: string
          created_at?: string
          email?: string | null
          id?: string
          phone?: string | null
          vendor_id: string
        }
        Update: {
          contact_name?: string
          created_at?: string
          email?: string | null
          id?: string
          phone?: string | null
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_contacts_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          address: string | null
          category: string | null
          city: string | null
          contact_person: string | null
          created_at: string
          created_by: string | null
          email: string | null
          gst_number: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          state: string | null
          updated_at: string
          updated_by: string | null
          website: string | null
        }
        Insert: {
          address?: string | null
          category?: string | null
          city?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          gst_number?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          state?: string | null
          updated_at?: string
          updated_by?: string | null
          website?: string | null
        }
        Update: {
          address?: string | null
          category?: string | null
          city?: string | null
          contact_person?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          gst_number?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          state?: string | null
          updated_at?: string
          updated_by?: string | null
          website?: string | null
        }
        Relationships: []
      }
      week_off_config: {
        Row: {
          alternate_pattern: string | null
          day_of_week: number
          id: string
          is_off: boolean
          updated_at: string
        }
        Insert: {
          alternate_pattern?: string | null
          day_of_week: number
          id?: string
          is_off?: boolean
          updated_at?: string
        }
        Update: {
          alternate_pattern?: string | null
          day_of_week?: number
          id?: string
          is_off?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_conversations: {
        Row: {
          content: string
          created_at: string
          direction: string
          id: string
          message_sid: string | null
          patient_id: string | null
          phone: string
          role: string
        }
        Insert: {
          content: string
          created_at?: string
          direction: string
          id?: string
          message_sid?: string | null
          patient_id?: string | null
          phone: string
          role: string
        }
        Update: {
          content?: string
          created_at?: string
          direction?: string
          id?: string
          message_sid?: string | null
          patient_id?: string | null
          phone?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_conversations_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_delivery_log: {
        Row: {
          body_preview: string | null
          error_code: number | null
          error_message: string | null
          kind: string
          message_sid: string
          patient_id: string | null
          phone: string
          sent_at: string
          status: string
          updated_at: string
        }
        Insert: {
          body_preview?: string | null
          error_code?: number | null
          error_message?: string | null
          kind?: string
          message_sid: string
          patient_id?: string | null
          phone: string
          sent_at: string
          status: string
          updated_at?: string
        }
        Update: {
          body_preview?: string | null
          error_code?: number | null
          error_message?: string | null
          kind?: string
          message_sid?: string
          patient_id?: string | null
          phone?: string
          sent_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_delivery_log_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_delivery_log_backup_20261014: {
        Row: {
          body_preview: string | null
          error_code: number | null
          error_message: string | null
          kind: string | null
          message_sid: string | null
          patient_id: string | null
          phone: string | null
          sent_at: string | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          body_preview?: string | null
          error_code?: number | null
          error_message?: string | null
          kind?: string | null
          message_sid?: string | null
          patient_id?: string | null
          phone?: string | null
          sent_at?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          body_preview?: string | null
          error_code?: number | null
          error_message?: string | null
          kind?: string | null
          message_sid?: string | null
          patient_id?: string | null
          phone?: string | null
          sent_at?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      whatsapp_thread_reads: {
        Row: {
          last_read_at: string
          phone: string
          user_id: string
        }
        Insert: {
          last_read_at?: string
          phone: string
          user_id: string
        }
        Update: {
          last_read_at?: string
          phone?: string
          user_id?: string
        }
        Relationships: []
      }
      working_hours: {
        Row: {
          break_end: string | null
          break_start: string | null
          close_time: string
          created_at: string
          day_of_week: number
          id: string
          is_open: boolean
          open_time: string
        }
        Insert: {
          break_end?: string | null
          break_start?: string | null
          close_time?: string
          created_at?: string
          day_of_week: number
          id?: string
          is_open?: boolean
          open_time?: string
        }
        Update: {
          break_end?: string | null
          break_start?: string | null
          close_time?: string
          created_at?: string
          day_of_week?: number
          id?: string
          is_open?: boolean
          open_time?: string
        }
        Relationships: []
      }
    }
    Views: {
      material_cost_lines: {
        Row: {
          appointment_id: string | null
          created_at: string | null
          doctor_id: string | null
          invoice_id: string | null
          invoice_number: string | null
          material_cost: number | null
          material_percent: number | null
          patient_id: string | null
          patient_name: string | null
          service_amount: number | null
          service_name: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "visits_needing_review"
            referencedColumns: ["appointment_id"]
          },
          {
            foreignKeyName: "invoices_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      visits_needing_review: {
        Row: {
          appointment_id: string | null
          created_at: string | null
          doctor_name: string | null
          from_salesforce: boolean | null
          patient_id: string | null
          patient_name: string | null
          service: string | null
          staff_id: string | null
          start_time: string | null
          status: string | null
        }
        Insert: {
          appointment_id?: string | null
          created_at?: string | null
          doctor_name?: string | null
          from_salesforce?: never
          patient_id?: string | null
          patient_name?: string | null
          service?: string | null
          staff_id?: string | null
          start_time?: string | null
          status?: string | null
        }
        Update: {
          appointment_id?: string | null
          created_at?: string | null
          doctor_name?: string | null
          from_salesforce?: never
          patient_id?: string | null
          patient_name?: string | null
          service?: string | null
          staff_id?: string | null
          start_time?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "appointments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_conversation_threads: {
        Row: {
          first_name: string | null
          last_at: string | null
          last_content: string | null
          last_direction: string | null
          last_inbound_at: string | null
          last_name: string | null
          message_count: number | null
          patient_id: string | null
          phone: string | null
        }
        Relationships: []
      }
      whatsapp_thread_messages: {
        Row: {
          content: string | null
          created_at: string | null
          direction: string | null
          id: string | null
          patient_id: string | null
          phone: string | null
          source: string | null
          status: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      add_custom_field_column: {
        Args: { _column: string; _sql_type: string; _table: string }
        Returns: undefined
      }
      can_manage_feedback_rca: { Args: never; Returns: boolean }
      can_manage_knowledge: { Args: never; Returns: boolean }
      can_restore_trash_item: { Args: { _trash_id: string }; Returns: boolean }
      can_see_procedure: { Args: { _procedure_id: string }; Returns: boolean }
      can_trash_record: {
        Args: { _object_type: string; _record_id: string }
        Returns: boolean
      }
      clean_investigation_text: { Args: { _text: string }; Returns: string }
      create_patient_portal_token: {
        Args: {
          _expires_at: string
          _otp_code: string
          _patient_id: string
          _phone: string
        }
        Returns: string
      }
      current_staff_id: { Args: never; Returns: string }
      drop_custom_field_column: {
        Args: { _column: string; _table: string }
        Returns: undefined
      }
      feedback_needs_root_cause: {
        Args: { _nps: number; _rating: number }
        Returns: boolean
      }
      get_report_fields: {
        Args: never
        Returns: {
          column_name: string
          data_type: string
          table_name: string
        }[]
      }
      has_full_data_scope: { Args: never; Returns: boolean }
      is_active_staff: { Args: never; Returns: boolean }
      is_admin_user: { Args: never; Returns: boolean }
      is_knowledge_staff: { Args: never; Returns: boolean }
      is_my_patient: { Args: { _patient_id: string }; Returns: boolean }
      is_pure_consultation: { Args: { _text: string }; Returns: boolean }
      knowledge_article_stats: {
        Args: { _ids: string[] }
        Returns: {
          article_id: string
          comments: number
          dislikes: number
          likes: number
          opens: number
        }[]
      }
      knowledge_file_visible: { Args: { _path: string }; Returns: boolean }
      live_portal_settings_id: { Args: never; Returns: string }
      may_decide_requests: { Args: never; Returns: boolean }
      move_to_trash: {
        Args: { _label?: string; _object_type: string; _record_id: string }
        Returns: string
      }
      next_invoice_numbers: { Args: { _count?: number }; Returns: string[] }
      normalize_name: { Args: { _text: string }; Returns: string }
      patient_visit_history: {
        Args: { p_appointment_id: string }
        Returns: {
          appointment_type: string
          can_open: boolean
          consultation_reasons: string[]
          consultation_type: string
          doctor_name: string
          end_time: string
          id: string
          reason_for_consultation: string
          service: string
          source: string
          staff_first_name: string
          staff_last_name: string
          start_time: string
          status: string
          therapist_name: string
          visit_status: string
        }[]
      }
      patient_visit_notes: {
        Args: { p_appointment_id: string; p_visit_id: string }
        Returns: {
          author_first_name: string
          author_last_name: string
          content: string
          created_at: string
          id: string
          title: string
        }[]
      }
      portal_patients_by_phone: {
        Args: { p_last10: string }
        Returns: {
          first_name: string
          id: string
          last_name: string
          portal_pin_failed_attempts: number
          portal_pin_hash: string
          portal_pin_locked_until: string
        }[]
      }
      promote_billing_lines: { Args: { _batch?: number }; Returns: number }
      purge_trash_item: { Args: { _trash_id: string }; Returns: undefined }
      recalc_patient_invoice_rollups: {
        Args: { _patient_id: string }
        Returns: undefined
      }
      recalc_patient_visit_rollups: {
        Args: { _patient_id: string }
        Returns: undefined
      }
      restore_from_trash: { Args: { _trash_id: string }; Returns: undefined }
      search_patient_photos_by_hash: {
        Args: { _hash: string; _limit?: number; _max_distance?: number }
        Returns: {
          distance: number
          patient_id: string
          photo_id: string
          photo_url: string
          taken_at: string
        }[]
      }
      sees_all_appointments: { Args: never; Returns: boolean }
      set_patient_photo_hashes: { Args: { _rows: Json }; Returns: number }
      sf_clinical_catchup: {
        Args: {
          _batch?: number
          _bill_window_hours?: number
          _cooldown_hours?: number
          _seen_days?: number
          _stale_days?: number
        }
        Returns: number
      }
      sf_fire_function: { Args: { _path: string }; Returns: number }
      sf_link_patients_bulk: {
        Args: { payload: Json }
        Returns: {
          created: number
          linked: number
        }[]
      }
      sf_note_suppressed_insert: {
        Args: { _object_type: string; _reason: string; _sf_id: string }
        Returns: undefined
      }
      sf_patient_source_or_null: { Args: { _raw: string }; Returns: string }
      sf_set_patient_demographics_bulk: {
        Args: { payload: Json }
        Returns: number
      }
      sf_set_patient_name_bulk: { Args: { payload: Json }; Returns: number }
      sf_set_patient_registered_bulk: {
        Args: { payload: Json }
        Returns: number
      }
      sf_set_referring_doctor_bulk: { Args: { payload: Json }; Returns: number }
      sf_suppression_reason: {
        Args: { _object_type: string; _sf_id: string }
        Returns: string
      }
      sf_tail_cursor: { Args: { _back?: number }; Returns: string }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      trash_allowed_object: { Args: { _object_type: string }; Returns: boolean }
      trash_capture_children: {
        Args: { _object_type: string; _record_id: string }
        Returns: Json
      }
      trash_child_data_problem: {
        Args: { _child_data: Json; _root_id: string; _root_table: string }
        Returns: string
      }
      trash_insertable_columns: { Args: { _table: string }; Returns: string }
      trash_knowledge_article: { Args: { _id: string }; Returns: undefined }
      trash_reinsert_record: {
        Args: { _data: Json; _object_type: string; _record_id: string }
        Returns: undefined
      }
      trash_restore_children: {
        Args: { _child_data: Json; _root_id: string; _root_table: string }
        Returns: undefined
      }
      whatsapp_message_is_foreign: { Args: { body: string }; Returns: boolean }
      whatsapp_patient_for_phone: { Args: { p_phone: string }; Returns: string }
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
  public: {
    Enums: {},
  },
} as const
