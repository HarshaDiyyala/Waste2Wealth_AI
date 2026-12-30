"""
Waste2Wealth AI — FastAPI Backend Server
AI-Powered Industrial Waste Intelligence & Circular Economy Network
"""

from __future__ import annotations

import json
import os
import secrets
import uuid
from typing import Any, Optional

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from ai_engine import (
    answer_assistant,
    check_listing_anomaly,
    classify_waste,
    compute_listing_matches,
    compute_reverse_matches,
    discover_transformations,
    estimate_price,
    find_circular_opportunities,
    generate_negotiation_draft,
)
from auth import create_access_token, get_current_user, get_optional_user, require_permission, require_roles
from permissions import (
    PERMISSION_DESCRIPTIONS,
    PROCESSING_JOB_TRANSITIONS,
    ROLE_PERMISSIONS,
)
from database import (
    ALLOWED_TRANSITIONS,
    db_session,
    hash_password,
    init_db,
    log_audit,
    row_to_dict,
    rows_to_list,
    seed_demo_data,
    utc_now,
    verify_password,
)
from simulator import run_profitability_simulation
from symbiosis import build_symbiosis_graph

app = FastAPI(
    title="Waste2Wealth AI API",
    description="AI-Powered Industrial Waste Intelligence & Circular Economy Network",
    version="1.0.0",
)

allowed_origins = os.getenv("W2W_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in allowed_origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    init_db()


# ---------------------------------------------------------------------------
# Pydantic Request Models
# ---------------------------------------------------------------------------
class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=160)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(..., pattern="^(seller|buyer|recycler)$")
    organization_name: str = Field(..., min_length=2, max_length=160)
    industry_type: str = Field(default="Manufacturing", max_length=120)
    city: str = Field(default="Hyderabad", max_length=80)
    state: str = Field(default="Telangana", max_length=80)


class LoginRequest(BaseModel):
    email: str
    password: str


class ClassifyRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str = Field(default="", max_length=2000)
    hint_category: Optional[str] = None
    image_base64: Optional[str] = None
    mime_type: str = "image/jpeg"


class PriceEstimateRequest(BaseModel):
    category_slug: str
    quantity_kg: float = Field(..., gt=0)
    quality_grade: str = Field(default="B", pattern="^[ABCabc]$")
    purity_pct: Optional[float] = Field(default=None, ge=0, le=100)
    moisture_pct: Optional[float] = Field(default=None, ge=0, le=100)
    transport_distance_km: float = Field(default=120.0, ge=0)


class CreateListingRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    category_slug: str
    subcategory: str = ""
    description: str = Field(..., min_length=5, max_length=3000)
    quantity_kg: float = Field(..., gt=0)
    unit_price_usd_per_ton: float = Field(..., ge=0)
    quality_grade: str = Field(default="B", pattern="^[ABC]$")
    moisture_pct: Optional[float] = Field(default=None, ge=0, le=100)
    purity_pct: Optional[float] = Field(default=None, ge=0, le=100)
    location_city: str = "Hyderabad"
    location_state: str = "Telangana"
    specifications: dict[str, Any] = Field(default_factory=dict)
    ai_profile: dict[str, Any] = Field(default_factory=dict)
    verification_status: str = Field(default="Seller Declared", pattern="^(Seller Declared|AI Analysed)$")


class CreateRequirementRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    category_slug: str
    material_spec: str = Field(..., min_length=4, max_length=1500)
    required_quantity_kg: float = Field(..., gt=0)
    min_quality_grade: str = Field(default="B", pattern="^[ABC]$")
    max_budget_usd_per_ton: float = Field(..., ge=0)
    delivery_city: str = "Hyderabad"
    delivery_state: str = "Telangana"
    required_by_date: Optional[str] = None


class SimulationRequest(BaseModel):
    listing_id: Optional[str] = None
    title: str = "Circular Scenario Analysis"
    quantity_kg: float = Field(default=2400, gt=0)
    selling_price_usd_per_ton: float = Field(default=320, ge=0)
    processing_cost_usd_per_ton: float = Field(default=175, ge=0)
    transport_cost_usd_per_ton: float = Field(default=38, ge=0)
    storage_cost_usd_per_ton_month: float = Field(default=18, ge=0)
    storage_months: float = Field(default=2, ge=0)
    other_ops_cost_usd: float = Field(default=65, ge=0)
    expected_yield_ratio: float = Field(default=0.82, gt=0.05, le=1.0)
    output_selling_price_usd_per_ton: float = Field(default=650, ge=0)
    pool_price_uplift_pct: float = 8.0
    pool_logistics_saving_pct: float = 22.0
    store_price_uplift_pct: float = 10.0
    transport_buyer_price_uplift_pct: float = 12.0
    disposal_cost_avoided_usd_per_ton: float = 55.0


class CreatePoolRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    category_slug: str
    target_quantity_kg: float = Field(..., gt=0)
    city: str = "Hyderabad"
    state: str = "Telangana"
    buyer_requirement_id: Optional[str] = None


class JoinPoolRequest(BaseModel):
    listing_id: Optional[str] = None
    contributed_kg: float = Field(..., gt=0)


class CreateOfferRequest(BaseModel):
    listing_id: str
    quantity_kg: float = Field(..., gt=0)
    offered_price_usd_per_ton: float = Field(..., ge=0)
    message: str = ""


class OfferActionRequest(BaseModel):
    action: str = Field(..., pattern="^(accept|reject|counter|withdraw)$")
    counter_price_usd_per_ton: Optional[float] = Field(default=None, ge=0)
    note: str = ""


class TransactionStatusRequest(BaseModel):
    status: str
    note: str = ""


class DraftRequest(BaseModel):
    listing_id: str
    offer_price_usd_per_ton: float = Field(..., gt=0)
    quantity_kg: float = Field(..., gt=0)
    draft_type: str = Field(default="offer", pattern="^(offer|agreement)$")


class AssistantRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)


class AdminModerationRequest(BaseModel):
    action: str = Field(..., pattern="^(approve|flag|archive)$")
    reason: str = ""


class AdminOrgStatusRequest(BaseModel):
    approval_status: str = Field(..., pattern="^(approved|pending|rejected)$")


class ReviewRequest(BaseModel):
    transaction_id: str
    rating: int = Field(..., ge=1, le=5)
    comment: str = ""


# ---------------------------------------------------------------------------
# Health & Public Summary
# ---------------------------------------------------------------------------
@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "Waste2Wealth AI API",
        "gemini_configured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "timestamp": utc_now(),
    }


@app.get("/api/public/stats")
def public_stats() -> dict[str, Any]:
    with db_session() as conn:
        orgs = conn.execute("SELECT COUNT(*) FROM organizations WHERE role_type != 'admin'").fetchone()[0]
        active_listings = conn.execute(
            "SELECT COUNT(*), COALESCE(SUM(available_quantity_kg), 0) FROM waste_listings WHERE listing_status IN ('Published','Matched')"
        ).fetchone()
        reqs = conn.execute("SELECT COUNT(*) FROM buyer_requirements WHERE status IN ('Open','Matched')").fetchone()[0]
        txs = conn.execute(
            "SELECT COUNT(*), COALESCE(SUM(quantity_kg), 0), COALESCE(SUM(total_value_usd), 0), "
            "COALESCE(SUM(co2_avoided_kg), 0), COALESCE(SUM(disposal_cost_avoided_usd), 0) "
            "FROM transactions WHERE status = 'Completed'"
        ).fetchone()
        pools = conn.execute("SELECT COUNT(*) FROM waste_pools WHERE status IN ('Open','Ready')").fetchone()[0]
        featured = rows_to_list(
            conn.execute(
                """
                SELECT l.id, l.passport_id, l.title, l.category_slug, l.subcategory,
                       l.available_quantity_kg, l.unit_price_usd_per_ton, l.quality_grade,
                       l.location_city, l.location_state, l.verification_status, l.is_demo,
                       o.name AS seller_name, o.industry_type
                FROM waste_listings l
                JOIN organizations o ON o.id = l.organization_id
                WHERE l.listing_status IN ('Published','Matched')
                ORDER BY l.created_at DESC
                LIMIT 6
                """
            ).fetchall()
        )
    return {
        "registered_industries": orgs,
        "active_listings": active_listings[0],
        "available_material_kg": round(active_listings[1], 1),
        "open_requirements": reqs,
        "active_pools": pools,
        "completed_exchanges": txs[0],
        "waste_recovered_kg": round(txs[1], 1),
        "economic_value_usd": round(txs[2], 2),
        "estimated_co2_avoided_kg": round(txs[3], 1),
        "disposal_cost_avoided_usd": round(txs[4], 2),
        "featured_listings": featured,
        "data_notice": "Figures are computed from live database records. Entries marked [DEMO] represent demonstration data.",
    }


