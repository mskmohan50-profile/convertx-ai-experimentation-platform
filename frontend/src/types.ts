export type ID = string | number;

export interface User {
  id: ID;
  email: string;
  full_name?: string | null;
}

export interface Workspace {
  id: ID;
  name: string;
  slug?: string;
  plan?: string;
}

export interface AuthResponse {
  access_token: string;
  user: User;
  workspace: Workspace;
}

export interface AuthMeResponse {
  user: User;
  workspace: Workspace;
}

export interface PageVariant {
  id?: ID;
  key: string;
  headline: string;
  description?: string;
  cta_text?: string;
  image_url?: string;
  traffic_allocation?: number;
}

export interface PageVersion {
  id: ID;
  version: number;
  headline?: string;
  description?: string;
  cta_text?: string;
  image_url?: string;
  created_at?: string;
}

export interface LandingPageTheme {
  accent_color: string;
  accent_secondary_color: string;
  background_color: string;
  text_color: string;
  layout: 'split' | 'centered';
  image_position: 'left' | 'right';
  font_family: 'inter' | 'geist';
}

export const DEFAULT_LANDING_PAGE_THEME: LandingPageTheme = {
  accent_color: '#6366f1',
  accent_secondary_color: '#22d3ee',
  background_color: '#0b0f19',
  text_color: '#f8fafc',
  layout: 'split',
  image_position: 'right',
  font_family: 'inter',
};

export interface LandingPage {
  id: ID;
  name: string;
  slug: string;
  status?: string;
  headline?: string;
  description?: string;
  cta_text?: string;
  image_url?: string;
  theme?: LandingPageTheme;
  versions?: PageVersion[];
  variants?: PageVariant[];
  created_at?: string;
  updated_at?: string;
}

export type ExperimentStatus =
  | 'draft'
  | 'running'
  | 'paused'
  | 'finished'
  | 'completed'
  | 'archived';

export interface Experiment {
  id: ID;
  name: string;
  page_id: ID;
  hypothesis?: string;
  status: ExperimentStatus;
  flag_name?: string;
  metric_event?: string;
  slug?: string;
  control_variant?: PageVariant;
  treatment_variant?: PageVariant;
  traffic_allocation?: number;
  winner_variant_id?: ID | null;
  dashboard_url?: string;
  created_at?: string;
  started_at?: string;
  finished_at?: string;
}

export interface PublicExperimentVariant {
  key: string;
  headline: string;
  description?: string;
  cta_text?: string;
  image_url?: string;
}

export interface PublicExperiment {
  flag_name: string;
  name: string;
  variants: PublicExperimentVariant[];
  metric_event: string;
  status: string;
  slug?: string;
  experiment_id?: ID;
  page_id?: ID;
  theme?: LandingPageTheme;
}

export interface ConvertXVariantMetric {
  key: string;
  visitors: number;
  conversions: number;
  conversion_rate?: number | null;
}

export interface TimelinePoint {
  date: string;
  visitors?: number;
  conversions?: number;
  events?: number;
}

export interface FlagsmithStatistics {
  chance_to_win?: number | null;
  winner?: string | null;
  lift?: number | null;
  recommendation?: string | null;
  credible_interval?: [number, number] | null;
}

export interface FlagsmithResultVariant {
  key?: string;
  name?: string;
  id?: ID;
  variant_id?: ID;
  evaluations?: number | null;
  conversions?: number | null;
  conversion_rate?: number | null;
}

export interface FlagsmithResults {
  available: boolean;
  source?: string;
  variants?: FlagsmithResultVariant[];
  statistics?: FlagsmithStatistics | null;
  as_of?: string | null;
  dashboard_url?: string | null;
}

export interface AnalyticsResponse {
  convertx: {
    variants: ConvertXVariantMetric[];
    timeline: TimelinePoint[];
  };
  flagsmith: FlagsmithResults;
  simulated: boolean;
}

export interface AiSuggestion {
  headline?: string;
  description?: string;
  cta_text?: string;
  image_url?: string;
  [key: string]: unknown;
}

export interface AiGenerateResponse {
  suggestions: AiSuggestion[];
  provider?: string;
  mocked?: boolean;
}
