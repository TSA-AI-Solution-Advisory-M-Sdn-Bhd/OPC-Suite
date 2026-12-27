"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, X, Loader2 } from "lucide-react";
import { approveAuthorization, denyAuthorization } from "./actions";

interface Props {
  clientId: string;
  redirectUri: string;
  state: string;
  scope: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  resource: string;
}

export function ConsentForm(props: Props) {
  const [isPending, startTransition] = useTransition();

  function handleApprove() {
    startTransition(async () => {
      const result = await approveAuthorization(props);
      if (result?.redirectTo) {
        window.location.href = result.redirectTo;
      }
    });
  }

  function handleDeny() {
    startTransition(async () => {
      const result = await denyAuthorization(props);
      if (result?.redirectTo) {
        window.location.href = result.redirectTo;
      }
    });
  }

  return (
    <div className="flex gap-2">
      <Button
        type="button"
        onClick={handleDeny}
        disabled={isPending}
        variant="outline"
        className="flex-1"
      >
        <X className="h-4 w-4 mr-1.5" /> Deny
      </Button>
      <Button
        type="button"
        onClick={handleApprove}
        disabled={isPending}
        className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white"
      >
        {isPending ? (
          <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
        ) : (
          <CheckCircle2 className="h-4 w-4 mr-1.5" />
        )}
        Approve
      </Button>
    </div>
  );
}
