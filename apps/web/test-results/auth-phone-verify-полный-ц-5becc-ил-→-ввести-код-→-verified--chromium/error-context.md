# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> phone-verify полный цикл (WA mock получил → ввести код → verified)
- Location: e2e\auth.spec.ts:76:5

# Error details

```
Error: apiRequestContext.post: connect ECONNREFUSED ::1:4000
Call log:
  - → POST http://localhost:4000/v1/auth/register
    - user-agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.7727.15 Safari/537.36
    - accept: */*
    - accept-encoding: gzip,deflate,br
    - content-type: application/json
    - content-length: 112

```