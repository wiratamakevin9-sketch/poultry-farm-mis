"""UC9 Probable-Cause Ranking Evaluation Script (synthetic benchmark & real vet-labelled CSV).

Usage (synthetic benchmark -> appends section to docs/model-evaluation.md):
    cd backend
    uv run python -m ml.eval_ranker --append-doc ../docs/model-evaluation.md
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from app.disease_ranker import rank_probable_causes

# Clearly labelled SYNTHETIC test cases spanning disease & non-disease causes.
SYNTHETIC_CASES = [
    {"truth": "HEAT_STRESS", "changes": ["FEED_DROP", "HDP_DROP"], "symptoms": ["APPETITE_DOWN"], "temp_max_c": 35.0, "dead": 1},
    {"truth": "HEAT_STRESS", "changes": ["FEED_DROP"], "symptoms": ["LETHARGIC", "APPETITE_DOWN"], "temp_max_c": 34.5, "dead": 1},
    {"truth": "FEED_WATER_ISSUE", "changes": ["FEED_DROP", "HDP_DROP"], "symptoms": ["DRINKING_DOWN", "APPETITE_DOWN"], "temp_max_c": 30.0, "dead": 1},
    {"truth": "LIGHTING_MANAGEMENT", "changes": ["HDP_DROP"], "symptoms": ["PRODUCTION_DROP"], "temp_max_c": 30.0, "dead": 0},
    {"truth": "POST_VACCINATION_STRESS", "changes": ["HDP_DROP", "FEED_DROP"], "symptoms": ["LETHARGIC"], "days_since_vaccination": 2, "dead": 1},
    {"truth": "NEWCASTLE_DISEASE", "changes": ["HDP_DROP", "MORTALITY_SPIKE"], "symptoms": ["RESPIRATORY", "ABNORMAL_DROPPINGS", "SUDDEN_DEATH"], "dead": 14, "days_since_disinfection": 18},
    {"truth": "INFECTIOUS_BRONCHITIS", "changes": ["HDP_DROP"], "symptoms": ["RESPIRATORY", "PRODUCTION_DROP"], "dead": 2},
    {"truth": "AVIAN_INFLUENZA", "changes": ["MORTALITY_SPIKE", "HDP_DROP"], "symptoms": ["SUDDEN_DEATH", "PALE_COMB", "SWELLING"], "dead": 28, "days_since_disinfection": 20},
    {"truth": "INFECTIOUS_CORYZA", "changes": ["FEED_DROP"], "symptoms": ["SWELLING", "RESPIRATORY", "APPETITE_DOWN"], "dead": 2},
    {"truth": "CRD", "changes": ["FEED_DROP", "HDP_DROP"], "symptoms": ["RESPIRATORY", "APPETITE_DOWN"], "dead": 1},
    {"truth": "COCCIDIOSIS", "changes": ["FEED_DROP"], "symptoms": ["ABNORMAL_DROPPINGS", "PALE_COMB", "LETHARGIC"], "dead": 4, "days_since_disinfection": 20},
    {"truth": "EGG_DROP_SYNDROME", "changes": ["HDP_DROP"], "symptoms": ["PRODUCTION_DROP"], "dead": 0},
]


def evaluate_synthetic() -> dict:
    top1 = 0
    top3 = 0
    for c in SYNTHETIC_CASES:
        res = rank_probable_causes(
            changes=c.get("changes"),
            symptoms=c.get("symptoms"),
            dead=c.get("dead", 0),
            temp_max_c=c.get("temp_max_c"),
            days_since_disinfection=c.get("days_since_disinfection"),
            days_since_vaccination=c.get("days_since_vaccination"),
        )
        codes = [x["code"] for x in res["causes"]]
        if codes[:1] == [c["truth"]]:
            top1 += 1
        if c["truth"] in codes[:3]:
            top3 += 1
    n = len(SYNTHETIC_CASES)
    return {
        "data_origin": "SYNTHETIC",
        "cases": n,
        "top1_accuracy": round(top1 / n, 4),
        "top3_accuracy": round(top3 / n, 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate UC9 probable-cause ranker.")
    parser.add_argument("--append-doc", type=Path, default=None)
    args = parser.parse_args()
    metrics = evaluate_synthetic()
    print(json.dumps(metrics, indent=2))

    if args.append_doc and args.append_doc.exists():
        content = args.append_doc.read_text(encoding="utf-8")
        marker = "## 3. UC9 Probable-Cause Ranking Evaluation"
        section = f"""
{marker}

> **Data provenance notice:** Computed on **{metrics['cases']} SYNTHETIC cases** — **synthetic, not evidence for the PRD targets**. Also note `backend/ml/conditions.json` is currently `DRAFT_NOT_VET_REVIEWED` (`reviewed_by` is empty) and requires veterinarian sign-off before field use.

| Metric | Value **(synthetic, not evidence for the PRD targets)** | PRD Target (on real vet-labelled cases) |
| --- | ---: | ---: |
| Top-1 accuracy | {metrics['top1_accuracy'] * 100:.1f}% | (informational) |
| **Top-3 accuracy** | **{metrics['top3_accuracy'] * 100:.1f}%** | >= 75% |
"""
        if marker in content:
            content = content.split(marker)[0].rstrip() + "\n" + section
        else:
            content = content.rstrip() + "\n" + section
        args.append_doc.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    main()
