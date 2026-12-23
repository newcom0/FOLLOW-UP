import { useFmt } from "@/shared/lib/i18n";
import { Button, Dialog } from "@/shared/ui";
import { projectsApi } from "../api";
import { useSave } from "../hooks/use-save";
import type { ProjectTemplate } from "../types";

/** Asks before a template is removed (`template` null: closed). */
export function DeleteTemplateDialog({ template, onClose, onDeleted }: { template: ProjectTemplate | null; onClose: () => void; onDeleted?: () => void }) {
  const { tr } = useFmt();
  const remover = useSave();
  return (
    <Dialog
      open={!!template}
      onClose={onClose}
      title={tr("حذف القالب", "Remove the template")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tr("إلغاء", "Cancel")}
          </Button>
          <Button
            className="bg-danger hover:bg-danger"
            disabled={remover.busy}
            onClick={async () => {
              if (!template || !(await remover.save(() => projectsApi.deleteTemplate(template.id), tr("حُذف القالب.", "Template removed.")))) return;
              onClose();
              onDeleted?.();
            }}
          >
            {tr("احذف", "Remove")}
          </Button>
        </>
      }
    >
      <p className="text-sm">
        {tr(`يُحذف «${template?.name}». المشاريع التي أُنشئت منه لا تتغير.`, `"${template?.name}" will be removed. Projects made from it don't change.`)}
      </p>
    </Dialog>
  );
}
