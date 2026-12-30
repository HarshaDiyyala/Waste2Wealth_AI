"""
Waste2Wealth AI — Relational SQLite Database Layer
Normalized schema with foreign keys, indexes, timestamps, audit logging,
and clearly labelled Demonstration Mode seed data.
"""

from __future__ import annotations

import hashlib
import json
import os
import secrets
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Generator

DB_PATH = Path(os.getenv("W2W_DB_PATH", str(Path(__file__).parent / "waste2wealth.db")))

TRANSACTION_STATUSES = [
    "Draft",
    "Published",
    "Matched",
    "Offer Received",
    "Negotiation",
    "Accepted",
    "Pickup Scheduled",
    "In Transit",
    "Delivered",
    "Completed",
    "Cancelled",
]

ALLOWED_TRANSITIONS: dict[str, list[str]] = {
    "Draft": ["Published", "Cancelled"],
    "Published": ["Matched", "Offer Received", "Cancelled"],
    "Matched": ["Offer Received", "Negotiation", "Cancelled"],
    "Offer Received": ["Negotiation", "Accepted", "Cancelled"],
    "Negotiation": ["Accepted", "Offer Received", "Cancelled"],
    "Accepted": ["Pickup Scheduled", "Cancelled"],
    "Pickup Scheduled": ["In Transit", "Cancelled"],
    "In Transit": ["Delivered"],
    "Delivered": ["Completed"],
    "Completed": [],
    "Cancelled": [],
}

VERIFICATION_STATUSES = [
    "Seller Declared",
    "AI Analysed",
    "Document Reviewed",
    "Laboratory Verified",
]

MATERIAL_CATEGORIES = [
    ("textile", "Textile", "Cotton offcuts, denim scraps, synthetic yarn, recovered fibres"),
    ("agri", "Agricultural By-Products", "Rice husk, wheat straw, sugarcane bagasse, nut shells"),
    ("plastic", "Plastic", "PET flakes, HDPE scrap, LDPE film, PP regrind"),
    ("metal", "Metal", "Aluminium turnings, steel offcuts, copper scrap, iron slag"),
    ("wood", "Wood", "Sawdust, wood shavings, pallet offcuts, bark"),
    ("paper", "Paper", "Cardboard trimmings, kraft pulp rejects, office paper bales"),
    ("food", "Food Processing By-Products", "Spent brewer's grain, fruit pomace, coffee chaff, oil cake"),
    ("construction", "Construction Materials", "Fly ash, crushed concrete, brick rubble, gypsum board"),
    ("chemical", "Chemical & Industrial By-Products", "Spent solvents, gypsum sludge, alkali wash, lime kiln dust"),
]


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def hash_password(password: str, salt: str | None = None) -> str:
    s = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), s.encode("utf-8"), 120_000)
    return f"{s}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    if "$" not in stored_hash:
        return False
    salt, expected = stored_hash.split("$", 1)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return secrets.compare_digest(dk.hex(), expected)


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def db_session() -> Generator[sqlite3.Connection, None, None]:
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    if row is None:
        return None
    return dict(row)


