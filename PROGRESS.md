# EstatePilot progress

## Phase 13 synthetic qualification and retrieval

Latest tested implementation 7b19272 on local main. Use git log -1 --oneline for the documentation checkpoint. No push. Supersedes earlier service and process notes. Only Ollama, PostgreSQL and Redis were started persistently for this phase. Follow HANDOFF.md to run the application. WhatsApp stayed simulated and automation disabled.

Changes span experiments/PHASE13.md and accompanying fixtures, scripts and JSON results, API language, intent, inference, qualification, agent and retrieval modules, API tests, web Qualification.tsx, verify.py and environment documentation. No schema or dependency changes. The ignored local .env selects qwen2.5:1.5b for qualification and retains qwen2.5:0.5b for chat. Installation defaults remain opt-in. No fine-tuning this phase.

The 48 regression examples all matched explicit rules. On the 24 developer-visible paraphrases the extra intent pass improved the 1.5B result from 7 to 18 correct. The 0.5B refined run scored 11. No automated action should rely on the suggestions. Synthetic RAG checks cover source pages, project isolation, rejected claims and multilingual queries over English text.

With the virtual environment active, python verify.py --beat --restore passed migrations, 63 Python tests, disposable restore, two Node tests, Vite build and three browser tests. After limiting visit priority to rule evidence, 21 focused tests and Ruff passed, then python verify.py --backend passed 62 with one optional sustained Beat test skipped.

Next freeze fresh synthetic paraphrases and gold spans before changing rules. Focus on Marathi complaints, declines and callback versus visit confusion. Run both tags with the commands in experiments/PHASE13.md. Broader OCR and authorized document testing remain open. Keep real messages disabled.
# Phase 14 — multilingual local AI
4ed6061 parent. Phase 14 dataset checks passed 2 tests. No Phase 13 exact overlaps. Next — measure local Qwen before changing application code.
0c9d86c parent. 8 passed covering mixed scans, manual review and evaluation. Baseline 36/56, Marathi 7/14, stops 0/8. Next improve refusal signals.
4c8b77b parent. 35 focused tests and build passed. Development intents 56/56, stops 8/8. Fresh 32 inquiries frozen with 3 split tests passed. Next evaluate without tuning.
9cb22b3 parent. Full simulator suite with Beat and restore passed 95 Python, 2 Node, Vite and 3 browser checks. Next record independent scores.
03cebc8 parent. Independent 28/32 intents and 4/8 stops. Subsequent rule regression 16/16 stops. Backend 103 passed with optional sustained Beat skipped. Next handoff.
