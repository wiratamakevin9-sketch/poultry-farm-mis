"""UC6 Evaluation script: measure voice-note extraction accuracy over a 30-note test set.

Expected CSV format (--labels):
    filename,house_name,eggs_good,feed_kg,dead,culled,symptoms
    (symptoms is a semicolon-separated list of symptom codes, e.g. LETHARGIC;RESPIRATORY)

Usage (requires GEMINI_API_KEY in backend/.env):
    cd backend
    uv run python -m ml.eval_voice --audio path/to/audio --labels path/to/labels.csv --out docs/uc6-eval.json
"""

from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

from app import gemini_client

NUM_FIELDS = ["eggs_good", "feed_kg", "dead", "culled"]


def _norm_num(field: str, value: object) -> float | int | None:
    if value is None or str(value).strip() == "":
        return None
    if field == "feed_kg":
        return round(float(str(value).strip()), 2)
    return int(float(str(value).strip()))


def evaluate(audio_dir: Path, labels_csv: Path, houses: list[str]) -> dict:
    if not gemini_client.is_gemini_enabled():
        raise RuntimeError("GEMINI_API_KEY is empty. Set it in backend/.env before running evaluation.")

    with labels_csv.open("r", encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))

    num_correct = 0
    num_total = 0
    sym_tp = 0
    sym_fp = 0
    sym_fn = 0
    details: list[dict] = []

    for row in rows:
        path = audio_dir / row["filename"]
        raw = path.read_bytes()
        ext = path.suffix.lower().lstrip(".")
        mime = {"webm": "audio/webm", "mp3": "audio/mpeg", "wav": "audio/wav", "m4a": "audio/mp4"}.get(
            ext, "audio/webm"
        )
        result = gemini_client.extract_voice_note(raw, mime, houses)
        pred = result.model_dump()

        field_checks = {}
        for field in NUM_FIELDS:
            truth = _norm_num(field, row.get(field))
            guess = _norm_num(field, pred.get(field))
            if truth is None:
                continue
            num_total += 1
            ok = truth == guess
            if ok:
                num_correct += 1
            field_checks[field] = {"truth": truth, "pred": guess, "match": ok}

        truth_syms = {s.strip() for s in (row.get("symptoms") or "").split(";") if s.strip()}
        pred_syms = set(pred.get("symptoms") or [])
        sym_tp += len(truth_syms & pred_syms)
        sym_fp += len(pred_syms - truth_syms)
        sym_fn += len(truth_syms - pred_syms)

        details.append(
            {
                "filename": row["filename"],
                "transcript": result.transcript,
                "fields": field_checks,
                "symptoms_truth": sorted(truth_syms),
                "symptoms_pred": sorted(pred_syms),
            }
        )

    precision = sym_tp / (sym_tp + sym_fp) if (sym_tp + sym_fp) else 0.0
    recall = sym_tp / (sym_tp + sym_fn) if (sym_tp + sym_fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0

    return {
        "model": gemini_client.active_model(),
        "notes_evaluated": len(rows),
        "numeric_field_accuracy": round(num_correct / num_total, 4) if num_total else 0.0,
        "symptom_precision": round(precision, 4),
        "symptom_recall": round(recall, 4),
        "symptom_f1": round(f1, 4),
        "details": details,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate UC6 voice note extraction.")
    parser.add_argument("--audio", type=Path, required=True)
    parser.add_argument("--labels", type=Path, required=True)
    parser.add_argument("--houses", nargs="*", default=["Kandang 1", "Kandang 2", "Kandang 3", "Kandang 4"])
    parser.add_argument("--out", type=Path, default=None)
    args = parser.parse_args()

    report = evaluate(args.audio, args.labels, args.houses)
    text = json.dumps(report, indent=2, ensure_ascii=False)
    if args.out:
        args.out.write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
