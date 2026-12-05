import { useLocale } from "@/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "./ui/alert-dialog";

interface Confirmation {
  title: string;
  description: string;
  action: string;
  details?: string;
  findings?: string[];
}

export type ConfirmAction = (request: Confirmation) => Promise<boolean>;

export function useActionConfirmation() {
  const { t } = useLocale();
  const [request, setRequest] = useState<Confirmation | null>(null);
  const pending = useRef<((confirmed: boolean) => void) | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const confirmAction = useCallback<ConfirmAction>((next) => {
    if (pending.current) return Promise.resolve(false);
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return new Promise((resolve) => {
      pending.current = resolve;
      setRequest(next);
    });
  }, []);

  const settle = (confirmed: boolean) => {
    const resolve = pending.current;
    pending.current = null;
    setRequest(null);
    resolve?.(confirmed);
  };

  useEffect(() => () => {
    pending.current?.(false);
    pending.current = null;
  }, []);

  const details = request?.findings?.length
    ? [request.details, "", ...request.findings.map((finding) => "- " + t(finding))].join("\n")
    : request?.details;
  const dialog = (
    <AlertDialog open={request !== null} onOpenChange={(open) => { if (!open) settle(false); }}>
      <AlertDialogContent onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (returnFocus.current?.isConnected) returnFocus.current.focus();
      }}>
        <AlertDialogHeader>
          <AlertDialogTitle>{request && t(request.title)}</AlertDialogTitle>
          <AlertDialogDescription>{request && t(request.description)}</AlertDialogDescription>
        </AlertDialogHeader>
        {details && <pre className="confirmation-details">{details}</pre>}
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => settle(true)}>{request && t(request.action)}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { confirmAction, dialog };
}
