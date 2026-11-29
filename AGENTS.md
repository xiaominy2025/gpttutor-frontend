## Engent Labs — Canonical Development and Deployment Standards

The authoritative engineering standard is the latest accepted [Engent Labs Development and Deployment Playbook](https://github.com/xiaominy2025/gpttutor-frontend/blob/main/docs/ENGENTLABS_DEVELOPMENT_DEPLOYMENT_PLAYBOOK.md) on the default branch of xiaominy2025/gpttutor-frontend.

Before significant design, development, architecture, integration or deployment work, retrieve and review the current canonical document. Follow its applicable Type A, B or C integration pattern. Do not pin this instruction to a historical version or duplicate the whole Playbook here. Respect any explicitly provisional guidance as provisional. If retrieval fails, report the limitation rather than silently substituting obsolete guidance.

The latest accepted Playbook supersedes conflicting historical Engent Labs guidance, including older instructions below. Preserve useful repository-specific instructions that remain compatible. Honor the owner's current task scope and mandatory execution-tool security approvals; do not introduce discretionary approval gates or request approval again for routine steps already authorized.

This applies to every Engent Labs workstream: Homepage/Platform, Decision Tree, Decision Process, Navigator, Forecasting, Scenario Analysis, Simulation and Optimization, including separate Git worktrees and repositories. Coach teams own product development, testing and Alpha deployment. Homepage/Platform owns shared integration and coordinated Production publication. Best Practices maintains standards only. Coordinate technical handoffs through the relevant GitHub issues and PRs.

Apply the 80/20 principle: reuse proven architecture, test what changed, diagnose before altering, preserve security and data integrity, and escalate only material deviations.

### Worktree and future-workstream inheritance

AGENTS.md applies within the checkout where it is present; Git worktrees do not dynamically inherit instruction files from another checkout. Keep this canonical-reference section in each active repository/worktree root, preserving its specific instructions. Before starting a new workstream or creating a worktree from an older branch, ensure its root AGENTS.md contains this section and review the live canonical Playbook. Carry this file through the repository's normal documentation workflow so future checkouts inherit it from their chosen revision. Do not modify frozen release artifacts solely to distribute instructions. Existing running chats should read the updated AGENTS.md explicitly before their next significant task.