@app.get("/api/categories")
def list_categories() -> list[dict[str, Any]]:
    with db_session() as conn:
        return rows_to_list(conn.execute("SELECT * FROM material_categories ORDER BY name").fetchall())


# ---------------------------------------------------------------------------
# Authentication
# ---------------------------------------------------------------------------
@app.post("/api/auth/register")
def register(req: RegisterRequest) -> dict[str, Any]:
    email = req.email.strip().lower()
    with db_session() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="An account with this email already exists")

        org_id = f"org-{uuid.uuid4().hex[:10]}"
        user_id = f"usr-{uuid.uuid4().hex[:10]}"
        now = utc_now()
        conn.execute(
            """
            INSERT INTO organizations
            (id, name, industry_type, role_type, city, state, country, approval_status, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'India', 'approved', 0, ?)
            """,
            (org_id, req.organization_name.strip(), req.industry_type.strip(), req.role, req.city.strip(), req.state.strip(), now),
        )
        conn.execute(
            """
            INSERT INTO users (id, email, password_hash, full_name, role, organization_id, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (user_id, email, hash_password(req.password), req.full_name.strip(), req.role, org_id, now),
        )
        log_audit(conn, "USER_REGISTERED", "user", user_id, user_id=user_id, organization_id=org_id, details={"role": req.role})
        user = row_to_dict(
            conn.execute(
                """
                SELECT u.id, u.email, u.full_name, u.role, u.organization_id, u.is_demo,
                       o.name AS organization_name, o.industry_type, o.city, o.state
                FROM users u JOIN organizations o ON o.id = u.organization_id
                WHERE u.id = ?
                """,
                (user_id,),
            ).fetchone()
        )
    token = create_access_token(user)  # type: ignore
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.post("/api/auth/login")
def login(req: LoginRequest) -> dict[str, Any]:
    email = req.email.strip().lower()
    with db_session() as conn:
        row = row_to_dict(
            conn.execute(
                """
                SELECT u.*, o.name AS organization_name, o.industry_type, o.city, o.state
                FROM users u JOIN organizations o ON o.id = u.organization_id
                WHERE LOWER(u.email) = ?
                """,
                (email,),
            ).fetchone()
        )
    if not row or not verify_password(req.password, row["password_hash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    user = {k: v for k, v in row.items() if k != "password_hash"}
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.get("/api/auth/me")
def me(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return user


# ---------------------------------------------------------------------------
# Waste Listings & Digital Waste Passport
# ---------------------------------------------------------------------------
@app.get("/api/listings")
def get_listings(
    category: Optional[str] = None,
    q: Optional[str] = None,
    include_flagged: bool = False,
) -> list[dict[str, Any]]:
    sql = """
        SELECT l.*, o.name AS seller_name, o.industry_type
        FROM waste_listings l
        JOIN organizations o ON o.id = l.organization_id
        WHERE l.listing_status != 'Archived'
    """
    params: list[Any] = []
    if not include_flagged:
        sql += " AND l.listing_status IN ('Published','Matched','Reserved')"
    if category and category != "all":
        sql += " AND l.category_slug = ?"
        params.append(category)
    if q:
        sql += " AND (LOWER(l.title) LIKE ? OR LOWER(l.description) LIKE ? OR LOWER(l.location_city) LIKE ?)"
        like = f"%{q.lower()}%"
        params.extend([like, like, like])
    sql += " ORDER BY l.created_at DESC"
    with db_session() as conn:
        rows = rows_to_list(conn.execute(sql, params).fetchall())
    for r in rows:
        r["specifications"] = json.loads(r.pop("specifications_json") or "{}")
        r["ai_profile"] = json.loads(r.pop("ai_profile_json") or "{}")
    return rows


@app.post("/api/listings", status_code=201)
def create_listing(
    req: CreateListingRequest,
    user: dict[str, Any] = Depends(require_roles("seller", "recycler", "admin")),
) -> dict[str, Any]:
    now = utc_now()
    lid = f"lst-{uuid.uuid4().hex[:8]}"
    prefix = req.category_slug[:3].upper()
    passport_id = f"W2W-{prefix}-2026-{secrets.token_hex(2).upper()}"

    flagged_reason = check_listing_anomaly(
        req.category_slug, req.unit_price_usd_per_ton, req.title, user["organization_id"]
    )
    listing_status = "Flagged" if flagged_reason else "Published"

    with db_session() as conn:
        cat_exists = conn.execute("SELECT slug FROM material_categories WHERE slug = ?", (req.category_slug,)).fetchone()
        if not cat_exists:
            raise HTTPException(status_code=400, detail="Invalid material category")

        conn.execute(
            """
            INSERT INTO waste_listings
            (id, passport_id, organization_id, title, category_slug, subcategory, description,
             quantity_kg, available_quantity_kg, unit_price_usd_per_ton, quality_grade,
             moisture_pct, purity_pct, location_city, location_state, specifications_json,
             ai_profile_json, verification_status, listing_status, flagged_reason, is_demo,
             created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                lid, passport_id, user["organization_id"], req.title.strip(), req.category_slug,
                req.subcategory.strip(), req.description.strip(), req.quantity_kg, req.quantity_kg,
                req.unit_price_usd_per_ton, req.quality_grade, req.moisture_pct, req.purity_pct,
                req.location_city.strip(), req.location_state.strip(),
                json.dumps(req.specifications), json.dumps(req.ai_profile),
                req.verification_status, listing_status, flagged_reason,
                1 if user.get("is_demo") else 0, now, now,
            ),
        )
        log_audit(conn, "LISTING_CREATED", "waste_listing", lid, user["id"], user["organization_id"], {"flagged": bool(flagged_reason)})
        row = row_to_dict(
            conn.execute(
                "SELECT l.*, o.name AS seller_name, o.industry_type FROM waste_listings l "
                "JOIN organizations o ON o.id = l.organization_id WHERE l.id = ?",
                (lid,),
            ).fetchone()
        )
    if row:
        row["specifications"] = json.loads(row.pop("specifications_json") or "{}")
        row["ai_profile"] = json.loads(row.pop("ai_profile_json") or "{}")
    return row or {"id": lid}


@app.get("/api/passports/{passport_id}")
def get_digital_passport(passport_id: str) -> dict[str, Any]:
    with db_session() as conn:
        l = row_to_dict(
            conn.execute(
                """
                SELECT l.*, o.name AS seller_name, o.industry_type, o.city AS org_city, o.state AS org_state
                FROM waste_listings l JOIN organizations o ON o.id = l.organization_id
                WHERE l.passport_id = ?
                """,
                (passport_id,),
            ).fetchone()
        )
        if not l:
            raise HTTPException(status_code=404, detail="Digital Waste Passport not found")
        txs = rows_to_list(
            conn.execute(
                """
                SELECT t.id, t.quantity_kg, t.status, t.co2_avoided_kg, t.created_at, t.updated_at,
                       bo.name AS buyer_name
                FROM transactions t JOIN organizations bo ON bo.id = t.buyer_org_id
                WHERE t.listing_id = ?
                ORDER BY t.created_at DESC
                """,
                (l["id"],),
            ).fetchall()
        )
    return {
        "passport_id": l["passport_id"],
        "title": l["title"],
        "category_slug": l["category_slug"],
        "subcategory": l["subcategory"],
        "quantity_kg": l["quantity_kg"],
        "available_quantity_kg": l["available_quantity_kg"],
        "quality_grade": l["quality_grade"],
        "source_industry": l["seller_name"],
        "industry_type": l["industry_type"],
        "location": f"{l['location_city']}, {l['location_state']}",
        "verification_status": l["verification_status"],
        "specifications": json.loads(l["specifications_json"] or "{}"),
        "recovery_status": "Recovered" if any(t["status"] == "Completed" for t in txs) else l["listing_status"],
        "transactions": txs,
        "is_demo": bool(l["is_demo"]),
        "privacy_notice": "Commercial pricing and private company contact details are excluded from the public passport view.",
    }


