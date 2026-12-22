"""Deliverable archetype registry.

Each archetype defines its deliverable structure, rubric shape, and
LLM-resistance strategies. Prompts are archetype-driven so the pipeline
generalises across disciplines (engineering, humanities, commerce, law, ...).
Ship 5 tested archetypes + a generic fallback; add more by appending entries.
"""
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Archetype:
    key: str
    label: str
    disciplines: list[str]
    deliverables: str          # what students hand in
    rubric_shape: str          # how grading is structured
    llm_resistance: list[str] = field(default_factory=list)


ARCHETYPES: dict[str, Archetype] = {a.key: a for a in [
    Archetype(
        key="notebook_lab",
        label="Jupyter notebook lab",
        disciplines=["engineering", "data science", "sciences"],
        deliverables=(
            "A multi-cell Jupyter notebook with scaffolded task cells; later cells "
            "depend on earlier cell outputs so answers must actually be executed."
        ),
        rubric_shape="Per-cell/task marks + short written interpretation questions.",
        llm_resistance=[
            "Chain cells so outputs feed forward — pasted answers still require running and debugging",
            "Parameterize data/inputs by student ID (seeded), so each student's numbers differ",
            "Require interpretation of the student's own outputs, not generic explanations",
            "Include one 'explain why this cell fails and fix it' task",
        ],
    ),
    Archetype(
        key="coding_project",
        label="Coding project",
        disciplines=["engineering", "computer science"],
        deliverables=(
            "Working code repository with README, tests, and a short design note; "
            "incremental commits showing progression."
        ),
        rubric_shape="Functionality + code quality + design note + demo/viva marks.",
        llm_resistance=[
            "Require commit history showing iterative development (not one bulk commit)",
            "Design-decision journal: what was tried, what failed, why",
            "Live demo or viva where the student modifies their own code on request",
            "Spec includes one deliberately ambiguous requirement students must resolve and justify",
        ],
    ),
    Archetype(
        key="systems_setup",
        label="Systems / infrastructure setup",
        disciplines=["engineering", "devops", "networking"],
        deliverables=(
            "A reproducible environment (e.g. Docker, VMs, network config) plus a "
            "runbook and evidence of it working (terminal transcripts, screenshots)."
        ),
        rubric_shape="Working setup + runbook clarity + troubleshooting log + live verification.",
        llm_resistance=[
            "Verification requires the environment actually running — text answers can't fake it",
            "Include a troubleshooting log of at least N real issues encountered",
            "Parameterize ports/subnets/names by student ID",
            "Spot-check: instructor asks the student to change one config live",
        ],
    ),
    Archetype(
        key="case_study",
        label="Case study analysis",
        disciplines=["commerce", "management", "bba", "economics", "law"],
        deliverables=(
            "Written analysis of a specific case with application of course frameworks, "
            "recommendations, and cited evidence."
        ),
        rubric_shape="Framework application + evidence quality + recommendation feasibility + originality.",
        llm_resistance=[
            "Anchor to current/live data (this quarter's filings, this week's prices) that models don't have",
            "Assign company/case by student-ID parameterization so answers can't be shared",
            "Require connecting analysis to specific class discussions/lectures by date",
            "Short in-class defense of the recommendation",
        ],
    ),
    Archetype(
        key="essay",
        label="Essay / critical writing",
        disciplines=["humanities", "social sciences", "law", "languages"],
        deliverables=(
            "A structured argumentative essay with citations, plus draft history "
            "(outline → draft → final with tracked revisions)."
        ),
        rubric_shape="Thesis + argumentation + engagement with course readings + revision quality.",
        llm_resistance=[
            "Require draft + revision history as graded artifacts, not just the final text",
            "Mandate engagement with specific class readings/lectures (quote and page-cite)",
            "Personal reflection section tying the argument to class discussion",
            "Optional oral defense of the thesis",
        ],
    ),
    Archetype(
        key="generic",
        label="Generic assignment",
        disciplines=["any"],
        deliverables="Clearly enumerated deliverables appropriate to the subject.",
        rubric_shape="Per-deliverable marks with clear criteria.",
        llm_resistance=[
            "Prefer process artifacts (logs, drafts, journals) over single final outputs",
            "Tie tasks to course-specific material students must reference",
            "Include a verification component (demo, viva, or in-class element)",
        ],
    ),
]}


def registry_summary() -> str:
    """Compact registry description for the spec-stage prompt."""
    lines = []
    for a in ARCHETYPES.values():
        lines.append(f"- {a.key}: {a.label} (fits: {', '.join(a.disciplines)})")
    return "\n".join(lines)


def get(key: str) -> Archetype:
    return ARCHETYPES.get(key, ARCHETYPES["generic"])
