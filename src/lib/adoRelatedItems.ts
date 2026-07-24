type AdoFields = Record<string, unknown>;

export type AdoRelatedItem = {
  id: string;
  url: string | null;
  workItemType: string | null;
  title: string | null;
  state: string | null;
  assignedTo: string | null;
  parentId: string | null;
  relationType: string | null;
  depth: number;
  children: AdoRelatedItem[];
};

export type AdoRelatedItemsResponse = {
  parentId: string;
  parentUrl: string | null;
  items: AdoRelatedItem[];
  flatItems: AdoRelatedItem[];
  fetchedAt: string;
  powerAutomateRunId: string | null;
  rawWarning: string | null;
};

const RELATED_ITEM_KEYS = [
  "relatedItems",
  "linkedItems",
  "relatedWorkItems",
  "items",
  "workItems",
  "children",
  "flatItems",
  "relations",
  "workItemRelations",
] as const;

export function buildAdoRelatedItemsPayload({
  workRequest,
  sourceUrl,
}: {
  workRequest: {
    id: number;
    title: string | null;
    adoRequest: string | null;
    adoWorkRequestId: string | null;
    adoWorkRequestUrl: string | null;
  };
  sourceUrl: string;
}) {
  const adoWorkRequestId = workRequest.adoWorkRequestId ?? workRequest.adoRequest;

  return {
    operation: "get-related-items",
    requestId: workRequest.id,
    title: workRequest.title,
    adoWorkRequestId,
    adoWorkRequestUrl: workRequest.adoWorkRequestUrl,
    sourceUrl,
  };
}

export async function fetchAdoRelatedItemsFromFlow({
  flowUrl,
  workRequest,
  sourceUrl,
}: {
  flowUrl: string;
  workRequest: {
    id: number;
    title: string | null;
    adoRequest: string | null;
    adoWorkRequestId: string | null;
    adoWorkRequestUrl: string | null;
  };
  sourceUrl: string;
}) {
  const adoWorkRequestId = workRequest.adoWorkRequestId ?? workRequest.adoRequest;
  if (!adoWorkRequestId) {
    throw new Error("This request does not have an ADO Work Request ID yet.");
  }

  const flowResponse = await fetch(flowUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(buildAdoRelatedItemsPayload({ workRequest, sourceUrl })),
  });

  const responseText = await flowResponse.text();
  let responseJson: unknown = null;
  if (responseText.trim()) {
    try {
      responseJson = JSON.parse(responseText);
    } catch {
      responseJson = { rawResponse: responseText };
    }
  }

  if (!flowResponse.ok) {
    throw new Error(
      `Power Automate returned ${flowResponse.status}: ${responseText || flowResponse.statusText}`
    );
  }

  return parseAdoRelatedItemsResponse(
    responseJson,
    adoWorkRequestId,
    workRequest.adoWorkRequestUrl
  );
}

export function parseAdoRelatedItemsResponse(
  value: unknown,
  parentId: string,
  parentUrl: string | null
): AdoRelatedItemsResponse {
  const response = readRecord(value);
  const sourceItems = findRelatedItems(value, parentId);
  const normalized = sourceItems
    .map((item) => normalizeAdoRelatedItem(item, parentId, 1))
    .filter((item): item is AdoRelatedItem => item !== null && item.id !== parentId);
  const items = nestAdoItems(dedupeAdoItems(normalized), parentId);

  return {
    parentId,
    parentUrl:
      readString(response?.adoWorkRequestUrl) ??
      readString(response?.parentUrl) ??
      readString(response?.url) ??
      parentUrl,
    items,
    flatItems: flattenAdoItems(items),
    fetchedAt: new Date().toISOString(),
    powerAutomateRunId:
      readString(response?.powerAutomateRunId) ??
      readString(response?.runId) ??
      readString(response?.workflowRunId),
    rawWarning:
      readString(response?.warning) ??
      readString(response?.message) ??
      null,
  };
}

export function summarizeAdoRelatedItems(items: AdoRelatedItem[]) {
  return items.map((item) => ({
    id: item.id,
    url: item.url,
    workItemType: item.workItemType,
    title: item.title,
    state: item.state,
    parentId: item.parentId,
    relationType: item.relationType,
  }));
}

