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
import { Plus, Ticket, Box, Mail, Percent, ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatDate } from "@/lib/dateUtils";
import { OpenStockDTO } from "@/components/openStock/OpenStockTypes";
import { OpenStockTable } from "@/components/workRequests/OpenStockTable";
import { openStockColumns } from "@/components/workRequests/OpenStockColumns";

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

  if (loading) return <p className="text-center mt-12">Loading...</p>;
  if (error) return <p className="text-center mt-12 text-destructive">Error: {error}</p>;
  if (!data) return <p className="text-center mt-12">No work request found.</p>;

  return (
    <main className="px-4 max-w-5xl mx-auto pb-8">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              Dashboard
            </Link>
          </Button>
          <div>
            <h1 className="text-3xl font-bold">
              {data.title ?? `Request #${data.id}`}
            </h1>
            <p className="text-muted-foreground text-sm">Request #{data.id}</p>
          </div>
        </div>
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

      <div className="flex flex-col gap-4">
        <Card className="px-6">
          <h2 className="font-bold text-xl mb-2">Request Details</h2>
          <div className="grid grid-cols-3 gap-4">
            <DataCard title="Requester" content={data.requesterName ?? "—"} />
            <DataCard title="Email" content={data.requesterEmail ?? "—"} />
            <DataCard
              title="Due Date"
              content={formatDate(data.dueDate?.toString() || "") || "—"}
            />
            <DataCard
              title="Created"
              content={formatDate(data.createdAt?.toString() || "")}
            />
            <DataCard
              title="ADO Work Request #"
              content={data.adoRequest ?? "—"}
            />
            <DataCard title="User Story #" content={data.userStory ?? "—"} />
          </div>
          {data.notes && (
            <div className="mt-4 pt-4 border-t">
              <p className="font-bold text-sm mb-1">Notes</p>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                {data.notes}
              </p>
            </div>
          )}
        </Card>

        <Card className="px-4 py-4">
          <h2 className="font-bold text-xl mb-4">SKUs in this Request</h2>
          <OpenStockTable
            columns={openStockColumns}
            data={skuData ?? []}
            refetch={() => {
              if (!id) return;
              fetch(`/api/workRequest/${id}/openStock`)
                .then((res) => res.json())
                .then((newData: OpenStockDTO[]) => setSKUData(newData));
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
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
        {title}
      </p>
      <p className="font-medium mt-0.5">{content}</p>
    </Card>
  );
}
