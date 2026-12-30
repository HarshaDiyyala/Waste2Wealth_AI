"""
Waste2Wealth AI — Module 6: Deterministic Circular Profitability & Decision Simulator
Compares Options A–E strictly using transparent mathematical formulas.
Zero LLM arithmetic is permitted in financial outputs.
"""

from __future__ import annotations

from typing import Any


def _round2(val: float) -> float:
    return round(float(val), 2)


def _calc_option(
    key: str,
    label: str,
    description: str,
    revenue_usd: float,
    total_cost_usd: float,
    quantity_tons: float,
    fixed_cost_usd: float,
    unit_revenue_usd_ton: float,
    unit_var_cost_usd_ton: float,
    formula: str,
    assumptions: list[str],
) -> dict[str, Any]:
    net_profit = revenue_usd - total_cost_usd
    margin_pct = (net_profit / revenue_usd * 100.0) if revenue_usd > 0 else (-100.0 if total_cost_usd > 0 else 0.0)
    cost_per_unit = (total_cost_usd / quantity_tons) if quantity_tons > 0 else 0.0
    contribution_margin = unit_revenue_usd_ton - unit_var_cost_usd_ton

    if fixed_cost_usd <= 0:
        break_even_tons = 0.0 if contribution_margin >= 0 else None
    elif contribution_margin > 0:
        break_even_tons = fixed_cost_usd / contribution_margin
    else:
        break_even_tons = None

    return {
        "option_key": key,
        "label": label,
        "description": description,
        "gross_revenue_usd": _round2(revenue_usd),
        "total_expenses_usd": _round2(total_cost_usd),
        "net_profit_usd": _round2(net_profit),
        "profit_margin_pct": _round2(margin_pct),
        "cost_per_ton_usd": _round2(cost_per_unit),
        "break_even_quantity_kg": _round2(break_even_tons * 1000.0) if break_even_tons is not None else None,
        "formula": formula,
        "assumptions": assumptions,
    }


