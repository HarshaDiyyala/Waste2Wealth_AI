export type UserRole = 'seller' | 'buyer' | 'recycler' | 'admin';

export type NavTab =
  | 'dashboard'
  | 'profile'
  | 'marketplace'
  | 'reverse'
  | 'transformations'
  | 'symbiosis'
  | 'simulator'
  | 'pools'
  | 'recycler'
  | 'transactions'
  | 'impact'
  | 'admin';

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  organization_id: string;
  organization_name: string;
  industry_type: string;
  city: string;
  state: string;
  account_status?: string;
  approval_status?: string;
  permissions?: string[];
  is_demo: number | boolean;
}

export interface MaterialCategory {
  slug: string;
  name: string;
  description: string;
  base_price_min_usd_ton: number;
  base_price_max_usd_ton: number;
  emission_factor_kg_co2_per_kg: number;
  disposal_cost_usd_per_ton: number;
}

export interface WasteListing {
  id: string;
  passport_id: string;
  organization_id: string;
  seller_name: string;
  industry_type: string;
  title: string;
  category_slug: string;
  subcategory: string;
  description: string;
  quantity_kg: number;
  available_quantity_kg: number;
  unit_price_usd_per_ton: number;
  quality_grade: 'A' | 'B' | 'C';
  moisture_pct: number | null;
  purity_pct: number | null;
  location_city: string;
  location_state: string;
  verification_status: 'Seller Declared' | 'AI Analysed' | 'Document Reviewed' | 'Laboratory Verified';
  listing_status: string;
  flagged_reason?: string | null;
  specifications?: Record<string, string>;
  ai_profile?: Record<string, any>;
  is_demo: number | boolean;
  created_at: string;
}

export interface BuyerRequirement {
  id: string;
  organization_id: string;
  buyer_name: string;
  industry_type: string;
  title: string;
  category_slug: string;
  material_spec: string;
  required_quantity_kg: number;
  min_quality_grade: 'A' | 'B' | 'C';
  max_budget_usd_per_ton: number;
  delivery_city: string;
  delivery_state: string;
  required_by_date: string | null;
  status: string;
  is_demo: number | boolean;
  created_at: string;
}

export interface PublicStats {
  registered_industries: number;
  active_listings: number;
  available_material_kg: number;
  open_requirements: number;
  active_pools: number;
  completed_exchanges: number;
  waste_recovered_kg: number;
  economic_value_usd: number;
  estimated_co2_avoided_kg: number;
  disposal_cost_avoided_usd: number;
  featured_listings: WasteListing[];
  data_notice: string;
}

export interface Offer {
  id: string;
  listing_id: string;
  listing_title: string;
  passport_id: string;
  category_slug: string;
  buyer_org_id: string;
  buyer_name: string;
  seller_org_id: string;
  seller_name: string;
  quantity_kg: number;
  offered_price_usd_per_ton: number;
  message: string;
  status: string;
  created_at: string;
}

export interface Transaction {
  id: string;
  listing_id: string;
  listing_title: string;
  passport_id: string;
  category_slug: string;
  seller_name: string;
  buyer_name: string;
  quantity_kg: number;
  agreed_price_usd_per_ton: number;
  total_value_usd: number;
  status: string;
  co2_avoided_kg: number;
  disposal_cost_avoided_usd: number;
  allowed_next_statuses: string[];
  is_demo: number | boolean;
  created_at: string;
  updated_at: string;
}

export interface WastePool {
  id: string;
  title: string;
  category_slug: string;
  target_quantity_kg: number;
  current_quantity_kg: number;
  city: string;
  state: string;
  status: string;
  creator_name: string;
  requirement_title?: string | null;
  members: Array<{
    id: string;
    organization_name: string;
    listing_title?: string | null;
    contributed_kg: number;
    joined_at: string;
  }>;
  is_demo: number | boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  is_read: number;
  link_tab: NavTab;
  created_at: string;
}
