# Rule: Testing Standards

1. Every significant gameplay rule must have an automated test in `tests/unit/` or `tests/simulation/`.
2. Integration tests in `tests/integration/` cover multi-system flows (e.g. cultivate → breakthrough → save → load).
3. `tests/save_compatibility/` must contain tests that load old save versions.
4. Run relevant tests after every significant change. Do not declare a task complete with failing tests.
5. Fix errors before reporting completion. Do not silently skip failed tests.
6. Verify behaviour in the running project (desktop at minimum; Android when reachable) before claiming success.
7. Record test results in `docs/TESTING.md` after each milestone.
8. Log every known issue in `docs/KNOWN_ISSUES.md` — do not hide problems.
