import { test } from "node:test";
import assert from "node:assert/strict";
import { openableOriginalLink } from "./originalLink";

test("a SharePoint link to an Office file opens in the browser instead of downloading", () => {
  const base = "https://melaleucait.sharepoint.com/teams/Site/Shared%20Documents/Content%20Admin%20Requests/2026-12/SKU/d8f04c44_Request.docx";
  assert.equal(openableOriginalLink(base), `${base}?web=1`);
  assert.equal(openableOriginalLink(base.replace(".docx", ".XLSX")), `${base.replace(".docx", ".XLSX")}?web=1`);
  assert.equal(openableOriginalLink(`${base}?web=0`), `${base}?web=0`, "a choice already in the link is kept");
  assert.equal(openableOriginalLink(`${base}?d=w123`), `${base}?d=w123&web=1`);
});

test("other links are left alone", () => {
  for (const link of ["https://melaleucait.sharepoint.com/teams/Site/Shared%20Documents/Forms/AllItems.aspx", "https://example.com/file.docx", "https://onedrive.live.com/x.pdf", "not a link"]) {
    assert.equal(openableOriginalLink(link), link);
  }
});
