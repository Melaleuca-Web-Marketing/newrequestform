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

export function parseAdoRelatedItemsResponse(
  value: unknown,
  parentId: string,
  parentUrl: string | null
): AdoRelatedItemsResponse {
  const response = readRecord(value);
  const sourceItems = findRelatedItems(value);
  const normalized = sourceItems
    .map((item) => normalizeAdoRelatedItem(item, parentId, 1))
    .filter((item): item is AdoRelatedItem => item !== null);
  const items = nestAdoItems(normalized, parentId);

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

function findRelatedItems(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;

  const response = readRecord(value);
  if (!response) return [];

  for (const key of ["relatedItems", "items", "workItems", "children", "flatItems", "relations"]) {
    const candidate = response[key];
    if (Array.isArray(candidate)) {
      return key === "relations" ? filterChildRelations(candidate) : candidate;
    }
  }

  const valueRecord = readRecord(response.value);
  if (valueRecord) {
    for (const key of ["relatedItems", "items", "workItems", "children", "flatItems", "relations"]) {
      const candidate = valueRecord[key];
      if (Array.isArray(candidate)) {
        return key === "relations" ? filterChildRelations(candidate) : candidate;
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

  const fields = readRecord(item.fields) ?? {};
  const id =
    readId(item.id) ??
    readId(item.workItemId) ??
    readId(item.adoWorkItemId) ??
    readIdFromUrl(item.url);
  if (!id) return null;

  const assignedToValue =
    item.assignedTo ??
    fields["System.AssignedTo"] ??
    fields["AssignedTo"];
  const parentId =
    readId(item.parentId) ??
    readId(item.parentWorkItemId) ??
    readId(fields["System.Parent"]) ??
    findParentIdFromRelations(item.relations) ??
    fallbackParentId;

  const rawChildren = Array.isArray(item.children) ? item.children : [];
  const children = rawChildren
    .map((child) => normalizeAdoRelatedItem(child, id, depth + 1))
    .filter((child): child is AdoRelatedItem => child !== null);

  return {
    id,
    url: readString(item.url) ?? readString(item.webUrl) ?? readString(item.adoUrl),
    workItemType:
      readString(item.workItemType) ??
      readString(item.type) ??
      readString(fields["System.WorkItemType"]),
    title:
      readString(item.title) ??
      readString(item.name) ??
      readString(fields["System.Title"]) ??
      readString(readRecord(item.attributes)?.name),
    state:
      readString(item.state) ??
      readString(item.adoState) ??
      readString(fields["System.State"]),
    assignedTo: readIdentityName(assignedToValue),
    parentId,
    relationType: readString(item.relationType) ?? readString(item.rel),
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

function filterChildRelations(items: unknown[]) {
  return items.filter((item) => {
    const rel = readString(readRecord(item)?.rel)?.toLowerCase() ?? "";
    return rel.includes("hierarchy-forward") || rel.includes("child");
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

  const url = readString(parentRelation?.url);
  if (!url) return null;

  const match = url.match(/\/(\d+)(?:\D*)$/);
  return match?.[1] ?? null;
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

  const match = url.match(/\/(\d+)(?:\D*)$/);
  return match?.[1] ?? null;
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function readRecord(value: unknown): AdoFields | null {
  return value && typeof value === "object" ? (value as AdoFields) : null;
}
