import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  keepThisDeviceOnLinkedFile,
  linkedFilePreview,
  noteLinkedRevision,
  SYNC_CONFLICT_MESSAGE,
} from "@/lib/device-sync";
import {
  brl,
  netWorth,
  previewLinkedVault,
  replaceAll,
  useFinance,
  type FinanceState,
} from "@/lib/finance";
import { openState, type VaultPayload } from "@/lib/vault";

function when(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "sem data";
  return date.toLocaleString("pt-BR");
}

function versionLine(title: string, state: FinanceState) {
  return `${title}: patrimônio ${brl(netWorth(state))} · ${state.accounts.length} contas · ${state.transactions.length} lançamentos · ${state.investments.length} investimentos`;
}

export function SyncChoice({ open, onClose }: { open: boolean; onClose: () => void }) {
  const local = useFinance();
  const [exportedAt, setExportedAt] = useState("");
  const [payload, setPayload] = useState<VaultPayload | null>(null);
  const [remote, setRemote] = useState<FinanceState | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancel = false;
    setRemote(null);
    setPayload(null);
    setExportedAt("");
    setPassword("");
    void (async () => {
      const file = await linkedFilePreview();
      if (cancel || !file) return;
      setExportedAt(file.exportedAt);
      setPayload(file.payload);
      const seen = await previewLinkedVault(file.payload);
      if (!cancel && seen) setRemote(seen);
    })();
    return () => {
      cancel = true;
    };
  }, [open]);

  if (!open) return null;

  async function keepLocal() {
    setBusy(true);
    try {
      const wrote = await keepThisDeviceOnLinkedFile();
      if (!wrote) {
        toast.error("Não foi possível gravar o arquivo vinculado.");
        return;
      }
      toast.success("O arquivo ficou com a versão deste aparelho.");
      onClose();
    } catch {
      toast.error("Não foi possível gravar o arquivo vinculado.");
    } finally {
      setBusy(false);
    }
  }

  function takeFile() {
    if (!remote) return;
    noteLinkedRevision(exportedAt);
    replaceAll(remote);
    toast.success("Este aparelho ficou com a versão do arquivo.");
    onClose();
  }

  async function reveal(e: React.FormEvent) {
    e.preventDefault();
    if (!payload) return;
    setBusy(true);
    try {
      const opened = await openState(payload, password);
      setRemote(opened.state);
      setPassword("");
    } catch {
      toast.error("Senha incorreta.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-4 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
      <p>{SYNC_CONFLICT_MESSAGE}</p>
      <p className="mt-2">
        Dois aparelhos editando ao mesmo tempo ficam com uma versão só. A outra fica de fora.
      </p>
      <p className="mt-2">{versionLine("Este aparelho", local)}</p>
      {remote ? (
        <p className="mt-1">{versionLine(`Arquivo (${when(exportedAt)})`, remote)}</p>
      ) : payload ? (
        <form onSubmit={(e) => void reveal(e)} className="mt-3 grid max-w-sm gap-2">
          <p>
            Arquivo de {when(exportedAt)}. Informe a senha para ver essa versão antes de escolher.
          </p>
          <Label htmlFor="sync-choice-password">Senha do arquivo</Label>
          <Input
            id="sync-choice-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          <Button type="submit" variant="outline" disabled={busy || password.length === 0}>
            Ver a versão do arquivo
          </Button>
        </form>
      ) : (
        <p className="mt-2">Não foi possível ler o arquivo vinculado.</p>
      )}
      <p className="mt-2 text-muted-foreground">
        Ficar com este aparelho grava por cima do arquivo. Trazer o arquivo substitui o que está
        neste navegador.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => void keepLocal()}>
          Ficar com este aparelho
        </Button>
        <Button type="button" variant="outline" disabled={busy || !remote} onClick={takeFile}>
          Trazer o arquivo
        </Button>
        <button type="button" className="text-muted-foreground" onClick={onClose}>
          Agora não
        </button>
      </div>
    </div>
  );
}
