import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";

import { Mascot } from "@/components/mascot";
import { Button } from "@/components/ui/button";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  console.error(error);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <Mascot mood="oops" className="size-20" />
      <h1 className="text-2xl font-bold">This page didn't load</h1>
      <p className="max-w-sm text-muted-foreground">
        Check your connection and try again. Your work is safe.
      </p>
      <Button
        variant="chunky"
        onClick={() => {
          router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

export function RouteNotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <Mascot mood="thinking" className="size-20" />
      <h1 className="text-2xl font-bold">We couldn't find that</h1>
      <p className="max-w-sm text-muted-foreground">It may have been deleted or the link is wrong.</p>
      <Button asChild variant="chunky">
        <Link to="/dashboard">Back to home</Link>
      </Button>
    </div>
  );
}
