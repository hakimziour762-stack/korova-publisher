# Tactical Editorial Pilot — standard 2.1

Manual preview only, scoped to `تحليل-تكتيكي`. It does not invoke a publisher, create drafts in Blogger, use credentials, or change cron, reports or «أسرار التكتيك». Its green GitHub job means the checker ran, not that an article is accepted.

- **T01 — Algeria–Austria:** hold. The previously published article already treats the same movement and match. Leave the existing URL and label alone.
- **T02 — PSG–Inter:** candidate draft. Coaches’ Voice supports the claim; UEFA and The Guardian are context for it, not interchangeable evidence. A public audit found no identical headline in the latest twelve tactical posts on review, but the editorial angle and any unpublished queue need a human check.
- **T03–T10:** open, not accepted or counted as reviewed. Keep the original ten slots and retain rejected candidates once logged.

`node --test editorial/tactical-pilot/gate.test.mjs` runs offline. `node editorial/tactical-pilot/gate.mjs` prints each slot and blockers. The manual workflow also produces a run summary. `HOLD_DUPLICATE`, `NEEDS_WORK`, `PENDING_HUMAN`, and `EMPTY` never authorize publication. `RECORDED_FOR_EDITORIAL_REVIEW` means there is a complete attestation record, not that the script can identify a signer or verify a football action.

## Record a review

1. Assign the writer, a different reviewer, and an approver using the editorial register. Keep unpublished sensitive material and private video links out of the repository. The public URLs in the sample are evidence pointers only.
2. The reviewer examines the evidence, opponent response, counterexample, rights, angle novelty and claim scope. Update the draft and `revision` first. The gate checks document structure, not the truth of entries or independent sources. In the pilot, a claim of dominance below 65% is deliberately routed for narrower wording rather than cleared as dominant; this is a conservative editorial gate, not a statistical test.
3. Run the checker; enter the printed fingerprint in `review.fingerprint`. Record `review.by`, `review.on` as YYYY-MM-DD, checks `facts`, `rights`, `opponent`, `titleWithinEvidence`, `novelty`, `classification`, all explicitly boolean, and `review.claims` mapping each claim ID to `verified` only after review. The approver records `by`, `on`, `decision: "approve"`, the same article `fingerprint`, and the calculated `reviewFingerprint`. Supply this last value using `reviewFingerprint(entry.review)` from `gate.mjs`. Both attestations are unauthenticated metadata; approval is made by the real staff in the separate register.
4. Changing any non-attestation field expires the old fingerprint. Changing the review expires the approval. Archive prior submissions and corrections in the editorial register or version history. Use no repository token for Blogger and do not attach this job to the publisher before completing and approving the ten-case pilot.
