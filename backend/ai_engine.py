"""
Waste2Wealth AI — Intelligence Engine
Integrates Google Gemini API when GEMINI_API_KEY is configured, with structured
JSON validation and transparent deterministic rule-based fallbacks when running
offline or without an API key.

Non-negotiable integrity rules:
- Never pretend AI visual analysis is laboratory-certified chemical analysis.
- Never fabricate real-time market prices.
- Never assign "Laboratory Verified" status automatically from AI outputs.
- Clearly label source ("gemini-api" vs "rule-based-baseline") and confidence.
"""

from __future__ import annotations

import json
import math
import os
import re
from typing import Any

import httpx

from database import db_session, rows_to_list

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")

CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "textile": ["cotton", "denim", "fabric", "cloth", "yarn", "fibre", "fiber", "selvedge", "garment", "polyester", "wool", "textile"],
    "agri": ["rice husk", "husk", "straw", "bagasse", "paddy", "agri", "shell", "stalk", "bran", "farm", "crop"],
    "plastic": ["pet", "hdpe", "ldpe", "pp", "pvc", "plastic", "polymer", "granule", "flake", "film", "bottle", "scrap"],
    "metal": ["aluminium", "aluminum", "steel", "copper", "iron", "brass", "alloy", "swarf", "turning", "metal", "slag"],
    "wood": ["sawdust", "wood", "timber", "pallet", "bark", "shaving", "plywood", "mdf", "hardwood", "softwood"],
    "paper": ["paper", "cardboard", "occ", "kraft", "pulp", "carton", "newsprint", "cellulose"],
    "food": ["grain", "brewer", "pomace", "coffee", "fruit", "peel", "oil cake", "food", "molasses"],
    "construction": ["fly ash", "concrete", "brick", "rubble", "gypsum", "cement", "slag", "sand", "debris"],
    "chemical": ["solvent", "sludge", "acid", "alkali", "chemical", "resin", "lime", "paint", "oil"],
}

GRADE_RANK = {"A": 3, "B": 2, "C": 1}


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 1)


