"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { WorkRequest } from "@prisma/client";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuContent,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Plus, Ticket, Box, Mail, Percent, ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { formatDate } from "@/lib/dateUtils";
import { OpenStockDTO } from "@/components/openStock/OpenStockTypes";
import { OpenStockTable } from "@/components/workRequests/OpenStockTable";
import { openStockColumns } from "@/components/workRequests/OpenStockColumns";
import { toTitleCase } from "@/lib/textUtils";
import SubmitDialog from "@/components/workRequests/SubmitDialog";

export default function WorkRequestPage() {
  const router = useRouter();

  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<WorkRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [skuData, setSKUData] = useState<OpenStockDTO[] | null>([]);

  const requestItems = [
    {
      title: "Open Stock SKU Request",
      icon: <Box />,
      destination: "/workItems/openStock/new?requestId=" + id,
    },
    {
      title: "Coupon Request",
      icon: <Ticket />,
      destination: "/workRequest/new/coupon",
    },
    {
      title: "Email Request",
      icon: <Mail />,
      destination: "/workRequest/new/email",
    },
    {
      title: "Upload Incremental Promo",
      icon: <Percent />,
      destination: "/workRequest/new/upload",
    },
  ];

  useEffect(() => {
    if (!id) return;

    const fetchData = async () => {
      try {
        const res = await fetch(`/api/workRequest/${id}`);
        if (!res.ok) throw new Error("Failed to fetch");
        const json = await res.json();
        setData(json);

        const skuInfo = await fetch(`/api/workRequest/${id}/openStock`);
        const skuJSON: OpenStockDTO[] = await skuInfo.json();
        setSKUData(skuJSON);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  if (loading) return <p className="text-center">Loading...</p>;
  if (error) return <p className="text-center">Error: {error}</p>;
  if (!data) return <p className="text-center">No work request found.</p>;

  return (
    <main className="px-4 max-w-350 mx-auto">
      <div className="mb-4 flex justify-between">
        <h1 className="text-3xl font-bold">Manage Request #{data.id}</h1>

        {data.status === "NEW" && (
          <div className="flex items-center gap-2">
            <SubmitDialog id={id} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button>
                  <Plus />
                  Add...
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {requestItems.map((item) => (
                  <DropdownMenuItem asChild key={item.title}>
                    <Button
                      variant={"ghost"}
                      className="w-full justify-start"
                      onClick={() => {
                        // Navigate to the destination
                        router.push(item.destination);
                      }}
                    >
                      {item.icon}
                      {item.title}
                    </Button>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
        {data.status === "SUBMITTED" && (
          <div className="flex items-center gap-2">
            <Button asChild>
              <a href={data.ado_url ?? ""} target="_blank">
                View ADO Request <ExternalLink />
              </a>
            </Button>
          </div>
        )}
      </div>

      <div className="max-w-350 mx-auto">
        <Card className="px-6">
          <h2 className="font-bold text-2xl">Request Details</h2>
          <div className="grid grid-cols-3 gap-4">
            <DataCard title="Requester" content={data.requesterName ?? ""} />
            <DataCard title="Email" content={data.requesterEmail ?? ""} />
            <DataCard
              title="Mandatory Date"
              content={formatDate(data.mandatoryDate?.toString() || "")}
            />
            <DataCard
              title="Created"
              content={formatDate(data.createdAt?.toString() || "")}
            />
            <DataCard title="Country" content={data.country ?? ""} />
            <DataCard
              title="Channel"
              content={toTitleCase(data.channel ?? "")}
            />
          </div>
        </Card>
        <Card className="gap-0 px-4 py-2 mt-4 py-4">
          <h2 className="font-bold text-2xl py-4">SKUs in this Request</h2>
          <OpenStockTable
            columns={openStockColumns}
            data={skuData ?? []}
            refetch={() => {
              if (!id) return;

              fetch(`/api/workRequest/${id}/openStock`)
                .then((res) => res.json())
                .then((newData: OpenStockDTO[]) => {
                  setSKUData(newData);
                });
            }}
          />
        </Card>
      </div>
    </main>
  );
}

type DataCardProps = {
  title: string;
  content: string;
};

function DataCard({ title, content }: DataCardProps) {
  return (
    <Card className="gap-0 px-4 py-2">
      <h2 className="font-bold">{title}</h2>
      <h3>{content}</h3>
    </Card>
  );
}
