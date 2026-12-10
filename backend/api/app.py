"""FastAPI application entry point."""
from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routes import router

app = FastAPI(
    title="S-POMC Digital Twin API",
    description=(
        "Conceptual research digital twin for the Solar-Powered Orbiting Micro-Collider. "
        "Reduced-order physics, energy/particle conservation checks, and transparent assumptions. "
        "Not an experimentally validated integrated system."
    ),
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


@app.get("/")
def root():
    return {
        "name": "S-POMC conceptual research digital twin",
        "api": "/api",
        "docs": "/docs",
        "revision": "Development Baseline 0.1",
        "notice": "Conceptual research simulation; no flight qualification or experimental validation is claimed.",
    }