@app.get("/api/listings/{listing_id}/matches")
def listing_matches(listing_id: str) -> dict[str, Any]:
    return compute_listing_matches(listing_id)


# ---------------------------------------------------------------------------
# AI Intelligence Endpoints
# ---------------------------------------------------------------------------
@app.post("/api/ai/classify")
async def ai_classify(req: ClassifyRequest) -> dict[str, Any]:
    return await classify_waste(
        title=req.title,
        description=req.description,
        image_base64=req.image_base64,
        mime_type=req.mime_type,
        hint_category=req.hint_category,
    )


@app.post("/api/ai/price-estimate")
def ai_price_estimate(req: PriceEstimateRequest) -> dict[str, Any]:
    return estimate_price(
        category_slug=req.category_slug,
        quantity_kg=req.quantity_kg,
        quality_grade=req.quality_grade,
        purity_pct=req.purity_pct,
        moisture_pct=req.moisture_pct,
        transport_distance_km=req.transport_distance_km,
    )


@app.get("/api/ai/transformations")
async def ai_transformations(
    category: str = Query(..., min_length=2),
    material: str = Query(default=""),
) -> dict[str, Any]:
    return await discover_transformations(category_slug=category, material_name=material)


@app.get("/api/ai/opportunities")
def ai_opportunities() -> dict[str, Any]:
    return find_circular_opportunities()


@app.post("/api/ai/assistant")
async def ai_assistant(req: AssistantRequest) -> dict[str, Any]:
    return await answer_assistant(req.question)


@app.post("/api/ai/draft-contract")
def ai_draft_contract(
    req: DraftRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with db_session() as conn:
        l = row_to_dict(
            conn.execute(
                "SELECT l.*, o.name AS seller_name FROM waste_listings l JOIN organizations o ON o.id = l.organization_id WHERE l.id = ?",
                (req.listing_id,),
            ).fetchone()
        )
    if not l:
        raise HTTPException(status_code=404, detail="Listing not found")
    return generate_negotiation_draft(
        listing=l,
        offer_price=req.offer_price_usd_per_ton,
        quantity_kg=req.quantity_kg,
        buyer_name=user["organization_name"],
        seller_name=l["seller_name"],
        draft_type=req.draft_type,
    )


# ---------------------------------------------------------------------------
# Buyer Requirements & Reverse Matching (Module 7)
# ---------------------------------------------------------------------------
@app.get("/api/requirements")
def get_requirements() -> list[dict[str, Any]]:
    with db_session() as conn:
        return rows_to_list(
            conn.execute(
                """
                SELECT r.*, o.name AS buyer_name, o.industry_type
                FROM buyer_requirements r
                JOIN organizations o ON o.id = r.organization_id
                ORDER BY r.created_at DESC
                """
            ).fetchall()
        )


@app.post("/api/requirements", status_code=201)
def create_requirement(
    req: CreateRequirementRequest,
    user: dict[str, Any] = Depends(require_roles("buyer", "recycler", "admin")),
) -> dict[str, Any]:
    rid = f"req-{uuid.uuid4().hex[:8]}"
    now = utc_now()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO buyer_requirements
            (id, organization_id, title, category_slug, material_spec, required_quantity_kg,
             min_quality_grade, max_budget_usd_per_ton, delivery_city, delivery_state,
             required_by_date, status, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?)
            """,
            (
                rid, user["organization_id"], req.title.strip(), req.category_slug,
                req.material_spec.strip(), req.required_quantity_kg, req.min_quality_grade,
                req.max_budget_usd_per_ton, req.delivery_city.strip(), req.delivery_state.strip(),
                req.required_by_date, 1 if user.get("is_demo") else 0, now,
            ),
        )
        log_audit(conn, "REQUIREMENT_CREATED", "buyer_requirement", rid, user["id"], user["organization_id"])
        row = row_to_dict(
            conn.execute(
                "SELECT r.*, o.name AS buyer_name, o.industry_type FROM buyer_requirements r "
                "JOIN organizations o ON o.id = r.organization_id WHERE r.id = ?",
                (rid,),
            ).fetchone()
        )
    return row or {"id": rid}


@app.get("/api/requirements/{requirement_id}/reverse-matches")
def reverse_match(requirement_id: str) -> dict[str, Any]:
    return compute_reverse_matches(requirement_id)


# ---------------------------------------------------------------------------
# Symbiosis Network (Module 4)
# ---------------------------------------------------------------------------
@app.get("/api/symbiosis/network")
def symbiosis_network(
    category: Optional[str] = None,
    industry: Optional[str] = None,
) -> dict[str, Any]:
    cat = None if (not category or category == "all") else category
    return build_symbiosis_graph(category_filter=cat, industry_filter=industry)


# ---------------------------------------------------------------------------
# Profitability Simulator (Module 6)
# ---------------------------------------------------------------------------
@app.post("/api/simulator/run")
def simulate(
    req: SimulationRequest,
    user: dict[str, Any] | None = Depends(get_optional_user),
) -> dict[str, Any]:
    result = run_profitability_simulation(req.model_dump())
    if user:
        with db_session() as conn:
            conn.execute(
                """
                INSERT INTO simulation_scenarios
                (id, organization_id, listing_id, title, inputs_json, results_json, best_option, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    f"sim-{uuid.uuid4().hex[:8]}", user["organization_id"], req.listing_id,
                    req.title, json.dumps(result["inputs"]), json.dumps(result["options"]),
                    result["best_option"]["option_key"], utc_now(),
                ),
            )
    return result


# ---------------------------------------------------------------------------
# Collaborative Waste Pooling (Module 10)
# ---------------------------------------------------------------------------
@app.get("/api/pools")
def get_pools() -> list[dict[str, Any]]:
    with db_session() as conn:
        pools = rows_to_list(
            conn.execute(
                """
                SELECT p.*, o.name AS creator_name,
                       r.title AS requirement_title
                FROM waste_pools p
                JOIN organizations o ON o.id = p.created_by_org_id
                LEFT JOIN buyer_requirements r ON r.id = p.buyer_requirement_id
                ORDER BY p.created_at DESC
                """
            ).fetchall()
        )
        for p in pools:
            p["members"] = rows_to_list(
                conn.execute(
                    """
                    SELECT m.*, o.name AS organization_name, l.title AS listing_title
                    FROM waste_pool_members m
                    JOIN organizations o ON o.id = m.organization_id
                    LEFT JOIN waste_listings l ON l.id = m.listing_id
                    WHERE m.pool_id = ?
                    ORDER BY m.joined_at DESC
                    """,
                    (p["id"],),
                ).fetchall()
            )
    return pools


