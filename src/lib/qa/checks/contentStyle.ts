import { QA_STEP } from "../context";
import type { QaCheck, QaContext, QaFinding } from "../types";

const PLACEHOLDER_PATTERNS: RegExp[] = [
  /click here to enter text/i,
  /lorem ipsum/i,
  /\bTBD\b/,
  /\bTODO\b/i,
  /\bxxx+\b/i,
  /\[insert[^\]]*\]/i,
];

const SHORT_DESC_MAX = 180;

interface TextField {
  key: string;
  label: string;
  text: string;
  stepIndex: number;
}

/** The user-facing text fields, with their step for "Go to step". */
function textFields(ctx: QaContext): TextField[] {
  const fields: TextField[] = [
    { key: "productName", label: "Product name", text: ctx.data.productName ?? "", stepIndex: QA_STEP.Product },
    { key: "shortDescriptionenUS", label: "Short description", text: ctx.data.shortDescriptionenUS ?? "", stepIndex: QA_STEP.Descriptions },
    { key: "longDescription", label: "Long description", text: ctx.plainLongDescription, stepIndex: QA_STEP.Descriptions },
  ];
  if (ctx.separateCAShortDescription && ctx.cultures.includes("enCA")) {
    fields.push({
      key: "shortDescriptionenCA",
      label: "Canada short description",
      text: ctx.data.shortDescriptionenCA ?? "",
      stepIndex: QA_STEP.Descriptions,
    });
  }
  return fields.filter((f) => f.text.trim());
}

/** Leftover placeholder/template text → error. */
export const placeholderText: QaCheck = {
  id: "content.placeholderText",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const field of textFields(ctx)) {
      const match = PLACEHOLDER_PATTERNS.find((re) => re.test(field.text));
      if (match) {
        findings.push({
          checkId: "content.placeholderText",
          severity: "error",
          message: `${field.label} still contains placeholder text.`,
          detail: `Matched: ${field.text.match(match)?.[0] ?? ""}`,
          stepIndex: field.stepIndex,
          field: field.key,
        });
      }
    }
    return findings;
  },
};

/** Field is entirely uppercase → warning. */
export const allCaps: QaCheck = {
  id: "content.allCaps",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const field of textFields(ctx)) {
      if (field.key === "longDescription") continue; // long copy: skip
      const hasLetters = /[A-Za-z]/.test(field.text);
      if (hasLetters && field.text === field.text.toUpperCase()) {
        findings.push({
          checkId: "content.allCaps",
          severity: "warning",
          message: `${field.label} is in all caps.`,
          stepIndex: field.stepIndex,
          field: field.key,
        });
      }
    }
    return findings;
  },
};

/** Short description longer than the recommended max → warning. */
export const shortDescTooLong: QaCheck = {
  id: "content.shortDescTooLong",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const field of textFields(ctx)) {
      if (!field.key.startsWith("shortDescription")) continue;
      if (field.text.trim().length > SHORT_DESC_MAX) {
        findings.push({
          checkId: "content.shortDescTooLong",
          severity: "warning",
          message: `${field.label} is long (${field.text.trim().length} characters).`,
          detail: `Aim for under ${SHORT_DESC_MAX}; longer copy belongs in the long description.`,
          stepIndex: field.stepIndex,
          field: field.key,
        });
      }
    }
    return findings;
  },
};

/** Double spaces or leading/trailing whitespace → info. */
export const doubleSpaces: QaCheck = {
  id: "content.doubleSpaces",
  run: (ctx) => {
    const findings: QaFinding[] = [];
    for (const field of textFields(ctx)) {
      if (/ {2,}/.test(field.text) || field.text !== field.text.trim()) {
        findings.push({
          checkId: "content.doubleSpaces",
          severity: "info",
          message: `${field.label} has extra spaces.`,
          detail: "Double spaces or leading/trailing whitespace.",
          stepIndex: field.stepIndex,
          field: field.key,
        });
      }
    }
    return findings;
  },
};
