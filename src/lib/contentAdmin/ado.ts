/** Where Azure DevOps work items live for this team. */
export const ADO_WORK_ITEM_URL = "https://dev.azure.com/MelaleucaPlatform/Melaleuca/_workitems/edit/";

/** The work item number in what a person typed: the number itself, or an Azure DevOps work item link. Null when it is neither. */
export function parseAdoStory(input: string): string | null {
  const text = input.trim();
  if (/^\d+$/.test(text)) return text;
  const link = /\/_workitems\/edit\/(\d+)/i.exec(text);
  return link ? link[1] : null;
}

/** The link to open a story in Azure DevOps, or "" when the value is not a work item number (older rows hold free text). */
export const adoWorkItemUrl = (story: string): string => {
  const number = parseAdoStory(story);
  return number ? `${ADO_WORK_ITEM_URL}${number}` : "";
};
