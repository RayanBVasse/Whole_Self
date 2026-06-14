"""
narrative-flow — PRI narrative cross-validation microservice.
Called server-side only from Vercel API routes; never exposed to the browser.
Security: Bearer token (NARRATIVE_FLOW_SECRET env var) on all non-health endpoints.

Endpoints
---------
GET  /health      — liveness probe
POST /embed       — text  → embedding vector (model2vec)
POST /arc         — ordered narrative segments → redemption/contamination arc
POST /diverge     — self-report score + narrative text → divergence flags

Model: minishlab/potion-base-8M (model2vec static embeddings, ~8 MB)
"""

import json
import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

import numpy as np
from fastapi import Depends, FastAPI, HTTPException, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

# ── Security ──────────────────────────────────────────────────────────────────

_EXPECTED_SECRET = os.environ.get("NARRATIVE_FLOW_SECRET", "")
_bearer = HTTPBearer()


def _verify(creds: HTTPAuthorizationCredentials = Security(_bearer)) -> None:
    if not _EXPECTED_SECRET or not secrets.compare_digest(
        creds.credentials, _EXPECTED_SECRET
    ):
        raise HTTPException(status_code=401, detail="Unauthorized")


# ── Embedding model ───────────────────────────────────────────────────────────

_model = None


def _get_model():
    global _model
    if _model is None:
        from model2vec import StaticModel
        _model = StaticModel.from_pretrained("minishlab/potion-base-8M")
    return _model


def _encode(texts: list[str]) -> np.ndarray:
    vecs = _get_model().encode(texts)
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    norms = np.where(norms == 0, 1, norms)
    return vecs / norms  # L2-normalised


# ── Lexicons ──────────────────────────────────────────────────────────────────

_LEXICONS: dict = json.loads(
    (Path(__file__).parent / "lexicons" / "mclean.json").read_text()
)


# ── Lifespan: warm the model on startup ──────────────────────────────────────

@asynccontextmanager
async def _lifespan(app: FastAPI):
    _get_model()
    yield


# ── App ───────────────────────────────────────────────────────────────────────

app = FastAPI(
    title="narrative-flow",
    docs_url=None,
    redoc_url=None,
    lifespan=_lifespan,
)


# ── /health ───────────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {"ok": True}


# ── /embed ────────────────────────────────────────────────────────────────────

class EmbedRequest(BaseModel):
    text: str


class EmbedResponse(BaseModel):
    embedding: list[float]


@app.post("/embed", dependencies=[Depends(_verify)])
def embed(req: EmbedRequest) -> EmbedResponse:
    vec = _encode([req.text])[0]
    return EmbedResponse(embedding=vec.tolist())


# ── /arc ──────────────────────────────────────────────────────────────────────

class ArcRequest(BaseModel):
    texts: list[str]  # ordered narrative segments: beginning → middle → end


class ArcResponse(BaseModel):
    redemption: float        # 0–1 (arc moves low → high)
    contamination: float     # 0–1 (arc moves high → low)
    trajectory: list[float]  # net valence per segment


@app.post("/arc", dependencies=[Depends(_verify)])
def arc(req: ArcRequest) -> ArcResponse:
    if len(req.texts) < 2:
        raise HTTPException(status_code=422, detail="Need at least 2 segments.")

    # Affective anchors encode the poles of McAdams' redemption/contamination
    anchors = [
        "This experience was transformative and hopeful; I came out of it better.",
        "This experience was painful and bleak; things ended worse than they began.",
    ]
    all_vecs = _encode(req.texts + anchors)
    seg_vecs = all_vecs[: len(req.texts)]
    pos_anchor = all_vecs[-2]
    neg_anchor = all_vecs[-1]

    trajectory: list[float] = [
        round(float(np.dot(v, pos_anchor) - np.dot(v, neg_anchor)), 4)
        for v in seg_vecs
    ]

    delta = trajectory[-1] - trajectory[0]
    redemption = round(max(0.0, min(1.0, (delta + 1) / 2)), 4)
    contamination = round(max(0.0, min(1.0, (-delta + 1) / 2)), 4)

    return ArcResponse(
        redemption=redemption,
        contamination=contamination,
        trajectory=trajectory,
    )


# ── /diverge ──────────────────────────────────────────────────────────────────

class DivergeRequest(BaseModel):
    dimension: str            # "narrative_identity" | "self_reflection" | "psychological_richness"
    self_report_score: float  # 0–1, normalised from the sub-scale raw score
    narrative_text: str
    sub_scores: Optional[dict[str, float]] = None


class DivergeResponse(BaseModel):
    divergence: bool
    flags: list[str]
    lexicon_hits: dict[str, int]
    note: str  # descriptive tension note — never evaluative


@app.post("/diverge", dependencies=[Depends(_verify)])
def diverge(req: DivergeRequest) -> DivergeResponse:
    lexicon = _LEXICONS.get(req.dimension)
    if not lexicon:
        raise HTTPException(status_code=422, detail=f"Unknown dimension: {req.dimension}")

    text_lower = req.narrative_text.lower()
    hits: dict[str, int] = {
        cat: sum(1 for w in words if w in text_lower)
        for cat, words in lexicon.items()
    }
    total = sum(hits.values())

    # Normalise: 4 hits per category ≈ saturated signal
    text_signal = min(1.0, total / (max(len(lexicon), 1) * 4))
    delta = abs(req.self_report_score - text_signal)
    divergence = delta > 0.35

    flags: list[str] = []

    # Rumination check (self_reflection dimension only)
    if req.dimension == "self_reflection":
        r = hits.get("rumination", 0)
        f = hits.get("reflection", 0) + hits.get("insight", 0)
        if r > 0 and r > f:
            flags.append("rumination_over_reflection")

    if divergence:
        flags.append("self_report_text_diverge")

    notes: list[str] = []
    if "self_report_text_diverge" in flags:
        notes.append(
            "Your answers and your own words point in slightly different directions here — "
            "worth noticing, not a verdict."
        )
    if "rumination_over_reflection" in flags:
        notes.append(
            "The way you write about this has a looping, circling quality. "
            "That's worth sitting with."
        )

    return DivergeResponse(
        divergence=divergence,
        flags=flags,
        lexicon_hits=hits,
        note=" ".join(notes).strip(),
    )
