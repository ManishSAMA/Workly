# ADR-021: Mock OTP sender in the MVP behind the OtpSender adapter

**Status:** Accepted · **Source:** SAD v0.2 §28

**Status:** Proposed (pending A-05)  
**Context:** The report lists OTP as mocked in the MVP; SMS in India requires DLT template registration and cost.  
**Decision:** Real challenge logic (hashing, expiry, attempts, rate limits) with a mock delivery channel; production start-up refuses the mock.  
**Consequences:** Demo needs no SMS account; phone verification badges in the demo are honest only if labelled as demo.  
**Alternatives:** Real SMS provider now; email OTP (does not fit the user base).