async def _call_gemini_json(prompt: str, image_base64: str | None = None, mime_type: str = "image/jpeg") -> dict[str, Any] | None:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    parts: list[dict[str, Any]] = [{"text": prompt}]
    if image_base64:
        clean_b64 = image_base64.split(",", 1)[-1].strip()
        parts.append({"inline_data": {"mime_type": mime_type, "data": clean_b64}})

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }
    try:
        async with httpx.AsyncClient(timeout=18.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code != 200:
                return None
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(text)
    except Exception:
        return None


# ---------------------------------------------------------------------------
# MODULE 1: AI Industrial Waste Classification
# ---------------------------------------------------------------------------
async def classify_waste(
    title: str,
    description: str,
    image_base64: str | None = None,
    mime_type: str = "image/jpeg",
    hint_category: str | None = None,
) -> dict[str, Any]:
    prompt = f"""
    You are an industrial circular economy waste classification assistant.
    Analyse the provided description (and image if attached) and return STRICT JSON with keys:
    - category_slug: one of [textile, agri, plastic, metal, wood, paper, food, construction, chemical]
    - subcategory: short specific material name
    - visible_characteristics: list of 3-5 short observations
    - reusable_materials: list of 2-4 potential recoverable material streams
    - confidence: float between 0.35 and 0.92 (never claim 100% lab certainty)
    - uncertainty_questions: list of 2-3 follow-up questions to verify composition/safety
    - summary: 1-2 sentence structured waste profile

    Title: {title}
    Description: {description}
    User Hint: {hint_category or 'none'}
    """
    gemini_result = await _call_gemini_json(prompt, image_base64=image_base64, mime_type=mime_type)
    if gemini_result and gemini_result.get("category_slug") in CATEGORY_KEYWORDS:
        gemini_result["engine"] = "gemini-api"
        gemini_result["verification_disclaimer"] = (
            "AI classification is preliminary and does not replace laboratory composition "
            "analysis or chemical/environmental safety certification."
        )
        return gemini_result

    # Transparent rule-based fallback
    text = f"{title} {description} {hint_category or ''}".lower()
    scores: dict[str, int] = {}
    for slug, kw_list in CATEGORY_KEYWORDS.items():
        scores[slug] = sum(1 for kw in kw_list if kw in text)

    best_slug = hint_category if hint_category in CATEGORY_KEYWORDS else max(scores, key=lambda k: scores[k])
    hit_count = scores.get(best_slug, 0)
    if hit_count == 0 and not hint_category:
        best_slug = "textile" if "cotton" in text else "plastic"
        confidence = 0.42
    else:
        confidence = min(0.55 + hit_count * 0.08, 0.86)

    subcat_map = {
        "textile": "Cotton / Fibre Offcuts",
        "agri": "Rice Husk / Biomass Residue",
        "plastic": "Industrial Polymer Scrap",
        "metal": "Segregated Alloy Turnings",
        "wood": "Untreated Sawdust / Wood Scrap",
        "paper": "Cardboard / Kraft Paper Trim",
        "food": "Organic Processing By-Product",
        "construction": "Mineral / Construction Aggregate",
        "chemical": "Industrial Chemical By-Product",
    }
    matched_kw = [kw for kw in CATEGORY_KEYWORDS[best_slug] if kw in text][:4]

    return {
        "engine": "rule-based-baseline",
        "category_slug": best_slug,
        "subcategory": matched_kw[0].title() if matched_kw else subcat_map[best_slug],
        "visible_characteristics": (
            [f"Detected descriptor: {kw}" for kw in matched_kw]
            if matched_kw
            else ["Insufficient visual/text cues — manual review suggested"]
        ),
        "reusable_materials": [
            subcat_map[best_slug],
            "Secondary industrial feedstock (subject to purity check)",
        ],
        "confidence": round(confidence, 2),
        "uncertainty_questions": [
            "What is the approximate moisture or contamination percentage?",
            "Is the batch single-material or mixed/blended?",
            "Do you have a supplier spec sheet or lab test report available?",
        ],
        "summary": (
            f"Preliminary baseline profile classifies this lot under '{best_slug}' "
            f"with {int(confidence * 100)}% confidence based on metadata keywords."
            + (" (Image attached; configure GEMINI_API_KEY for multimodal visual inspection.)" if image_base64 else "")
        ),
        "verification_disclaimer": (
            "AI classification is preliminary and does not replace laboratory composition "
            "analysis or chemical/environmental safety certification."
        ),
    }


# ---------------------------------------------------------------------------
# MODULE 3: AI Waste Price Estimation (Indicative Baseline)
# ---------------------------------------------------------------------------
def estimate_price(
    category_slug: str,
    quantity_kg: float,
    quality_grade: str = "B",
    purity_pct: float | None = None,
    moisture_pct: float | None = None,
    transport_distance_km: float = 120.0,
) -> dict[str, Any]:
    with db_session() as conn:
        cat = conn.execute("SELECT * FROM material_categories WHERE slug = ?", (category_slug,)).fetchone()
    if not cat:
        pmin, pmax, name = 60.0, 180.0, category_slug.title()
    else:
        pmin = float(cat["base_price_min_usd_ton"])
        pmax = float(cat["base_price_max_usd_ton"])
        name = cat["name"]

    grade_mult = {"A": 1.12, "B": 1.0, "C": 0.78}.get(quality_grade.upper(), 1.0)
    purity_mult = 1.0
    factors = [f"Category indicative baseline ({name}): ${pmin:.0f}–${pmax:.0f}/ton", f"Quality grade '{quality_grade}': ×{grade_mult:.2f}"]

    if purity_pct is not None:
        purity_mult = max(0.65, min(1.12, 0.7 + (purity_pct / 100.0) * 0.42))
        factors.append(f"Declared purity ({purity_pct:.1f}%): ×{purity_mult:.2f}")

    moisture_adj = 1.0
    if moisture_pct is not None and moisture_pct > 12.0:
        moisture_adj = max(0.75, 1.0 - (moisture_pct - 12.0) * 0.012)
        factors.append(f"High moisture ({moisture_pct:.1f}% > 12%): ×{moisture_adj:.2f}")

    bulk_mult = 1.05 if quantity_kg >= 5000 else (0.95 if quantity_kg < 500 else 1.0)
    factors.append(f"Volume factor ({quantity_kg:.0f} kg): ×{bulk_mult:.2f}")

    est_logistics_usd_ton = round(max(12.0, transport_distance_km * 0.14), 2)
    combined_mult = grade_mult * purity_mult * moisture_adj * bulk_mult
    low = round(pmin * combined_mult, 2)
    high = round(pmax * combined_mult, 2)
    mid = round((low + high) / 2.0, 2)
    qty_tons = quantity_kg / 1000.0

    return {
        "category_slug": category_slug,
        "estimated_price_min_usd_per_ton": low,
        "estimated_price_mid_usd_per_ton": mid,
        "estimated_price_max_usd_per_ton": high,
        "estimated_total_value_min_usd": round(low * qty_tons, 2),
        "estimated_total_value_max_usd": round(high * qty_tons, 2),
        "estimated_logistics_cost_usd_per_ton": est_logistics_usd_ton,
        "confidence_level": "Medium" if (purity_pct is not None and moisture_pct is not None) else "Low-Medium",
        "factors": factors,
        "assumptions": [
            "Indicative baseline calculated from platform category reference ranges — NOT a live market quote.",
            f"Freight estimated at $0.14/ton-km over ~{transport_distance_km:.0f} km (minimum $12/t).",
        ],
        "is_verified_quote": False,
    }


# ---------------------------------------------------------------------------
# MODULE 2: Intelligent Buyer-Seller Matching (Explainable Weighted Score)
# ---------------------------------------------------------------------------
def compute_listing_matches(listing_id: str) -> dict[str, Any]:
    with db_session() as conn:
        listing = conn.execute("SELECT * FROM waste_listings WHERE id = ?", (listing_id,)).fetchone()
        if not listing:
            return {"matches": [], "error": "Listing not found"}
        reqs = rows_to_list(
            conn.execute(
                """
                SELECT r.*, o.name AS organization_name, o.industry_type, o.city, o.state
                FROM buyer_requirements r
                JOIN organizations o ON o.id = r.organization_id
                WHERE r.status IN ('Open','Matched')
                """
            ).fetchall()
        )
    listing = dict(listing)
    matches = []
    for r in reqs:
        if r["organization_id"] == listing["organization_id"]:
            continue
        # Material compatibility (40%)
        mat_score = 100.0 if r["category_slug"] == listing["category_slug"] else 15.0
        # Quantity compatibility (20%)
        ratio = min(listing["available_quantity_kg"], r["required_quantity_kg"]) / max(r["required_quantity_kg"], 1.0)
        qty_score = round(ratio * 100.0, 1)
        # Quality compatibility (15%)
        l_rank = GRADE_RANK.get(listing["quality_grade"], 2)
        r_rank = GRADE_RANK.get(r["min_quality_grade"], 2)
        qual_score = 100.0 if l_rank >= r_rank else 55.0
        # Distance & logistics (15%)
        dist_km = _haversine_km(listing["lat"], listing["lng"], r["lat"], r["lng"])
        dist_score = max(10.0, round(100.0 - (dist_km / 12.0), 1))
        est_logistics_usd_ton = round(max(12.0, dist_km * 0.14), 2)
        # Price compatibility (10%)
        price_score = 100.0 if listing["unit_price_usd_per_ton"] <= r["max_budget_usd_per_ton"] else max(
            15.0, round(100.0 - (listing["unit_price_usd_per_ton"] - r["max_budget_usd_per_ton"]) * 0.5, 1)
        )

        total_score = round(
            mat_score * 0.40 + qty_score * 0.20 + qual_score * 0.15 + dist_score * 0.15 + price_score * 0.10, 1
        )
        if mat_score < 50:
            continue

        missing = []
        if listing["verification_status"] == "Seller Declared":
            missing.append("No AI or document review yet")
        if listing["moisture_pct"] is None:
            missing.append("Moisture percentage not declared")
        if listing["purity_pct"] is None:
            missing.append("Purity percentage not declared")

        matches.append({
            "requirement_id": r["id"],
            "buyer_org_id": r["organization_id"],
            "buyer_name": r["organization_name"],
            "industry_type": r["industry_type"],
            "requirement_title": r["title"],
            "city": r["city"],
            "state": r["state"],
            "match_score": total_score,
            "breakdown": {
                "material_compatibility": mat_score,
                "quantity_compatibility": qty_score,
                "quality_compatibility": qual_score,
                "logistics_score": dist_score,
                "price_compatibility": price_score,
            },
            "distance_km": dist_km,
            "estimated_logistics_usd_per_ton": est_logistics_usd_ton,
            "buyer_budget_usd_per_ton": r["max_budget_usd_per_ton"],
            "required_quantity_kg": r["required_quantity_kg"],
            "available_quantity_kg": listing["available_quantity_kg"],
            "reason": (
                f"Same category ({listing['category_slug']}), covers {qty_score:.0f}% of buyer volume, "
                f"distance ~{dist_km:.0f} km (est. ${est_logistics_usd_ton}/t freight)."
            ),
            "missing_information": missing,
            "limitations": "Compatibility score is a decision-support ranking; verify specs and samples before purchase.",
        })

    matches.sort(key=lambda m: m["match_score"], reverse=True)
    return {"listing_id": listing_id, "listing_title": listing["title"], "matches": matches}


# ---------------------------------------------------------------------------
# MODULE 7: AI Waste-to-Demand Reverse Matching
# ---------------------------------------------------------------------------
def compute_reverse_matches(requirement_id: str) -> dict[str, Any]:
    with db_session() as conn:
        req = conn.execute("SELECT * FROM buyer_requirements WHERE id = ?", (requirement_id,)).fetchone()
        if not req:
            return {"suppliers": [], "error": "Requirement not found"}
        listings = rows_to_list(
            conn.execute(
                """
                SELECT l.*, o.name AS seller_name, o.industry_type
                FROM waste_listings l
                JOIN organizations o ON o.id = l.organization_id
                WHERE l.listing_status IN ('Published','Matched') AND l.available_quantity_kg > 0
                """
            ).fetchall()
        )
    req = dict(req)
    suppliers = []
    combined_kg = 0.0

    for l in listings:
        if l["category_slug"] != req["category_slug"]:
            continue
        if l["organization_id"] == req["organization_id"]:
            continue
        dist_km = _haversine_km(l["lat"], l["lng"], req["lat"], req["lng"])
        l_rank = GRADE_RANK.get(l["quality_grade"], 2)
        r_rank = GRADE_RANK.get(req["min_quality_grade"], 2)
        qual_ok = l_rank >= r_rank
        price_ok = l["unit_price_usd_per_ton"] <= req["max_budget_usd_per_ton"]
        qty_ratio = min(l["available_quantity_kg"], req["required_quantity_kg"]) / max(req["required_quantity_kg"], 1.0)
        score = round(
            40.0
            + qty_ratio * 25.0
            + (15.0 if qual_ok else 7.0)
            + (10.0 if price_ok else 4.0)
            + max(1.0, 10.0 - dist_km / 120.0),
            1,
        )
        combined_kg += l["available_quantity_kg"]
        suppliers.append({
            "listing_id": l["id"],
            "passport_id": l["passport_id"],
            "title": l["title"],
            "seller_org_id": l["organization_id"],
            "seller_name": l["seller_name"],
            "city": l["location_city"],
            "state": l["location_state"],
            "available_quantity_kg": l["available_quantity_kg"],
            "unit_price_usd_per_ton": l["unit_price_usd_per_ton"],
            "quality_grade": l["quality_grade"],
            "verification_status": l["verification_status"],
            "distance_km": dist_km,
            "match_score": min(score, 99.0),
            "reason": (
                f"Matches {req['category_slug']} demand; "
                f"{'within' if price_ok else 'above'} budget (${l['unit_price_usd_per_ton']}/t vs ${req['max_budget_usd_per_ton']}/t); "
                f"~{dist_km:.0f} km away."
            ),
        })

    suppliers.sort(key=lambda s: s["match_score"], reverse=True)
    gap_kg = max(0.0, req["required_quantity_kg"] - combined_kg)

    return {
        "requirement_id": requirement_id,
        "requirement_title": req["title"],
        "required_quantity_kg": req["required_quantity_kg"],
        "combined_available_kg": round(combined_kg, 2),
        "supply_gap_kg": round(gap_kg, 2),
        "can_fulfill_combined": gap_kg == 0,
        "pooling_recommended": len(suppliers) > 1 and suppliers[0]["available_quantity_kg"] < req["required_quantity_kg"],
        "suppliers": suppliers,
    }


# ---------------------------------------------------------------------------
# MODULE 5: AI Waste Transformation Discovery (Validated Against Curated DB)
# ---------------------------------------------------------------------------
async def discover_transformations(category_slug: str, material_name: str = "") -> dict[str, Any]:
    with db_session() as conn:
        methods = rows_to_list(
            conn.execute(
                "SELECT * FROM transformation_methods WHERE source_category = ?",
                (category_slug,),
            ).fetchall()
        )
    kw = material_name.lower()
    items = []
    for m in methods:
        boost = kw and m["source_material_keyword"].lower() in kw
        items.append({
            "id": m["id"],
            "original_material": material_name or m["source_material_keyword"].title(),
            "category_slug": m["source_category"],
            "output_product": m["output_product"],
            "transformation_process": m["transformation_process"],
            "required_capabilities": m["required_capabilities"],
            "potential_industries": json.loads(m["target_industries_json"]),
            "estimated_processing_cost_usd_ton": f"${m['processing_cost_min_usd_ton']:.0f}–${m['processing_cost_max_usd_ton']:.0f}",
            "processing_cost_mid": round((m["processing_cost_min_usd_ton"] + m["processing_cost_max_usd_ton"]) / 2, 2),
            "possible_output_value_usd_ton": f"${m['output_value_min_usd_ton']:.0f}–${m['output_value_max_usd_ton']:.0f}",
            "output_value_mid": round((m["output_value_min_usd_ton"] + m["output_value_max_usd_ton"]) / 2, 2),
            "yield_ratio": m["yield_ratio"],
            "feasibility_notes": m["feasibility_notes"],
            "safety_regulatory_notes": m["safety_regulatory_notes"],
            "confidence_level": m["confidence_level"],
            "relevance_rank": 1 if boost else 2,
            "source": "curated-transformation-db",
        })
    items.sort(key=lambda x: x["relevance_rank"])

    ai_enhancement = None
    if os.getenv("GEMINI_API_KEY", "").strip() and items:
        prompt = (
            f"Give one concise technical caveat (under 40 words) for transforming '{material_name or category_slug}' "
            f"into '{items[0]['output_product']}'. Return JSON: {{\"caveat\": \"...\"}}"
        )
        ai_enhancement = await _call_gemini_json(prompt)

    return {
        "category_slug": category_slug,
        "material": material_name or category_slug.title(),
        "pathways": items,
        "ai_caveat": ai_enhancement.get("caveat") if ai_enhancement else None,
        "disclaimer": (
            "Pathways are validated against the curated platform transformation database. "
            "Always perform material testing and regulatory/expert validation before industrial processing."
        ),
    }


# ---------------------------------------------------------------------------
# MODULE 9: Circular Economy Opportunity Finder
# ---------------------------------------------------------------------------
def find_circular_opportunities() -> dict[str, Any]:
    with db_session() as conn:
        supply_rows = rows_to_list(
            conn.execute(
                """
                SELECT category_slug, COUNT(*) AS listing_count, SUM(available_quantity_kg) AS total_supply_kg
                FROM waste_listings
                WHERE listing_status IN ('Published','Matched')
                GROUP BY category_slug
                """
            ).fetchall()
        )
        demand_rows = rows_to_list(
            conn.execute(
                """
                SELECT category_slug, COUNT(*) AS req_count, SUM(required_quantity_kg) AS total_demand_kg
                FROM buyer_requirements
                WHERE status IN ('Open','Matched')
                GROUP BY category_slug
                """
            ).fetchall()
        )
        cats = {
            r["slug"]: r["name"]
            for r in rows_to_list(conn.execute("SELECT slug, name FROM material_categories").fetchall())
        }

    supply_map = {r["category_slug"]: r for r in supply_rows}
    demand_map = {r["category_slug"]: r for r in demand_rows}
    all_cats = sorted(set(supply_map.keys()) | set(demand_map.keys()))

    insights = []
    for slug in all_cats:
        sup = float(supply_map.get(slug, {}).get("total_supply_kg") or 0)
        dem = float(demand_map.get(slug, {}).get("total_demand_kg") or 0)
        l_cnt = int(supply_map.get(slug, {}).get("listing_count") or 0)
        r_cnt = int(demand_map.get(slug, {}).get("req_count") or 0)
        net = sup - dem
        name = cats.get(slug, slug.title())

        if sup > 0 and dem == 0:
            opp_type = "Unmatched Supply / Processing Hub Opportunity"
            summary = f"{sup:.0f} kg of {name} listed ({l_cnt} lot(s)) with zero active buyer demand on platform."
        elif net > 1500:
            opp_type = "Supply Surplus"
            summary = f"{name} supply ({sup:.0f} kg) exceeds open demand ({dem:.0f} kg) by {net:.0f} kg."
        elif net < -500:
            opp_type = "High-Demand Deficit"
            summary = f"{name} demand ({dem:.0f} kg) exceeds listed supply ({sup:.0f} kg) by {abs(net):.0f} kg."
        else:
            opp_type = "Balanced Exchange Corridor"
            summary = f"{name} shows balanced active supply ({sup:.0f} kg) and demand ({dem:.0f} kg)."

        insights.append({
            "category_slug": slug,
            "category_name": name,
            "opportunity_type": opp_type,
            "supply_kg": round(sup, 1),
            "demand_kg": round(dem, 1),
            "net_balance_kg": round(net, 1),
            "listing_count": l_cnt,
            "requirement_count": r_cnt,
            "explanation": summary,
        })

    return {
        "insights": insights,
        "methodology_note": (
            "Derived directly from current platform listings and open buyer requirements. "
            "Does not claim external macro-market demand."
        ),
    }


# ---------------------------------------------------------------------------
# MODULE 11: AI Contract & Negotiation Draft Assistant
# ---------------------------------------------------------------------------
def generate_negotiation_draft(
    listing: dict[str, Any],
    offer_price: float,
    quantity_kg: float,
    buyer_name: str,
    seller_name: str,
    draft_type: str = "offer",
) -> dict[str, Any]:
    total_usd = round((quantity_kg / 1000.0) * offer_price, 2)
    missing = []
    if listing.get("verification_status") == "Seller Declared":
        missing.append("Independent material verification / moisture certificate")
    missing.extend(["Agreed Incoterms / freight liability", "Payment milestone terms", "Inspection rejection window"])

    if draft_type == "agreement":
        body = (
            f"DRAFT MATERIAL EXCHANGE AGREEMENT (NON-BINDING — REQUIRES LEGAL REVIEW)\n\n"
            f"Seller: {seller_name}\nBuyer: {buyer_name}\n"
            f"Material: {listing['title']} (Passport ID: {listing['passport_id']})\n"
            f"Quantity: {quantity_kg:,.0f} kg ({quantity_kg / 1000:.2f} MT)\n"
            f"Indicative Unit Price: ${offer_price:,.2f} / MT\n"
            f"Estimated Total Value: ${total_usd:,.2f} USD\n"
            f"Declared Grade: Grade {listing.get('quality_grade', 'B')} | Status: {listing.get('verification_status', 'Seller Declared')}\n\n"
            f"Suggested Clauses to Review:\n"
            f"1. Quality Inspection: Buyer may inspect sample within 48 hours of pickup/delivery.\n"
            f"2. Documentation: Seller provides declared spec sheet and Digital Waste Passport ID.\n"
            f"3. Logistics: Confirm pickup schedule, weighing slip, and transport responsibility.\n"
            f"4. Compliance: Both parties confirm compliance with local waste-handling regulations."
        )
    else:
        body = (
            f"DRAFT PURCHASE OFFER (FOR REVIEW BEFORE SENDING)\n\n"
            f"Dear {seller_name},\n\n"
            f"On behalf of {buyer_name}, we would like to submit an indicative offer for "
            f"{quantity_kg:,.0f} kg of '{listing['title']}' (Passport: {listing['passport_id']}) "
            f"at ${offer_price:,.2f} per metric ton (total est. ${total_usd:,.2f} USD).\n\n"
            f"Please confirm current moisture/purity specs, baling/packaging format, and earliest pickup window. "
            f"We welcome a sample verification prior to final scheduling.\n\n"
            f"Best regards,\n{buyer_name}"
        )

    return {
        "draft_type": draft_type,
        "estimated_total_usd": total_usd,
        "draft_text": body,
        "missing_terms": missing,
        "negotiation_tips": [
            f"Listed price is ${listing['unit_price_usd_per_ton']:.0f}/t vs draft offer ${offer_price:.0f}/t.",
            "Consider tying final price settlement to weighbridge weight and moisture tolerance.",
        ],
        "disclaimer": "This is an AI-assisted draft requiring human review and approval. It is NOT a legally binding agreement.",
    }


# ---------------------------------------------------------------------------
# Fraud & Anomaly Detection (Flagging for Human Review)
# ---------------------------------------------------------------------------
def check_listing_anomaly(category_slug: str, unit_price: float, title: str, org_id: str) -> str | None:
    with db_session() as conn:
        cat = conn.execute("SELECT * FROM material_categories WHERE slug = ?", (category_slug,)).fetchone()
        dup = conn.execute(
            "SELECT COUNT(*) FROM waste_listings WHERE organization_id = ? AND LOWER(title) = LOWER(?) AND listing_status != 'Archived'",
            (org_id, title),
        ).fetchone()[0]
    if dup > 0:
        return "Potential duplicate listing title from the same organization; flagged for human review."
    if cat:
        pmin = float(cat["base_price_min_usd_ton"])
        pmax = float(cat["base_price_max_usd_ton"])
        if unit_price < pmin * 0.25:
            return f"Indicative price (${unit_price:.0f}/t) is significantly below category baseline (${pmin:.0f}–${pmax:.0f}/t); flagged for human review."
        if unit_price > pmax * 2.5:
            return f"Indicative price (${unit_price:.0f}/t) is significantly above category baseline (${pmin:.0f}–${pmax:.0f}/t); flagged for human review."
    return None


# ---------------------------------------------------------------------------
# Grounded AI Waste Assistant Chatbot
# ---------------------------------------------------------------------------
async def answer_assistant(question: str) -> dict[str, Any]:
    q = question.lower().strip()
    with db_session() as conn:
        listings = rows_to_list(
            conn.execute(
                "SELECT title, category_slug, available_quantity_kg, unit_price_usd_per_ton, location_city, verification_status "
                "FROM waste_listings WHERE listing_status IN ('Published','Matched')"
            ).fetchall()
        )
        reqs = rows_to_list(
            conn.execute(
                "SELECT title, category_slug, required_quantity_kg, max_budget_usd_per_ton, delivery_city "
                "FROM buyer_requirements WHERE status IN ('Open','Matched')"
            ).fetchall()
        )
        tx_stats = conn.execute(
            "SELECT COUNT(*) AS cnt, COALESCE(SUM(quantity_kg),0) AS kg, COALESCE(SUM(co2_avoided_kg),0) AS co2 "
            "FROM transactions WHERE status = 'Completed'"
        ).fetchone()

    context_summary = (
        f"Active listings ({len(listings)}): "
        + "; ".join(f"{l['title']} ({l['category_slug']}, {l['available_quantity_kg']} kg, ${l['unit_price_usd_per_ton']}/t, {l['location_city']})" for l in listings[:8])
        + f". Open buyer requirements ({len(reqs)}): "
        + "; ".join(f"{r['title']} ({r['category_slug']}, {r['required_quantity_kg']} kg, max ${r['max_budget_usd_per_ton']}/t)" for r in reqs[:6])
        + f". Completed demo exchanges: {tx_stats['cnt']} totaling {tx_stats['kg']} kg recovered and {tx_stats['co2']} kg CO2 avoided."
    )

    if os.getenv("GEMINI_API_KEY", "").strip():
        prompt = (
            f"You are Waste2Wealth AI Assistant. Answer concisely using ONLY the live platform data below "
            f"and general circular economy knowledge. Do not invent fake listings or lab certifications.\n"
            f"Platform Data: {context_summary}\n\nUser Question: {question}\n"
            f"Return strict JSON: {{\"answer\": \"...\", \"suggested_tab\": \"marketplace|reverse|transformations|symbiosis|simulator|pools|impact\"}}"
        )
        g = await _call_gemini_json(prompt)
        if g and g.get("answer"):
            return {"engine": "gemini-api", "answer": g["answer"], "suggested_tab": g.get("suggested_tab", "marketplace")}

    # Grounded deterministic fallback
    if any(w in q for w in ["cotton", "textile", "denim", "fabric"]):
        matches = [l for l in listings if l["category_slug"] == "textile"]
        txt = (
            f"I found {len(matches)} active textile listing(s) on Waste2Wealth AI: "
            + ", ".join(f"{m['title']} ({m['available_quantity_kg']:.0f} kg at ${m['unit_price_usd_per_ton']:.0f}/t in {m['location_city']})" for m in matches)
            + ". Common transformation pathways include mechanically recovered cotton fibre, specialty rag paper pulp, and acoustic insulation batts."
        )
        return {"engine": "platform-grounded-baseline", "answer": txt, "suggested_tab": "transformations"}

    if any(w in q for w in ["rice", "husk", "agri", "biochar", "briquette"]):
        matches = [l for l in listings if l["category_slug"] == "agri"]
        txt = (
            f"There are {len(matches)} agricultural by-product listing(s): "
            + ", ".join(f"{m['title']} ({m['available_quantity_kg']:.0f} kg in {m['location_city']})" for m in matches)
            + ". Key transformation options include biochar pyrolysis and biomass briquetting/pellets."
        )
        return {"engine": "platform-grounded-baseline", "answer": txt, "suggested_tab": "transformations"}

    if any(w in q for w in ["buyer", "demand", "reverse", "match"]):
        txt = (
            f"There are {len(reqs)} open buyer requirements right now, including: "
            + "; ".join(f"{r['title']} ({r['required_quantity_kg']:.0f} kg, max ${r['max_budget_usd_per_ton']:.0f}/t)" for r in reqs[:4])
            + ". Open Reverse Matching to discover single or combined supplier matches."
        )
        return {"engine": "platform-grounded-baseline", "answer": txt, "suggested_tab": "reverse"}

    if any(w in q for w in ["profit", "cost", "simulat", "money", "price"]):
        return {
            "engine": "platform-grounded-baseline",
            "answer": (
                "Use the Circular Profitability Simulator to compare 5 deterministic scenarios: "
                "A) Sell directly, B) Process & sell recovered material, C) Ship to higher-paying buyer, "
                "D) Pool waste with suppliers, and E) Store for bulk pricing. All math is transparent and formula-driven."
            ),
            "suggested_tab": "simulator",
        }

    if any(w in q for w in ["impact", "co2", "emission", "sustain", "report"]):
        return {
            "engine": "platform-grounded-baseline",
            "answer": (
                f"Current completed platform exchanges (including [DEMO] records) show {tx_stats['cnt']} transactions, "
                f"{tx_stats['kg']:,.0f} kg recovered, and ~{tx_stats['co2']:,.0f} kg CO₂e estimated avoided using category emission factors."
            ),
            "suggested_tab": "impact",
        }

    return {
        "engine": "platform-grounded-baseline",
        "answer": (
            f"Waste2Wealth AI currently tracks {len(listings)} active material listings, {len(reqs)} open buyer requirements, "
            f"and {tx_stats['cnt']} completed exchanges ({tx_stats['kg']:,.0f} kg recovered). "
            "Ask me about cotton waste, rice husk, buyers, profitability simulation, or transformation pathways!"
        ),
        "suggested_tab": "dashboard",
    }
