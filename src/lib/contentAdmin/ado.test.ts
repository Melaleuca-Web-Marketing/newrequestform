import { test } from "node:test";
import assert from "node:assert/strict";
import { adoWorkItemUrl, parseAdoStory } from "./ado";

test("a story is a work item number, typed or pasted as an Azure DevOps link", () => {
  const link = "https://dev.azure.com/MelaleucaPlatform/Melaleuca/_workitems/edit/371509";
  assert.deepEqual(["371509", " 371509 ", link, `${link}/`, "ADO-12", "", "37 1509"].map(parseAdoStory), ["371509", "371509", "371509", "371509", null, null, null]);
  assert.equal(adoWorkItemUrl("371509"), link);
  assert.equal(adoWorkItemUrl("see Teams"), "");
});
