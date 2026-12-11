import type { EtViewProps } from "@/engine/views-registry";
import type { CmsField } from "@/modules/cms/cms-types";
import type { CmsPublicForm } from "@/modules/cms/cms-forms";
import { PublicForm } from "./public-form";

export default function PublicFormPage({
  token,
  form,
  collection_label,
  fields,
}: EtViewProps) {
  const currentForm = form as CmsPublicForm;
  const formFields = (Array.isArray(fields) ? fields : []) as CmsField[];
  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <PublicForm
          token={String(token ?? "")}
          fields={formFields}
          collectionLabel={String(collection_label ?? currentForm.collection)}
          formName={currentForm.name}
          settings={currentForm.settings}
        />
        <p className="mt-6 text-center text-xs text-muted-foreground">
          Powered by Eterc
        </p>
      </div>
    </main>
  );
}
