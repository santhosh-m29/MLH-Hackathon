import BlueprintList from "@/components/BlueprintList";
import PlanPreview from "@/components/PlanPreview";
import UploadForm from "@/components/UploadForm";

export default function DashboardPage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-8">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <UploadForm />
      <PlanPreview />
      <BlueprintList />
    </main>
  );
}