def run_profitability_simulation(params: dict[str, Any]) -> dict[str, Any]:
    qty_kg = max(float(params.get("quantity_kg", 1000)), 0.0)
    qty_tons = qty_kg / 1000.0

    direct_price = max(float(params.get("selling_price_usd_per_ton", 280)), 0.0)
    processing_cost = max(float(params.get("processing_cost_usd_per_ton", 145)), 0.0)
    transport_cost = max(float(params.get("transport_cost_usd_per_ton", 35)), 0.0)
    storage_cost_per_ton_month = max(float(params.get("storage_cost_usd_per_ton_month", 18)), 0.0)
    storage_months = max(float(params.get("storage_months", 2)), 0.0)
    other_ops_cost = max(float(params.get("other_ops_cost_usd", 60)), 0.0)
    yield_ratio = min(max(float(params.get("expected_yield_ratio", 0.80)), 0.05), 1.0)
    output_price = max(float(params.get("output_selling_price_usd_per_ton", 620)), 0.0)
    pool_price_uplift_pct = float(params.get("pool_price_uplift_pct", 8.0))
    pool_logistics_saving_pct = float(params.get("pool_logistics_saving_pct", 22.0))
    store_price_uplift_pct = float(params.get("store_price_uplift_pct", 10.0))
    direct_buyer_discount_pct = float(params.get("transport_buyer_price_uplift_pct", 12.0))
    disposal_cost_avoided_per_ton = max(float(params.get("disposal_cost_avoided_usd_per_ton", 45)), 0.0)

    # OPTION A: Sell waste directly (ex-works / local)
    rev_a = qty_tons * direct_price
    cost_a = other_ops_cost
    opt_a = _calc_option(
        "A",
        "Sell Waste Directly",
        "Sell as-is to a local buyer at farm/factory gate with minimal handling.",
        rev_a,
        cost_a,
        qty_tons,
        other_ops_cost,
        direct_price,
        0.0,
        "Profit = (Qty_t × Direct_Price) − Other_Ops",
        ["No outbound transport cost borne by seller", "Ex-works pricing assumption"],
    )

    # OPTION B: Process waste and sell recovered material
    recovered_tons = qty_tons * yield_ratio
    rev_b = recovered_tons * output_price
    unit_cost_b = processing_cost + (transport_cost * 0.6)
    cost_b = qty_tons * unit_cost_b + other_ops_cost
    opt_b = _calc_option(
        "B",
        "Process & Sell Recovered Material",
        "Transform waste into a higher-value secondary product before sale.",
        rev_b,
        cost_b,
        qty_tons,
        other_ops_cost,
        yield_ratio * output_price,
        unit_cost_b,
        "Profit = (Qty_t × Yield × Output_Price) − [Qty_t × (Proc_Cost + 0.6×Transport) + Other_Ops]",
        [
            f"Assumed conversion yield: {round(yield_ratio * 100, 1)}%",
            "Assumes 40% lower outbound freight mass/volume optimization after densification or sorting",
        ],
    )

    # OPTION C: Transport to a higher-paying compatible industry
    price_c = direct_price * (1.0 + direct_buyer_discount_pct / 100.0)
    rev_c = qty_tons * price_c
    cost_c = qty_tons * transport_cost + other_ops_cost
    opt_c = _calc_option(
        "C",
        "Transport to Compatible Industry",
        "Ship directly to an out-of-city industrial buyer paying a higher gate price.",
        rev_c,
        cost_c,
        qty_tons,
        other_ops_cost,
        price_c,
        transport_cost,
        "Profit = (Qty_t × Direct_Price × (1 + Buyer_Uplift%)) − (Qty_t × Transport_Cost + Other_Ops)",
        [f"Target buyer price uplift: +{direct_buyer_discount_pct:.1f}% over local gate price"],
    )

    # OPTION D: Pool waste with other suppliers
    price_d = direct_price * (1.0 + pool_price_uplift_pct / 100.0)
    transport_d = transport_cost * (1.0 - pool_logistics_saving_pct / 100.0)
    pool_admin_fee = 25.0
    rev_d = qty_tons * price_d
    cost_d = qty_tons * transport_d + other_ops_cost + pool_admin_fee
    opt_d = _calc_option(
        "D",
        "Pool Waste with Suppliers",
        "Aggregate smaller batches with nearby compatible suppliers to unlock bulk pricing & shared freight.",
        rev_d,
        cost_d,
        qty_tons,
        other_ops_cost + pool_admin_fee,
        price_d,
        transport_d,
        "Profit = (Qty_t × Bulk_Price) − [Qty_t × Shared_Transport + Other_Ops + $25 Pool Admin]",
        [
            f"Bulk pricing uplift: +{pool_price_uplift_pct:.1f}%",
            f"Shared freight cost reduction: −{pool_logistics_saving_pct:.1f}%",
        ],
    )

    # OPTION E: Store until commercially viable quantity
    price_e = direct_price * (1.0 + store_price_uplift_pct / 100.0)
    storage_total = qty_tons * storage_cost_per_ton_month * storage_months
    rev_e = qty_tons * price_e
    cost_e = storage_total + (qty_tons * transport_cost * 0.85) + other_ops_cost
    opt_e = _calc_option(
        "E",
        "Store for Larger Volume",
        f"Hold inventory for {storage_months:.0f} month(s) to target stronger seasonal or bulk pricing.",
        rev_e,
        cost_e,
        qty_tons,
        other_ops_cost,
        price_e,
        (storage_cost_per_ton_month * storage_months) + (transport_cost * 0.85),
        "Profit = (Qty_t × Deferred_Price) − [Qty_t × (Storage/mo × Months + 0.85×Transport) + Other_Ops]",
        [
            f"Storage horizon: {storage_months:.1f} month(s) at ${storage_cost_per_ton_month:.2f}/t/mo",
            f"Expected deferred price uplift: +{store_price_uplift_pct:.1f}%",
        ],
    )

    options = [opt_a, opt_b, opt_c, opt_d, opt_e]
    best = max(options, key=lambda o: o["net_profit_usd"])
    disposal_baseline_cost = _round2(qty_tons * disposal_cost_avoided_per_ton)

    return {
        "inputs": {
            "quantity_kg": _round2(qty_kg),
            "quantity_tons": _round2(qty_tons),
            "selling_price_usd_per_ton": _round2(direct_price),
            "processing_cost_usd_per_ton": _round2(processing_cost),
            "transport_cost_usd_per_ton": _round2(transport_cost),
            "storage_cost_usd_per_ton_month": _round2(storage_cost_per_ton_month),
            "storage_months": _round2(storage_months),
            "other_ops_cost_usd": _round2(other_ops_cost),
            "expected_yield_ratio": round(yield_ratio, 3),
            "output_selling_price_usd_per_ton": _round2(output_price),
            "disposal_cost_avoided_usd_per_ton": _round2(disposal_cost_avoided_per_ton),
        },
        "options": options,
        "best_option": {
            "option_key": best["option_key"],
            "label": best["label"],
            "net_profit_usd": best["net_profit_usd"],
            "advantage_over_disposal_usd": _round2(best["net_profit_usd"] + disposal_baseline_cost),
        },
        "disposal_baseline_cost_usd": disposal_baseline_cost,
        "methodology_note": (
            "All figures are computed deterministically from user-supplied assumptions. "
            "Verify real transport quotes, processing yields, and buyer pricing before committing capital."
        ),
    }
