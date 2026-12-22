# EstatePilot progress

## Phase 14 synthetic evaluation and scanned retrieval

Latest tested implementation b683f3b on local main. Use git log -1 --oneline for the documentation checkpoint. No push. Keep WhatsApp simulated, automation disabled and data synthetic. Local Docker services were restarted. See HANDOFF.md under Resume locally for API and web commands. No new model weights, schema changes or dependencies.

Changes include experiments/phase14* and test_phase14.py, API language, qualification and retrieval modules, Qualification.tsx, PDF fixtures and language, CRM, retrieval and OCR tests, verify.py and documentation. See experiments/PHASE14.md for commands and interpretation. Explicit contact refusals and declined offers suppress priority points without updating consent.

Development Marathi improved from 7/14 to 14/14. Independent synthetic evaluation at 03cebc8 scored 28/32 overall and 7/8 Marathi but missed 4/8 contact refusals. Follow-up promotion rules pass the deterministic 88-case regression with 16/16 stops. Both sets are now seen. No new blind estimate. Human review remains essential.

python verify.py --beat --restore passed 95 Python tests, two Node tests, the Vite build, three browser tests, migration checks, sustained Beat and disposable restore. After the promotion change python verify.py --backend passed 103 with one optional Beat skip. Ruff passed on changed Python files. Mixed English scans retained page citations for four query languages after a failed replacement. No native Devanagari OCR claim.

Next freeze fresh multilingual cases for indirect refusals, false alarms, ambiguous dates and fabricated locations before tuning. Measure stop recall separately from intent, then benchmark native-script scan quality on synthetic fixtures with manually verified transcriptions. No real customer material or messaging authorized.
bdeca0c parent. 32 new inquiries across four languages. Five evaluation tests passed. Next baseline and scan fixtures.
378a613 parent. 55 focused tests passed. Phase 15 locations 8 to 12 of 12 and timelines 1 to 9 of 9. Next test scanned native pages.
9351ada parent. 13 OCR and inference tests passed including both exact synthetic native transcriptions. Next verify RAG.
194d577 parent. Six evaluation tests passed with 16 additional new examples. Next measure transfer without retuning.
fbf320d parent. 119 Python, 2 Node, Vite and 3 browser tests passed with local OCR, Beat and restore. Next record transfer scores.
