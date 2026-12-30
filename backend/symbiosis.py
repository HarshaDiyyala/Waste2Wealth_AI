"""
Waste2Wealth AI — Module 4: Industrial Symbiosis Network Engine
Constructs a multi-industry directed resource exchange graph from live database
records (listings, requirements, organizations, completed transactions, and
curated transformation pathways). Uses NetworkX when installed with a graceful fallback.
"""

from __future__ import annotations

import json
import math
from typing import Any

from database import db_session, rows_to_list

try:
    import networkx as nx  # type: ignore
    HAS_NETWORKX = True
except Exception:
    HAS_NETWORKX = False


def build_symbiosis_graph(
    category_filter: str | None = None,
    industry_filter: str | None = None,
) -> dict[str, Any]:
    with db_session() as conn:
        orgs = rows_to_list(conn.execute("SELECT * FROM organizations WHERE role_type != 'admin'").fetchall())
        listings = rows_to_list(
            conn.execute(
                "SELECT * FROM waste_listings WHERE listing_status IN ('Published','Matched','Reserved')"
            ).fetchall()
        )
        reqs = rows_to_list(conn.execute("SELECT * FROM buyer_requirements WHERE status IN ('Open','Matched')").fetchall())
        txs = rows_to_list(conn.execute("SELECT * FROM transactions WHERE status = 'Completed'").fetchall())
        transforms = rows_to_list(conn.execute("SELECT * FROM transformation_methods").fetchall())

    nodes_map: dict[str, dict[str, Any]] = {}
    edges: list[dict[str, Any]] = []

    def ensure_org_node(org: dict[str, Any]) -> None:
        oid = org["id"]
        if oid in nodes_map:
            return
        nodes_map[oid] = {
            "id": oid,
            "label": org["name"],
            "industry_type": org["industry_type"],
            "role_type": org["role_type"],
            "city": org["city"],
            "state": org["state"],
            "is_demo": bool(org["is_demo"]),
            "degree": 0,
        }

    org_by_id = {o["id"]: o for o in orgs}

    for org in orgs:
        if industry_filter and industry_filter.lower() not in org["industry_type"].lower():
            continue
        ensure_org_node(org)

    # 1. Completed transaction edges (Verified/Demo Exchange)
    for tx in txs:
        s_org = org_by_id.get(tx["seller_org_id"])
        b_org = org_by_id.get(tx["buyer_org_id"])
        if not s_org or not b_org:
            continue
        listing = next((l for l in listings if l["id"] == tx["listing_id"]), None)
        cat = listing["category_slug"] if listing else "mixed"
        if category_filter and cat != category_filter:
            continue
        ensure_org_node(s_org)
        ensure_org_node(b_org)
        edges.append({
            "id": f"tx-{tx['id']}",
            "source": s_org["id"],
            "target": b_org["id"],
            "material": listing["subcategory"] or listing["title"] if listing else "Industrial By-Product",
            "category": cat,
            "quantity_kg": tx["quantity_kg"],
            "estimated_value_usd": round(tx["total_value_usd"], 2),
            "relationship_type": "completed_exchange",
            "is_demo": bool(tx["is_demo"]),
            "explanation": f"Completed exchange of {tx['quantity_kg']:.0f} kg generating ${tx['total_value_usd']:.2f} revenue.",
        })

    # 2. Potential symbiosis edges: active listing -> compatible buyer/recycler requirement
    seen_pairs: set[tuple[str, str, str]] = set()
    for l in listings:
        if category_filter and l["category_slug"] != category_filter:
            continue
        s_org = org_by_id.get(l["organization_id"])
        if not s_org:
            continue
        for r in reqs:
            if r["category_slug"] != l["category_slug"]:
                continue
            b_org = org_by_id.get(r["organization_id"])
            if not b_org or b_org["id"] == s_org["id"]:
                continue
            key = (s_org["id"], b_org["id"], l["category_slug"])
            if key in seen_pairs:
                continue
            seen_pairs.add(key)
            ensure_org_node(s_org)
            ensure_org_node(b_org)
            matched_qty = min(l["available_quantity_kg"], r["required_quantity_kg"])
            est_val = (matched_qty / 1000.0) * min(l["unit_price_usd_per_ton"], r["max_budget_usd_per_ton"])
            edges.append({
                "id": f"sym-{l['id']}-{r['id']}",
                "source": s_org["id"],
                "target": b_org["id"],
                "material": l["subcategory"] or l["category_slug"].title(),
                "category": l["category_slug"],
                "quantity_kg": matched_qty,
                "estimated_value_usd": round(est_val, 2),
                "relationship_type": "potential_match",
                "is_demo": bool(l["is_demo"] or r["is_demo"]),
                "explanation": (
                    f"{s_org['industry_type']} by-product ({l['subcategory'] or l['category_slug']}) "
                    f"matches {b_org['industry_type']} feedstock demand ({matched_qty:.0f} kg)."
                ),
            })

    # 3. Curated industry-to-recycler pathway edges
    for org in orgs:
        if org["role_type"] != "recycler":
            continue
        accepted = json.loads(org.get("accepted_materials_json") or "[]")
        for l in listings:
            if l["category_slug"] not in accepted:
                continue
            if category_filter and l["category_slug"] != category_filter:
                continue
            s_org = org_by_id.get(l["organization_id"])
            if not s_org or s_org["id"] == org["id"]:
                continue
            key = (s_org["id"], org["id"], l["category_slug"])
            if key in seen_pairs:
                continue
            seen_pairs.add(key)
            ensure_org_node(s_org)
            ensure_org_node(org)
            tm = next((t for t in transforms if t["source_category"] == l["category_slug"]), None)
            output_name = tm["output_product"] if tm else "Recovered Resource"
            est_val = (l["available_quantity_kg"] / 1000.0) * l["unit_price_usd_per_ton"]
            edges.append({
                "id": f"proc-{l['id']}-{org['id']}",
                "source": s_org["id"],
                "target": org["id"],
                "material": f"{l['subcategory'] or l['category_slug'].title()} → {output_name}",
                "category": l["category_slug"],
                "quantity_kg": l["available_quantity_kg"],
                "estimated_value_usd": round(est_val, 2),
                "relationship_type": "transformation_pathway",
                "is_demo": bool(l["is_demo"] or org["is_demo"]),
                "explanation": f"Transformation pathway: {output_name} via {org['name']}.",
            })

    # Filter nodes that participate when category_filter is set
    active_node_ids = set()
    for e in edges:
        active_node_ids.add(e["source"])
        active_node_ids.add(e["target"])
    nodes = [
        n for nid, n in nodes_map.items()
        if (not category_filter or nid in active_node_ids)
    ]

    # Compute deterministic circular/layered coordinates so SVG layout is crisp & reproducible
    role_order = {"seller": 0, "recycler": 1, "buyer": 2}
    nodes.sort(key=lambda n: (role_order.get(n["role_type"], 1), n["label"]))

    # Compute degrees + centrality
    deg_map: dict[str, int] = {n["id"]: 0 for n in nodes}
    for e in edges:
        if e["source"] in deg_map:
            deg_map[e["source"]] += 1
        if e["target"] in deg_map:
            deg_map[e["target"]] += 1

    # Arrange in 3 clean columns (Sellers -> Recyclers -> Buyers) for clarity
    cols: dict[str, list[dict[str, Any]]] = {"seller": [], "recycler": [], "buyer": []}
    for n in nodes:
        n["degree"] = deg_map.get(n["id"], 0)
        cols.setdefault(n["role_type"], []).append(n)

    col_x = {"seller": 150, "recycler": 480, "buyer": 810}
    for role, group in cols.items():
        count = max(len(group), 1)
        for idx, node in enumerate(group):
            node["x"] = col_x.get(role, 480)
            if count == 1:
                node["y"] = 240
            else:
                node["y"] = int(85 + idx * (320 / (count - 1)))

    # Optional NetworkX graph metrics
    density = 0.0
    if HAS_NETWORKX and len(nodes) > 1:
        g = nx.DiGraph()
        for n in nodes:
            g.add_node(n["id"])
        for e in edges:
            if e["source"] in deg_map and e["target"] in deg_map:
                g.add_edge(e["source"], e["target"], weight=e["quantity_kg"])
        density = round(float(nx.density(g)), 3)
    elif len(nodes) > 1:
        max_edges = len(nodes) * (len(nodes) - 1)
        density = round(len(edges) / max_edges, 3)

    total_value = round(sum(e["estimated_value_usd"] for e in edges), 2)
    total_qty = round(sum(e["quantity_kg"] for e in edges), 2)

    return {
        "engine": "networkx" if HAS_NETWORKX else "built-in-graph",
        "nodes": nodes,
        "edges": edges,
        "metrics": {
            "node_count": len(nodes),
            "edge_count": len(edges),
            "network_density": density,
            "total_potential_value_usd": total_value,
            "total_flow_quantity_kg": total_qty,
        },
        "data_notice": (
            "Graph generated dynamically from platform database records. "
            "Records marked [DEMO] represent clearly labelled demonstration organizations."
        ),
    }