export function parseAdoRelatedItemsCache(value: string | null | undefined) {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as unknown;
    const response = readRecord(parsed);
    if (!response) return null;

    const parentId = readString(response.parentId);
    const items = Array.isArray(response.items) ? response.items : null;
    const flatItems = Array.isArray(response.flatItems) ? response.flatItems : null;
    const fetchedAt = readString(response.fetchedAt);

    if (!parentId || !items || !flatItems || !fetchedAt) return null;

    return parsed as AdoRelatedItemsResponse;
  } catch {
    return null;
  }
}

function findRelatedItems(value: unknown, parentId: string): unknown[] {
  if (Array.isArray(value)) return value;

  const response = readRecord(value);
  if (!response) return [];

  for (const key of RELATED_ITEM_KEYS) {
    const candidate = response[key];
    if (Array.isArray(candidate)) {
      return isRelationArrayKey(key) ? filterWorkItemRelations(candidate, parentId) : candidate;
    }
  }

  const valueRecord = readRecord(response.value);
  if (valueRecord) {
    for (const key of RELATED_ITEM_KEYS) {
      const candidate = valueRecord[key];
      if (Array.isArray(candidate)) {
        return isRelationArrayKey(key) ? filterWorkItemRelations(candidate, parentId) : candidate;
      }
    }
  }

  return [];
}

function normalizeAdoRelatedItem(
  value: unknown,
  fallbackParentId: string | null,
  depth: number
): AdoRelatedItem | null {
  const item = readRecord(value);
  if (!item) return null;

  const linkedWorkItem = getLinkedWorkItem(item, fallbackParentId);
  const itemFields = readRecord(item.fields) ?? {};
  const linkedFields = readRecord(linkedWorkItem?.fields) ?? {};
  const fields = { ...itemFields, ...linkedFields };
  const id =
    readId(linkedWorkItem?.id) ??
    readId(linkedWorkItem?.workItemId) ??
    readId(linkedWorkItem?.adoWorkItemId) ??
    readId(item.id) ??
    readId(item.workItemId) ??
    readId(item.adoWorkItemId) ??
    readIdFromUrl(linkedWorkItem?.url) ??
    readIdFromUrl(item.url);
  if (!id) return null;

  const assignedToValue =
    linkedWorkItem?.assignedTo ??
    item.assignedTo ??
    fields["System.AssignedTo"] ??
    fields["AssignedTo"];
  const parentId =
    getRelationParentId(item, id, fallbackParentId) ??
    readId(linkedWorkItem?.parentId) ??
    readId(linkedWorkItem?.parentWorkItemId) ??
    readId(item.parentId) ??
    readId(item.parentWorkItemId) ??
    readId(fields["System.Parent"]) ??
    findParentIdFromRelations(item.relations) ??
    fallbackParentId;

  const rawChildren = Array.isArray(linkedWorkItem?.children)
    ? linkedWorkItem.children
    : Array.isArray(item.children)
      ? item.children
      : [];
  const children = rawChildren
    .map((child) => normalizeAdoRelatedItem(child, id, depth + 1))
    .filter((child): child is AdoRelatedItem => child !== null);

  return {
    id,
    url:
      readString(linkedWorkItem?.webUrl) ??
      readString(linkedWorkItem?.adoUrl) ??
      readString(linkedWorkItem?.url) ??
      readString(item.webUrl) ??
      readString(item.adoUrl) ??
      readString(item.url),
    workItemType:
      readString(linkedWorkItem?.workItemType) ??
      readString(linkedWorkItem?.type) ??
      readString(item.workItemType) ??
      readString(item.type) ??
      readString(fields["System.WorkItemType"]),
    title:
      readString(linkedWorkItem?.title) ??
      readString(linkedWorkItem?.name) ??
      readString(item.title) ??
      readString(item.name) ??
      readString(fields["System.Title"]),
    state:
      readString(linkedWorkItem?.state) ??
      readString(linkedWorkItem?.adoState) ??
      readString(item.state) ??
      readString(item.adoState) ??
      readString(fields["System.State"]),
    assignedTo: readIdentityName(assignedToValue),
    parentId,
    relationType:
      readString(item.relationType) ??
      readString(item.rel) ??
      readString(readRecord(item.attributes)?.name),
    depth,
    children,
  };
}

