import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";

export function AuthPageFallback() {
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute top-1/4 left-1/4 h-80 w-80 rounded-full bg-primary/10 blur-[100px]" />
        <div className="absolute bottom-1/4 right-1/4 h-80 w-80 rounded-full bg-secondary/10 blur-[100px]" />
      </div>
      <Card className="w-full max-w-md border border-border/60 shadow-2xl bg-card/60 backdrop-blur-xl p-10 flex flex-col items-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm font-medium text-muted-foreground">Loading…</p>
      </Card>
    </div>
  );
}
