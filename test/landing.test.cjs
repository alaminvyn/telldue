"use strict";
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const { runInNewContext } = require("node:vm");
const { review, reconcile } = require("../src/verification.cjs");
const historical = require("../public/historical.json");

const source = readFileSync(
  require.resolve("../public/reviewer-view.js"),
  "utf8",
);
const validResponse = { ok: true, json: async () => historical };

async function render(response = validResponse, reviewEvidence = review) {
  const app = {};
  await runInNewContext(source + "\nhome(0)", {
    document: { querySelector: () => app, addEventListener() {} },
    fetch: async () => response,
    reviewerOnly: true,
    reviewEvidence,
  });
  const card = app.innerHTML.match(/<a class="receipt"[\s\S]*?<\/a>/)?.[0];
  assert.ok(card);
  assert.doesNotMatch(card, /undefined|NaN/);
  return { card, page: app.innerHTML };
}

function assertCard(card, status, count, net, goal) {
  assert.ok(card.includes("<strong>" + status + "</strong>"));
  assert.ok(card.includes("Verified proofs<b>" + count + " / 6</b>"));
  assert.ok(card.includes("Net engagement<b>" + net + "</b>"));
  assert.ok(card.includes("Target<b>" + goal + "</b>"));
}

test("landing shows the genuine verified shortfall", async () => {
  const { card } = await render();
  assertCard(card, "Shortfall", 6, "0", "+1");
});

test("landing shows completed for a synthetic reconciled result", async () => {
  const result = review(historical);
  const rows = result.rows.map((row) =>
    row.phase === "closing" && row.index === 0
      ? { ...row, likeCount: row.likeCount + 1 }
      : row,
  );
  const { card } = await render(validResponse, () => ({
    ...result,
    ...reconcile(rows, result.goal, historical.manifest.maximumPhaseSpreadMs),
  }));
  assertCard(card, "Completed", 6, "1", "+1");
});

test("landing shows unresolved for five genuine proofs and preserves post links", async () => {
  const bundle = {
    ...historical,
    proofs: historical.proofs.filter((proof) => {
      const context = JSON.parse(proof.additionParams);
      return (
        context.phase !== "opening" ||
        context.post.uri !== historical.manifest.posts[0].uri
      );
    }),
  };
  const { card, page } = await render({ ok: true, json: async () => bundle });
  assertCard(card, "Unresolved", 5, "—", "—");
  assert.match(page, /class="feed" href="#exercise\/1"><b>02/);
  assert.doesNotMatch(page, /class="feed" href="#exercise\/0"/);
});

test("landing fails closed when the historical file is unavailable", async () => {
  const { card } = await render({ ...validResponse, ok: false });
  assertCard(card, "Unresolved", 0, "—", "—");
});

test("landing preserves navigation when historical JSON is malformed", async () => {
  const { card, page } = await render({
    ok: true,
    json: async () => JSON.parse("{"),
  });
  assertCard(card, "Unresolved", 0, "—", "—");
  assert.match(page, /href="#review"/);
});

test("landing rejects tampered signed evidence", async () => {
  const bundle = structuredClone(historical);
  bundle.proofs[0].data = JSON.stringify({
    ...JSON.parse(bundle.proofs[0].data),
    likeCount: 1,
  });
  const { card, page } = await render({ ok: true, json: async () => bundle });
  assertCard(card, "Unresolved", 0, "—", "—");
  assert.doesNotMatch(page, /class="feed"/);
});