function nestAdoItems(items: AdoRelatedItem[], parentId: string) {
  if (items.some((item) => item.children.length > 0)) {
    return items.map((item) => ({
      ...item,
      children: item.children.map((child) => ({ ...child })),
    }));
  }

  const itemMap = new Map(items.map((item) => [item.id, { ...item, children: [] as AdoRelatedItem[] }]));
  const roots: AdoRelatedItem[] = [];

  for (const item of itemMap.values()) {
    const parent = item.parentId ? itemMap.get(item.parentId) : null;
    if (parent && item.parentId !== item.id) {
      parent.children.push(item);
    } else if (!item.parentId || item.parentId === parentId || !itemMap.has(item.parentId)) {
      roots.push(item);
    }
  }

  return assignDepth(roots, 1);
}

function assignDepth(items: AdoRelatedItem[], depth: number): AdoRelatedItem[] {
  return items.map((item) => ({
    ...item,
    depth,
    children: assignDepth(item.children, depth + 1),
  }));
}

function flattenAdoItems(items: AdoRelatedItem[]): AdoRelatedItem[] {
  return items.flatMap((item) => [item, ...flattenAdoItems(item.children)]);
}

function dedupeAdoItems(items: AdoRelatedItem[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function isRelationArrayKey(key: string) {
  return key === "relations" || key === "workItemRelations";
}

function filterWorkItemRelations(items: unknown[], parentId: string) {
  return items.filter((item) => {
    const relation = readRecord(item);
    if (!relation) return false;
    const linkedWorkItem = getLinkedWorkItem(relation, parentId);
    const linkedId =
      readId(linkedWorkItem?.id) ??
      readId(linkedWorkItem?.workItemId) ??
      readIdFromUrl(linkedWorkItem?.url) ??
      readIdFromUrl(relation.url);
    if (!linkedId || linkedId === parentId) return false;

    const rel = readString(relation.rel)?.toLowerCase();
    if (!rel) return Boolean(linkedWorkItem);
    if (!rel.startsWith("system.linktypes.")) return false;
    return (
      !rel.includes("hyperlink") &&
      !rel.includes("attachedfile") &&
      !rel.includes("artifactlink")
    );
  });
}

function findParentIdFromRelations(value: unknown) {
  if (!Array.isArray(value)) return null;

  const parentRelation = value
    .map(readRecord)
    .find((relation) => {
      const rel = readString(relation?.rel)?.toLowerCase() ?? "";
      return rel.includes("parent") || rel.endsWith("reverse");
    });

  return readIdFromUrl(parentRelation?.url);
}

function getLinkedWorkItem(item: AdoFields, parentId: string | null) {
  const target = readRecord(item.target);
  const source = readRecord(item.source);
  const targetId =
    readId(target?.id) ?? readId(target?.workItemId) ?? readIdFromUrl(target?.url);
  const sourceId =
    readId(source?.id) ?? readId(source?.workItemId) ?? readIdFromUrl(source?.url);

  if (target && targetId && targetId !== parentId) return target;
  if (source && sourceId && sourceId !== parentId) return source;
  if (target) return target;
  if (source) return source;
  return null;
}

function getRelationParentId(
  item: AdoFields,
  linkedId: string,
  fallbackParentId: string | null
) {
  const target = readRecord(item.target);
  const source = readRecord(item.source);
  const targetId =
    readId(target?.id) ?? readId(target?.workItemId) ?? readIdFromUrl(target?.url);
  const sourceId =
    readId(source?.id) ?? readId(source?.workItemId) ?? readIdFromUrl(source?.url);

  if (sourceId && sourceId !== linkedId) return sourceId;
  if (targetId && targetId !== linkedId) return targetId;
  return fallbackParentId;
}

function readIdentityName(value: unknown) {
  const record = readRecord(value);
  return (
    readString(record?.displayName) ??
    readString(record?.uniqueName) ??
    readString(record?.mailAddress) ??
    readString(value)
  );
}

function readId(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return readString(value);
}

function readIdFromUrl(value: unknown) {
  const url = readString(value);
  if (!url) return null;

  const path = url.split(/[?#]/)[0] ?? url;
  const editMatch = path.match(/\/_workitems\/edit\/(\d+)\/?$/i);
  if (editMatch?.[1]) return editMatch[1];
  const apiMatch = path.match(/\/workitems\/(\d+)\/?$/i);
  if (apiMatch?.[1]) return apiMatch[1];
  const trailingMatch = path.match(/\/(\d+)\/?$/);
  return trailingMatch?.[1] ?? null;
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function readRecord(value: unknown): AdoFields | null {
  return value && typeof value === "object" ? (value as AdoFields) : null;
}
