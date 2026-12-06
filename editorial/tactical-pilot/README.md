# Tactical Editorial Pilot — standard 2.1

Manual preview only, scoped to `تحليل-تكتيكي`. It does not invoke a publisher, create drafts in Blogger, use credentials, or change cron, reports or «أسرار التكتيك». Its green GitHub job means the checker ran, not that an article is accepted.

- **T01 — Algeria–Austria:** hold. The previously published article already treats the same movement and match. Leave the existing URL and label alone.
- **T02 — PSG–Inter, r3:** archived calibration sample only; accepted as a style example, not as a new article or a reviewed video. Do not publish it.
- **T03–T10:** open for newly finished fixtures; no reviewed matches in these slots yet.

## Same-day matches only

For a new nomination, the fixture must be `FINISHED` and **finished on the nomination calendar day in Africa/Algiers**. Log `fixture.finishedAt` and `nominatedAt` as ISO timestamps with an explicit offset or `Z`, and verify the actual status and times against the match source. A scheduled kick-off, an article timestamp, or discovery of a newly posted analysis of an old match does not qualify. The cutoff is midnight Algeria time, not a rolling window. Use the actual finish day even if kick-off was on the previous day. For a complete attestations record, review and approval dates must also match the finish day; later inspection is for evaluation only. Nomination time is retained and is not reset just to pass the rule. If no fresh fixture has sufficient evidence, leave the slot open; never substitute an archived game. The gate validates dates and structure, not authenticity of the entries. Historical examples (`purpose: calibration`) cannot become accepted pilot candidates by adding signatures. This rule is preview-only and does not touch publishers or crons.

`node --test editorial/tactical-pilot/gate.test.mjs` runs offline. `node editorial/tactical-pilot/gate.mjs` prints each slot and blockers. The manual workflow also produces a run summary. `HOLD_DUPLICATE`, `NEEDS_WORK`, `PENDING_HUMAN`, `CALIBRATION_ONLY`, and `EMPTY` never authorize publication. `RECORDED_FOR_EDITORIAL_REVIEW` means there is a complete attestation record, not that the script can identify a signer or verify a football action.

## Record a review

1. Assign the writer, a different reviewer, and an approver using the editorial register. Keep unpublished sensitive material and private video links out of the repository. The public URLs in the sample are evidence pointers only.
2. The reviewer examines the evidence, opponent response, counterexample, rights, angle novelty and claim scope. Update the draft and `revision` first. The gate checks document structure, not the truth of entries or independent sources. In the pilot, a claim of dominance below 65% is deliberately routed for narrower wording rather than cleared as dominant; this is a conservative editorial gate, not a statistical test.
3. Run the checker; enter the printed fingerprint in `review.fingerprint`. Record `review.by`, `review.on` as YYYY-MM-DD, checks `facts`, `rights`, `opponent`, `titleWithinEvidence`, `novelty`, `classification`, all explicitly boolean, and `review.claims` mapping each claim ID to `verified` only after review. The approver records `by`, `on`, `decision: "approve"`, the same article `fingerprint`, and the calculated `reviewFingerprint`. Supply this last value using `reviewFingerprint(entry.review)` from `gate.mjs`. Both attestations are unauthenticated metadata; approval is made by the real staff in the separate register.
4. Changing any non-attestation field expires the old fingerprint. Changing the review expires the approval. Archive prior submissions and corrections in the editorial register or version history. Use no repository token for Blogger and do not attach this job to the publisher before completing and approving the ten-case pilot.
