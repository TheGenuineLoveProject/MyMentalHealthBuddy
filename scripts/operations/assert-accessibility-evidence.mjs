import assert from "node:assert/strict";
export function assertAccessibilityEvidence(results) {
  for (const r of results) {
    const label = r.route || r.width || "denied storage";
    assert.equal(r.errors.length, 0, `${label}: page errors`);
    if (r.checks) {
      assert.equal(r.toolbar, true);
      for (const [name, value] of Object.entries(r.checks))
        assert.equal(value, /overflow/i.test(name) ? false : true, `${label}: ${name}`);
    }
    for (const helper of r.helpers || []) {
      assert.ok(helper.width >= 44 && helper.height >= 44);
      assert.ok(helper.unobscured && helper.insideViewport, `${label}: obscured helper`);
    }
    if (r.contrast) assert.equal(r.contrast.failures.length, 0);
    if (r.keyboard) assert.ok(r.keyboard.every(k => k.visible));
    if (r.layout) {
      assert.equal(r.layout.overflow, false);
      assert.equal(r.layout.unnamed.length, 0);
      assert.equal(r.cssZoom200Overflow, false);
    }
    if (r.inputHelpers) assert.ok(r.inputHelpers.every(h => !h.visible));
    if (r.storageDenied) assert.ok(r.bodyPresent && r.consentVisible);
  }
}
