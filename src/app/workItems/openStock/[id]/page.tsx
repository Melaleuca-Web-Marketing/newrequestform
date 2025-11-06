"use client";

import { useParams } from "next/navigation";
import { useState, useEffect } from "react";
import { OpenStockDTO } from "@/components/openStock/OpenStockTypes";
import { Card } from "@/components/ui/card";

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
      <h1 className="text-3xl font-bold pb-2">
        SKU Details:&nbsp;
        {skuData?.sku || ""}
      </h1>
      <Card className="gap-0 p-4">
        <h2 className="text-2xl font-bold">Core Information</h2>
        <table className="text-xl">
          <tr>
            <td className="w-1/">SKU #:</td>
            <td>{skuData?.content[0].productName || ""}</td>
          </tr>
        </table>
      </Card>
    </main>
  );
}
