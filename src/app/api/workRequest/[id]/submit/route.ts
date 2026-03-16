import prisma from "../../../../../../lib/prisma";
import { tsMarkdown } from "ts-markdown";
import { formatDate } from "@/lib/dateUtils";
import { SubmissionStatus } from "@prisma/client";
import { toTitleCase } from "@/lib/textUtils";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: number }> },
) {
  try {
    // Submitted

    const organization = "MelaleucaPlatform";
    const project = "Melaleuca";

    const data = await params;

    const workItem = await prisma.workRequest.findUnique({
      where: {
        id: Number(data.id),
      },
      include: {
        workRequestItems: {
          include: {
            sku: {
              include: {
                content: true,
              },
            },
          },
        },
      },
    });

    const skuData = [];

    for (const item of workItem?.workRequestItems ?? []) {
      const add = { h3: `${item.sku?.content[0].productName}` };
      skuData.push(add);
      for (const content of item.sku?.content ?? []) {
        skuData.push({
          table: {
            columns: ["**Product Name", content.productName],
            rows: [
              ["**Culture**", content.culture],
              ["**Short Description**", content.shortDescription],
              ["**Long Description**", content.longDescription],
              ["**On Sale Date**", content.onSaleDate],
              ["**Off Sale Date**", content.offSaleDate],
              ["**Unit of Measure Title**", content.unitOfMeasureTitle],
              ["**Unit of Measure Value**", content.unitOfMeasureValue],
            ],
          },
        });
      }
    }

    const reqMarkdown = [
      {
        h1: workItem?.title,
      },
      {
        table: {
          columns: ["Field", "Value"],
          rows: [
            ["**Requester Name**", workItem?.requesterName],
            ["**Requester Email**", workItem?.requesterEmail],
            ["**Country**", workItem?.country],
            ["**Channel**", toTitleCase(workItem?.channel ?? "")],
            ["**Notes**", workItem?.notes],
            [
              "**Mandatory Date**",
              formatDate(workItem?.mandatoryDate?.toString() || ""),
            ],
            [
              "**Created At**",
              formatDate(workItem?.createdAt.toString() || ""),
            ],
          ],
        },
      },
      {
        h2: "**SKUs in this request**",
      },
      ...skuData,
    ];

    console.log(tsMarkdown(reqMarkdown));

    const pat = process.env.ADO_PAT;

    const url = `https://dev.azure.com/${organization}/${project}/_apis/wit/workitems/$Web%20Marketing%20Request?api-version=7.0`;

    const authHeader = "Basic " + Buffer.from(":" + pat).toString("base64");

    // Adjust these as needed
    const title = workItem?.title;
    // Add the markup here to the description
    const description = workItem?.notes;
    const areaPath = "Melaleuca\\Web Marketing"; // optional, if you want a specific area
    const iterationPath = "Melaleuca\\Web Marketing\\2026\\2026.02";
    const assignedTo = "trose@melaleuca.com";

    const body = [
      {
        op: "add",
        path: "/fields/System.Title",
        value: title,
      },
      {
        op: "add",
        path: "/fields/System.Description",
        value: tsMarkdown(reqMarkdown),
      },
      {
        op: "add",
        path: "/multilineFieldsFormat/System.Description",
        value: "Markdown",
      },
      {
        op: "add",
        path: "/fields/System.IterationPath",
        value: iterationPath,
      },
      {
        op: "add",
        path: "/fields/System.AreaPath",
        value: areaPath,
      },
      {
        op: "add",
        path: "/fields/Custom.Department",
        value: "Web Marketing",
      },
      {
        op: "add",
        path: "/fields/Microsoft.VSTS.Scheduling.StartDate",
        value: workItem?.mandatoryDate,
      },
      {
        op: "add",
        path: "/fields/Custom.Country",
        value: workItem?.country,
      },
      {
        op: "add",
        path: "/fields/Custom.Channel",
        value: toTitleCase(workItem?.channel ?? ""),
      },
      {
        op: "add",
        path: "/fields/System.AssignedTo",
        value: assignedTo,
      },
    ];

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json-patch+json",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error("Create failed:", res.status, text);
      return;
    }

    const json = await res.json();
    console.log("Created work item:", json.id);
    console.log(
      `URL: https://dev.azure.com/${organization}/${project}/_workitems/edit/${json.id}`,
    );

    const confirm = await prisma.workRequest.update({
      where: {
        id: Number(data.id),
      },
      data: {
        status: SubmissionStatus.SUBMITTED,
        ado_url: `https://dev.azure.com/${organization}/${project}/_workitems/edit/${json.id}`,
      },
    });

    return new Response(null, { status: 200 });
  } catch (error) {
    console.log("An error occurred while creating the work item: ");
    console.log(error);
    return new Response(null, { status: 500 });
  }
}

// Code to get all fields and addresses
// const fieldsURL = `https://dev.azure.com/${organization}/${project}/_apis/wit/workitemtypes/Web%20Marketing%20Request/fields?api-version=7.0`;
// const fields = await fetch(fieldsURL, {
//   headers: {
//     Authorization: authHeader,
//     "Content-Type": "application/json-patch+json",
//   },
// });

// const fieldsData = await fields.json();

// console.log(fieldsData);
