# Load tests (k6)

Targets come from SAD §21.8. Run against a local stack or staging:

```bash
k6 run -e BASE_URL=https://workly.localhost load/search.js
```

| Script | What it measures |
|---|---|
| `search.js` | Worker search under load (p95 target in SAD §21.8) |
| `select_final_opening.js` | Many parallel selects on the last opening: exactly one must succeed |

Both scripts are skeletons until the matching and hiring endpoints exist.
