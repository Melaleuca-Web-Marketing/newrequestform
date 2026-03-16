"use client";

import { useParams } from "next/navigation";
import { useState, useEffect } from "react";
import { OpenStockDTO } from "@/components/openStock/OpenStockTypes";
import { Card } from "@/components/ui/card";
import { toTitleCase, formatPrice } from "@/lib/textUtils";
import { formatDate } from "@/lib/dateUtils";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function OpenStockInfo() {
  const { id } = useParams<{ id: string }>();

  const [skuData, setSKUData] = useState<OpenStockDTO | null>();

  useEffect(() => {
    if (!id) return;

    const fetchData = async () => {
      try {
        const skuInfo = await fetch(`/api/requests/openStock/${id}`);
        const skuJSON: OpenStockDTO = await skuInfo.json();
        setSKUData(skuJSON);
      } catch (err) {
        console.log(err);
      }
    };

    fetchData();
  }, [id]);

  return (
    <main className="px-4">
      <div className="flex justify-between">
        <div>
          <h1 className="text-3xl font-bold pb-2">
            SKU Details:&nbsp;
            {skuData?.sku || ""}
          </h1>
          <Link
            href={`/workRequest/${skuData?.workRequestItem?.workRequest.id}`}
          >
            <Button>
              <ArrowLeft />
              Return to Work Request
            </Button>
          </Link>
        </div>

        <Card className="gap-2 p-4 mb-4 flex flex-row">
          <div className="flex flex-col gap-2">
            <p className="font-bold">History</p>
            <Button>View change history</Button>
            <Button asChild>
              <Link href={`/workItems/openStock/new?updateId=${id}`}>
                Propose new version
              </Link>
            </Button>
          </div>
          <div className="flex flex-col gap-2">
            <p className="font-bold">Translations</p>
            <Button>Upload strings to Smartling</Button>
            <Button>Retrieve Smartlng translations</Button>
          </div>
        </Card>
      </div>

      <Card className="gap-0 p-6">
        <h2 className="text-2xl font-bold border-b-2 pb-2 mb-6 text-gray-800 dark:text-gray-100">
          Core Information
        </h2>
        <table className="w-full text-base">
          {/* Only render information to the table if there is SKU data to be shown*/}
          {skuData && (
            <tbody className="divide-y">
              <tr className="group hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                <td className="w-1/4 py-4 px-4 font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800/60 rounded-tl-lg">
                  {skuData.content[0].culture} Product Name
                </td>
                <td className="py-4 px-6 text-gray-800 dark:text-gray-100 rounded-tr-lg">
                  {skuData.content[0].productName}
                </td>
              </tr>
              <tr className="group hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                <td className="w-1/4 py-4 px-4 font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800/60">
                  SKU #
                </td>
                <td className="py-4 px-6 text-gray-800 dark:text-gray-100">
                  {skuData?.sku}
                </td>
              </tr>
              <tr className="group hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                <td className="w-1/4 py-4 px-4 font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800/60 rounded-bl-lg">
                  Version
                </td>
                <td className="py-4 px-6 text-gray-800 dark:text-gray-100 rounded-br-lg">
                  {skuData.OpenStockSKUHistory?.length + 1 || "1"}
                </td>
              </tr>
            </tbody>
          )}
        </table>

        <h2 className="text-2xl font-bold border-b-2 pb-2 my-6 text-gray-800 dark:text-gray-100">
          Marketing Information
        </h2>
        <table className="w-full text-base">
          {/* Only render information to the table if there is SKU data to be shown*/}
          {skuData && (
            <tbody className="divide-y">
              <tr className="group hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                <td className="w-1/4 py-4 px-4 font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800/60 rounded-tl-lg">
                  Stamp
                </td>
                <td className="py-4 px-6 text-gray-800 dark:text-gray-100 rounded-tr-lg">
                  {toTitleCase(skuData.stamp ?? "None")}
                </td>
              </tr>
              <tr className="group hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                <td className="w-1/4 py-4 px-4 font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800/60">
                  Off-Sale Message
                </td>
                <td className="py-4 px-6 text-gray-800 dark:text-gray-100">
                  {toTitleCase(skuData.offSaleMessage ?? "None")}
                </td>
              </tr>
              <tr className="group hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                <td className="w-1/4 py-4 px-4 font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800/60 rounded-bl-lg">
                  PDP Request #
                </td>
                <td className="py-4 px-6 text-gray-800 dark:text-gray-100 rounded-br-lg">
                  {skuData.pdpWorkRequest}
                </td>
              </tr>
            </tbody>
          )}
        </table>
        <h2 className="text-2xl font-bold border-b-2 pb-2 mt-6 text-gray-800 dark:text-gray-100">
          Individual Market Information
        </h2>

        <div className="flex gap-4 py-4">
          {skuData?.content.map((culture) => (
            <Card className="py-0 w-full rounded-lg" key={culture.culture}>
              <table className="w-full text-base" key={culture.culture}>
                <tbody className="divide-y">
                  <TableRow
                    rowTitle="Culture"
                    rowData={culture.culture}
                    className="rounded-tl-lg"
                  />
                  <TableRow
                    rowTitle="Product Name"
                    rowData={culture.productName}
                  />
                  <TableRow
                    rowTitle="Short Description"
                    rowData={culture.shortDescription ?? ""}
                  />
                  <TableRow
                    rowTitle="Long Description"
                    rowData={culture.longDescription ?? ""}
                  />
                  <TableRow
                    rowTitle="Savings Amount"
                    rowData={formatPrice(Number(culture.savingsAmount))}
                  />
                  <TableRow
                    rowTitle="On Sale Date"
                    rowData={
                      culture.onSaleDate
                        ? formatDate(culture.onSaleDate)
                        : "N/A"
                    }
                  />
                  <TableRow
                    rowTitle="Off Sale Date"
                    rowData={
                      culture.offSaleDate
                        ? formatDate(culture.offSaleDate)
                        : "N/A"
                    }
                  />
                  <TableRow
                    rowTitle="Unit of Measure Value"
                    rowData={culture.unitOfMeasureValue ?? ""}
                  />
                  <TableRow
                    rowTitle="Unit of Measure Title"
                    rowData={culture.unitOfMeasureTitle ?? ""}
                    className="rounded-bl-lg"
                  />
                </tbody>
              </table>
            </Card>
          ))}
        </div>

        <p className="mt-2">
          Created: {formatDate(skuData?.createdAt ?? "Date unavailable")}
        </p>
      </Card>
    </main>
  );
}

type TableRowProps = {
  rowTitle: string;
  rowData: string;
  className?: string;
};

function TableRow({ rowTitle, rowData, className }: TableRowProps) {
  return (
    <tr className="group hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
      <td
        className={`w-1/4 py-4 px-4 font-medium text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-800/60 ${className}`}
      >
        {rowTitle}
      </td>
      <td className="py-4 px-6 text-gray-800 dark:text-gray-100">{rowData}</td>
    </tr>
  );
}