@app.post("/api/pools", status_code=201)
def create_pool(
    req: CreatePoolRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    pid = f"pool-{uuid.uuid4().hex[:8]}"
    now = utc_now()
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO waste_pools
            (id, title, category_slug, target_quantity_kg, current_quantity_kg, city, state,
             status, created_by_org_id, buyer_requirement_id, is_demo, created_at)
            VALUES (?, ?, ?, ?, 0, ?, ?, 'Open', ?, ?, ?, ?)
            """,
            (
                pid, req.title.strip(), req.category_slug, req.target_quantity_kg,
                req.city.strip(), req.state.strip(), user["organization_id"],
                req.buyer_requirement_id, 1 if user.get("is_demo") else 0, now,
            ),
        )
        log_audit(conn, "POOL_CREATED", "waste_pool", pid, user["id"], user["organization_id"])
    return {"id": pid, "status": "Open"}


@app.post("/api/pools/{pool_id}/join")
def join_pool(
    pool_id: str,
    req: JoinPoolRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with db_session() as conn:
        pool = row_to_dict(conn.execute("SELECT * FROM waste_pools WHERE id = ?", (pool_id,)).fetchone())
        if not pool:
            raise HTTPException(status_code=404, detail="Waste pool not found")
        if req.listing_id:
            lst = conn.execute("SELECT category_slug FROM waste_listings WHERE id = ?", (req.listing_id,)).fetchone()
            if lst and lst["category_slug"] != pool["category_slug"]:
                raise HTTPException(status_code=400, detail="Listing category does not match pool material category")
        conn.execute(
            """
            INSERT INTO waste_pool_members (id, pool_id, organization_id, listing_id, contributed_kg, joined_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (f"pm-{uuid.uuid4().hex[:8]}", pool_id, user["organization_id"], req.listing_id, req.contributed_kg, utc_now()),
        )
        new_qty = float(pool["current_quantity_kg"]) + req.contributed_kg
        new_status = "Ready" if new_qty >= float(pool["target_quantity_kg"]) else "Open"
        conn.execute(
            "UPDATE waste_pools SET current_quantity_kg = ?, status = ? WHERE id = ?",
            (new_qty, new_status, pool_id),
        )
        log_audit(conn, "POOL_JOINED", "waste_pool", pool_id, user["id"], user["organization_id"], {"contributed_kg": req.contributed_kg})
    return {"pool_id": pool_id, "current_quantity_kg": new_qty, "status": new_status}


# ---------------------------------------------------------------------------
# Offers & Transactions (Strict Lifecycle Validation)
# ---------------------------------------------------------------------------
@app.get("/api/offers")
def get_offers(user: dict[str, Any] = Depends(get_current_user)) -> list[dict[str, Any]]:
    with db_session() as conn:
        if user["role"] == "admin":
            sql = """
                SELECT ofr.*, l.title AS listing_title, l.passport_id, l.category_slug,
                       bo.name AS buyer_name, so.name AS seller_name
                FROM offers ofr
                JOIN waste_listings l ON l.id = ofr.listing_id
                JOIN organizations bo ON bo.id = ofr.buyer_org_id
                JOIN organizations so ON so.id = ofr.seller_org_id
                ORDER BY ofr.created_at DESC
            """
            return rows_to_list(conn.execute(sql).fetchall())
        sql = """
            SELECT ofr.*, l.title AS listing_title, l.passport_id, l.category_slug,
                   bo.name AS buyer_name, so.name AS seller_name
            FROM offers ofr
            JOIN waste_listings l ON l.id = ofr.listing_id
            JOIN organizations bo ON bo.id = ofr.buyer_org_id
            JOIN organizations so ON so.id = ofr.seller_org_id
            WHERE ofr.buyer_org_id = ? OR ofr.seller_org_id = ?
            ORDER BY ofr.created_at DESC
        """
        return rows_to_list(conn.execute(sql, (user["organization_id"], user["organization_id"])).fetchall())


@app.post("/api/offers", status_code=201)
def create_offer(
    req: CreateOfferRequest,
    user: dict[str, Any] = Depends(require_roles("buyer", "recycler", "admin")),
) -> dict[str, Any]:
    with db_session() as conn:
        lst = row_to_dict(conn.execute("SELECT * FROM waste_listings WHERE id = ?", (req.listing_id,)).fetchone())
        if not lst:
            raise HTTPException(status_code=404, detail="Listing not found")
        if lst["organization_id"] == user["organization_id"]:
            raise HTTPException(status_code=400, detail="Cannot submit an offer on your own listing")
        if req.quantity_kg > lst["available_quantity_kg"]:
            raise HTTPException(status_code=400, detail=f"Requested quantity exceeds available ({lst['available_quantity_kg']} kg)")
        oid = f"off-{uuid.uuid4().hex[:8]}"
        now = utc_now()
        conn.execute(
            """
            INSERT INTO offers
            (id, listing_id, buyer_org_id, seller_org_id, quantity_kg, offered_price_usd_per_ton,
             message, status, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?)
            """,
            (
                oid, req.listing_id, user["organization_id"], lst["organization_id"],
                req.quantity_kg, req.offered_price_usd_per_ton, req.message.strip(),
                1 if user.get("is_demo") else 0, now, now,
            ),
        )
        conn.execute(
            """
            INSERT INTO notifications (id, organization_id, title, message, category, link_tab, created_at)
            VALUES (?, ?, 'New Offer Received', ?, 'offer', 'transactions', ?)
            """,
            (
                f"n-{uuid.uuid4().hex[:8]}", lst["organization_id"],
                f"{user['organization_name']} offered ${req.offered_price_usd_per_ton:.0f}/t for {req.quantity_kg:.0f} kg of {lst['title']}.",
                now,
            ),
        )
        log_audit(conn, "OFFER_CREATED", "offer", oid, user["id"], user["organization_id"])
    return {"id": oid, "status": "Pending"}


@app.post("/api/offers/{offer_id}/action")
def act_on_offer(
    offer_id: str,
    req: OfferActionRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with db_session() as conn:
        ofr = row_to_dict(conn.execute("SELECT * FROM offers WHERE id = ?", (offer_id,)).fetchone())
        if not ofr:
            raise HTTPException(status_code=404, detail="Offer not found")
        if user["role"] != "admin" and user["organization_id"] not in (ofr["seller_org_id"], ofr["buyer_org_id"]):
            raise HTTPException(status_code=403, detail="Not authorized to update this offer")

        now = utc_now()
        if req.action == "accept":
            if user["role"] != "admin" and user["organization_id"] != ofr["seller_org_id"]:
                raise HTTPException(status_code=403, detail="Only the seller or admin can accept an offer")
            lst = row_to_dict(conn.execute("SELECT * FROM waste_listings WHERE id = ?", (ofr["listing_id"],)).fetchone())
            if not lst:
                raise HTTPException(status_code=404, detail="Associated listing not found")
            cat = row_to_dict(conn.execute("SELECT * FROM material_categories WHERE slug = ?", (lst["category_slug"],)).fetchone())
            ef = float(cat["emission_factor_kg_co2_per_kg"]) if cat else 0.8
            dc = float(cat["disposal_cost_usd_per_ton"]) if cat else 40.0

            qty = float(ofr["quantity_kg"])
            price = float(ofr["offered_price_usd_per_ton"])
            total_val = round((qty / 1000.0) * price, 2)
            co2_avoided = round(qty * ef, 2)
            disposal_avoided = round((qty / 1000.0) * dc, 2)

            conn.execute("UPDATE offers SET status = 'Accepted', updated_at = ? WHERE id = ?", (now, offer_id))
            new_avail = max(0.0, float(lst["available_quantity_kg"]) - qty)
            conn.execute("UPDATE waste_listings SET available_quantity_kg = ?, updated_at = ? WHERE id = ?", (new_avail, now, lst["id"]))

            tx_id = f"tx-{uuid.uuid4().hex[:8]}"
            conn.execute(
                """
                INSERT INTO transactions
                (id, offer_id, listing_id, seller_org_id, buyer_org_id, quantity_kg,
                 agreed_price_usd_per_ton, total_value_usd, status, pickup_location,
                 delivery_location, co2_avoided_kg, disposal_cost_avoided_usd, notes,
                 is_demo, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Accepted', ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    tx_id, offer_id, lst["id"], ofr["seller_org_id"], ofr["buyer_org_id"],
                    qty, price, total_val, f"{lst['location_city']}, {lst['location_state']}",
                    "Buyer Facility", co2_avoided, disposal_avoided,
                    req.note or "Created from accepted offer", ofr["is_demo"], now, now,
                ),
            )
            conn.execute(
                """
                INSERT INTO transaction_events (id, transaction_id, actor_user_id, actor_org_id, from_status, to_status, note, created_at)
                VALUES (?, ?, ?, ?, 'Offer Received', 'Accepted', ?, ?)
                """,
                (f"te-{uuid.uuid4().hex[:8]}", tx_id, user["id"], user["organization_id"], req.note or "Offer accepted", now),
            )
            log_audit(conn, "OFFER_ACCEPTED", "transaction", tx_id, user["id"], user["organization_id"], {"offer_id": offer_id})
            return {"offer_id": offer_id, "status": "Accepted", "transaction_id": tx_id}

        status_map = {"reject": "Rejected", "counter": "Countered", "withdraw": "Withdrawn"}
        new_status = status_map[req.action]
        price_val = req.counter_price_usd_per_ton if (req.action == "counter" and req.counter_price_usd_per_ton is not None) else ofr["offered_price_usd_per_ton"]
        conn.execute(
            "UPDATE offers SET status = ?, offered_price_usd_per_ton = ?, updated_at = ? WHERE id = ?",
            (new_status, price_val, now, offer_id),
        )
        log_audit(conn, f"OFFER_{new_status.upper()}", "offer", offer_id, user["id"], user["organization_id"])
        return {"offer_id": offer_id, "status": new_status}


@app.get("/api/transactions")
def get_transactions(user: dict[str, Any] = Depends(get_current_user)) -> list[dict[str, Any]]:
    with db_session() as conn:
        if user["role"] == "admin":
            rows = rows_to_list(
                conn.execute(
                    """
                    SELECT t.*, l.title AS listing_title, l.passport_id, l.category_slug,
                           so.name AS seller_name, bo.name AS buyer_name
                    FROM transactions t
                    JOIN waste_listings l ON l.id = t.listing_id
                    JOIN organizations so ON so.id = t.seller_org_id
                    JOIN organizations bo ON bo.id = t.buyer_org_id
                    ORDER BY t.updated_at DESC
                    """
                ).fetchall()
            )
        else:
            rows = rows_to_list(
                conn.execute(
                    """
                    SELECT t.*, l.title AS listing_title, l.passport_id, l.category_slug,
                           so.name AS seller_name, bo.name AS buyer_name
                    FROM transactions t
                    JOIN waste_listings l ON l.id = t.listing_id
                    JOIN organizations so ON so.id = t.seller_org_id
                    JOIN organizations bo ON bo.id = t.buyer_org_id
                    WHERE t.seller_org_id = ? OR t.buyer_org_id = ?
                    ORDER BY t.updated_at DESC
                    """,
                    (user["organization_id"], user["organization_id"]),
                ).fetchall()
            )
        for r in rows:
            r["allowed_next_statuses"] = ALLOWED_TRANSITIONS.get(r["status"], [])
    return rows


@app.post("/api/transactions/{tx_id}/status")
def update_transaction_status(
    tx_id: str,
    req: TransactionStatusRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with db_session() as conn:
        tx = row_to_dict(conn.execute("SELECT * FROM transactions WHERE id = ?", (tx_id,)).fetchone())
        if not tx:
            raise HTTPException(status_code=404, detail="Transaction not found")
        if user["role"] != "admin" and user["organization_id"] not in (tx["seller_org_id"], tx["buyer_org_id"]):
            raise HTTPException(status_code=403, detail="Not authorized to update this transaction")
        allowed = ALLOWED_TRANSITIONS.get(tx["status"], [])
        if req.status not in allowed:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid transition '{tx['status']}' → '{req.status}'. Allowed: {allowed}",
            )
        # Strict cross-role boundary enforcement: seller handles handover, buyer confirms receipt
        if user["role"] != "admin":
            if req.status in ("Pickup Scheduled", "In Transit") and user["organization_id"] != tx["seller_org_id"]:
                raise HTTPException(status_code=403, detail="Only the seller (or admin) can schedule pickup or mark material In Transit.")
            if req.status in ("Delivered", "Completed") and user["organization_id"] != tx["buyer_org_id"]:
                raise HTTPException(status_code=403, detail="Only the buyer (or admin) can confirm delivery receipt and completion.")
        now = utc_now()
        conn.execute("UPDATE transactions SET status = ?, updated_at = ? WHERE id = ?", (req.status, now, tx_id))
        conn.execute(
            """
            INSERT INTO transaction_events (id, transaction_id, actor_user_id, actor_org_id, from_status, to_status, note, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (f"te-{uuid.uuid4().hex[:8]}", tx_id, user["id"], user["organization_id"], tx["status"], req.status, req.note, now),
        )
        log_audit(conn, "TRANSACTION_STATUS_UPDATED", "transaction", tx_id, user["id"], user["organization_id"], {"from": tx["status"], "to": req.status})
    return {"transaction_id": tx_id, "status": req.status, "allowed_next_statuses": ALLOWED_TRANSITIONS.get(req.status, [])}


# ---------------------------------------------------------------------------
# Circular Impact Proof & Sustainability Leaderboard (Module 12)
# ---------------------------------------------------------------------------
@app.get("/api/impact/summary")
def impact_summary() -> dict[str, Any]:
    with db_session() as conn:
        totals = conn.execute(
            """
            SELECT COUNT(*) AS completed_count,
                   COALESCE(SUM(quantity_kg), 0) AS recovered_kg,
                   COALESCE(SUM(total_value_usd), 0) AS value_usd,
                   COALESCE(SUM(co2_avoided_kg), 0) AS co2_avoided_kg,
                   COALESCE(SUM(disposal_cost_avoided_usd), 0) AS disposal_avoided_usd
            FROM transactions WHERE status = 'Completed'
            """
        ).fetchone()
        by_cat = rows_to_list(
            conn.execute(
                """
                SELECT l.category_slug, c.name AS category_name,
                       SUM(t.quantity_kg) AS recovered_kg,
                       SUM(t.co2_avoided_kg) AS co2_avoided_kg,
                       SUM(t.total_value_usd) AS value_usd
                FROM transactions t
                JOIN waste_listings l ON l.id = t.listing_id
                JOIN material_categories c ON c.slug = l.category_slug
                WHERE t.status = 'Completed'
                GROUP BY l.category_slug, c.name
                """
            ).fetchall()
        )
        orgs = rows_to_list(conn.execute("SELECT id, name, industry_type, city, is_demo FROM organizations WHERE role_type != 'admin'").fetchall())
        txs = rows_to_list(conn.execute("SELECT * FROM transactions WHERE status = 'Completed'").fetchall())

    board = []
    for o in orgs:
        org_txs = [t for t in txs if t["seller_org_id"] == o["id"] or t["buyer_org_id"] == o["id"]]
        rec_kg = sum(float(t["quantity_kg"]) for t in org_txs)
        co2 = sum(float(t["co2_avoided_kg"]) for t in org_txs)
        cnt = len(org_txs)
        score = round((rec_kg / 100.0) * 0.4 + (co2 / 100.0) * 0.4 + cnt * 15.0, 1)
        board.append({
            "organization_id": o["id"],
            "name": o["name"],
            "industry_type": o["industry_type"],
            "city": o["city"],
            "completed_exchanges": cnt,
            "recovered_kg": round(rec_kg, 1),
            "co2_avoided_kg": round(co2, 1),
            "sustainability_score": score,
            "is_demo": bool(o["is_demo"]),
        })
    board.sort(key=lambda b: b["sustainability_score"], reverse=True)

    return {
        "totals": {
            "completed_exchanges": totals["completed_count"],
            "waste_recovered_kg": round(totals["recovered_kg"], 1),
            "economic_value_usd": round(totals["value_usd"], 2),
            "estimated_co2_avoided_kg": round(totals["co2_avoided_kg"], 1),
            "disposal_cost_avoided_usd": round(totals["disposal_avoided_usd"], 2),
        },
        "by_category": by_cat,
        "leaderboard": board,
        "scoring_formula": "Score = (Recovered_kg / 100) × 0.4 + (CO2_avoided_kg / 100) × 0.4 + Completed_Exchanges × 15",
        "disclaimer": (
            "Environmental impact figures are estimated using platform category emission factors "
            "and completed transaction records (including [DEMO] records). They are not third-party audited carbon credits."
        ),
    }


# ---------------------------------------------------------------------------
# Notifications
# ---------------------------------------------------------------------------
@app.get("/api/notifications")
def get_notifications(user: dict[str, Any] = Depends(get_current_user)) -> list[dict[str, Any]]:
    with db_session() as conn:
        return rows_to_list(
            conn.execute(
                "SELECT * FROM notifications WHERE organization_id = ? ORDER BY created_at DESC LIMIT 20",
                (user["organization_id"],),
            ).fetchall()
        )


@app.post("/api/notifications/{notif_id}/read")
def mark_notif_read(notif_id: str, user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    with db_session() as conn:
        conn.execute(
            "UPDATE notifications SET is_read = 1 WHERE id = ? AND organization_id = ?",
            (notif_id, user["organization_id"]),
        )
    return {"id": notif_id, "is_read": True}


# ---------------------------------------------------------------------------
# Admin Control Center
# ---------------------------------------------------------------------------
@app.get("/api/admin/overview")
def admin_overview(user: dict[str, Any] = Depends(require_roles("admin"))) -> dict[str, Any]:
    with db_session() as conn:
        stats = {
            "total_organizations": conn.execute("SELECT COUNT(*) FROM organizations WHERE role_type != 'admin'").fetchone()[0],
            "pending_approvals": conn.execute("SELECT COUNT(*) FROM organizations WHERE approval_status = 'pending'").fetchone()[0],
            "active_listings": conn.execute("SELECT COUNT(*) FROM waste_listings WHERE listing_status IN ('Published','Matched')").fetchone()[0],
            "flagged_listings": conn.execute("SELECT COUNT(*) FROM waste_listings WHERE listing_status = 'Flagged'").fetchone()[0],
            "open_requirements": conn.execute("SELECT COUNT(*) FROM buyer_requirements WHERE status = 'Open'").fetchone()[0],
            "total_transactions": conn.execute("SELECT COUNT(*) FROM transactions").fetchone()[0],
            "completed_transactions": conn.execute("SELECT COUNT(*) FROM transactions WHERE status = 'Completed'").fetchone()[0],
        }
        flagged = rows_to_list(
            conn.execute(
                "SELECT l.*, o.name AS seller_name FROM waste_listings l JOIN organizations o ON o.id = l.organization_id "
                "WHERE l.listing_status = 'Flagged' ORDER BY l.created_at DESC"
            ).fetchall()
        )
        orgs = rows_to_list(conn.execute("SELECT * FROM organizations WHERE role_type != 'admin' ORDER BY created_at DESC").fetchall())
        audits = rows_to_list(conn.execute("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 30").fetchall())
    return {"stats": stats, "flagged_listings": flagged, "organizations": orgs, "audit_logs": audits}


@app.post("/api/admin/listings/{listing_id}/moderate")
def admin_moderate_listing(
    listing_id: str,
    req: AdminModerationRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
) -> dict[str, Any]:
    status_map = {"approve": "Published", "flag": "Flagged", "archive": "Archived"}
    new_status = status_map[req.action]
    with db_session() as conn:
        conn.execute(
            "UPDATE waste_listings SET listing_status = ?, flagged_reason = ?, updated_at = ? WHERE id = ?",
            (new_status, req.reason if req.action == "flag" else None, utc_now(), listing_id),
        )
        log_audit(conn, f"ADMIN_LISTING_{req.action.upper()}", "waste_listing", listing_id, user["id"], user["organization_id"], {"reason": req.reason})
    return {"listing_id": listing_id, "listing_status": new_status}


@app.post("/api/admin/organizations/{org_id}/status")
def admin_org_status(
    org_id: str,
    req: AdminOrgStatusRequest,
    user: dict[str, Any] = Depends(require_roles("admin")),
) -> dict[str, Any]:
    with db_session() as conn:
        conn.execute("UPDATE organizations SET approval_status = ? WHERE id = ?", (req.approval_status, org_id))
        log_audit(conn, "ADMIN_ORG_STATUS", "organization", org_id, user["id"], user["organization_id"], {"approval_status": req.approval_status})
    return {"organization_id": org_id, "approval_status": req.approval_status}


@app.post("/api/admin/reset-demo")
def admin_reset_demo(user: dict[str, Any] = Depends(require_roles("admin"))) -> dict[str, Any]:
    seed_demo_data(force=True)
    return {"status": "reset", "message": "Demonstration dataset restored to clean initial state."}


# ---------------------------------------------------------------------------
# Organization / Industry Profile & Recycler Acceptance Configuration
# ---------------------------------------------------------------------------
class UpdateOrganizationProfileRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    industry_type: str = Field(..., min_length=2, max_length=120)
    city: str = Field(..., min_length=2, max_length=80)
    state: str = Field(..., min_length=2, max_length=80)
    description: str = Field(default="", max_length=2000)
    contact_email: str = Field(default="", max_length=160)
    contact_phone: str = Field(default="", max_length=60)
    capabilities: list[str] = Field(default_factory=list)
    accepted_materials: list[str] = Field(default_factory=list)
    rejected_materials: list[str] = Field(default_factory=list)
    min_qty_kg: float = Field(default=0, ge=0)
    max_qty_kg: float = Field(default=100000, ge=0)
    monthly_capacity_kg: float = Field(default=25000, ge=0)
    processing_fee_usd_per_ton: float = Field(default=75, ge=0)
    processing_time_days: int = Field(default=7, ge=1)


class CreateQuotationRequest(BaseModel):
    listing_id: str
    input_quantity_kg: float = Field(..., gt=0)
    processing_method: str = Field(..., min_length=3, max_length=200)
    processing_fee_usd_per_ton: float = Field(..., ge=0)
    estimated_duration_days: int = Field(default=7, ge=1, le=365)
    estimated_output_product: str = Field(..., min_length=2, max_length=200)
    estimated_yield_ratio: float = Field(default=0.78, gt=0.05, le=1.0)
    quality_assumptions: str = ""
    notes: str = ""


class QuotationActionRequest(BaseModel):
    action: str = Field(..., pattern="^(accept|reject|withdraw)$")
    note: str = ""


class UpdateJobStatusRequest(BaseModel):
    status: str
    recovered_output_kg: Optional[float] = Field(default=None, ge=0)
    note: str = ""


class CreateRecoveredProductRequest(BaseModel):
    source_job_id: Optional[str] = None
    title: str = Field(..., min_length=3, max_length=200)
    category_slug: str
    source_waste_description: str = ""
    quantity_kg: float = Field(..., gt=0)
    unit_price_usd_per_ton: float = Field(..., ge=0)
    quality_grade: str = Field(default="A", pattern="^[ABC]$")
    specifications: str = ""
    location_city: str = ""
    location_state: str = ""


class AdminUserStatusRequest(BaseModel):
    account_status: str = Field(..., pattern="^(active|suspended|pending)$")
    reason: str = ""


class ListingStatusUpdateRequest(BaseModel):
    listing_status: str = Field(..., pattern="^(Published|Draft|Archived)$")


@app.get("/api/profile/organization")
def get_own_organization(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    with db_session() as conn:
        org = row_to_dict(conn.execute("SELECT * FROM organizations WHERE id = ?", (user["organization_id"],)).fetchone())
    if not org:
        raise HTTPException(status_code=404, detail="Organization profile not found")
    org["capabilities"] = json.loads(org.pop("capabilities_json") or "[]")
    org["accepted_materials"] = json.loads(org.pop("accepted_materials_json") or "[]")
    org["rejected_materials"] = json.loads(org.pop("rejected_materials_json") or "[]")
    return org


@app.put("/api/profile/organization")
def update_own_organization(
    req: UpdateOrganizationProfileRequest,
    user: dict[str, Any] = Depends(require_permission("profile:manage_own")),
) -> dict[str, Any]:
    with db_session() as conn:
        conn.execute(
            """
            UPDATE organizations
            SET name = ?, industry_type = ?, city = ?, state = ?, description = ?,
                contact_email = ?, contact_phone = ?, capabilities_json = ?,
                accepted_materials_json = ?, rejected_materials_json = ?,
                min_qty_kg = ?, max_qty_kg = ?, monthly_capacity_kg = ?,
                processing_fee_usd_per_ton = ?, processing_time_days = ?
            WHERE id = ?
            """,
            (
                req.name.strip(), req.industry_type.strip(), req.city.strip(), req.state.strip(),
                req.description.strip(), req.contact_email.strip(), req.contact_phone.strip(),
                json.dumps(req.capabilities), json.dumps(req.accepted_materials),
                json.dumps(req.rejected_materials), req.min_qty_kg, req.max_qty_kg,
                req.monthly_capacity_kg, req.processing_fee_usd_per_ton,
                req.processing_time_days, user["organization_id"],
            ),
        )
        log_audit(conn, "ORGANIZATION_PROFILE_UPDATED", "organization", user["organization_id"], user["id"], user["organization_id"])
    return get_own_organization(user)


@app.patch("/api/listings/{listing_id}/status")
def update_own_listing_status(
    listing_id: str,
    req: ListingStatusUpdateRequest,
    user: dict[str, Any] = Depends(require_permission("listings:manage_own")),
) -> dict[str, Any]:
    with db_session() as conn:
        lst = row_to_dict(conn.execute("SELECT * FROM waste_listings WHERE id = ?", (listing_id,)).fetchone())
        if not lst:
            raise HTTPException(status_code=404, detail="Listing not found")
        if lst["organization_id"] != user["organization_id"] and user["role"] != "admin":
            raise HTTPException(status_code=403, detail="You can only manage your own organization's listings")
        if lst["listing_status"] == "Flagged" and user["role"] != "admin":
            raise HTTPException(status_code=403, detail="Flagged listings require administrator moderation review")
        conn.execute(
            "UPDATE waste_listings SET listing_status = ?, updated_at = ? WHERE id = ?",
            (req.listing_status, utc_now(), listing_id),
        )
        log_audit(conn, "LISTING_STATUS_UPDATED", "waste_listing", listing_id, user["id"], user["organization_id"], {"status": req.listing_status})
    return {"listing_id": listing_id, "listing_status": req.listing_status}


# ---------------------------------------------------------------------------
# Recycler Ecosystem: Opportunities, Quotations, Jobs & Recovered Products
# ---------------------------------------------------------------------------
@app.get("/api/recycler/opportunities")
def recycler_opportunities(user: dict[str, Any] = Depends(require_permission("processing:opportunities"))) -> dict[str, Any]:
    with db_session() as conn:
        org = row_to_dict(conn.execute("SELECT * FROM organizations WHERE id = ?", (user["organization_id"],)).fetchone())
        accepted = json.loads(org.get("accepted_materials_json") or "[]") if org else []
        min_q = float(org.get("min_qty_kg") or 0) if org else 0.0
        max_q = float(org.get("max_qty_kg") or 1000000) if org else 1000000.0
        fee = float(org.get("processing_fee_usd_per_ton") or 75) if org else 75.0
        listings = rows_to_list(
            conn.execute(
                """
                SELECT l.*, o.name AS seller_name, o.industry_type
                FROM waste_listings l JOIN organizations o ON o.id = l.organization_id
                WHERE l.listing_status IN ('Published','Matched') AND l.organization_id != ?
                ORDER BY l.created_at DESC
                """,
                (user["organization_id"],),
            ).fetchall()
        )
        methods = rows_to_list(conn.execute("SELECT * FROM transformation_methods").fetchall())

    opps = []
    for l in listings:
        cat_match = (not accepted) or (l["category_slug"] in accepted)
        qty_ok = min_q <= float(l["available_quantity_kg"]) <= max_q
        if not cat_match:
            continue
        tm = next((m for m in methods if m["source_category"] == l["category_slug"]), None)
        est_cost = round((float(l["available_quantity_kg"]) / 1000.0) * fee, 2)
        opps.append({
            "listing_id": l["id"],
            "passport_id": l["passport_id"],
            "title": l["title"],
            "category_slug": l["category_slug"],
            "seller_name": l["seller_name"],
            "seller_org_id": l["organization_id"],
            "location": f"{l['location_city']}, {l['location_state']}",
            "available_quantity_kg": l["available_quantity_kg"],
            "quality_grade": l["quality_grade"],
            "verification_status": l["verification_status"],
            "quantity_within_capacity": qty_ok,
            "estimated_processing_fee_usd": est_cost,
            "potential_output_product": tm["output_product"] if tm else "Recovered Secondary Material",
            "compatibility_score": 92 if qty_ok else 71,
        })
    opps.sort(key=lambda x: x["compatibility_score"], reverse=True)
    return {"accepted_materials": accepted, "opportunities": opps}


@app.get("/api/quotations")
def list_quotations(user: dict[str, Any] = Depends(get_current_user)) -> list[dict[str, Any]]:
    with db_session() as conn:
        base_sql = """
            SELECT q.*, l.title AS listing_title, l.category_slug,
                   ro.name AS recycler_name, so.name AS seller_name
            FROM processing_quotations q
            JOIN waste_listings l ON l.id = q.listing_id
            JOIN organizations ro ON ro.id = q.recycler_org_id
            JOIN organizations so ON so.id = q.seller_org_id
        """
        if user["role"] == "admin":
            return rows_to_list(conn.execute(base_sql + " ORDER BY q.created_at DESC").fetchall())
        return rows_to_list(
            conn.execute(
                base_sql + " WHERE q.recycler_org_id = ? OR q.seller_org_id = ? ORDER BY q.created_at DESC",
                (user["organization_id"], user["organization_id"]),
            ).fetchall()
        )


@app.post("/api/quotations", status_code=201)
def create_quotation(
    req: CreateQuotationRequest,
    user: dict[str, Any] = Depends(require_permission("quotations:create_recycler")),
) -> dict[str, Any]:
    with db_session() as conn:
        lst = row_to_dict(conn.execute("SELECT * FROM waste_listings WHERE id = ?", (req.listing_id,)).fetchone())
        if not lst:
            raise HTTPException(status_code=404, detail="Listing not found")
        if lst["organization_id"] == user["organization_id"]:
            raise HTTPException(status_code=400, detail="Cannot submit a processing quotation on your own listing")
        qid = f"pq-{uuid.uuid4().hex[:8]}"
        now = utc_now()
        conn.execute(
            """
            INSERT INTO processing_quotations
            (id, listing_id, recycler_org_id, seller_org_id, input_quantity_kg,
             processing_method, processing_fee_usd_per_ton, estimated_duration_days,
             estimated_output_product, estimated_yield_ratio, quality_assumptions, notes,
             status, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', ?, ?, ?)
            """,
            (
                qid, req.listing_id, user["organization_id"], lst["organization_id"],
                req.input_quantity_kg, req.processing_method.strip(), req.processing_fee_usd_per_ton,
                req.estimated_duration_days, req.estimated_output_product.strip(),
                req.estimated_yield_ratio, req.quality_assumptions.strip(), req.notes.strip(),
                1 if user.get("is_demo") else 0, now, now,
            ),
        )
        conn.execute(
            """
            INSERT INTO notifications (id, organization_id, title, message, category, link_tab, created_at)
            VALUES (?, ?, 'Processing Quotation Received', ?, 'processing', 'transactions', ?)
            """,
            (
                f"n-{uuid.uuid4().hex[:8]}", lst["organization_id"],
                f"{user['organization_name']} proposed {req.processing_method} for {req.input_quantity_kg:.0f} kg of {lst['title']}.",
                now,
            ),
        )
        log_audit(conn, "QUOTATION_SUBMITTED", "processing_quotation", qid, user["id"], user["organization_id"])
    return {"id": qid, "status": "Submitted"}


@app.post("/api/quotations/{quotation_id}/action")
def act_on_quotation(
    quotation_id: str,
    req: QuotationActionRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with db_session() as conn:
        q = row_to_dict(conn.execute("SELECT * FROM processing_quotations WHERE id = ?", (quotation_id,)).fetchone())
        if not q:
            raise HTTPException(status_code=404, detail="Processing quotation not found")
        now = utc_now()
        if req.action in ("accept", "reject"):
            if user["role"] != "admin" and user["organization_id"] != q["seller_org_id"]:
                raise HTTPException(status_code=403, detail="Only the waste seller or admin can accept/reject a quotation")
            new_status = "Accepted" if req.action == "accept" else "Rejected"
            conn.execute("UPDATE processing_quotations SET status = ?, updated_at = ? WHERE id = ?", (new_status, now, quotation_id))
            job_id = None
            if req.action == "accept":
                job_id = f"pj-{uuid.uuid4().hex[:8]}"
                conn.execute(
                    """
                    INSERT INTO processing_jobs
                    (id, quotation_id, listing_id, recycler_org_id, seller_org_id,
                     input_quantity_kg, recovered_output_kg, output_product, status, notes,
                     is_demo, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'Quotation Accepted', ?, ?, ?, ?)
                    """,
                    (
                        job_id, quotation_id, q["listing_id"], q["recycler_org_id"], q["seller_org_id"],
                        q["input_quantity_kg"], q["estimated_output_product"],
                        req.note or "Created automatically from accepted quotation",
                        q["is_demo"], now, now,
                    ),
                )
            log_audit(conn, f"QUOTATION_{new_status.upper()}", "processing_quotation", quotation_id, user["id"], user["organization_id"])
            return {"quotation_id": quotation_id, "status": new_status, "processing_job_id": job_id}

        if user["role"] != "admin" and user["organization_id"] != q["recycler_org_id"]:
            raise HTTPException(status_code=403, detail="Only the submitting recycler can withdraw this quotation")
        conn.execute("UPDATE processing_quotations SET status = 'Withdrawn', updated_at = ? WHERE id = ?", (now, quotation_id))
        return {"quotation_id": quotation_id, "status": "Withdrawn"}


@app.get("/api/processing-jobs")
def list_processing_jobs(user: dict[str, Any] = Depends(get_current_user)) -> list[dict[str, Any]]:
    with db_session() as conn:
        base_sql = """
            SELECT j.*, l.title AS listing_title, l.category_slug,
                   ro.name AS recycler_name, so.name AS seller_name
            FROM processing_jobs j
            JOIN waste_listings l ON l.id = j.listing_id
            JOIN organizations ro ON ro.id = j.recycler_org_id
            JOIN organizations so ON so.id = j.seller_org_id
        """
        if user["role"] == "admin":
            rows = rows_to_list(conn.execute(base_sql + " ORDER BY j.updated_at DESC").fetchall())
        else:
            rows = rows_to_list(
                conn.execute(
                    base_sql + " WHERE j.recycler_org_id = ? OR j.seller_org_id = ? ORDER BY j.updated_at DESC",
                    (user["organization_id"], user["organization_id"]),
                ).fetchall()
            )
    for r in rows:
        r["allowed_next_statuses"] = PROCESSING_JOB_TRANSITIONS.get(r["status"], [])
    return rows


@app.post("/api/processing-jobs/{job_id}/status")
def update_processing_job_status(
    job_id: str,
    req: UpdateJobStatusRequest,
    user: dict[str, Any] = Depends(require_permission("jobs:manage_recycler")),
) -> dict[str, Any]:
    with db_session() as conn:
        job = row_to_dict(conn.execute("SELECT * FROM processing_jobs WHERE id = ?", (job_id,)).fetchone())
        if not job:
            raise HTTPException(status_code=404, detail="Processing job not found")
        if user["role"] != "admin" and job["recycler_org_id"] != user["organization_id"]:
            raise HTTPException(status_code=403, detail="Only the assigned recycler can update this processing job")
        allowed = PROCESSING_JOB_TRANSITIONS.get(job["status"], [])
        if req.status not in allowed:
            raise HTTPException(status_code=400, detail=f"Invalid job transition '{job['status']}' → '{req.status}'. Allowed: {allowed}")
        out_kg = req.recovered_output_kg if req.recovered_output_kg is not None else job["recovered_output_kg"]
        conn.execute(
            "UPDATE processing_jobs SET status = ?, recovered_output_kg = ?, notes = ?, updated_at = ? WHERE id = ?",
            (req.status, out_kg, req.note or job["notes"], utc_now(), job_id),
        )
        log_audit(conn, "PROCESSING_JOB_UPDATED", "processing_job", job_id, user["id"], user["organization_id"], {"from": job["status"], "to": req.status})
    return {"job_id": job_id, "status": req.status, "recovered_output_kg": out_kg, "allowed_next_statuses": PROCESSING_JOB_TRANSITIONS.get(req.status, [])}


@app.get("/api/recovered-products")
def list_recovered_products(category: Optional[str] = None) -> list[dict[str, Any]]:
    sql = """
        SELECT rp.*, o.name AS recycler_name, o.industry_type
        FROM recovered_products rp
        JOIN organizations o ON o.id = rp.recycler_org_id
        WHERE rp.status = 'Published'
    """
    params: list[Any] = []
    if category and category != "all":
        sql += " AND rp.category_slug = ?"
        params.append(category)
    sql += " ORDER BY rp.created_at DESC"
    with db_session() as conn:
        return rows_to_list(conn.execute(sql, params).fetchall())


@app.post("/api/recovered-products", status_code=201)
def create_recovered_product(
    req: CreateRecoveredProductRequest,
    user: dict[str, Any] = Depends(require_permission("recovered_products:manage_own")),
) -> dict[str, Any]:
    rpid = f"rp-{uuid.uuid4().hex[:8]}"
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO recovered_products
            (id, recycler_org_id, source_job_id, title, category_slug,
             source_waste_description, quantity_kg, unit_price_usd_per_ton,
             quality_grade, specifications, location_city, location_state,
             verification_status, status, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Seller Declared', 'Published', ?, ?)
            """,
            (
                rpid, user["organization_id"], req.source_job_id, req.title.strip(),
                req.category_slug, req.source_waste_description.strip(), req.quantity_kg,
                req.unit_price_usd_per_ton, req.quality_grade, req.specifications.strip(),
                req.location_city.strip() or user["city"], req.location_state.strip() or user["state"],
                1 if user.get("is_demo") else 0, utc_now(),
            ),
        )
        log_audit(conn, "RECOVERED_PRODUCT_PUBLISHED", "recovered_product", rpid, user["id"], user["organization_id"])
    return {"id": rpid, "status": "Published"}


# ---------------------------------------------------------------------------
# Admin User Management & Centralized Permission Matrix
# ---------------------------------------------------------------------------
@app.get("/api/admin/users")
def admin_list_users(user: dict[str, Any] = Depends(require_permission("users:manage"))) -> list[dict[str, Any]]:
    with db_session() as conn:
        return rows_to_list(
            conn.execute(
                """
                SELECT u.id, u.email, u.full_name, u.role, u.account_status, u.is_demo,
                       u.created_at, o.id AS organization_id, o.name AS organization_name,
                       o.approval_status, o.city
                FROM users u JOIN organizations o ON o.id = u.organization_id
                ORDER BY u.created_at DESC
                """
            ).fetchall()
        )


@app.post("/api/admin/users/{target_user_id}/status")
def admin_update_user_status(
    target_user_id: str,
    req: AdminUserStatusRequest,
    user: dict[str, Any] = Depends(require_permission("users:manage")),
) -> dict[str, Any]:
    if target_user_id == user["id"] and req.account_status == "suspended":
        raise HTTPException(status_code=400, detail="Administrators cannot suspend their own account")
    with db_session() as conn:
        conn.execute("UPDATE users SET account_status = ? WHERE id = ?", (req.account_status, target_user_id))
        log_audit(conn, "ADMIN_USER_STATUS", "user", target_user_id, user["id"], user["organization_id"], {"account_status": req.account_status, "reason": req.reason})
    return {"user_id": target_user_id, "account_status": req.account_status}


@app.get("/api/admin/roles/matrix")
def admin_roles_matrix(user: dict[str, Any] = Depends(require_permission("roles:view_matrix"))) -> dict[str, Any]:
    return {
        "roles": list(ROLE_PERMISSIONS.keys()),
        "role_permissions": ROLE_PERMISSIONS,
        "permission_descriptions": PERMISSION_DESCRIPTIONS,
    }
