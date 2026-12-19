# Pricing — Codle

Codle is a development build. No paid plan is for sale. Billing is not connected.

## Free

- Price: $0
- For: one developer
- Includes:
  - Browser demo with real rule-backed findings and no sign-in (up to 60 checks per hour, 500 lines or 20,000 characters per check)
  - Findings on the open file in VS Code and Cursor, with hover and Quick Fix
  - Workspace scan with a set file limit
  - Fixes with a diff, backup, syntax check and rollback
  - Standalone desktop app for local file and folder scans
  - GitHub sign-in and repository scans in the hosted web dashboard, within scan limits
  - SQL migration parsing and table search
- Limits:
  - No billing or paid plan
  - The VS Code and Cursor extension needs the Codle desktop app running today
  - No team features
  - No live database catalog inspection
- Card required: no

## Pro (planned, not for sale)

- Price: $9 per month when it ships. Nothing is charged today.
- Status: not built.
- Planned:
  - More hosted repository scans and scan history
  - Pull-request annotations and scheduled rescans
  - Priority rules and stack packs
  - No credits and no per-scan meter

## Team (planned, not for sale)

- Price: not set. Nothing is charged today.
- Status: not built.
- Planned:
  - Shared rules and team review history
  - Team dashboard

## Notes

- The desktop app runs its own local engine on the user's computer. The VS Code and Cursor extension reads findings from that local engine today. The web dashboard uses the hosted backend for GitHub sign-in and repository scans.
- The browser demo sends the pasted snippet to Codle's server to run the rules. It is not saved to a database and is not used for AI training.
- AI explanations are optional. The rules work without an AI provider.
- There is no checkout, subscription, invoice or usage meter.
- The commercial strategy contains a pricing hypothesis, but it is not an offer. This file lists what is live and what is planned.
