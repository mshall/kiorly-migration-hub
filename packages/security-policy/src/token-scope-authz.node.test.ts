import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  authorizeRequest,
  isKnownMhScope,
  mintFixtureAuthToken,
  type MhAuthzPrincipal,
} from "./token-scope-authz.core";

const reader: MhAuthzPrincipal = {
  subject: "u-reader",
  tenantRef: "tenant-syn-a",
  scopes: ["mh.jobs.read"],
  isPlatformSuperAdmin: false,
};

const writer: MhAuthzPrincipal = {
  subject: "u-writer",
  tenantRef: "tenant-syn-a",
  scopes: ["mh.jobs.read", "mh.jobs.write", "mh.jobs.transition"],
  isPlatformSuperAdmin: false,
};

describe("MH shared authz stub (token/scope)", () => {
  it("fails closed when Authorization header is missing", () => {
    const r = authorizeRequest({ authorizationHeader: null, requiredScopes: ["mh.jobs.read"] });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "MISSING_TOKEN");
  });

  it("fails closed on foreign / Clinic-style opaque tokens", () => {
    const r = authorizeRequest({
      authorizationHeader: "Bearer clinic-jwt-not-hub",
      requiredScopes: ["mh.jobs.read"],
    });
    assert.equal(r.ok, false);
    if (!r.ok) assert.equal(r.code, "FAIL_CLOSED");
  });

  it("grants when fixture token carries required scopes", () => {
    const r = authorizeRequest({
      authorizationHeader: mintFixtureAuthToken(writer),
      requiredScopes: ["mh.jobs.write"],
    });
    assert.equal(r.ok, true);
    if (r.ok) {
      assert.equal(r.principal.subject, "u-writer");
      assert.equal(r.principal.tenantRef, "tenant-syn-a");
    }
  });

  it("denies when required scope is absent (fail closed)", () => {
    const r = authorizeRequest({
      authorizationHeader: mintFixtureAuthToken(reader),
      requiredScopes: ["mh.jobs.write"],
    });
    assert.equal(r.ok, false);
    if (!r.ok) {
      assert.equal(r.code, "SCOPE_DENIED");
      assert.match(r.detail, /mh\.jobs\.write/);
    }
  });

  it("platform super-admin bypasses scope list without Clinic ownership", () => {
    const r = authorizeRequest({
      authorizationHeader: mintFixtureAuthToken({
        subject: "platform-1",
        tenantRef: null,
        scopes: [],
        isPlatformSuperAdmin: true,
      }),
      requiredScopes: ["mh.cutover.rehearse", "mh.rollback.rehearse"],
    });
    assert.equal(r.ok, true);
  });

  it("rejects Basic scheme and malformed mh payloads", () => {
    assert.equal(
      authorizeRequest({ authorizationHeader: "Basic abc", requiredScopes: ["mh.jobs.read"] }).ok,
      false,
    );
    assert.equal(
      authorizeRequest({
        authorizationHeader: "Bearer mh.%%%",
        requiredScopes: ["mh.jobs.read"],
      }).ok,
      false,
    );
  });

  it("knows catalogue scopes and does not invent Clinic roles", () => {
    assert.equal(isKnownMhScope("mh.jobs.read"), true);
    assert.equal(isKnownMhScope("clinic.group_admin"), false);
  });
});
