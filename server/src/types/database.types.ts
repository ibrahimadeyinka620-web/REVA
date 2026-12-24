/**
 * REVA Database Types (Schema-Derived — Stage 2 Preparation)
 *
 * Matches:
 *   - server/supabase/migrations/20261224000100_init_reva_schema.sql
 *   - server/supabase/migrations/20261224000200_enable_rls_and_policies.sql
 *
 * NOTE: Hand-authored from the SQL migrations because no live Supabase project
 * is connected yet. Once connected, regenerate with:
 *   npx supabase gen types typescript --project-id <PROJECT_ID> --schema public > src/types/database.types.ts
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'patient' | 'clinician' | 'caregiver';
export type AssignmentStatus = 'active' | 'paused' | 'ended';
export type ConsentStatus = 'pending' | 'active' | 'revoked' | 'expired';
export type RecoveryPlanStatus = 'draft' | 'active' | 'completed' | 'archived';
export type PlanItemCategory =
  | 'mobility'
  | 'wound_care'
  | 'medication'
  | 'follow_up'
  | 'nutrition'
  | 'monitoring'
  | 'general';
export type MobilityStatus =
  | 'independent'
  | 'using_aid'
  | 'limited_movement'
  | 'mostly_resting';
export type OverallFeeling = 'better' | 'same' | 'tired_or_sore' | 'struggling';
export type CheckinReviewStatus =
  | 'not_required'
  | 'pending_review'
  | 'in_review'
  | 'reviewed';
export type MedicationPlanStatus =
  | 'active'
  | 'paused'
  | 'completed'
  | 'discontinued';
export type AdherenceStatus = 'taken' | 'skipped' | 'delayed' | 'not_recorded';
export type AppointmentType = 'in_person' | 'video' | 'phone';
export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'no_show';
export type ClinicalReviewStatus =
  | 'pending'
  | 'in_progress'
  | 'reviewed'
  | 'follow_up_required';

export interface CaregiverPermissions {
  view_recovery_plan?: boolean;
  view_milestones?: boolean;
  view_medications?: boolean;
  view_appointments?: boolean;
  view_checkins?: boolean;
  view_clinical_reviews?: boolean;
  [key: string]: boolean | undefined;
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          role: UserRole;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          role?: UserRole;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          role?: UserRole;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      patients: {
        Row: {
          id: string;
          profile_id: string;
          date_of_birth: string | null;
          preferred_language: string | null;
          mrn_code: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          date_of_birth?: string | null;
          preferred_language?: string | null;
          mrn_code?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          date_of_birth?: string | null;
          preferred_language?: string | null;
          mrn_code?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'patients_profile_id_fkey';
            columns: ['profile_id'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      clinicians: {
        Row: {
          id: string;
          profile_id: string;
          designation: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          designation: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          designation?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'clinicians_profile_id_fkey';
            columns: ['profile_id'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      caregivers: {
        Row: {
          id: string;
          profile_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'caregivers_profile_id_fkey';
            columns: ['profile_id'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      care_team_assignments: {
        Row: {
          id: string;
          patient_id: string;
          clinician_id: string;
          status: AssignmentStatus;
          assigned_at: string;
          ended_at: string | null;
        };
        Insert: {
          id?: string;
          patient_id: string;
          clinician_id: string;
          status?: AssignmentStatus;
          assigned_at?: string;
          ended_at?: string | null;
        };
        Update: {
          id?: string;
          patient_id?: string;
          clinician_id?: string;
          status?: AssignmentStatus;
          assigned_at?: string;
          ended_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'care_team_assignments_patient_id_fkey';
            columns: ['patient_id'];
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'care_team_assignments_clinician_id_fkey';
            columns: ['clinician_id'];
            referencedRelation: 'clinicians';
            referencedColumns: ['id'];
          },
        ];
      };
      caregiver_consents: {
        Row: {
          id: string;
          patient_id: string;
          caregiver_id: string;
          permissions: CaregiverPermissions;
          status: ConsentStatus;
          granted_at: string;
          revoked_at: string | null;
        };
        Insert: {
          id?: string;
          patient_id: string;
          caregiver_id: string;
          permissions?: CaregiverPermissions;
          status?: ConsentStatus;
          granted_at?: string;
          revoked_at?: string | null;
        };
        Update: {
          id?: string;
          patient_id?: string;
          caregiver_id?: string;
          permissions?: CaregiverPermissions;
          status?: ConsentStatus;
          granted_at?: string;
          revoked_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'caregiver_consents_patient_id_fkey';
            columns: ['patient_id'];
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'caregiver_consents_caregiver_id_fkey';
            columns: ['caregiver_id'];
            referencedRelation: 'caregivers';
            referencedColumns: ['id'];
          },
        ];
      };
      recovery_plans: {
        Row: {
          id: string;
          patient_id: string;
          assigned_clinician_id: string;
          title: string;
          description: string;
          start_date: string;
          end_date: string | null;
          status: RecoveryPlanStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          patient_id: string;
          assigned_clinician_id: string;
          title: string;
          description?: string;
          start_date: string;
          end_date?: string | null;
          status?: RecoveryPlanStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          patient_id?: string;
          assigned_clinician_id?: string;
          title?: string;
          description?: string;
          start_date?: string;
          end_date?: string | null;
          status?: RecoveryPlanStatus;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recovery_plans_patient_id_fkey';
            columns: ['patient_id'];
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'recovery_plans_assigned_clinician_id_fkey';
            columns: ['assigned_clinician_id'];
            referencedRelation: 'clinicians';
            referencedColumns: ['id'];
          },
        ];
      };
      recovery_plan_items: {
        Row: {
          id: string;
          recovery_plan_id: string;
          title: string;
          instructions: string;
          category: PlanItemCategory;
          scheduled_frequency: string;
          is_completed: boolean;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          recovery_plan_id: string;
          title: string;
          instructions: string;
          category?: PlanItemCategory;
          scheduled_frequency: string;
          is_completed?: boolean;
          completed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          recovery_plan_id?: string;
          title?: string;
          instructions?: string;
          category?: PlanItemCategory;
          scheduled_frequency?: string;
          is_completed?: boolean;
          completed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'recovery_plan_items_recovery_plan_id_fkey';
            columns: ['recovery_plan_id'];
            referencedRelation: 'recovery_plans';
            referencedColumns: ['id'];
          },
        ];
      };
      daily_checkins: {
        Row: {
          id: string;
          patient_id: string;
          recovery_plan_id: string | null;
          pain_score: number;
          mobility_status: MobilityStatus;
          wound_observations: string[];
          overall_feeling: OverallFeeling;
          patient_note: string | null;
          submitted_at: string;
          review_status: CheckinReviewStatus;
        };
        Insert: {
          id?: string;
          patient_id: string;
          recovery_plan_id?: string | null;
          pain_score: number;
          mobility_status: MobilityStatus;
          wound_observations?: string[];
          overall_feeling: OverallFeeling;
          patient_note?: string | null;
          submitted_at?: string;
          review_status?: CheckinReviewStatus;
        };
        Update: {
          id?: string;
          patient_id?: string;
          recovery_plan_id?: string | null;
          pain_score?: number;
          mobility_status?: MobilityStatus;
          wound_observations?: string[];
          overall_feeling?: OverallFeeling;
          patient_note?: string | null;
          submitted_at?: string;
          review_status?: CheckinReviewStatus;
        };
        Relationships: [
          {
            foreignKeyName: 'daily_checkins_patient_id_fkey';
            columns: ['patient_id'];
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'daily_checkins_recovery_plan_id_fkey';
            columns: ['recovery_plan_id'];
            referencedRelation: 'recovery_plans';
            referencedColumns: ['id'];
          },
        ];
      };
      medication_plans: {
        Row: {
          id: string;
          patient_id: string;
          recovery_plan_id: string;
          medication_name: string;
          dosage_instructions: string;
          frequency: string;
          start_date: string;
          end_date: string | null;
          prescribing_clinician_id: string;
          status: MedicationPlanStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          patient_id: string;
          recovery_plan_id: string;
          medication_name: string;
          dosage_instructions: string;
          frequency: string;
          start_date: string;
          end_date?: string | null;
          prescribing_clinician_id: string;
          status?: MedicationPlanStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          patient_id?: string;
          recovery_plan_id?: string;
          medication_name?: string;
          dosage_instructions?: string;
          frequency?: string;
          start_date?: string;
          end_date?: string | null;
          prescribing_clinician_id?: string;
          status?: MedicationPlanStatus;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'medication_plans_patient_id_fkey';
            columns: ['patient_id'];
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'medication_plans_recovery_plan_id_fkey';
            columns: ['recovery_plan_id'];
            referencedRelation: 'recovery_plans';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'medication_plans_prescribing_clinician_id_fkey';
            columns: ['prescribing_clinician_id'];
            referencedRelation: 'clinicians';
            referencedColumns: ['id'];
          },
        ];
      };
      medication_logs: {
        Row: {
          id: string;
          patient_id: string;
          medication_plan_id: string;
          adherence_status: AdherenceStatus;
          recorded_at: string;
          note: string | null;
        };
        Insert: {
          id?: string;
          patient_id: string;
          medication_plan_id: string;
          adherence_status: AdherenceStatus;
          recorded_at?: string;
          note?: string | null;
        };
        Update: {
          id?: string;
          patient_id?: string;
          medication_plan_id?: string;
          adherence_status?: AdherenceStatus;
          recorded_at?: string;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'medication_logs_patient_id_fkey';
            columns: ['patient_id'];
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'medication_logs_medication_plan_id_fkey';
            columns: ['medication_plan_id'];
            referencedRelation: 'medication_plans';
            referencedColumns: ['id'];
          },
        ];
      };
      appointments: {
        Row: {
          id: string;
          patient_id: string;
          clinician_id: string;
          scheduled_at: string;
          appointment_type: AppointmentType;
          status: AppointmentStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          patient_id: string;
          clinician_id: string;
          scheduled_at: string;
          appointment_type: AppointmentType;
          status?: AppointmentStatus;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          patient_id?: string;
          clinician_id?: string;
          scheduled_at?: string;
          appointment_type?: AppointmentType;
          status?: AppointmentStatus;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'appointments_patient_id_fkey';
            columns: ['patient_id'];
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'appointments_clinician_id_fkey';
            columns: ['clinician_id'];
            referencedRelation: 'clinicians';
            referencedColumns: ['id'];
          },
        ];
      };
      clinical_reviews: {
        Row: {
          id: string;
          patient_id: string;
          clinician_id: string;
          daily_checkin_id: string | null;
          review_notes: string;
          review_status: ClinicalReviewStatus;
          reviewed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          patient_id: string;
          clinician_id: string;
          daily_checkin_id?: string | null;
          review_notes: string;
          review_status?: ClinicalReviewStatus;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          patient_id?: string;
          clinician_id?: string;
          daily_checkin_id?: string | null;
          review_notes?: string;
          review_status?: ClinicalReviewStatus;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'clinical_reviews_patient_id_fkey';
            columns: ['patient_id'];
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'clinical_reviews_clinician_id_fkey';
            columns: ['clinician_id'];
            referencedRelation: 'clinicians';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'clinical_reviews_daily_checkin_id_fkey';
            columns: ['daily_checkin_id'];
            referencedRelation: 'daily_checkins';
            referencedColumns: ['id'];
          },
        ];
      };
      patient_clinician_messages: {
        Row: {
          id: string;
          patient_id: string;
          clinician_id: string;
          sender_profile_id: string;
          message_content: string;
          sent_at: string;
          read_at: string | null;
        };
        Insert: {
          id?: string;
          patient_id: string;
          clinician_id: string;
          sender_profile_id: string;
          message_content: string;
          sent_at?: string;
          read_at?: string | null;
        };
        Update: {
          id?: string;
          patient_id?: string;
          clinician_id?: string;
          sender_profile_id?: string;
          message_content?: string;
          sent_at?: string;
          read_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'patient_clinician_messages_patient_id_fkey';
            columns: ['patient_id'];
            referencedRelation: 'patients';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'patient_clinician_messages_clinician_id_fkey';
            columns: ['clinician_id'];
            referencedRelation: 'clinicians';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'patient_clinician_messages_sender_profile_id_fkey';
            columns: ['sender_profile_id'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_profile_id: string | null;
          action: string;
          resource_type: string;
          resource_id: string | null;
          occurred_at: string;
          metadata: Json;
        };
        Insert: {
          id?: string;
          actor_profile_id?: string | null;
          action: string;
          resource_type: string;
          resource_id?: string | null;
          occurred_at?: string;
          metadata?: Json;
        };
        Update: {
          id?: string;
          actor_profile_id?: string | null;
          action?: string;
          resource_type?: string;
          resource_id?: string | null;
          occurred_at?: string;
          metadata?: Json;
        };
        Relationships: [
          {
            foreignKeyName: 'audit_logs_actor_profile_id_fkey';
            columns: ['actor_profile_id'];
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      current_user_role: {
        Args: Record<string, never>;
        Returns: UserRole;
      };
      current_patient_id: {
        Args: Record<string, never>;
        Returns: string;
      };
      current_clinician_id: {
        Args: Record<string, never>;
        Returns: string;
      };
      current_caregiver_id: {
        Args: Record<string, never>;
        Returns: string;
      };
      is_clinician_assigned_to_patient: {
        Args: { target_patient_id: string };
        Returns: boolean;
      };
      is_patient_assigned_to_clinician: {
        Args: { target_clinician_id: string };
        Returns: boolean;
      };
      caregiver_has_permission: {
        Args: { target_patient_id: string; permission_key: string };
        Returns: boolean;
      };
      caregiver_has_active_consent: {
        Args: { target_patient_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      user_role: UserRole;
      assignment_status: AssignmentStatus;
      consent_status: ConsentStatus;
      recovery_plan_status: RecoveryPlanStatus;
      plan_item_category: PlanItemCategory;
      mobility_status: MobilityStatus;
      overall_feeling: OverallFeeling;
      checkin_review_status: CheckinReviewStatus;
      medication_plan_status: MedicationPlanStatus;
      adherence_status: AdherenceStatus;
      appointment_type: AppointmentType;
      appointment_status: AppointmentStatus;
      clinical_review_status: ClinicalReviewStatus;
    };
    CompositeTypes: Record<string, never>;
  };
}
