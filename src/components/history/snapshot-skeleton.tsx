"use client";

import { useParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { repoFromSlug } from "@/lib/api/repositories";

export function SnapshotSkeleton() {
  const { repoId }= useParams<{ repoId: string }>();
  const name= repoFromSlug(repoId ?? "");
  return (
    <main className="repositories-main" aria-busy="true">
      <div className="repositories-intro">
        <div>
          <h1>Saved analysis</h1>
          {name ? <p>{name}</p> : <Skeleton width={180} height={16} />}
        </div>
      </div>
      <span className="sr-only" role="status">Loading the saved analysis</span>
      <Card className="mt-8">
        <CardContent className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} width="80%" height={34} />)}
        </CardContent>
      </Card>
      <div className="mt-6"><Skeleton width="100%" height={280} /></div>
    </main>
  );
}