def rows_to_list(rows: list[sqlite3.Row]) -> list[dict[str, Any]]:
    return [dict(r) for r in rows]


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS organizations (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                industry_type TEXT NOT NULL,
                role_type TEXT NOT NULL CHECK(role_type IN ('seller','buyer','recycler','admin')),
                city TEXT NOT NULL,
                state TEXT NOT NULL,
                country TEXT NOT NULL DEFAULT 'India',
                lat REAL NOT NULL DEFAULT 17.385,
                lng REAL NOT NULL DEFAULT 78.4867,
                description TEXT DEFAULT '',
                capabilities_json TEXT DEFAULT '[]',
                accepted_materials_json TEXT DEFAULT '[]',
                min_qty_kg REAL DEFAULT 0,
                max_qty_kg REAL DEFAULT 100000,
                approval_status TEXT NOT NULL DEFAULT 'approved' CHECK(approval_status IN ('pending','approved','rejected')),
                is_demo INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                full_name TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('seller','buyer','recycler','admin')),
                organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                account_status TEXT NOT NULL DEFAULT 'active' CHECK(account_status IN ('active','suspended','pending')),
                is_demo INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS material_categories (
                slug TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL,
                base_price_min_usd_ton REAL NOT NULL DEFAULT 50,
                base_price_max_usd_ton REAL NOT NULL DEFAULT 180,
                emission_factor_kg_co2_per_kg REAL NOT NULL DEFAULT 0.8,
                disposal_cost_usd_per_ton REAL NOT NULL DEFAULT 45
            );

            CREATE TABLE IF NOT EXISTS waste_listings (
                id TEXT PRIMARY KEY,
                passport_id TEXT UNIQUE NOT NULL,
                organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                category_slug TEXT NOT NULL REFERENCES material_categories(slug),
                subcategory TEXT DEFAULT '',
                description TEXT NOT NULL,
                quantity_kg REAL NOT NULL CHECK(quantity_kg > 0),
                available_quantity_kg REAL NOT NULL CHECK(available_quantity_kg >= 0),
                unit_price_usd_per_ton REAL NOT NULL CHECK(unit_price_usd_per_ton >= 0),
                quality_grade TEXT NOT NULL DEFAULT 'B',
                moisture_pct REAL,
                purity_pct REAL,
                location_city TEXT NOT NULL,
                location_state TEXT NOT NULL,
                lat REAL NOT NULL DEFAULT 17.385,
                lng REAL NOT NULL DEFAULT 78.4867,
                image_url TEXT DEFAULT '',
                specifications_json TEXT DEFAULT '{}',
                ai_profile_json TEXT DEFAULT '{}',
                verification_status TEXT NOT NULL DEFAULT 'Seller Declared'
                    CHECK(verification_status IN ('Seller Declared','AI Analysed','Document Reviewed','Laboratory Verified')),
                listing_status TEXT NOT NULL DEFAULT 'Published'
                    CHECK(listing_status IN ('Draft','Published','Matched','Reserved','Completed','Flagged','Archived')),
                flagged_reason TEXT,
                is_demo INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS buyer_requirements (
                id TEXT PRIMARY KEY,
                organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                category_slug TEXT NOT NULL REFERENCES material_categories(slug),
                material_spec TEXT NOT NULL,
                required_quantity_kg REAL NOT NULL CHECK(required_quantity_kg > 0),
                min_quality_grade TEXT NOT NULL DEFAULT 'B',
                max_budget_usd_per_ton REAL NOT NULL CHECK(max_budget_usd_per_ton >= 0),
                delivery_city TEXT NOT NULL,
                delivery_state TEXT NOT NULL,
                lat REAL NOT NULL DEFAULT 17.385,
                lng REAL NOT NULL DEFAULT 78.4867,
                required_by_date TEXT,
                status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open','Matched','Fulfilled','Closed')),
                is_demo INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS transformation_methods (
                id TEXT PRIMARY KEY,
                source_category TEXT NOT NULL REFERENCES material_categories(slug),
                source_material_keyword TEXT NOT NULL,
                output_product TEXT NOT NULL,
                transformation_process TEXT NOT NULL,
                required_capabilities TEXT NOT NULL,
                target_industries_json TEXT NOT NULL,
                processing_cost_min_usd_ton REAL NOT NULL,
                processing_cost_max_usd_ton REAL NOT NULL,
                output_value_min_usd_ton REAL NOT NULL,
                output_value_max_usd_ton REAL NOT NULL,
                yield_ratio REAL NOT NULL DEFAULT 0.78,
                feasibility_notes TEXT NOT NULL,
                safety_regulatory_notes TEXT NOT NULL,
                confidence_level TEXT NOT NULL DEFAULT 'Medium'
            );

            CREATE TABLE IF NOT EXISTS waste_pools (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                category_slug TEXT NOT NULL REFERENCES material_categories(slug),
                target_quantity_kg REAL NOT NULL CHECK(target_quantity_kg > 0),
                current_quantity_kg REAL NOT NULL DEFAULT 0,
                city TEXT NOT NULL,
                state TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Open' CHECK(status IN ('Open','Ready','Matched','Completed','Closed')),
                created_by_org_id TEXT NOT NULL REFERENCES organizations(id),
                buyer_requirement_id TEXT REFERENCES buyer_requirements(id),
                is_demo INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS waste_pool_members (
                id TEXT PRIMARY KEY,
                pool_id TEXT NOT NULL REFERENCES waste_pools(id) ON DELETE CASCADE,
                organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                listing_id TEXT REFERENCES waste_listings(id),
                contributed_kg REAL NOT NULL CHECK(contributed_kg > 0),
                joined_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS offers (
                id TEXT PRIMARY KEY,
                listing_id TEXT NOT NULL REFERENCES waste_listings(id) ON DELETE CASCADE,
                buyer_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                seller_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                quantity_kg REAL NOT NULL CHECK(quantity_kg > 0),
                offered_price_usd_per_ton REAL NOT NULL CHECK(offered_price_usd_per_ton >= 0),
                message TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Countered','Accepted','Rejected','Withdrawn')),
                is_demo INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS transactions (
                id TEXT PRIMARY KEY,
                offer_id TEXT REFERENCES offers(id),
                listing_id TEXT NOT NULL REFERENCES waste_listings(id),
                seller_org_id TEXT NOT NULL REFERENCES organizations(id),
                buyer_org_id TEXT NOT NULL REFERENCES organizations(id),
                quantity_kg REAL NOT NULL CHECK(quantity_kg > 0),
                agreed_price_usd_per_ton REAL NOT NULL CHECK(agreed_price_usd_per_ton >= 0),
                total_value_usd REAL NOT NULL,
                status TEXT NOT NULL DEFAULT 'Accepted',
                pickup_location TEXT DEFAULT '',
                delivery_location TEXT DEFAULT '',
                co2_avoided_kg REAL NOT NULL DEFAULT 0,
                disposal_cost_avoided_usd REAL NOT NULL DEFAULT 0,
                notes TEXT DEFAULT '',
                is_demo INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS transaction_events (
                id TEXT PRIMARY KEY,
                transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
                actor_user_id TEXT,
                actor_org_id TEXT,
                from_status TEXT,
                to_status TEXT NOT NULL,
                note TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS quality_documents (
                id TEXT PRIMARY KEY,
                listing_id TEXT NOT NULL REFERENCES waste_listings(id) ON DELETE CASCADE,
                document_name TEXT NOT NULL,
                document_type TEXT NOT NULL,
                extracted_summary TEXT DEFAULT '',
                inconsistencies_json TEXT DEFAULT '[]',
                review_status TEXT NOT NULL DEFAULT 'Document Reviewed',
                uploaded_by_org_id TEXT NOT NULL REFERENCES organizations(id),
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS notifications (
                id TEXT PRIMARY KEY,
                organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'match',
                is_read INTEGER NOT NULL DEFAULT 0,
                link_tab TEXT DEFAULT 'dashboard',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS simulation_scenarios (
                id TEXT PRIMARY KEY,
                organization_id TEXT REFERENCES organizations(id),
                listing_id TEXT REFERENCES waste_listings(id),
                title TEXT NOT NULL,
                inputs_json TEXT NOT NULL,
                results_json TEXT NOT NULL,
                best_option TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS reviews (
                id TEXT PRIMARY KEY,
                transaction_id TEXT NOT NULL REFERENCES transactions(id),
                reviewer_org_id TEXT NOT NULL REFERENCES organizations(id),
                reviewed_org_id TEXT NOT NULL REFERENCES organizations(id),
                rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
                comment TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                user_id TEXT,
                organization_id TEXT,
                action TEXT NOT NULL,
                entity_type TEXT NOT NULL,
                entity_id TEXT,
                details_json TEXT DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS processing_quotations (
                id TEXT PRIMARY KEY,
                listing_id TEXT NOT NULL REFERENCES waste_listings(id) ON DELETE CASCADE,
                recycler_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                seller_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                input_quantity_kg REAL NOT NULL CHECK(input_quantity_kg > 0),
                processing_method TEXT NOT NULL,
                processing_fee_usd_per_ton REAL NOT NULL CHECK(processing_fee_usd_per_ton >= 0),
                estimated_duration_days INTEGER NOT NULL DEFAULT 7,
                estimated_output_product TEXT NOT NULL,
                estimated_yield_ratio REAL NOT NULL DEFAULT 0.78,
                quality_assumptions TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'Submitted' CHECK(status IN ('Submitted','Accepted','Rejected','Withdrawn')),
                is_demo INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS processing_jobs (
                id TEXT PRIMARY KEY,
                quotation_id TEXT REFERENCES processing_quotations(id),
                listing_id TEXT NOT NULL REFERENCES waste_listings(id),
                recycler_org_id TEXT NOT NULL REFERENCES organizations(id),
                seller_org_id TEXT NOT NULL REFERENCES organizations(id),
                input_quantity_kg REAL NOT NULL,
                recovered_output_kg REAL DEFAULT 0,
                output_product TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Quotation Accepted',
                notes TEXT DEFAULT '',
                is_demo INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS recovered_products (
                id TEXT PRIMARY KEY,
                recycler_org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                source_job_id TEXT REFERENCES processing_jobs(id),
                title TEXT NOT NULL,
                category_slug TEXT NOT NULL REFERENCES material_categories(slug),
                source_waste_description TEXT DEFAULT '',
                quantity_kg REAL NOT NULL CHECK(quantity_kg > 0),
                unit_price_usd_per_ton REAL NOT NULL CHECK(unit_price_usd_per_ton >= 0),
                quality_grade TEXT NOT NULL DEFAULT 'A',
                specifications TEXT DEFAULT '',
                location_city TEXT NOT NULL,
                location_state TEXT NOT NULL,
                verification_status TEXT NOT NULL DEFAULT 'Seller Declared'
                    CHECK(verification_status IN ('Seller Declared','AI Analysed','Document Reviewed','Laboratory Verified')),
                status TEXT NOT NULL DEFAULT 'Published' CHECK(status IN ('Published','Paused','Sold Out')),
                is_demo INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_listings_cat ON waste_listings(category_slug);
            CREATE INDEX IF NOT EXISTS idx_listings_org ON waste_listings(organization_id);
            CREATE INDEX IF NOT EXISTS idx_req_cat ON buyer_requirements(category_slug);
            CREATE INDEX IF NOT EXISTS idx_tx_status ON transactions(status);
            CREATE INDEX IF NOT EXISTS idx_notif_org ON notifications(organization_id, is_read);
            CREATE INDEX IF NOT EXISTS idx_pq_recycler ON processing_quotations(recycler_org_id);
            CREATE INDEX IF NOT EXISTS idx_pj_recycler ON processing_jobs(recycler_org_id);
            CREATE INDEX IF NOT EXISTS idx_rp_cat ON recovered_products(category_slug);
            """
        )
        # Idempotent column migrations for existing databases
        for alter_sql in [
            "ALTER TABLE users ADD COLUMN account_status TEXT NOT NULL DEFAULT 'active'",
            "ALTER TABLE organizations ADD COLUMN contact_email TEXT DEFAULT ''",
            "ALTER TABLE organizations ADD COLUMN contact_phone TEXT DEFAULT ''",
            "ALTER TABLE organizations ADD COLUMN rejected_materials_json TEXT DEFAULT '[]'",
            "ALTER TABLE organizations ADD COLUMN processing_fee_usd_per_ton REAL DEFAULT 75",
            "ALTER TABLE organizations ADD COLUMN processing_time_days INTEGER DEFAULT 7",
            "ALTER TABLE organizations ADD COLUMN monthly_capacity_kg REAL DEFAULT 25000",
        ]:
            try:
                conn.execute(alter_sql)
            except Exception:
                pass

    seed_demo_data()
    seed_role_ecosystem_demo()


def log_audit(
    conn: sqlite3.Connection,
    action: str,
    entity_type: str,
    entity_id: str | None = None,
    user_id: str | None = None,
    organization_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    conn.execute(
        """
        INSERT INTO audit_logs (id, user_id, organization_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            str(uuid.uuid4()),
            user_id,
            organization_id,
            action,
            entity_type,
            entity_id,
            json.dumps(details or {}),
            utc_now(),
        ),
    )


def seed_demo_data(force: bool = False) -> None:
    with db_session() as conn:
        existing = conn.execute("SELECT COUNT(*) FROM material_categories").fetchone()[0]
        if existing > 0 and not force:
            return

        if force:
            for tbl in [
                "recovered_products", "processing_jobs", "processing_quotations",
                "reviews", "audit_logs", "simulation_scenarios", "notifications",
                "quality_documents", "transaction_events", "transactions", "offers",
                "waste_pool_members", "waste_pools", "buyer_requirements",
                "waste_listings", "transformation_methods", "users",
                "organizations", "material_categories",
            ]:
                conn.execute(f"DELETE FROM {tbl}")

        now = utc_now()
        t_minus = lambda days: (datetime.now(timezone.utc) - timedelta(days=days)).replace(microsecond=0).isoformat()

        # 1. Material categories (indicative baseline assumptions, clearly labeled)
        cat_meta = {
            "textile": (180, 420, 1.8, 55),
            "agri": (45, 130, 0.9, 32),
            "plastic": (260, 620, 1.9, 65),
            "metal": (650, 1450, 3.2, 85),
            "wood": (40, 115, 0.75, 28),
            "paper": (95, 210, 1.1, 38),
            "food": (35, 110, 0.7, 35),
            "construction": (18, 65, 0.35, 24),
            "chemical": (120, 360, 1.4, 95),
        }
        for slug, name, desc in MATERIAL_CATEGORIES:
            pmin, pmax, ef, dc = cat_meta[slug]
            conn.execute(
                """
                INSERT INTO material_categories
                (slug, name, description, base_price_min_usd_ton, base_price_max_usd_ton,
                 emission_factor_kg_co2_per_kg, disposal_cost_usd_per_ton)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (slug, name, desc, pmin, pmax, ef, dc),
            )

        # 2. Curated Transformation Database (Module 5 validation anchor)
        transforms = [
            (
                "tm-textile-1", "textile", "cotton",
                "Mechanically Recovered Cotton Fibre",
                "Sorting, de-sizing, shredding, and carding into short-staple spinnable fibre.",
                "Optical sorting line, rotary shredder, carding machine, baling press",
                json.dumps(["Paper Manufacturing", "Non-Woven Textile Mills", "Automotive Insulation"]),
                140, 230, 520, 780, 0.82,
                "High feasibility for unblended 100% cotton offcuts. Color sorting increases buyer value significantly.",
                "Check for dye residues, heavy metals, and synthetic fibre contamination before spinning or pulping.",
                "High",
            ),
            (
                "tm-textile-2", "textile", "cotton",
                "Specialty Rag Paper Pulp",
                "Caustic boiling, gentle pulping, bleaching (optional), and sheet forming.",
                "Hydro-pulper, digestor, screening unit, effluent treatment",
                json.dumps(["Specialty Paper Mills", "Sustainable Packaging"]),
                190, 290, 680, 980, 0.72,
                "Strong cellulose length produces archival-grade paper. Best suited for clean white or light-dyed cotton.",
                "Requires wastewater treatment for caustic pulping effluent; lab testing recommended for ink/dye safety.",
                "Medium-High",
            ),
            (
                "tm-textile-3", "textile", "textile",
                "Acoustic & Thermal Insulation Batts",
                "Garnetting, blending with binder fibre, thermal bonding, and cutting.",
                "Garnetting machine, air-lay web former, thermal oven",
                json.dumps(["Construction Materials", "Automotive Interior Suppliers"]),
                110, 180, 390, 610, 0.88,
                "Tolerates mixed cotton-polyester blends better than yarn spinning.",
                "Fire-retardant compliance testing required for building insulation applications.",
                "Medium",
            ),
            (
                "tm-agri-1", "agri", "rice husk",
                "Biochar & Soil Amendment",
                "Controlled low-oxygen pyrolysis at 450–650°C with heat recovery.",
                "Continuous pyrolysis kiln, flue gas scrubber, bagging unit",
                json.dumps(["Agriculture & Fertilizer", "Water Filtration", "Carbon Removal Projects"]),
                65, 115, 220, 410, 0.34,
                "Well-established process; silica-rich husk yields stable porous biochar.",
                "Control emissions and PAH levels; test heavy metal content before agricultural application.",
                "High",
            ),
            (
                "tm-agri-2", "agri", "husk",
                "Biomass Briquettes / Pellets",
                "Moisture conditioning, grinding, and high-pressure mechanical densification.",
                "Hammer mill, rotary dryer, briquetting press",
                json.dumps(["Industrial Boilers", "Cement Kilns", "Food Processing Plants"]),
                40, 75, 145, 235, 0.90,
                "Low technical complexity when moisture is below 12%.",
                "Manage dust explosion hazards during grinding and storage.",
                "High",
            ),
            (
                "tm-plastic-1", "plastic", "pet",
                "Recycled rPET Flakes & Granules",
                "Hot-wash cleaning, density separation, drying, and melt extrusion pelletizing.",
                "Sink-float separator, hot washer, twin-screw extruder, pelletizer",
                json.dumps(["Packaging Manufacturers", "Polyester Fibre Mills", "Injection Moulding"]),
                210, 340, 780, 1180, 0.84,
                "Strong demand for clear, low-PVC-contamination PET streams.",
                "Food-contact reuse requires certified decontamination and regulatory approval.",
                "High",
            ),
            (
                "tm-wood-1", "wood", "sawdust",
                "Industrial Biomass Pellets",
                "Drying, screening for metal contaminants, and ring-die pelletizing.",
                "Belt dryer, magnetic separator, ring-die pellet mill",
                json.dumps(["Power Generation", "District Heating", "Food Dryers"]),
                38, 68, 155, 240, 0.87,
                "Consistent calorific value when sourced from untreated softwood or hardwood.",
                "Avoid treated/painted wood containing CCA, lead, or formaldehyde adhesives.",
                "High",
            ),
            (
                "tm-wood-2", "wood", "wood",
                "Particleboard / MDF Feedstock",
                "Chipping, drying, resin blending, and hot-press panel forming.",
                "Chipper, screening drum, resin blender, hot press",
                json.dumps(["Furniture Manufacturing", "Interior Fit-Out"]),
                55, 95, 195, 310, 0.82,
                "Requires low bark content and consistent particle geometry.",
                "Follow formaldehyde emission standards for indoor panel products.",
                "Medium",
            ),
            (
                "tm-metal-1", "metal", "aluminium",
                "Secondary Aluminium Ingots",
                "Degreasing, magnetic iron removal, induction remelting, and ingot casting.",
                "Chip centrifuge, magnetic separator, rotary/induction furnace",
                json.dumps(["Automotive Die-Casting", "Extrusion Plants", "Electronics Enclosures"]),
                180, 290, 1650, 2200, 0.91,
                "Uses ~90–95% less energy than primary aluminium smelting (industry benchmark).",
                "Remove cutting fluids and oil mist; maintain furnace fume scrubbing.",
                "High",
            ),
            (
                "tm-paper-1", "paper", "cardboard",
                "Recycled Kraft Liner Pulp",
                "Hydropulping, detrashing, refining, and dewatering.",
                "Pulper, turbo separator, screen basket, press",
                json.dumps(["Corrugated Box Manufacturers", "Moulded Pulp Packaging"]),
                55, 95, 175, 265, 0.80,
                "Clean dry OCC bales integrate easily into existing paper mills.",
                "Monitor wet-strength resins and adhesive stickies.",
                "High",
            ),
            (
                "tm-food-1", "food", "grain",
                "High-Protein Animal Feed Supplement",
                "Dewatering, thermal drying, and nutritional formulation.",
                "Screw press, drum dryer, moisture analyzer",
                json.dumps(["Aquaculture", "Livestock Feed Mills"]),
                35, 65, 130, 210, 0.42,
                "Rapid collection required to prevent spoilage and microbial growth.",
                "Mandatory food/feed safety testing for mycotoxins and moisture stability.",
                "Medium-High",
            ),
            (
                "tm-construction-1", "construction", "fly ash",
                "Blended Pozzolanic Cement / Fly Ash Bricks",
                "Sieving, controlled blending with cement/lime/gypsum, hydraulic pressing & curing.",
                "Batching silo, pan mixer, hydraulic brick press, curing yard",
                json.dumps(["Cement Manufacturing", "Infrastructure Construction"]),
                22, 48, 65, 120, 0.95,
                "Only suitable for low-LOI, compliant fly ash grades.",
                "Mandatory chemical & leachability lab testing before structural use.",
                "Medium",
            ),
            (
                "tm-chemical-1", "chemical", "solvent",
                "Recovered Industrial Grade Solvent",
                "Thin-film evaporation or fractional distillation with purity testing.",
                "Explosion-proof distillation column, condenser, GC lab",
                json.dumps(["Paint & Coatings", "Industrial Cleaning"]),
                140, 260, 420, 680, 0.74,
                "Economically attractive when incoming solvent concentration exceeds 70%.",
                "Hazardous-waste transport licensing, ATEX equipment, and lab certification required.",
                "Medium",
            ),
        ]
        conn.executemany(
            """
            INSERT INTO transformation_methods
            (id, source_category, source_material_keyword, output_product, transformation_process,
             required_capabilities, target_industries_json, processing_cost_min_usd_ton,
             processing_cost_max_usd_ton, output_value_min_usd_ton, output_value_max_usd_ton,
             yield_ratio, feasibility_notes, safety_regulatory_notes, confidence_level)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            transforms,
        )

        # 3. Demo Organizations (clearly flagged is_demo = 1)
        orgs = [
            (
                "org-textile-seller", "Deccan Looms & Textiles [DEMO]", "Textile Manufacturing", "seller",
                "Hyderabad", "Telangana", "India", 17.4401, 78.3489,
                "Mid-scale cotton weaving and garment cutting unit generating clean selvedge and cotton offcuts.",
                json.dumps(["Cotton Baling", "Grade Sorting", "Moisture Control"]),
                json.dumps(["textile"]), 100, 15000, "approved", 1, t_minus(45),
            ),
            (
                "org-agri-seller", "Godavari Rice Mills [DEMO]", "Agricultural Processing", "seller",
                "Vijayawada", "Andhra Pradesh", "India", 16.5062, 80.6480,
                "Automated paddy milling facility producing consistent rice husk and bran by-products.",
                json.dumps(["Pneumatic Storage", "Bulk Loading"]),
                json.dumps(["agri"]), 500, 50000, "approved", 1, t_minus(40),
            ),
            (
                "org-plastic-seller", "Vindhya Packaging Pvt Ltd [DEMO]", "Plastic Packaging", "seller",
                "Pune", "Maharashtra", "India", 18.5204, 73.8567,
                "Thermoforming and PET bottle trimming facility with clean edge scrap.",
                json.dumps(["Color Segregation", "Baling"]),
                json.dumps(["plastic"]), 200, 20000, "approved", 1, t_minus(38),
            ),
            (
                "org-wood-seller", "Sahyadri Timber Works [DEMO]", "Wood Processing", "seller",
                "Bengaluru", "Karnataka", "India", 12.9716, 77.5946,
                "Untreated hardwood furniture manufacturing generating dry sawdust and offcuts.",
                json.dumps(["Dry Silo Storage", "Dust Collection"]),
                json.dumps(["wood"]), 250, 18000, "approved", 1, t_minus(35),
            ),
            (
                "org-metal-seller", "PrecisionAuto Components [DEMO]", "Automotive Machining", "seller",
                "Chennai", "Tamil Nadu", "India", 13.0827, 80.2707,
                "CNC machining shop generating 6061 aluminium turnings and steel swarf.",
                json.dumps(["Oil Draining", "Alloy Segregation"]),
                json.dumps(["metal"]), 150, 12000, "approved", 1, t_minus(30),
            ),
            (
                "org-paper-buyer", "GreenLeaf Specialty Paper [DEMO]", "Paper Manufacturing", "buyer",
                "Hyderabad", "Telangana", "India", 17.3297, 78.4844,
                "Specialty rag paper and sustainable packaging mill sourcing cellulose-rich textile and OCC feedstock.",
                json.dumps(["Hydropulping", "De-inking", "Sheet Forming"]),
                json.dumps(["textile", "paper"]), 500, 25000, "approved", 1, t_minus(42),
            ),
            (
                "org-biochar-recycler", "TerraCarbon Biochar Labs [DEMO]", "Biomass & Biochar Processing", "recycler",
                "Warangal", "Telangana", "India", 17.9689, 79.5941,
                "Pyrolysis and biomass briquetting processor converting agri-residue and sawdust into industrial fuel and biochar.",
                json.dumps(["Pyrolysis Kiln", "Briquetting Press", "Moisture Analysis"]),
                json.dumps(["agri", "wood", "food"]), 300, 40000, "approved", 1, t_minus(36),
            ),
            (
                "org-polymer-recycler", "CirculaPoly Granules [DEMO]", "Polymer Recycling", "recycler",
                "Pune", "Maharashtra", "India", 18.6298, 73.7997,
                "Optical-sorting and hot-wash rPET & HDPE recycling plant producing injection-grade pellets.",
                json.dumps(["Optical Sorting", "Hot Wash", "Twin-Screw Extrusion"]),
                json.dumps(["plastic"]), 300, 30000, "approved", 1, t_minus(32),
            ),
            (
                "org-insul-buyer", "EcoTherm Insulation Co [DEMO]", "Construction Materials", "buyer",
                "Bengaluru", "Karnataka", "India", 13.0358, 77.5970,
                "Acoustic panel and green building insulation producer using recovered fibres and fly ash.",
                json.dumps(["Garnetting", "Thermal Bonding", "Hydraulic Pressing"]),
                json.dumps(["textile", "construction", "wood"]), 400, 20000, "approved", 1, t_minus(28),
            ),
            (
                "org-admin", "Waste2Wealth Platform Governance", "Platform Administration", "admin",
                "Hyderabad", "Telangana", "India", 17.3850, 78.4867,
                "Platform administration, verification review, and compliance monitoring.",
                json.dumps(["Moderation", "Audit Review", "Analytics"]),
                json.dumps([]), 0, 0, "approved", 1, t_minus(60),
            ),
        ]
        conn.executemany(
            """
            INSERT INTO organizations
            (id, name, industry_type, role_type, city, state, country, lat, lng, description,
             capabilities_json, accepted_materials_json, min_qty_kg, max_qty_kg,
             approval_status, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            orgs,
        )

        # 4. Demo Users (passwords documented clearly in login modal for demo convenience)
        users = [
            ("usr-seller", "seller@demo.w2w.ai", hash_password("DemoPass123!"), "Ananya Rao", "seller", "org-textile-seller", 1, t_minus(45)),
            ("usr-buyer", "buyer@demo.w2w.ai", hash_password("DemoPass123!"), "Rohan Mehta", "buyer", "org-paper-buyer", 1, t_minus(42)),
            ("usr-recycler", "recycler@demo.w2w.ai", hash_password("DemoPass123!"), "Kavya Nair", "recycler", "org-biochar-recycler", 1, t_minus(36)),
            ("usr-admin", "admin@demo.w2w.ai", hash_password("AdminPass123!"), "Vikram Desai", "admin", "org-admin", 1, t_minus(60)),
            ("usr-agri", "agri@demo.w2w.ai", hash_password("DemoPass123!"), "Suresh Reddy", "seller", "org-agri-seller", 1, t_minus(40)),
        ]
        conn.executemany(
            """
            INSERT INTO users (id, email, password_hash, full_name, role, organization_id, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            users,
        )

        # 5. Demo Waste Listings
        listings = [
            (
                "lst-cotton-01", "W2W-TEX-2026-001", "org-textile-seller",
                "100% Unbleached Cotton Cutting Offcuts", "textile", "Cotton Offcuts",
                "Clean pre-consumer woven cotton selvedge and cutting-room clips. Free of synthetic blends, baled in 100 kg straps.",
                2400, 2400, 320, "A", 7.5, 97.0, "Hyderabad", "Telangana", 17.4401, 78.3489, "",
                json.dumps({"composition": "100% Cotton (declared)", "color": "Unbleached Off-White", "form": "Baled clips", "contamination": "Low (<2%)"}),
                json.dumps({"category": "textile", "confidence": 0.86, "note": "AI preliminary visual/metadata analysis — verify blend via lab test if needed."}),
                "AI Analysed", "Published", None, 1, t_minus(12), t_minus(12),
            ),
            (
                "lst-ricehusk-02", "W2W-AGR-2026-002", "org-agri-seller",
                "Dry Paddy Rice Husk (Bulk)", "agri", "Rice Husk",
                "Freshly milled dry rice husk from Sona Masoori paddy processing. Suitable for biochar pyrolysis or biomass briquetting.",
                8500, 8500, 72, "A", 10.2, 95.0, "Vijayawada", "Andhra Pradesh", 16.5062, 80.6480, "",
                json.dumps({"moisture": "10.2%", "calorific_value": "~3,400 kcal/kg (typical)", "form": "Loose bulk"}),
                json.dumps({"category": "agri", "confidence": 0.89, "note": "Consistent agricultural by-product."}),
                "Document Reviewed", "Published", None, 1, t_minus(10), t_minus(10),
            ),
            (
                "lst-pet-03", "W2W-PLS-2026-003", "org-plastic-seller",
                "Clear PET Thermoforming Edge Scrap", "plastic", "PET Trim",
                "Clean transparent PET skeleton trim from food-grade tray thermoforming line. No labels or adhesives.",
                3200, 3200, 485, "A", 0.5, 99.0, "Pune", "Maharashtra", 18.5204, 73.8567, "",
                json.dumps({"polymer": "PET", "color": "Clear", "form": "Shredded trim"}),
                json.dumps({"category": "plastic", "confidence": 0.91, "note": "Clean industrial trim."}),
                "Laboratory Verified", "Published", None, 1, t_minus(9), t_minus(9),
            ),
            (
                "lst-sawdust-04", "W2W-WOD-2026-004", "org-wood-seller",
                "Untreated Hardwood Sawdust", "wood", "Sawdust",
                "Kiln-dried teak and rubberwood sawdust collected via cyclone separator. Zero glue or paint contamination.",
                4600, 4600, 68, "B", 11.0, 96.0, "Bengaluru", "Karnataka", 12.9716, 77.5946, "",
                json.dumps({"wood_type": "Hardwood mix", "treated": "No", "form": "Fine sawdust"}),
                json.dumps({"category": "wood", "confidence": 0.84, "note": "Suitable for pelletizing or particleboard."}),
                "Seller Declared", "Published", None, 1, t_minus(8), t_minus(8),
            ),
            (
                "lst-alu-05", "W2W-MET-2026-005", "org-metal-seller",
                "6061 Aluminium CNC Turnings", "metal", "Aluminium Turnings",
                "Segregated 6061 alloy CNC swarf, centrifuged to reduce cutting fluid below 2%.",
                1800, 1800, 1180, "A", 1.8, 94.0, "Chennai", "Tamil Nadu", 13.0827, 80.2707, "",
                json.dumps({"alloy": "6061 (declared)", "coolant_residue": "<2%", "form": "Compressed briquettes"}),
                json.dumps({"category": "metal", "confidence": 0.82, "note": "XRF spectrometer check recommended prior to smelting."}),
                "Document Reviewed", "Published", None, 1, t_minus(6), t_minus(6),
            ),
            (
                "lst-cotton-06", "W2W-TEX-2026-006", "org-textile-seller",
                "Indigo Denim Selvedge Clips", "textile", "Denim Scrap",
                "Post-cutting denim offcuts suitable for recycled yarn, acoustic insulation, or heavy rag board.",
                600, 600, 215, "B", 8.0, 92.0, "Hyderabad", "Telangana", 17.4401, 78.3489, "",
                json.dumps({"composition": "98% Cotton / 2% Elastane (declared)", "color": "Indigo"}),
                json.dumps({"category": "textile", "confidence": 0.81, "note": "Elastane trace lowers spinning yield; good for insulation."}),
                "AI Analysed", "Published", None, 1, t_minus(5), t_minus(5),
            ),
            (
                "lst-anomaly-07", "W2W-PLS-2026-007", "org-plastic-seller",
                "Mixed Industrial Plastic Lot (Review Pending)", "plastic", "Mixed Polymer",
                "Unclassified bulk polymer scrap posted at unusually low indicative price for rapid clearance.",
                5000, 5000, 22, "C", 4.0, 60.0, "Pune", "Maharashtra", 18.5204, 73.8567, "",
                json.dumps({"polymer": "Unspecified mixed"}),
                json.dumps({"category": "plastic", "confidence": 0.48, "note": "Low confidence; flagged for price anomaly review."}),
                "Seller Declared", "Flagged", "Indicative price ($22/t) is >85% below category baseline ($260–$620/t); human review requested.",
                1, t_minus(3), t_minus(3),
            ),
        ]
        conn.executemany(
            """
            INSERT INTO waste_listings
            (id, passport_id, organization_id, title, category_slug, subcategory, description,
             quantity_kg, available_quantity_kg, unit_price_usd_per_ton, quality_grade,
             moisture_pct, purity_pct, location_city, location_state, lat, lng, image_url,
             specifications_json, ai_profile_json, verification_status, listing_status,
             flagged_reason, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            listings,
        )

        # 6. Demo Buyer Requirements (for Reverse Matching)
        reqs = [
            (
                "req-paper-cotton", "org-paper-buyer",
                "Clean Cotton Cellulose Feedstock for Specialty Paper", "textile",
                "100% cotton offcuts or selvedge, unbleached or light-colored, moisture <12%",
                3000, "B", 380, "Hyderabad", "Telangana", 17.3297, 78.4844,
                (datetime.now(timezone.utc) + timedelta(days=20)).strftime("%Y-%m-%d"), "Open", 1, t_minus(7),
            ),
            (
                "req-biochar-husk", "org-biochar-recycler",
                "Dry Rice Husk for Continuous Pyrolysis", "agri",
                "Rice husk, moisture <13%, low sand/stone contamination",
                10000, "B", 95, "Warangal", "Telangana", 17.9689, 79.5941,
                (datetime.now(timezone.utc) + timedelta(days=15)).strftime("%Y-%m-%d"), "Open", 1, t_minus(6),
            ),
            (
                "req-polymer-pet", "org-polymer-recycler",
                "Clear PET Trim for rPET Granule Line", "plastic",
                "Transparent PET scrap, PVC-free, <1% moisture",
                4000, "A", 540, "Pune", "Maharashtra", 18.6298, 73.7997,
                (datetime.now(timezone.utc) + timedelta(days=14)).strftime("%Y-%m-%d"), "Open", 1, t_minus(5),
            ),
            (
                "req-insul-fibre", "org-insul-buyer",
                "Textile Fibre Scrap for Acoustic Insulation", "textile",
                "Cotton or cotton-blend clips suitable for garnetting",
                1500, "C", 290, "Bengaluru", "Karnataka", 13.0358, 77.5970,
                (datetime.now(timezone.utc) + timedelta(days=25)).strftime("%Y-%m-%d"), "Open", 1, t_minus(4),
            ),
        ]
        conn.executemany(
            """
            INSERT INTO buyer_requirements
            (id, organization_id, title, category_slug, material_spec, required_quantity_kg,
             min_quality_grade, max_budget_usd_per_ton, delivery_city, delivery_state,
             lat, lng, required_by_date, status, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            reqs,
        )

        # 7. Demo Waste Pool (Collaborative Pooling)
        conn.execute(
            """
            INSERT INTO waste_pools
            (id, title, category_slug, target_quantity_kg, current_quantity_kg, city, state,
             status, created_by_org_id, buyer_requirement_id, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "pool-tex-hyd", "Hyderabad Cotton Offcuts Cooperative Pool", "textile",
                3000, 1200, "Hyderabad", "Telangana", "Open",
                "org-textile-seller", "req-paper-cotton", 1, t_minus(5),
            ),
        )
        conn.execute(
            """
            INSERT INTO waste_pool_members
            (id, pool_id, organization_id, listing_id, contributed_kg, joined_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            ("pm-1", "pool-tex-hyd", "org-textile-seller", "lst-cotton-01", 600, t_minus(5)),
        )
        conn.execute(
            """
            INSERT INTO waste_pool_members
            (id, pool_id, organization_id, listing_id, contributed_kg, joined_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            ("pm-2", "pool-tex-hyd", "org-textile-seller", "lst-cotton-06", 600, t_minus(4)),
        )

        # 8. Demo Offers & Transactions (completed + active)
        conn.execute(
            """
            INSERT INTO offers
            (id, listing_id, buyer_org_id, seller_org_id, quantity_kg, offered_price_usd_per_ton,
             message, status, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "off-demo-1", "lst-cotton-01", "org-paper-buyer", "org-textile-seller",
                1000, 315, "Interested in 1 MT baled offcuts for specialty rag paper pilot batch.",
                "Pending", 1, t_minus(2), t_minus(2),
            ),
        )
        conn.execute(
            """
            INSERT INTO transactions
            (id, offer_id, listing_id, seller_org_id, buyer_org_id, quantity_kg,
             agreed_price_usd_per_ton, total_value_usd, status, pickup_location,
             delivery_location, co2_avoided_kg, disposal_cost_avoided_usd, notes,
             is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "tx-demo-completed-1", None, "lst-pet-03", "org-plastic-seller", "org-polymer-recycler",
                2500, 490, 1225.0, "Completed", "Pune", "Pimpri-Chinchwad, Pune",
                4750.0, 162.5, "Demo completed exchange — clear PET trim converted into rPET flakes.",
                1, t_minus(18), t_minus(14),
            ),
        )
        conn.execute(
            """
            INSERT INTO transactions
            (id, offer_id, listing_id, seller_org_id, buyer_org_id, quantity_kg,
             agreed_price_usd_per_ton, total_value_usd, status, pickup_location,
             delivery_location, co2_avoided_kg, disposal_cost_avoided_usd, notes,
             is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "tx-demo-completed-2", None, "lst-ricehusk-02", "org-agri-seller", "org-biochar-recycler",
                6000, 74, 444.0, "Completed", "Vijayawada", "Warangal",
                5400.0, 192.0, "Demo completed exchange — dry rice husk pyrolyzed into biochar.",
                1, t_minus(11), t_minus(7),
            ),
        )
        conn.execute(
            """
            INSERT INTO transactions
            (id, offer_id, listing_id, seller_org_id, buyer_org_id, quantity_kg,
             agreed_price_usd_per_ton, total_value_usd, status, pickup_location,
             delivery_location, co2_avoided_kg, disposal_cost_avoided_usd, notes,
             is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "tx-demo-active-3", None, "lst-alu-05", "org-metal-seller", "org-insul-buyer",
                800, 1190, 952.0, "Pickup Scheduled", "Chennai", "Bengaluru",
                2560.0, 68.0, "Demo active shipment — alloy inspection passed.",
                1, t_minus(4), t_minus(2),
            ),
        )
        conn.execute(
            """
            INSERT INTO transaction_events
            (id, transaction_id, actor_user_id, actor_org_id, from_status, to_status, note, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            ("te-1", "tx-demo-completed-1", "usr-admin", "org-admin", "Delivered", "Completed", "Demo settlement confirmed", t_minus(14)),
        )

        # 9. Demo Notifications
        notifs = [
            ("n-1", "org-textile-seller", "New Offer Received", "GreenLeaf Specialty Paper [DEMO] offered $315/t for 1,000 kg of Cotton Cutting Offcuts.", "offer", 0, "transactions", t_minus(2)),
            ("n-2", "org-textile-seller", "Pool Contribution Opportunity", "Your Cotton Offcuts match the Hyderabad Cooperative Pool (1,800 kg gap remaining).", "pool", 0, "pools", t_minus(3)),
            ("n-3", "org-paper-buyer", "Reverse Match Found", "2 compatible cotton listings found in Hyderabad covering 3,000 kg total.", "match", 0, "reverse", t_minus(4)),
            ("n-4", "org-biochar-recycler", "High Supply Alert", "8,500 kg dry rice husk available within 220 km of Warangal.", "match", 0, "marketplace", t_minus(5)),
            ("n-5", "org-admin", "Listing Flagged for Review", "Mixed Industrial Plastic Lot [DEMO] triggered a price anomaly check ($22/t).", "alert", 0, "admin", t_minus(3)),
        ]
        conn.executemany(
            """
            INSERT INTO notifications (id, organization_id, title, message, category, is_read, link_tab, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            notifs,
        )

        log_audit(conn, "DEMO_SEED_INITIALIZED", "system", "seed-v1", details={"note": "Clearly labelled demo environment initialized"})


def seed_role_ecosystem_demo() -> None:
    """Idempotently seed recycler processing quotations, active jobs, and recovered products."""
    with db_session() as conn:
        cnt = conn.execute("SELECT COUNT(*) FROM processing_quotations").fetchone()[0]
        if cnt > 0:
            return
        now = utc_now()
        t_minus = lambda days: (datetime.now(timezone.utc) - timedelta(days=days)).replace(microsecond=0).isoformat()

        # Processing quotations
        conn.execute(
            """
            INSERT INTO processing_quotations
            (id, listing_id, recycler_org_id, seller_org_id, input_quantity_kg,
             processing_method, processing_fee_usd_per_ton, estimated_duration_days,
             estimated_output_product, estimated_yield_ratio, quality_assumptions, notes,
             status, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                "pq-demo-1", "lst-ricehusk-02", "org-biochar-recycler", "org-agri-seller",
                4000, "Continuous Low-Oxygen Pyrolysis (500°C)", 82.0, 6,
                "Biochar Soil Amendment", 0.34,
                "Moisture <12%, low sand/silica stones",
                "Pilot batch proposal including flue-gas scrubbing.",
                "Accepted", t_minus(9), t_minus(7),
            ),
        )
        conn.execute(
            """
            INSERT INTO processing_quotations
            (id, listing_id, recycler_org_id, seller_org_id, input_quantity_kg,
             processing_method, processing_fee_usd_per_ton, estimated_duration_days,
             estimated_output_product, estimated_yield_ratio, quality_assumptions, notes,
             status, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                "pq-demo-2", "lst-sawdust-04", "org-biochar-recycler", "org-wood-seller",
                2500, "Grinding & Ring-Die Biomass Pelletizing", 52.0, 4,
                "Industrial Biomass Pellets", 0.87,
                "Untreated hardwood only, zero glue/paint",
                "Includes magnetic metal screening before press.",
                "Submitted", t_minus(3), t_minus(3),
            ),
        )

        # Processing jobs
        conn.execute(
            """
            INSERT INTO processing_jobs
            (id, quotation_id, listing_id, recycler_org_id, seller_org_id,
             input_quantity_kg, recovered_output_kg, output_product, status,
             notes, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                "pj-demo-1", "pq-demo-1", "lst-ricehusk-02", "org-biochar-recycler", "org-agri-seller",
                4000, 1340, "Biochar Soil Amendment", "Processing Started",
                "Batch loaded in kiln #2; temperature stabilized.", t_minus(6), t_minus(2),
            ),
        )

        # Recovered product marketplace listings (distinct from raw waste listings!)
        conn.execute(
            """
            INSERT INTO recovered_products
            (id, recycler_org_id, source_job_id, title, category_slug,
             source_waste_description, quantity_kg, unit_price_usd_per_ton,
             quality_grade, specifications, location_city, location_state,
             verification_status, status, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Published', 1, ?)
            """,
            (
                "rp-demo-biochar", "org-biochar-recycler", "pj-demo-1",
                "Pyrolyzed Rice Husk Biochar (Agricultural Grade) [DEMO]", "agri",
                "Derived from dry paddy rice husk via controlled pyrolysis.",
                1800, 340, "A", "Particle size 2–5 mm, fixed carbon ~68% (indicative)",
                "Warangal", "Telangana", "Document Reviewed", t_minus(5),
            ),
        )
        conn.execute(
            """
            INSERT INTO recovered_products
            (id, recycler_org_id, source_job_id, title, category_slug,
             source_waste_description, quantity_kg, unit_price_usd_per_ton,
             quality_grade, specifications, location_city, location_state,
             verification_status, status, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Published', 1, ?)
            """,
            (
                "rp-demo-rpet", "org-polymer-recycler", None,
                "Hot-Washed Clear rPET Granules [DEMO]", "plastic",
                "Reprocessed from clean industrial PET thermoforming trim.",
                2100, 940, "A", "IV ~0.78 dL/g (indicative), PVC-free",
                "Pune", "Maharashtra", "Laboratory Verified", t_minus(4),
            ),
        )
        log_audit(conn, "DEMO_ECOSYSTEM_SEEDED", "system", "ecosystem-v2", details={"note": "Seeded recycler quotations, jobs, and recovered products"})

